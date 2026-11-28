// Yedek sunucusu: yönlendirme ve istek işleyicileri. `startServer` testte rastgele portta açılıp kapatılabilir.
import { createServer } from 'node:http';

import { createFailureLimiter, createTokenChecker } from './auth.mjs';
import { buildBackupRecord, parseUploadHeaders } from './backupFormat.mjs';
import { clientIp, COMMON_HEADERS, rawErrorResponse, sendError, sendJson } from './http.mjs';
import { createIpDigest, writeLog } from './log.mjs';
import { selectBackupsToDelete } from './retention.mjs';
import {
  commitBackup,
  deleteBackup,
  discardUpload,
  findBackup,
  findOrphanFiles,
  listBackups,
  prepareDataDir,
  receiveUpload,
  removeOrphanFile,
  streamBackup,
  UploadRejected,
} from './store.mjs';

export const DEFAULT_MAX_BYTES = 64 * 1024 * 1024;
export const SHUTDOWN_GRACE_MS = 20_000;
const HEADERS_TIMEOUT_MS = 30_000;
/** İsteğin tamamı (gövde dahil) bu sürede gelmeli; 64 MB için ≈1,8 Mbit/s (README). */
const REQUEST_TIMEOUT_MS = 5 * 60_000;
const IDLE_SOCKET_TIMEOUT_MS = 60_000;
const AUTH_LIMIT = { maxFailures: 10, windowMs: 10 * 60_000, blockMs: 10 * 60_000, maxEntries: 1000 };
/** Sahipsiz yedek dosyası (çökme kalıntısı) bu kadar gün elle kurtarılabilsin diye bekletilir, sonra silinir. */
const ORPHAN_MAX_AGE_DAYS = 7;
const ORPHAN_MAX_AGE_MS = ORPHAN_MAX_AGE_DAYS * 24 * 60 * 60_000;
/** Günlüğe yazılan yolun en büyük uzunluğu: kimliksiz uzun yollarla günlük şişirilemesin. */
const MAX_LOGGED_PATH_LENGTH = 200;
const CLIENT_ERROR_CODES = { HPE_HEADER_OVERFLOW: 'headers_too_large', ERR_HTTP_REQUEST_TIMEOUT: 'request_timeout' };

/**
 * @param {object} options
 * @param {string} options.dataDir  yedeklerin yazılacağı dizin
 * @param {string} options.token    Bearer token
 * @param {string} [options.basePath]  ör. `/betterwatch-api`; boş = kök
 * @param {number} [options.maxBytes]
 * @param {() => number} [options.now]  ms cinsinden saat (testte sabitlenebilir)
 * @param {(fields: object) => void} [options.log]
 * @param {number} [options.port]  0 = rastgele boş port
 * @param {string} [options.host]
 */
export async function startServer({
  dataDir,
  token,
  basePath = '',
  maxBytes = DEFAULT_MAX_BYTES,
  now = Date.now,
  log = writeLog,
  port = 0,
  host,
}) {
  await prepareDataDir(dataDir);
  await sweepOrphanFiles(dataDir, now(), log);
  const context = {
    dataDir,
    basePath,
    maxBytes,
    now,
    log,
    checkToken: createTokenChecker(token),
    limiter: createFailureLimiter(AUTH_LIMIT),
    ipDigest: createIpDigest(),
    serialize: createSerializer(),
  };
  const server = createServer((req, res) => handleRequest(context, req, res));
  server.on('clientError', handleClientError);
  server.headersTimeout = HEADERS_TIMEOUT_MS;
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  server.timeout = IDLE_SOCKET_TIMEOUT_MS;
  await new Promise((resolve) => server.listen(port, host, resolve));
  return {
    server,
    port: server.address().port,
    close: (graceMs = SHUTDOWN_GRACE_MS) => closeGracefully(server, graceMs),
  };
}

/** Sahipsiz dosyaları günlüğe yazar; `ORPHAN_MAX_AGE_DAYS`'ten eskileri (mtime) siler. */
async function sweepOrphanFiles(dataDir, nowMs, log) {
  for (const { name, bytes, mtimeMs } of await findOrphanFiles(dataDir)) {
    log({ event: 'orphan_found', file: name, bytes });
    if (nowMs - mtimeMs <= ORPHAN_MAX_AGE_MS) continue;
    await removeOrphanFile(dataDir, name);
    log({ event: 'orphan_removed', file: name, bytes });
  }
}

/**
 * Node'un istek ayrıştırıcısının hataları (bozuk istek, büyük başlık, zaman aşımı) da ortak başlıklı JSON
 * yanıtla döner. Yanıt yazılmaya başlamışsa ya da soket yazılamıyorsa yalnız kapatılır (Node'un kendi
 * varsayılan işleyicisiyle aynı koşul: karşı tarafa bozuk yanıt gitmesin).
 */
function handleClientError(error, socket) {
  if (!socket.writable || socket._httpMessage?.headersSent) {
    socket.destroy();
    return;
  }
  socket.end(rawErrorResponse(CLIENT_ERROR_CODES[error.code] ?? 'bad_request'));
}

/** Yüklemelerin kaydetme adımı sırayla çalışır: "değişmedi" denetimi ve saklama kuralı yarışmasın. */
function createSerializer() {
  let tail = Promise.resolve();
  return (task) => {
    const run = tail.then(task);
    tail = run.catch(() => {});
    return run;
  };
}

/** Yeni bağlantı almayı keser, sürmekte olan istekleri `graceMs` kadar bekler, sonra hepsini kapatır. */
function closeGracefully(server, graceMs) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => server.closeAllConnections(), graceMs);
    server.close(() => {
      clearTimeout(timer);
      resolve();
    });
    server.closeIdleConnections();
  });
}

async function handleRequest(context, req, res) {
  const startedAt = performance.now();
  const ip = clientIp(req);
  const path = (req.url ?? '/').split('?')[0];
  const entry = { event: 'request', method: req.method, path: path.slice(0, MAX_LOGGED_PATH_LENGTH), ip: context.ipDigest(ip) };
  res.on('close', () => {
    const { quiet, ...fields } = entry;
    if (quiet && res.statusCode === 200) return;
    const durationMs = Math.round(performance.now() - startedAt);
    const status = res.headersSent ? res.statusCode : null;
    context.log({ ...fields, status, durationMs, completed: res.writableFinished });
  });
  try {
    await routeRequest(context, req, res, { entry, ip, path });
  } catch (error) {
    entry.error = error.message;
    if (res.headersSent) res.destroy();
    else if (!res.destroyed) sendError(res, 'internal');
  }
}

async function routeRequest(context, req, res, { entry, ip, path }) {
  const route = matchRoute(context, path);
  if (route === null) return sendError(res, 'not_found');
  const handler = route.handlers[req.method];
  if (handler === undefined) return sendError(res, 'method_not_allowed', { Allow: Object.keys(route.handlers).join(', ') });
  entry.quiet = route.quiet === true;
  if (route.authenticated && !authorize(context, req, res, ip)) return;
  await handler(req, res, entry);
}

function matchRoute(context, requestPath) {
  const { basePath } = context;
  if (!requestPath.startsWith(basePath + '/')) return null;
  const rest = requestPath.slice(basePath.length);
  if (rest === '/health') {
    const health = (_req, res) => sendJson(res, 200, { ok: true });
    // HEAD: container healthcheck aracı (wget --spider) HEAD gönderebilir.
    // quiet: başarılı sağlık denetimleri (30 sn'de bir) günlüğe yazılmaz.
    return { authenticated: false, quiet: true, handlers: { GET: health, HEAD: health } };
  }
  if (rest === '/v1/backups') {
    return {
      authenticated: true,
      handlers: {
        GET: (_req, res) => handleList(context, res),
        PUT: (req, res, entry) => handleUpload(context, req, res, entry),
      },
    };
  }
  const match = /^\/v1\/backups\/([^/]+)$/.exec(rest);
  if (match !== null) {
    return { authenticated: true, handlers: { GET: (_req, res, entry) => handleDownload(context, res, entry, match[1]) } };
  }
  return null;
}

function authorize(context, req, res, ip) {
  const { limiter, checkToken, now } = context;
  const blockedMs = limiter.remainingBlockMs(ip, now());
  if (blockedMs > 0) {
    sendError(res, 'rate_limited', { 'Retry-After': String(Math.ceil(blockedMs / 1000)) });
    return false;
  }
  if (checkToken(req.headers.authorization)) return true;
  limiter.recordFailure(ip, now());
  sendError(res, 'unauthorized', { 'WWW-Authenticate': 'Bearer' });
  return false;
}

async function handleList(context, res) {
  sendJson(res, 200, { backups: await listBackups(context.dataDir) });
}

async function handleUpload(context, req, res, entry) {
  const headers = parseUploadHeaders(req.headers);
  if (!headers.valid) return sendError(res, 'invalid_header');
  if (Number(req.headers['content-length']) > context.maxBytes) return sendError(res, 'too_large');

  let upload;
  try {
    upload = await receiveUpload(req, context.dataDir, context.maxBytes);
  } catch (error) {
    if (error instanceof UploadRejected) return sendError(res, error.code);
    throw error;
  }
  const result = await context.serialize(() => saveUpload(context, upload, headers));
  Object.assign(entry, { event: result.event, id: result.body.id, bytes: result.body.bytes });
  sendJson(res, result.status, result.body);
}

async function saveUpload(context, upload, { schemaVersion, appVersion }) {
  const { dataDir, now, log } = context;
  const latest = (await listBackups(dataDir))[0];
  if (latest !== undefined && latest.sha256 === upload.sha256) {
    await discardUpload(upload.tmpPath);
    return { status: 200, event: 'backup_unchanged', body: { ...latest, unchanged: true } };
  }
  const record = buildBackupRecord({ createdAtMs: now(), bytes: upload.bytes, sha256: upload.sha256, schemaVersion, appVersion });
  try {
    await commitBackup(dataDir, upload.tmpPath, record);
  } catch (error) {
    await discardUpload(upload.tmpPath);
    throw error;
  }
  await applyRetention(dataDir, now(), log);
  return { status: 201, event: 'backup_created', body: record };
}

async function applyRetention(dataDir, nowMs, log) {
  const ids = selectBackupsToDelete(await listBackups(dataDir), nowMs);
  for (const id of ids) {
    await deleteBackup(dataDir, id);
    log({ event: 'backup_deleted', id });
  }
}

async function handleDownload(context, res, entry, idOrLatest) {
  const record = await findBackup(context.dataDir, idOrLatest);
  if (record === null) return sendError(res, 'not_found');
  Object.assign(entry, { id: record.id, bytes: record.bytes });
  res.writeHead(200, {
    ...COMMON_HEADERS,
    'Content-Type': 'application/octet-stream',
    'Content-Length': record.bytes,
    'X-Backup-Id': record.id,
    'X-Backup-Sha256': record.sha256,
    'X-Backup-Created-At': record.createdAt,
    ...(record.schemaVersion === null ? {} : { 'X-Backup-Schema-Version': String(record.schemaVersion) }),
  });
  await streamBackup(context.dataDir, record.id, res);
}
