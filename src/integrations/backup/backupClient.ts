import {
  BackupError,
  errorCodeForResponse,
  isHealthyResponse,
  parseBackupList,
  parseUploadResult,
  type BackupInfo,
  type UploadResult,
} from '../../domain/backup';

/**
 * Yedek sunucusunun ince HTTP istemcisi. `fetch` parametre olarak verilir: uygulamada `expo/fetch`
 * (ikili gövdeyi base64'e çevirmeden gönderir/alır), testte taklit bir fonksiyon. Token yalnız
 * `Authorization` başlığına yazılır; hiçbir hata mesajına girmez.
 */
export interface HttpResponse {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface HttpRequest {
  method: 'GET' | 'PUT';
  headers: Record<string, string>;
  body?: Uint8Array<ArrayBuffer>;
  signal?: AbortSignal;
}

export type FetchLike = (url: string, request: HttpRequest) => Promise<HttpResponse>;

export interface BackupClientConfig {
  /** Sondaki "/" atılmış taban adres (`normalizeServerUrl`). */
  baseUrl: string;
  token: string;
  fetch: FetchLike;
}

export interface DownloadedBackup {
  bytes: Uint8Array;
  id: string;
  /** Sunucunun bildirdiği özet (`X-Backup-Sha256`). */
  sha256: string;
}

/** Küçük JSON istekleri için; ağ hiç yanıt vermezse istek sonsuza dek beklemesin. */
const REQUEST_TIMEOUT_MS = 20_000;
/** Veri tabanını yükleme/indirme; yavaş mobil bağlantıda birkaç MB'ı kapsar. */
const TRANSFER_TIMEOUT_MS = 180_000;

/**
 * Kimlik doğrulamasız sağlık denetimi: adres doğru ve sunucu ayakta mı? Sağlık ucundan gelen 404, gövdesi ne
 * olursa olsun adres hatasıdır (yedek sunucusunun kendisi de yanlış alt yola JSON `not_found` döner).
 */
export async function checkHealth(config: BackupClientConfig): Promise<void> {
  await exchange(config, '/health', { method: 'GET', headers: {} }, REQUEST_TIMEOUT_MS, async (response) => {
    const body = await response.text();
    if (response.status === 200 && isHealthyResponse(body)) return;
    const wrongAddress = response.status === 200 || response.status === 404;
    throw new BackupError(wrongAddress ? 'wrong_address' : errorCodeForResponse(response.status, body));
  });
}

/** En yeni önce. Liste ucu her zaman vardır: 404, gövdesi ne olursa olsun adres hatasıdır. */
export async function listBackups(config: BackupClientConfig): Promise<BackupInfo[]> {
  const body = await exchange(config, '/v1/backups', authorized(config, 'GET'), REQUEST_TIMEOUT_MS, async (response) => {
    if (response.status === 404) throw new BackupError('wrong_address');
    return readJson(response);
  });
  const backups = parseBackupList(body);
  if (backups === null) throw new BackupError('bad_response');
  return backups;
}

/** Sağlık + kimlik doğrulamalı liste; başarılıysa sunucudaki yedekler. */
export async function testConnection(config: BackupClientConfig): Promise<BackupInfo[]> {
  await checkHealth(config);
  return listBackups(config);
}

export async function uploadBackup(
  config: BackupClientConfig,
  bytes: Uint8Array<ArrayBuffer>,
  meta: { schemaVersion: number; appVersion: string },
): Promise<UploadResult> {
  const request = authorized(config, 'PUT');
  request.headers['Content-Type'] = 'application/octet-stream';
  request.headers['X-Schema-Version'] = String(meta.schemaVersion);
  request.headers['X-App-Version'] = meta.appVersion;
  request.body = bytes;
  const result = parseUploadResult(await exchange(config, '/v1/backups', request, TRANSFER_TIMEOUT_MS, readJson));
  if (result === null) throw new BackupError('bad_response');
  return result;
}

export async function downloadBackup(config: BackupClientConfig, id: string): Promise<DownloadedBackup> {
  const path = `/v1/backups/${encodeURIComponent(id)}`;
  return exchange(config, path, authorized(config, 'GET'), TRANSFER_TIMEOUT_MS, async (response) => {
    await ensureOk(response);
    const sha256 = response.headers.get('X-Backup-Sha256');
    if (sha256 === null) throw new BackupError('bad_response');
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { bytes, id: response.headers.get('X-Backup-Id') ?? id, sha256 };
  });
}

function authorized(config: BackupClientConfig, method: HttpRequest['method']): HttpRequest {
  return { method, headers: { Authorization: `Bearer ${config.token}` } };
}

/**
 * İstek + yanıt gövdesinin okunması tek zaman aşımı altında. `BackupError` olduğu gibi geçer; başka her
 * hata (ağ, iptal) `timeout` ya da `unreachable` olur, ham mesajı kullanıcıya taşınmaz.
 */
async function exchange<T>(
  config: BackupClientConfig,
  path: string,
  request: HttpRequest,
  timeoutMs: number,
  read: (response: HttpResponse) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await config.fetch(`${config.baseUrl}${path}`, { ...request, signal: controller.signal });
    return await read(response);
  } catch (error) {
    if (error instanceof BackupError) throw error;
    throw new BackupError(controller.signal.aborted ? 'timeout' : 'unreachable');
  } finally {
    clearTimeout(timer);
  }
}

async function ensureOk(response: HttpResponse): Promise<void> {
  if (response.status >= 200 && response.status < 300) return;
  throw new BackupError(errorCodeForResponse(response.status, await response.text()));
}

async function readJson(response: HttpResponse): Promise<unknown> {
  await ensureOk(response);
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new BackupError('bad_response');
  }
}
