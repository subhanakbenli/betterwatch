import Constants from 'expo-constants';
import { fetch as expoFetch } from 'expo/fetch';
import type { SQLiteDatabase } from 'expo-sqlite';

import { hasUserData, loadBackupSettings, readDeviceSettings } from '../../data/backupRepository';
import { replaceDatabase, snapshotDatabase } from '../../data/expoDatabaseBackup';
import { fromExpoDatabase } from '../../data/expoSqlDatabase';
import { MIGRATIONS } from '../../data/migrations';
import type { SqlDatabase } from '../../data/sqlDatabase';
import {
  BACKUP_ERROR_MESSAGES,
  BackupError,
  checkDownloadedBackup,
  decideBackupStart,
  isAutoBackupDue,
  isNewerSchema,
  MAX_APP_VERSION_LENGTH,
  readSchemaVersion,
  type BackupInfo,
  type UploadResult,
} from '../../domain/backup';
import {
  downloadBackup,
  listBackups,
  uploadBackup,
  type BackupClientConfig,
  type FetchLike,
} from '../../integrations/backup/backupClient';
import {
  loadBackupStatus,
  markPaired,
  recordBackupFailure,
  recordBackupSuccess,
} from '../../integrations/backup/backupStatusStore';
import { loadBackupToken } from '../../integrations/backup/tokenStore';

/**
 * Yedekleme ve geri yükleme akışları (veri tabanı + istemci + token). Aynı anda tek iş koşar: otomatik
 * yedek, elle yedek ve geri yükleme aynı kilidi paylaşır.
 */
const SUPPORTED_SCHEMA_VERSION = MIGRATIONS.length;
const UNEXPECTED_ERROR_MAX_LENGTH = 160;

let running = false;

async function exclusive<T>(task: () => Promise<T>): Promise<T> {
  if (running) throw new BackupError('busy');
  running = true;
  try {
    return await task();
  } finally {
    running = false;
  }
}

/** Ayarlardaki adres + güvenli depodaki token; ikisinden biri yoksa null. */
export async function loadClientConfig(db: SqlDatabase): Promise<BackupClientConfig | null> {
  const [settings, token] = await Promise.all([loadBackupSettings(db), loadBackupToken()]);
  if (!token) return null;
  return clientConfig(settings.serverUrl, token);
}

function clientConfig(baseUrl: string, token: string): BackupClientConfig {
  return { baseUrl, token, fetch: appFetch };
}

// DOĞRULANMADI: expo/fetch'in Uint8Array gövdeyi ve arrayBuffer() yanıtını Android'de base64'süz taşıdığı
// kaynaktan (RequestUtils.normalizeBodyInitAsync, FetchResponse) okundu; cihazda denenmedi.
const appFetch: FetchLike = (url, request) => expoFetch(url, request);

export async function backupNow(sqlite: SQLiteDatabase): Promise<UploadResult> {
  return exclusive(async () => {
    const db = fromExpoDatabase(sqlite);
    const config = await loadClientConfig(db);
    if (!config) throw new BackupError('not_configured');
    return uploadRecorded(sqlite, config);
  });
}

/**
 * "Şimdi yedekle"den önce: bu telefon bu sunucuyla eşleşmemişse ve sunucuda yedek varsa en yenisi (kullanıcıya
 * "geri yükle / bu telefonla devam et" sorulmalı); sorulacak bir şey yoksa null. Eşleşmişse ağa çıkmaz.
 */
export async function findUnpairedServerBackup(sqlite: SQLiteDatabase): Promise<BackupInfo | null> {
  const config = await loadClientConfig(fromExpoDatabase(sqlite));
  if (!config) throw new BackupError('not_configured');
  return unpairedServerBackup(config);
}

async function unpairedServerBackup(config: BackupClientConfig): Promise<BackupInfo | null> {
  const paired = (await loadBackupStatus()).pairedServerUrl === config.baseUrl;
  if (paired) return null;
  const backups = await listBackups(config);
  return decideBackupStart({ paired, serverHasBackups: backups.length > 0 }) === 'ask' ? (backups[0] ?? null) : null;
}

/**
 * Kullanıcı "bu telefondaki veriyle devam et" dedi: telefon bu sunucuyla eşleşir ve telefonda kullanıcı verisi
 * varsa hemen yedeklenir (boşsa yüklenecek bir şey yok, veri girilince otomatik yedek alır). Yükleme yoksa null.
 */
export async function continueWithPhoneData(sqlite: SQLiteDatabase): Promise<UploadResult | null> {
  return exclusive(async () => {
    const db = fromExpoDatabase(sqlite);
    const config = await loadClientConfig(db);
    if (!config) throw new BackupError('not_configured');
    await markPaired(config.baseUrl);
    return (await hasUserData(db)) ? uploadRecorded(sqlite, config) : null;
  });
}

/**
 * Uygulama açılınca ve öne gelince çağrılır. Zamanı gelmemişse, ayar yoksa, telefonda kullanıcı verisi
 * yoksa ya da başka iş sürüyorsa hiçbir şey yapmaz. Telefon sunucuyla eşleşmemişse ve sunucuda yedek varsa
 * yüklemez, kullanıcının seçimini bekler (durumda görünür; "Şimdi yedekle" soruyu sorar). Hata fırlatmaz:
 * sonuç Ayarlar'daki durumda görünür.
 */
export async function autoBackupIfDue(sqlite: SQLiteDatabase, nowMs: number = Date.now()): Promise<void> {
  if (running) return;
  try {
    const db = fromExpoDatabase(sqlite);
    const [status, config] = await Promise.all([loadBackupStatus(), loadClientConfig(db)]);
    const due = isAutoBackupDue({
      nowMs,
      lastSuccessAtMs: status.lastSuccessAtMs,
      lastAttemptAtMs: status.lastAttemptAtMs,
      configured: config !== null,
    });
    if (!due || !config || !(await hasUserData(db))) return;
    await exclusive(async () => {
      const waitingForChoice = await recorded(() => unpairedServerBackup(config));
      if (waitingForChoice) {
        await recordBackupFailure(BACKUP_ERROR_MESSAGES.needs_choice, Date.now());
        return;
      }
      await uploadRecorded(sqlite, config);
    });
  } catch {
    // Sessiz: başarısızlık recordBackupFailure ile duruma yazıldı; uyarı penceresi açılmaz.
  }
}

/** Sonucu (başarı ya da hata metni) yedekleme durumuna yazarak yükler. */
async function uploadRecorded(sqlite: SQLiteDatabase, config: BackupClientConfig): Promise<UploadResult> {
  return recorded(async () => {
    const bytes = await snapshotDatabase(sqlite);
    const result = await uploadBackup(config, bytes, { schemaVersion: readSchemaVersion(bytes), appVersion: appVersion() });
    await recordBackupSuccess(result, Date.now(), config.baseUrl);
    return result;
  });
}

/** Hata olursa metnini ve deneme zamanını duruma yazıp yeniden fırlatır. */
async function recorded<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (error) {
    await recordBackupFailure(describeError(error), Date.now());
    throw error;
  }
}

export type RestoreOutcome = 'restored' | 'cancelled';

/**
 * Seçilen yedeği geri yükler:
 * 1. yedek bu sürümden yeniyse hiçbir şey indirilmeden reddedilir;
 * 2. indirilir ve doğrulanır (sqlite başlığı, sha256, şema sürümü) — telefondaki veri henüz değişmedi;
 * 3. telefonda kullanıcı verisi varsa önce o yedeklenir (güvenlik ağı); başarısızsa kullanıcıya sorulur;
 * 4. veri tabanı tek adımda değiştirilir; sunucu adresi ve Gadgetbridge klasörü telefondaki değerleriyle
 *    kalır; telefon bu sunucuyla eşleşmiş sayılır.
 */
export async function restoreBackup(
  sqlite: SQLiteDatabase,
  backup: BackupInfo,
  confirmWithoutSafetyBackup: (error: unknown) => Promise<boolean>,
): Promise<RestoreOutcome> {
  return exclusive(async () => {
    if (isNewerSchema(backup, SUPPORTED_SCHEMA_VERSION)) throw new BackupError('newer_schema');
    const db = fromExpoDatabase(sqlite);
    const config = await loadClientConfig(db);
    if (!config) throw new BackupError('not_configured');

    const downloaded = await downloadBackup(config, backup.id);
    const problem = checkDownloadedBackup(downloaded.bytes, downloaded.sha256, SUPPORTED_SCHEMA_VERSION);
    if (problem) throw new BackupError(problem);

    if (await hasUserData(db)) {
      try {
        await uploadRecorded(sqlite, config);
      } catch (error) {
        if (!(await confirmWithoutSafetyBackup(error))) return 'cancelled';
      }
    }
    await replaceDatabase(sqlite, downloaded.bytes, await readDeviceSettings(db));
    await markPaired(config.baseUrl);
    return 'restored';
  });
}

/** Kullanıcıya gösterilecek kısa metin; `BackupError` dışındaki hatalar kısaltılır. */
export function describeError(error: unknown): string {
  if (error instanceof BackupError) return error.message;
  const message = error instanceof Error ? error.message : String(error);
  return `Beklenmeyen hata: ${message}`.slice(0, UNEXPECTED_ERROR_MAX_LENGTH);
}

function appVersion(): string {
  return (Constants.expoConfig?.version || 'bilinmiyor').slice(0, MAX_APP_VERSION_LENGTH);
}
