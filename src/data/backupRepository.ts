import { DEFAULT_BACKUP_SERVER_URL } from '../domain/backup';
import { HEALTH_DEVICE_SETTING_KEYS } from './healthSettingsRepository';
import { deleteSetting, getSetting, setSetting } from './settingsRepository';
import type { SqlDatabase } from './sqlDatabase';

const SERVER_URL_KEY = 'backup_server_url';

/**
 * Eski sürümler yedekleme durumunu veri tabanına yazıyordu; durum artık veri tabanı dışında
 * (`backupStatusStore`). Kalan satırlar açılışta silinir (eski yedekten geri yüklenen kopyada da bir
 * sonraki açılışta). Okunmazlar, kalsalar da zararsızdırlar.
 */
const LEGACY_BACKUP_STATUS_KEYS = [
  'backup_last_success_at',
  'backup_last_id',
  'backup_last_bytes',
  'backup_last_attempt_at',
  'backup_last_error',
];

/**
 * Geri yüklemede yedekteki değerleriyle değil, telefondaki değerleriyle kalan ayarlar: yedek sunucusu
 * adresi ve telefona özgü Gadgetbridge klasör izni / son okuma.
 */
const DEVICE_SETTING_KEYS: readonly string[] = [SERVER_URL_KEY, ...HEALTH_DEVICE_SETTING_KEYS];

/** Veri tabanındaki yedekleme ayarı yalnız adrestir; yedekleme durumu telefona özgü depoda. */
export interface BackupSettings {
  serverUrl: string;
}

export async function loadBackupSettings(db: SqlDatabase): Promise<BackupSettings> {
  return { serverUrl: (await getSetting(db, SERVER_URL_KEY)) ?? DEFAULT_BACKUP_SERVER_URL };
}

export async function saveBackupServerUrl(db: SqlDatabase, url: string): Promise<void> {
  await setSetting(db, SERVER_URL_KEY, url);
}

export async function deleteLegacyBackupStatus(db: SqlDatabase): Promise<void> {
  for (const key of LEGACY_BACKUP_STATUS_KEYS) await deleteSetting(db, key);
}

/** Telefona özgü ayarların anlık kopyası; olmayan anahtar null. */
export type DeviceSettingsSnapshot = ReadonlyMap<string, string | null>;

export async function readDeviceSettings(db: SqlDatabase): Promise<DeviceSettingsSnapshot> {
  const values = await Promise.all(DEVICE_SETTING_KEYS.map((key) => getSetting(db, key)));
  return new Map(DEVICE_SETTING_KEYS.map((key, index) => [key, values[index] ?? null]));
}

/** Geri yüklenen veri tabanına telefondaki değerleri yazar; telefonda olmayan anahtar silinir. */
export async function writeDeviceSettings(db: SqlDatabase, snapshot: DeviceSettingsSnapshot): Promise<void> {
  for (const [key, value] of snapshot) {
    if (value === null) await deleteSetting(db, key);
    else await setSetting(db, key, value);
  }
}

/**
 * Telefonda kullanıcının girdiği veri var mı (günlük kalemi, kilo, kendi yemeği/tarifi)? Boş kurulum
 * otomatik yedekle sunucudaki eski yedeklerin üstüne anlamsız yedek yığmasın, geri yüklemeden önce de
 * güvenlik yedeği gerekip gerekmediği buna göre seçilir.
 */
export async function hasUserData(db: SqlDatabase): Promise<boolean> {
  const row = await db.getFirst<{ found: number }>(
    `SELECT (EXISTS (SELECT 1 FROM log_entries)
          OR EXISTS (SELECT 1 FROM weight_entries)
          OR EXISTS (SELECT 1 FROM custom_foods)) AS found`,
  );
  return row?.found === 1;
}
