import { sha256Hex } from './sha256';

/**
 * Sunucuya yedekleme: saf kararlar ve sunucu yanıtlarının doğrulanması. Yedek, cihazdaki sqlite veri
 * tabanının kendisidir (tek kullanıcı, tek cihaz; birleştirme yok).
 */

export const DEFAULT_BACKUP_SERVER_URL = 'https://www.subhanakbenli.com/betterwatch-api';

/** Otomatik yedek günde bir; 20 saat, her gün aşağı yukarı aynı saatte açan kullanıcıyı da kapsar. */
export const AUTO_BACKUP_INTERVAL_MS = 20 * 60 * 60 * 1000;

/** Başarısız denemeden sonra en erken bu kadar beklenir: ağ yokken her açılışta yeniden denenmesin. */
export const AUTO_BACKUP_RETRY_MS = 60 * 60 * 1000;

/** Sunucu `X-App-Version`'ı en çok bu uzunlukta kabul eder (uzunu 400 `invalid_header`). */
export const MAX_APP_VERSION_LENGTH = 64;

export type BackupErrorCode =
  | 'not_configured'
  | 'busy'
  | 'unreachable'
  | 'timeout'
  | 'wrong_address'
  | 'unauthorized'
  | 'rate_limited'
  | 'too_large'
  | 'not_sqlite'
  | 'empty'
  | 'invalid_header'
  | 'not_found'
  | 'server_error'
  | 'bad_response'
  | 'invalid_backup'
  | 'checksum_mismatch'
  | 'newer_schema'
  | 'needs_choice';

export const BACKUP_ERROR_MESSAGES: Record<BackupErrorCode, string> = {
  not_configured: 'Yedekleme ayarlanmamış: sunucu adresi ve token gerekli.',
  busy: 'Başka bir yedekleme işi sürüyor; birkaç saniye sonra yeniden dene.',
  unreachable: 'Sunucuya ulaşılamadı. İnternet bağlantısını ve adresi denetle.',
  timeout: 'Sunucu zamanında yanıt vermedi.',
  wrong_address: 'Adres yanlış: bu adreste yedek sunucusu yanıt vermiyor.',
  unauthorized: 'Token yanlış.',
  rate_limited: 'Çok fazla deneme yapıldı; biraz bekleyip yeniden dene.',
  too_large: 'Veri tabanı sunucunun kabul ettiği boyuttan (64 MB) büyük.',
  not_sqlite: 'Sunucu gönderilen dosyayı veri tabanı olarak tanımadı.',
  empty: 'Gönderilen veri tabanı boş.',
  invalid_header: 'Sunucu yedeğin sürüm bilgisini kabul etmedi.',
  not_found: 'Yedek sunucuda bulunamadı.',
  server_error: 'Sunucuda bir hata oluştu.',
  bad_response: 'Sunucunun yanıtı anlaşılamadı.',
  invalid_backup: 'İndirilen dosya geçerli bir veri tabanı değil.',
  checksum_mismatch: 'Yedek bozuk indi (özet tutmuyor); yeniden dene. Telefondaki veriler değiştirilmedi.',
  newer_schema: 'Bu yedek uygulamanın daha yeni bir sürümüyle alınmış. Önce uygulamayı güncelle.',
  needs_choice:
    'Otomatik yedek bekliyor: sunucuda bu telefondan alınmamış yedek var. "Şimdi yedekle"ye basıp ne yapılacağını seç.',
};

/** Mesajı Türkçe ve kullanıcıya gösterilebilir hata; token ya da sunucu yanıtının ham metni içermez. */
export class BackupError extends Error {
  constructor(readonly code: BackupErrorCode) {
    super(BACKUP_ERROR_MESSAGES[code]);
    this.name = 'BackupError';
  }
}

export interface BackupInfo {
  id: string;
  createdAtMs: number;
  bytes: number;
  sha256: string;
  /** Yedeğin `PRAGMA user_version`'ı; sunucu bilmiyorsa null. */
  schemaVersion: number | null;
  appVersion: string | null;
}

export interface UploadResult extends BackupInfo {
  /** İçerik en son yedekle aynıydı; sunucu yeni yedek oluşturmadı. */
  unchanged: boolean;
}

/**
 * Yedekleme durumu. Telefona özgüdür ve yedeklenen veri tabanının DIŞINDA tutulur: içinde dursaydı her
 * başarılı yedek veri tabanını değiştirir, veri değişmese de sonraki kopya hiçbir zaman "aynı" olmazdı.
 */
export interface BackupStatus {
  lastSuccessAtMs: number | null;
  lastBackupId: string | null;
  lastBackupBytes: number | null;
  lastAttemptAtMs: number | null;
  /** Son denemenin hatası (Türkçe kısa metin); son deneme başarılıysa null. */
  lastError: string | null;
  /**
   * Bu telefonun eşleştiği sunucu adresi: bu adrese başarılı yedek alındı, oradan geri yüklendi ya da kullanıcı
   * "bu telefondaki veriyle devam et" dedi. Adres değişince eşleşme kendiliğinden geçersiz olur.
   */
  pairedServerUrl: string | null;
}

export const EMPTY_BACKUP_STATUS: BackupStatus = {
  lastSuccessAtMs: null,
  lastBackupId: null,
  lastBackupBytes: null,
  lastAttemptAtMs: null,
  lastError: null,
  pairedServerUrl: null,
};

/** Saklanan JSON metni; yoksa, bozuksa ya da alan tipi yanlışsa o alan boş sayılır. */
export function parseBackupStatus(text: string | null): BackupStatus {
  const value = text === null ? null : parseJson(text);
  if (!isRecord(value)) return EMPTY_BACKUP_STATUS;
  return {
    lastSuccessAtMs: finiteOrNull(value.lastSuccessAtMs),
    lastBackupId: stringOrNull(value.lastBackupId),
    lastBackupBytes: finiteOrNull(value.lastBackupBytes),
    lastAttemptAtMs: finiteOrNull(value.lastAttemptAtMs),
    lastError: stringOrNull(value.lastError),
    pairedServerUrl: stringOrNull(value.pairedServerUrl),
  };
}

export type BackupStartDecision = 'ask' | 'proceed';

/**
 * Yedeğe başlamadan önce kullanıcıya sorulmalı mı? Bu telefon bu sunucuyla eşleşmemişse ve sunucuda yedek
 * varsa sorulur ("o yedeği geri yükle" ya da "bu telefondaki veriyle devam et"): yeniden kurulumdan sonra
 * neredeyse boş telefonun yedekleri, saklama kuralıyla eski tam yedekleri eritmesin. Telefonda veri olup
 * olmaması sonucu değiştirmez (veri olsa da sorulur), bu yüzden girdi değildir.
 */
export function decideBackupStart({ paired, serverHasBackups }: { paired: boolean; serverHasBackups: boolean }): BackupStartDecision {
  return !paired && serverHasBackups ? 'ask' : 'proceed';
}

export interface AutoBackupState {
  nowMs: number;
  lastSuccessAtMs: number | null;
  lastAttemptAtMs: number | null;
  configured: boolean;
}

/**
 * Otomatik yedek zamanı geldi mi? Son başarıdan bu yana `AUTO_BACKUP_INTERVAL_MS` geçmiş olmalı ve son
 * denemenin üstünden `AUTO_BACKUP_RETRY_MS` geçmiş olmalı. Saat geri alınmışsa (zaman damgası gelecekte)
 * beklemek yerine yedeklenir; deneme zamanı yeniden yazıldığı için döngüye girmez.
 */
export function isAutoBackupDue({ nowMs, lastSuccessAtMs, lastAttemptAtMs, configured }: AutoBackupState): boolean {
  if (!configured) return false;
  if (lastAttemptAtMs !== null && isWithin(nowMs, lastAttemptAtMs, AUTO_BACKUP_RETRY_MS)) return false;
  return lastSuccessAtMs === null || !isWithin(nowMs, lastSuccessAtMs, AUTO_BACKUP_INTERVAL_MS);
}

function isWithin(nowMs: number, pastMs: number, windowMs: number): boolean {
  const elapsed = nowMs - pastMs;
  return elapsed >= 0 && elapsed < windowMs;
}

/**
 * Token yapıştırılırken araya giren boşluk, satır sonu ve görünmez karakterler (bölünemez boşluk ve BOM `\s`'e
 * dahil; sıfır genişlikli boşluk/birleştiriciler ayrıca) atılır; uzunluk sınırı yok.
 */
export function normalizeToken(text: string): string {
  return text.replace(/[\s\u200B-\u200D\u2060]+/g, '');
}

/**
 * Baştaki/sondaki boşluk ve sondaki "/" atılır; yalnız `https://` adresi kabul edilir (token ve veri tabanı
 * şifresiz gitmesin; yerel deneme için de istisna yok). Geçersizse null.
 */
export function normalizeServerUrl(text: string): string | null {
  const trimmed = text.trim().replace(/\/+$/, '');
  return /^https:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(trimmed) ? trimmed : null;
}

/** `PUT /v1/backups` yanıtı (201 ya da 200 + `unchanged`). */
export function parseUploadResult(value: unknown): UploadResult | null {
  const info = parseBackupInfo(value);
  if (info === null || !isRecord(value)) return null;
  return { ...info, unchanged: value.unchanged === true };
}

/** `GET /v1/backups` yanıtı: `{ backups: [...] }`, en yeni önce. Biçimi bozuk girdiler atlanır. */
export function parseBackupList(value: unknown): BackupInfo[] | null {
  if (!isRecord(value) || !Array.isArray(value.backups)) return null;
  return value.backups.map(parseBackupInfo).filter((info): info is BackupInfo => info !== null);
}

export function parseBackupInfo(value: unknown): BackupInfo | null {
  if (!isRecord(value)) return null;
  const { id, createdAt, bytes, sha256, schemaVersion, appVersion } = value;
  const createdAtMs = typeof createdAt === 'string' ? Date.parse(createdAt) : Number.NaN;
  if (typeof id !== 'string' || id === '' || !Number.isFinite(createdAtMs)) return null;
  if (!isNonNegativeInteger(bytes) || typeof sha256 !== 'string' || !isSha256Hex(sha256)) return null;
  if (schemaVersion !== null && schemaVersion !== undefined && !isNonNegativeInteger(schemaVersion)) return null;
  return {
    id,
    createdAtMs,
    bytes,
    sha256: sha256.toLowerCase(),
    schemaVersion: isNonNegativeInteger(schemaVersion) ? schemaVersion : null,
    appVersion: typeof appVersion === 'string' ? appVersion : null,
  };
}

/** Hata gövdesi `{"error":"<kod>","message":"…"}`; değilse null. */
export function parseErrorCode(bodyText: string): string | null {
  const value = parseJson(bodyText);
  return isRecord(value) && typeof value.error === 'string' ? value.error : null;
}

/**
 * Başarısız HTTP yanıtını hata koduna çevirir. Gövdedeki kod bilinen bir kodsa o kullanılır. JSON hata
 * gövdesi olmayan 404 (ör. ters vekil sunucunun düz metin sayfası) adresin yanlış olduğunu gösterir.
 */
export function errorCodeForResponse(status: number, bodyText: string): BackupErrorCode {
  const bodyCode = parseErrorCode(bodyText);
  const known = SERVER_ERROR_CODES.find((code) => code === bodyCode);
  if (known) return known;
  if (status === 401) return 'unauthorized';
  if (status === 429) return 'rate_limited';
  if (status === 413) return 'too_large';
  if (status === 404) return bodyCode === null ? 'wrong_address' : 'not_found';
  if (status >= 500) return 'server_error';
  return 'bad_response';
}

const SERVER_ERROR_CODES: readonly BackupErrorCode[] = [
  'unauthorized',
  'rate_limited',
  'too_large',
  'not_sqlite',
  'empty',
  'invalid_header',
  'not_found',
];

/** `GET /health` gövdesi `{"ok":true}` mu? */
export function isHealthyResponse(bodyText: string): boolean {
  const value = parseJson(bodyText);
  return isRecord(value) && value.ok === true;
}

const SQLITE_HEADER = 'SQLite format 3\u0000';
const SQLITE_HEADER_BYTES = 100;
const USER_VERSION_OFFSET = 60;
const WRITE_VERSION_OFFSET = 18;
const READ_VERSION_OFFSET = 19;
const ROLLBACK_JOURNAL_VERSION = 1;

/** İlk 16 bayt "SQLite format 3\0" ve 100 baytlık başlık tam mı? */
export function isSqliteFile(bytes: Uint8Array): boolean {
  if (bytes.length < SQLITE_HEADER_BYTES) return false;
  for (let i = 0; i < SQLITE_HEADER.length; i++) {
    if (bytes[i] !== SQLITE_HEADER.charCodeAt(i)) return false;
  }
  return true;
}

/** Başlıktaki `PRAGMA user_version` (60. bayttan itibaren 4 bayt, big-endian). */
export function readSchemaVersion(bytes: Uint8Array): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(USER_VERSION_OFFSET);
}

/**
 * WAL modundaki veri tabanının görüntüsünde 18-19. baytlar 2'dir. sqlite3_deserialize böyle bir görüntüyü
 * açamaz (SQLite belgesi bu iki baytı 1 yapmayı önerir); sunucuda araçların dosyayı salt okunur açabilmesi
 * için yüklenen kopya da aynı biçimde gönderilir. Bellekte ikinci kopya almamak için yerinde değiştirir.
 */
export function forceRollbackJournal(bytes: Uint8Array): void {
  bytes[WRITE_VERSION_OFFSET] = ROLLBACK_JOURNAL_VERSION;
  bytes[READ_VERSION_OFFSET] = ROLLBACK_JOURNAL_VERSION;
}

/**
 * İndirilen yedek geri yüklenebilir mi? Önce sunucunun bildirdiği sha256 (sunucu indirmede özeti yeniden
 * doğrulamaz; yarıda kesilen yanıt da burada yakalanır), sonra sqlite başlığı, sonra dosyanın kendi şema
 * sürümü (başlıktaki `X-Backup-Schema-Version` yalnız ön denetimdir, hiç gelmeyebilir). Sorun yoksa null.
 */
export function checkDownloadedBackup(
  bytes: Uint8Array,
  expectedSha256: string,
  supportedSchemaVersion: number,
): BackupErrorCode | null {
  if (sha256Hex(bytes) !== expectedSha256.toLowerCase()) return 'checksum_mismatch';
  if (!isSqliteFile(bytes)) return 'invalid_backup';
  if (readSchemaVersion(bytes) > supportedSchemaVersion) return 'newer_schema';
  return null;
}

/** Listeden seçilen yedek bu uygulamayla açılabilir mi? Sürüm bilinmiyorsa indirildikten sonra denetlenir. */
export function isNewerSchema(info: BackupInfo, supportedSchemaVersion: number): boolean {
  return info.schemaVersion !== null && info.schemaVersion > supportedSchemaVersion;
}

function isSha256Hex(text: string): boolean {
  return /^[0-9a-f]{64}$/i.test(text);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
