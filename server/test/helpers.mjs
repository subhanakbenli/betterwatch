// Test yardımcıları: geçici dizinli sunucu, ham HTTP istekleri, sahte sqlite gövdeleri.
// (Node'un test koşucusu `test/` altındaki her dosyayı yükler; bu dosyada test yok.)
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { connect, createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { startServer } from '../src/app.mjs';

export const SERVER_ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'server.mjs');
export const BASE = '/betterwatch-api';
export const TOKEN = randomBytes(32).toString('hex');
export const SQLITE_MAGIC = Buffer.from('SQLite format 3\0', 'latin1');
/** 2026-11-28T10:14:04.123Z */
export const FIXED_NOW = Date.UTC(2026, 10, 28, 10, 14, 4, 123);
export const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

export const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** `SQLite format 3\0` ile başlayan, `size` baytlık, `seed`'e göre içeriği farklı gövde. */
export function sqliteBody(size = 4096, seed = 'a') {
  const body = Buffer.alloc(size);
  SQLITE_MAGIC.copy(body);
  const filler = Buffer.from(`${seed}|`);
  for (let i = SQLITE_MAGIC.length; i < size; i++) body[i] = filler[(i - SQLITE_MAGIC.length) % filler.length];
  return body;
}

export async function makeTempDir(prefix = 'bw-sqa-') {
  return mkdtemp(join(tmpdir(), prefix));
}

export async function removeDir(dir) {
  await rm(dir, { recursive: true, force: true });
}

/**
 * Geçici dizinde sunucu açar. Dönen nesne: { app, port, dataDir, root, logs, clock, close }.
 * `clock.now` sabit başlar; `clock.advance(ms)` ile ilerletilir. `close()` sunucuyu kapatıp dizini siler.
 */
export async function openServer(t, options = {}) {
  const root = await makeTempDir();
  const dataDir = options.dataDir ?? join(root, 'data');
  if (options.beforeStart) await options.beforeStart({ root, dataDir });
  const clock = { value: options.now ?? FIXED_NOW };
  clock.now = () => clock.value;
  clock.advance = (ms) => {
    clock.value += ms;
  };
  const logs = [];
  const app = await startServer({
    dataDir,
    token: options.token ?? TOKEN,
    basePath: options.basePath ?? BASE,
    maxBytes: options.maxBytes,
    now: clock.now,
    log: (fields) => logs.push(fields),
    port: 0,
    host: '127.0.0.1',
  });
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await app.close(2000);
    await removeDir(root);
  };
  t.after(close);
  return { app, port: app.port, dataDir, root, logs, clock, close };
}

export const auth = (token = TOKEN) => ({ Authorization: `Bearer ${token}` });

/**
 * node:http ile istek. `body` Buffer ise Content-Length'li; `chunks` dizisi verilirse chunked gönderilir.
 * Dönen: { status, headers, body (Buffer), json() }.
 */
export function send(port, { method = 'GET', path, headers = {}, body, chunks }) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, method, path, headers, agent: false }, (res) => {
      const parts = [];
      res.on('data', (part) => parts.push(part));
      res.on('end', () => {
        const buffer = Buffer.concat(parts);
        resolve({ status: res.statusCode, headers: res.headers, body: buffer, json: () => JSON.parse(buffer.toString('utf8')) });
      });
      res.on('error', reject);
    });
    req.on('error', reject);
    if (chunks !== undefined) {
      for (const chunk of chunks) req.write(chunk);
      req.end();
    } else {
      req.end(body);
    }
  });
}

export const upload = (port, body, headers = {}) =>
  send(port, { method: 'PUT', path: `${BASE}/v1/backups`, headers: { ...auth(), ...headers }, body });

/**
 * Ham TCP üzerinden istek (node:http istemcisinin reddettiği yollar için). Bağlantı kapanana ya da `waitMs`
 * dolana kadar okur; durum satırını, başlıkları ve gövdeyi döner.
 */
export function rawRequest(port, text, waitMs = 1500) {
  return new Promise((resolve) => {
    const socket = connect(port, '127.0.0.1', () => socket.write(text));
    const parts = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      const raw = Buffer.concat(parts).toString('latin1');
      const [head = '', ...rest] = raw.split('\r\n\r\n');
      const [statusLine = '', ...headerLines] = head.split('\r\n');
      const headers = {};
      for (const line of headerLines) {
        const index = line.indexOf(':');
        headers[line.slice(0, index).trim().toLowerCase()] = line.slice(index + 1).trim();
      }
      resolve({ status: Number(statusLine.split(' ')[1]), statusLine, headers, body: rest.join('\r\n\r\n'), raw });
    };
    const timer = setTimeout(finish, waitMs);
    socket.on('data', (part) => parts.push(part));
    socket.on('end', finish);
    socket.on('close', finish);
    socket.on('error', finish);
  });
}

/** Belirli bir dizindeki dosya adları (sıralı); dizin yoksa boş. */
export async function listDir(dir) {
  try {
    return (await readdir(dir)).sort();
  } catch {
    return [];
  }
}

/** Boş bir TCP portu bulur (alt süreçte PORT=0 kabul edilmediği için). */
export function freePort() {
  return new Promise((resolve, reject) => {
    const server = createNetServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/**
 * `server.mjs`'i alt süreç olarak açar. Dönen: { child, stdout(), exited (Promise<{code, signal}>), waitFor(regex) }.
 */
export function spawnServer(env, nodeArgs = []) {
  const child = spawn(process.execPath, [...nodeArgs, SERVER_ENTRY], {
    env: { PATH: process.env.PATH, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (part) => {
    output += part;
  });
  child.stderr.on('data', (part) => {
    output += part;
  });
  const exited = new Promise((resolve) => child.on('exit', (code, signal) => resolve({ code, signal })));
  const waitFor = async (pattern, timeoutMs = 10_000) => {
    const deadline = Date.now() + timeoutMs;
    while (!pattern.test(output)) {
      if (Date.now() > deadline) throw new Error(`Beklenen çıktı gelmedi: ${pattern}\n${output}`);
      if (child.exitCode !== null) throw new Error(`Süreç erken çıktı (${child.exitCode}):\n${output}`);
      await sleep(25);
    }
  };
  return { child, stdout: () => output, exited, waitFor };
}

/** Kimlik `YYYYMMDDTHHMMSSZ-<8 hex>`; `createdAt` ISO dizgesinden üretilir (saklama testleri için). */
export function recordAt(iso, suffix = '00000000') {
  // Sunucu createdAt'i her zaman milisaniyeli `toISOString()` biçiminde yazar.
  const createdAt = new Date(iso).toISOString();
  const stamp = createdAt.replace(/\.\d{3}Z$/, 'Z').replace(/[-:]/g, '');
  return { id: `${stamp}-${suffix}`, createdAt, bytes: 100, sha256: suffix.padEnd(64, '0'), schemaVersion: null, appVersion: null };
}
