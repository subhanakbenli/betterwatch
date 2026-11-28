/**
 * Sağlık sekmesinin veri akışı: ayarları oku → Health Connect'ten günü oku → Gadgetbridge DB
 * kopyasını (gerekirse yenileyip) oku. Ekran yalnız bu modülün döndürdüğü anlık görüntüyü görür.
 */
import { loadHealthSettings, saveLastReadAt, type HealthSettings } from '../../data/healthSettingsRepository';
import type { SqlDatabase } from '../../data/sqlDatabase';
import type { LocalDay } from '../../domain/dates';
import { GADGETBRIDGE_PACKAGES } from '../../domain/gadgetbridge';
import type { HealthConnectDay } from '../../domain/health';
import { refreshExportCopy, withExportCopy } from '../../integrations/gadgetbridge/exportFile';
import { isSafTreeUri } from '../../integrations/gadgetbridge/exportUri';
import { isAppInstalled } from '../../integrations/gadgetbridge/installedApps';
import { readGadgetbridgeDay, type GadgetbridgeReadResult } from '../../integrations/gadgetbridge/queries';
import {
  grantedReadTypes,
  healthConnectAvailability,
  readHealthConnectDay,
  type HealthConnectAvailability,
  type HealthReadType,
} from '../../integrations/healthConnect/healthConnect';

export type ExportState =
  | { kind: 'not_selected' }
  | { kind: 'file_not_found' }
  /** Klasör/dosya okunamadı. `message` kullanıcıya, `detail` yerel modülün ham hata metni. */
  | { kind: 'error'; message: string; detail: string | null }
  | { kind: 'ready'; copiedAtMs: number; read: GadgetbridgeReadResult };

/** `unknown`: Health Connect'in durumu sorulamadı (çağrı hata verdi); "yok" demek yanıltıcı olur. */
export type HealthConnectStatus = HealthConnectAvailability | 'unknown';

/** Kullanıcıya gösterilecek metin ve yerel modülün ham hata metni (dosya tarafındaki gibi). */
export interface HealthConnectError {
  message: string;
  detail: string;
}

export interface HealthSnapshot {
  day: LocalDay;
  settings: HealthSettings;
  availability: HealthConnectStatus;
  grantedTypes: ReadonlySet<HealthReadType>;
  gadgetbridgeInstalled: boolean;
  /** İzinli tür yoksa ya da Health Connect okunamadıysa null. */
  healthConnect: HealthConnectDay | null;
  /** Health Connect'e hiç erişilemediyse hata; erişildiyse null. */
  healthConnectError: HealthConnectError | null;
  exportState: ExportState;
}

const HEALTH_CONNECT_ERROR = "Health Connect'ten okunamadı. Aşağı çekip yeniden dene; sürerse Health Connect ayarlarını aç.";
const NOT_SAF_FOLDER_ERROR = 'Bu klasör okunamıyor; Belgeler altında bir klasör seçin (İndirilenler kısayolu çalışmaz).';
const EXPORT_READ_ERROR =
  'Gadgetbridge.db okunamadı. Klasör izni kaldırılmış, klasör silinmiş ya da dosya bozuk/yarım olabilir. ' +
  'Klasörü yeniden seç ya da Gadgetbridge\'de dışa aktarımı yenile.';

/**
 * İki kaynak (Health Connect, Gadgetbridge DB dosyası) birbirinden bağımsız okunur: birinin hatası
 * yalnız kendi durumunu "okunamadı" yapar, diğerinin verisini ve kurulum bölümünü götürmez.
 * `forceCopy`: Gadgetbridge DB kopyası yeni olsa da yeniden kopyalanır (aşağı çekince).
 */
export async function loadHealth(db: SqlDatabase, day: LocalDay, forceCopy: boolean): Promise<HealthSnapshot> {
  const settings = await loadHealthSettings(db);
  const packageName = GADGETBRIDGE_PACKAGES[settings.variant];
  const [gadgetbridgeInstalled, healthConnect, exportState] = await Promise.all([
    isAppInstalled(packageName),
    readHealthConnect(day, packageName),
    readExport(settings.exportDirUri, day, forceCopy).catch(toExportError),
  ]);
  const readSomething = healthConnect.day !== null || exportState.kind === 'ready';
  const lastReadAtMs = readSomething ? Date.now() : settings.lastReadAtMs;
  if (readSomething && lastReadAtMs !== null) await saveLastReadAt(db, lastReadAtMs);
  return {
    day,
    settings: { ...settings, lastReadAtMs },
    availability: healthConnect.availability,
    grantedTypes: healthConnect.grantedTypes,
    gadgetbridgeInstalled,
    healthConnect: healthConnect.day,
    healthConnectError: healthConnect.error,
    exportState,
  };
}

interface HealthConnectRead {
  availability: HealthConnectStatus;
  grantedTypes: ReadonlySet<HealthReadType>;
  day: HealthConnectDay | null;
  error: HealthConnectError | null;
}

async function readHealthConnect(day: LocalDay, packageName: string): Promise<HealthConnectRead> {
  let availability: HealthConnectStatus = 'unknown';
  let grantedTypes: ReadonlySet<HealthReadType> = new Set<HealthReadType>();
  try {
    availability = await healthConnectAvailability();
    if (availability === 'available') grantedTypes = await grantedReadTypes();
    const read = grantedTypes.size > 0 ? await readHealthConnectDay(day, packageName, grantedTypes) : null;
    return { availability, grantedTypes, day: read, error: null };
  } catch (error) {
    return { availability, grantedTypes, day: null, error: { message: HEALTH_CONNECT_ERROR, detail: errorText(error) } };
  }
}

function toExportError(error: unknown): ExportState {
  return { kind: 'error', message: EXPORT_READ_ERROR, detail: errorText(error) };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

let exportQueue: Promise<unknown> = Promise.resolve();

/**
 * Odak, ön plana gelme ve aşağı çekme aynı anda tetiklenebilir. Kopya dosyası biri okurken öbürü
 * üstüne yazmasın diye okumalar sıraya alınır.
 */
function readExport(directoryUri: string | null, day: LocalDay, force: boolean): Promise<ExportState> {
  if (directoryUri === null) return Promise.resolve({ kind: 'not_selected' });
  if (!isSafTreeUri(directoryUri)) return Promise.resolve({ kind: 'error', message: NOT_SAF_FOLDER_ERROR, detail: null });
  const run = exportQueue.then(() => readExportNow(directoryUri, day, force));
  exportQueue = run.catch(() => undefined);
  return run;
}

async function readExportNow(directoryUri: string, day: LocalDay, force: boolean): Promise<ExportState> {
  const copy = await refreshExportCopy(directoryUri, force, Date.now());
  if (copy.status === 'file_not_found') return { kind: 'file_not_found' };
  const read = await withExportCopy((gadgetbridgeDb) => readGadgetbridgeDay(gadgetbridgeDb, day));
  return { kind: 'ready', copiedAtMs: copy.copiedAtMs, read };
}
