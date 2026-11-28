// Saf yardımcılar: yedek kimliği, sqlite başlığı, meta veri ve yükleme başlıkları. G/Ç yok.

import { Buffer } from 'node:buffer';

const SQLITE_HEADER = Buffer.from('SQLite format 3\0', 'latin1');
export const SQLITE_HEADER_LENGTH = SQLITE_HEADER.length;

const BACKUP_ID_PATTERN = /^\d{8}T\d{6}Z-[0-9a-f]{8}$/;
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;
const SCHEMA_VERSION_PATTERN = /^-?\d{1,10}$/;
const INT32_MIN = -(2 ** 31);
const INT32_MAX = 2 ** 31 - 1;
export const MAX_APP_VERSION_LENGTH = 64;

export function isSqliteHeader(bytes) {
  return bytes.length >= SQLITE_HEADER_LENGTH && bytes.subarray(0, SQLITE_HEADER_LENGTH).equals(SQLITE_HEADER);
}

/** `YYYYMMDDTHHMMSSZ-<sha256'nın ilk 8 hanesi>` (UTC). */
export function makeBackupId(createdAtMs, sha256Hex) {
  const stamp = new Date(createdAtMs).toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[-:]/g, '');
  return `${stamp}-${sha256Hex.slice(0, 8)}`;
}

export function isValidBackupId(value) {
  return typeof value === 'string' && BACKUP_ID_PATTERN.test(value);
}

export function compareNewestFirst(a, b) {
  return b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
}

export function buildBackupRecord({ createdAtMs, bytes, sha256, schemaVersion, appVersion }) {
  return {
    id: makeBackupId(createdAtMs, sha256),
    createdAt: new Date(createdAtMs).toISOString(),
    bytes,
    sha256,
    schemaVersion,
    appVersion,
  };
}

/** Meta dosyasını doğrular; bozuk ya da dosya adıyla uyuşmayan kayıt için null döner. */
export function parseBackupMeta(text, expectedId) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  return isValidRecord(value) && value.id === expectedId ? value : null;
}

function isValidRecord(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    isValidBackupId(value.id) &&
    typeof value.createdAt === 'string' &&
    !Number.isNaN(Date.parse(value.createdAt)) &&
    Number.isSafeInteger(value.bytes) &&
    value.bytes > 0 &&
    typeof value.sha256 === 'string' &&
    SHA256_HEX_PATTERN.test(value.sha256) &&
    (value.schemaVersion === null || Number.isSafeInteger(value.schemaVersion)) &&
    (value.appVersion === null || typeof value.appVersion === 'string')
  );
}

/**
 * `X-Schema-Version` (PRAGMA user_version, 32 bit tam sayı) ve `X-App-Version` başlıkları.
 * İkisi de isteğe bağlı; yoksa null. Biçimi bozuksa `{ valid: false }`.
 */
export function parseUploadHeaders(headers) {
  const rawSchema = headers['x-schema-version'];
  const rawApp = headers['x-app-version'];
  const schemaVersion = rawSchema === undefined ? null : parseSchemaVersion(rawSchema);
  const appVersionValid = rawApp === undefined || (rawApp.length > 0 && rawApp.length <= MAX_APP_VERSION_LENGTH);
  if (schemaVersion === undefined || !appVersionValid) return { valid: false };
  return { valid: true, schemaVersion, appVersion: rawApp ?? null };
}

function parseSchemaVersion(raw) {
  if (!SCHEMA_VERSION_PATTERN.test(raw)) return undefined;
  const value = Number(raw);
  return value >= INT32_MIN && value <= INT32_MAX ? value : undefined;
}
