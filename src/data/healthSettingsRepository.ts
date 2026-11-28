import { GADGETBRIDGE_VARIANTS, type GadgetbridgeVariant } from '../domain/gadgetbridge';
import { getSetting, setSetting } from './settingsRepository';
import type { SqlDatabase } from './sqlDatabase';

const VARIANT_KEY = 'gadgetbridge_variant';
const EXPORT_DIR_KEY = 'gadgetbridge_export_dir_uri';
const LAST_READ_KEY = 'health_last_read_at';

/** Bu telefona ait ayarlar (SAF klasör izni telefona özgü); yedekten geri yüklemede korunur. */
export const HEALTH_DEVICE_SETTING_KEYS: readonly string[] = [EXPORT_DIR_KEY, LAST_READ_KEY];

export interface HealthSettings {
  /** Kararlı ya da nightly Gadgetbridge; Health Connect kaynak paketi buna göre seçilir. */
  variant: GadgetbridgeVariant;
  /** `Gadgetbridge.db`'nin bulunduğu klasörün SAF URI'si (kalıcı izinli); seçilmediyse null. */
  exportDirUri: string | null;
  /** Sağlık verisinin en son başarıyla okunduğu an (epoch ms). */
  lastReadAtMs: number | null;
}

export async function loadHealthSettings(db: SqlDatabase): Promise<HealthSettings> {
  const [variant, exportDirUri, lastReadAt] = await Promise.all([
    getSetting(db, VARIANT_KEY),
    getSetting(db, EXPORT_DIR_KEY),
    getSetting(db, LAST_READ_KEY),
  ]);
  return {
    variant: parseVariant(variant),
    exportDirUri,
    lastReadAtMs: lastReadAt === null ? null : parseTimestamp(lastReadAt),
  };
}

export async function saveGadgetbridgeVariant(db: SqlDatabase, variant: GadgetbridgeVariant): Promise<void> {
  await setSetting(db, VARIANT_KEY, variant);
}

export async function saveExportDirUri(db: SqlDatabase, uri: string): Promise<void> {
  await setSetting(db, EXPORT_DIR_KEY, uri);
}

export async function saveLastReadAt(db: SqlDatabase, ms: number): Promise<void> {
  await setSetting(db, LAST_READ_KEY, String(ms));
}

function parseVariant(value: string | null): GadgetbridgeVariant {
  return GADGETBRIDGE_VARIANTS.find((variant) => variant === value) ?? 'stable';
}

function parseTimestamp(value: string): number | null {
  const ms = Number(value);
  return Number.isFinite(ms) ? ms : null;
}
