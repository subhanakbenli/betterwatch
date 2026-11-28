import { createHash, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import type { SQLiteDatabase } from 'expo-sqlite';
import { fetch as expoFetch } from 'expo/fetch';

import { saveBackupServerUrl } from '../../src/data/backupRepository';
import { fromExpoDatabase, initExpoDatabase } from '../../src/data/expoSqlDatabase';
import { MIGRATIONS } from '../../src/data/migrations';
import { setSetting } from '../../src/data/settingsRepository';
import { BACKUP_ERROR_MESSAGES, BackupError, forceRollbackJournal, type BackupInfo } from '../../src/domain/backup';
import {
  downloadBackup,
  listBackups,
  uploadBackup,
  type BackupClientConfig,
  type HttpRequest,
  type HttpResponse,
} from '../../src/integrations/backup/backupClient';
import {
  clearPairing,
  loadBackupStatus,
  markPaired,
  recordBackupSuccess,
} from '../../src/integrations/backup/backupStatusStore';
import { deleteBackupToken, saveBackupToken } from '../../src/integrations/backup/tokenStore';
import {
  autoBackupIfDue,
  backupNow,
  continueWithPhoneData,
  findUnpairedServerBackup,
  restoreBackup,
} from '../../src/ui/backup/backupRunner';
import { clearSecureStore, fakeSqliteState, FakeSQLiteDatabase, secureStoreSnapshot } from '../yardimci/sahteExpoSqlite';
import { startBackupServer, TEST_BASE_PATH, type RunningBackupServer } from '../yardimci/yedekSunucusu';
import {
  applyMigrations,
  createRealisticDbFile,
  DEVICE_KEYS_FROM_REQUIREMENT,
  dumpAllTables,
  LEGACY_BACKUP_STATUS_KEYS,
  readBytes,
  tempDir,
  type TableDump,
} from '../yardimci/yedekVeri';

/**
 * GERİ YÜKLEME / YEDEKLEME AKIŞI (`backupRunner` + `expoDatabaseBackup`), cihazsız. expo-sqlite'ın yerel
 * parçaları `node:sqlite` ile taklit edilir (bkz. `sahteExpoSqlite.ts`; bu taklit yerel davranışı kanıtlamaz),
 * `expo/fetch` Node fetch'ine bağlanır ve GERÇEK yedek sunucusu alt süreçte koşar. Sınanan: adım sırası, kilit,
 * güvenlik yedeği, telefona özgü ayarlar ve her hata yolunda telefondaki verinin değişmemesi.
 */
// jest.mock fabrikası hoist edilir; import kullanamaz, taklit modülü require ile alır.
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('expo-sqlite', () => require('../yardimci/sahteExpoSqlite').expoSqliteModule);
jest.mock('expo-secure-store', () => require('../yardimci/sahteExpoSqlite').secureStoreModule);
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '0.1.0' } } }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

jest.setTimeout(30_000);

const HOUR = 60 * 60 * 1000;
const SUPPORTED = MIGRATIONS.length;
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const asExpo = (db: FakeSQLiteDatabase) => db as unknown as SQLiteDatabase;

type Next = () => Promise<HttpResponse>;
type Interceptor = (path: string, request: HttpRequest, next: Next) => Promise<HttpResponse>;

let server: RunningBackupServer;
let tmp: ReturnType<typeof tempDir>;
let direct: BackupClientConfig;
let interceptor: Interceptor | null = null;
let requests: { method: string; path: string; headers: Record<string, string> }[] = [];
let deviceCounter = 0;
const openDevices: FakeSQLiteDatabase[] = [];

beforeAll(async () => {
  tmp = tempDir();
  fakeSqliteState.dir = tmp.dir;
  server = await startBackupServer();
  direct = { baseUrl: server.baseUrl, token: server.token, fetch: (url, request) => fetch(url, request) };
});
afterAll(async () => {
  for (const device of openDevices) await device.closeAsync();
  await server?.stop();
  tmp?.remove();
});

beforeEach(async () => {
  interceptor = null;
  requests = [];
  fakeSqliteState.events = [];
  fakeSqliteState.failBackupDatabase = false;
  clearSecureStore();
  await saveBackupToken(server.token);
  (expoFetch as unknown as jest.Mock).mockImplementation(async (url: string, request: HttpRequest) => {
    const path = new URL(url).pathname.replace(TEST_BASE_PATH, '');
    requests.push({ method: request.method, path, headers: request.headers });
    fakeSqliteState.events.push(`${request.method} ${path}`);
    const next: Next = () => fetch(url, request);
    return interceptor ? interceptor(path, request, next) : next();
  });
});

afterEach(() => {
  expect(fakeSqliteState.openRestored.size).toBe(0);
});

// ---------- yardımcılar ----------

interface DeviceOptions {
  /** Verilirse gerçekçi veriyle dolu (yoksa boş yeni kurulum). */
  seed?: number;
  settings?: Record<string, string>;
  /** Varsayılan true: telefon bu sunucuyla eşleşmiş (daha önce yedek almış). */
  paired?: boolean;
  /** Varsayılan: dosyanın ortak sunucusu. */
  target?: RunningBackupServer;
}

/**
 * Yeni bir telefon: uygulamanın açılışıyla kurulmuş veri tabanı (WAL + migration + eski durum satırlarının
 * silinmesi) ve kendi güvenli deposu (token kayıtlı; `paired` ise sunucuyla eşleşmiş). Güvenli depo tek olduğu
 * için her yeni telefon onu sıfırlar: önceki telefonun durumu bu telefona taşınmaz.
 */
async function newDevice(options: DeviceOptions = {}) {
  const target = options.target ?? server;
  const path = join(tmp.dir, `telefon-${++deviceCounter}.db`);
  if (options.seed !== undefined) createRealisticDbFile(path, { seed: options.seed });
  const device = new FakeSQLiteDatabase(path);
  openDevices.push(device);
  await initExpoDatabase(asExpo(device));
  const db = fromExpoDatabase(asExpo(device));
  await saveBackupServerUrl(db, target.baseUrl);
  for (const [key, value] of Object.entries(options.settings ?? {})) await setSetting(db, key, value);
  clearSecureStore();
  await saveBackupToken(target.token);
  if (options.paired ?? true) await markPaired(target.baseUrl);
  return { device, db };
}

async function addLogEntry(device: FakeSQLiteDatabase, name = 'Tek kalem: çay') {
  device.raw
    .prepare(
      `INSERT INTO log_entries (day, meal, food_id, food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g, created_at)
       VALUES ('2026-11-28', 'breakfast', 'tr-9', ?, 100, 1, 0, 0.2, 0, 1)`,
    )
    .run(name);
}

function puts() {
  return requests.filter((r) => r.method === 'PUT');
}

async function serverDump(id: string): Promise<TableDump> {
  const downloaded = await downloadBackup(direct, id);
  const path = join(tmp.dir, `sunucudan-${id}.db`);
  writeFileSync(path, downloaded.bytes);
  const raw = new DatabaseSync(path, { readOnly: true });
  const dump = dumpAllTables(raw);
  raw.close();
  return dump;
}

async function latestInfo(): Promise<BackupInfo> {
  const list = await listBackups(direct);
  return list[0]!;
}

const isDeviceKey = (key: unknown) => (DEVICE_KEYS_FROM_REQUIREMENT as readonly string[]).includes(String(key));

function withoutSettings(dump: TableDump, drop: (key: unknown) => boolean): TableDump {
  return { ...dump, settings: dump.settings!.filter((row) => !drop(row.key)) };
}

/** Kullanıcı verisi + cihaza özgü olmayan ayarlar (yedek durumu satırları hariç). */
const userView = (dump: TableDump) => withoutSettings(dump, (key) => String(key).startsWith('backup_'));

function assertNoToken(device: FakeSQLiteDatabase) {
  expect(JSON.stringify(dumpAllTables(device.raw))).not.toContain(server.token);
  expect(secureStoreSnapshot().get('backup_status') ?? '').not.toContain(server.token);
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => {
      throw new Error('reddedilmesi beklenirdi');
    },
    (error: unknown) => error,
  );
}

function gate() {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}

async function until(condition: () => boolean) {
  for (let i = 0; i < 500 && !condition(); i++) await new Promise((r) => setTimeout(r, 5));
  expect(condition()).toBe(true);
}

/** Veri dolu bir kaynak telefonun yedeği sunucuda; döner: yedek bilgisi + yedeğin içeriği. */
async function sourceBackup(seed: number) {
  const { device } = await newDevice({ seed });
  const result = await backupNow(asExpo(device));
  return { info: result as BackupInfo, dump: await serverDump(result.id) };
}

/** Sunucuya doğrudan (uygulamayı atlayarak) bayt yükler. */
async function uploadRaw(bytes: Uint8Array<ArrayBuffer>, schemaVersion = SUPPORTED): Promise<BackupInfo> {
  return uploadBackup(direct, bytes, { schemaVersion, appVersion: 'test' });
}

// ---------- testler ----------

describe('Şimdi yedekle (backupNow)', () => {
  test('token yoksa not_configured; sunucuya hiç istek gitmez', async () => {
    const { device } = await newDevice({ seed: 1 });
    await deleteBackupToken();
    const error = await rejection(backupNow(asExpo(device)));
    expect((error as BackupError).code).toBe('not_configured');
    expect(requests).toHaveLength(0);
  });

  test('yüklenen kopya telefondaki verinin aynısı; 18-19. baytlar 1; başlıklar; durum kaydı; token hiçbir yerde yok', async () => {
    const { device } = await newDevice({ seed: 2 });
    const before = dumpAllTables(device.raw);
    const result = await backupNow(asExpo(device));

    expect(result.unchanged).toBe(false);
    expect(puts()).toHaveLength(1);
    expect(puts()[0]!.headers['X-Schema-Version']).toBe(String(SUPPORTED));
    expect(puts()[0]!.headers['X-App-Version']).toBe('0.1.0');

    const downloaded = await downloadBackup(direct, result.id);
    expect([downloaded.bytes[18], downloaded.bytes[19]]).toEqual([1, 1]);
    expect(Buffer.from(downloaded.bytes).includes(server.token)).toBe(false);
    expect(await serverDump(result.id)).toEqual(before);

    expect(await loadBackupStatus()).toMatchObject({
      lastBackupId: result.id,
      lastBackupBytes: result.bytes,
      lastError: null,
      pairedServerUrl: server.baseUrl,
    });
    // Durum veri tabanında değil: hiçbir backup_last_* satırı yazılmadı.
    const keys = (device.raw.prepare('SELECT key FROM settings').all() as { key: string }[]).map((row) => row.key);
    for (const key of LEGACY_BACKUP_STATUS_KEYS) expect(keys).not.toContain(key);
    expect(JSON.stringify(dumpAllTables(device.raw))).not.toContain(result.id);
    assertNoToken(device);
  });

  // Y-01 düzeldi: durum veri tabanı dışında; içerik aynıysa sunucu yeni yedek oluşturmaz.
  test('veri değişmeden arka arkaya üç yedek → ikinci ve üçüncü unchanged, sunucuda yedek sayısı artmaz', async () => {
    const { device } = await newDevice({ seed: 3 });
    const first = await backupNow(asExpo(device));
    const countAfterFirst = (await listBackups(direct)).length;
    const second = await backupNow(asExpo(device));
    const third = await backupNow(asExpo(device));
    expect([second.unchanged, third.unchanged]).toEqual([true, true]);
    expect([second.id, third.id]).toEqual([first.id, first.id]);
    expect((await listBackups(direct)).length).toBe(countAfterFirst);
  });

  test('veri değişince yeni yedek; geri alınınca bile içerik farklıysa yeni yedek (sunucu yalnız son yedekle kıyaslar)', async () => {
    const { device } = await newDevice({ seed: 34 });
    const first = await backupNow(asExpo(device));
    await addLogEntry(device);
    const second = await backupNow(asExpo(device));
    expect(second.unchanged).toBe(false);
    expect(second.id).not.toBe(first.id);
  });

  test('ağ hatası: unreachable fırlatılır, hata ve deneme zamanı kaydedilir, son başarı değişmez, kilit bırakılır', async () => {
    const { device } = await newDevice({ seed: 4 });
    await recordBackupSuccess({ id: 'onceki', bytes: 1 }, Date.now() - 30 * HOUR, server.baseUrl);
    const before = await loadBackupStatus();
    interceptor = async () => {
      throw new TypeError('fetch failed');
    };
    const error = await rejection(backupNow(asExpo(device)));
    expect((error as BackupError).code).toBe('unreachable');
    const after = await loadBackupStatus();
    expect(after.lastError).toBe(BACKUP_ERROR_MESSAGES.unreachable);
    expect(after.lastAttemptAtMs).not.toBe(before.lastAttemptAtMs);
    expect(after.lastSuccessAtMs).toBe(before.lastSuccessAtMs);

    interceptor = null;
    await expect(backupNow(asExpo(device))).resolves.toMatchObject({ unchanged: false });
  });
});

describe('otomatik yedek: eşleşmiş telefon (autoBackupIfDue)', () => {
  test('boş yeni kurulum (yapılandırılmış) otomatik yedek YAPMAZ', async () => {
    const { device } = await newDevice();
    await autoBackupIfDue(asExpo(device));
    expect(puts()).toHaveLength(0);
  });

  test('token yoksa hiçbir istek gönderilmez', async () => {
    const { device } = await newDevice({ seed: 5 });
    await deleteBackupToken();
    await autoBackupIfDue(asExpo(device));
    expect(requests).toHaveLength(0);
  });

  test('veri var + hiç yedek yok → yedekler; hemen tekrar etmez; 20 saat sonra yeniden', async () => {
    const { device, db } = await newDevice();
    await db.run("INSERT INTO weight_entries (day, kg, created_at) VALUES ('2026-11-28', 80.5, 1)");
    await autoBackupIfDue(asExpo(device));
    expect(puts()).toHaveLength(1);
    const { lastSuccessAtMs } = await loadBackupStatus();
    expect(lastSuccessAtMs).not.toBeNull();

    await autoBackupIfDue(asExpo(device), Date.now());
    await autoBackupIfDue(asExpo(device), lastSuccessAtMs! + 20 * HOUR - 60_000);
    expect(puts()).toHaveLength(1);

    await autoBackupIfDue(asExpo(device), lastSuccessAtMs! + 20 * HOUR + 60_000);
    expect(puts()).toHaveLength(2);
  });

  test('başarısızlık sessiz (fırlatmaz), Ayarlar\'a yazılır; 1 saat dolmadan yeniden denenmez, sonra denenir', async () => {
    const { device } = await newDevice({ seed: 6 });
    interceptor = async (path, request, next) =>
      request.method === 'PUT' ? new Response('{"error":"internal","message":"x"}', { status: 500 }) : next();
    await expect(autoBackupIfDue(asExpo(device))).resolves.toBeUndefined();
    const failed = await loadBackupStatus();
    expect(failed.lastError).toBe(BACKUP_ERROR_MESSAGES.server_error);
    expect(puts()).toHaveLength(1);

    interceptor = null;
    await autoBackupIfDue(asExpo(device), failed.lastAttemptAtMs! + 59 * 60_000);
    expect(puts()).toHaveLength(1);
    await autoBackupIfDue(asExpo(device), failed.lastAttemptAtMs! + 61 * 60_000);
    expect(puts()).toHaveLength(2);
    expect((await loadBackupStatus()).lastError).toBeNull();
  });

  test('saat geri alınmışsa (son yedek "gelecekte") yedekler ve döngüye girmez', async () => {
    const { device } = await newDevice({ seed: 7 });
    await recordBackupSuccess({ id: 'gelecek', bytes: 1 }, Date.now() + 3 * 24 * HOUR, server.baseUrl);
    await autoBackupIfDue(asExpo(device));
    expect(puts()).toHaveLength(1);
    await autoBackupIfDue(asExpo(device));
    expect(puts()).toHaveLength(1);
  });

  test('aynı anda iki tetikleme (açılış + öne gelme) → tek yükleme', async () => {
    const { device } = await newDevice({ seed: 8 });
    await Promise.all([autoBackupIfDue(asExpo(device)), autoBackupIfDue(asExpo(device))]);
    expect(puts()).toHaveLength(1);
  });
});

describe('kilit: aynı anda tek iş', () => {
  test('yedek sürerken geri yükleme ve ikinci yedek busy; otomatik yedek sessizce atlar; bitince kilit açılır', async () => {
    const { info } = await sourceBackup(9);
    const { device } = await newDevice({ seed: 10 });
    requests = [];
    const g = gate();
    interceptor = async (path, request, next) => {
      if (request.method === 'PUT') await g.wait;
      return next();
    };
    const running = backupNow(asExpo(device));
    try {
      await until(() => puts().length === 1);
      expect(((await rejection(restoreBackup(asExpo(device), info, async () => true))) as BackupError).code).toBe('busy');
      expect(((await rejection(backupNow(asExpo(device)))) as BackupError).code).toBe('busy');
      await autoBackupIfDue(asExpo(device), Date.now() + 100 * HOUR);
      expect(puts()).toHaveLength(1);
      expect(requests.filter((r) => r.path.startsWith('/v1/backups/'))).toHaveLength(0);
    } finally {
      g.open();
    }
    await expect(running).resolves.toMatchObject({ unchanged: false });
    interceptor = null;
    await expect(backupNow(asExpo(device))).resolves.toBeDefined();
  });

  test('geri yükleme sürerken otomatik yedek hiçbir şey yapmaz; geri yükleme tamamlanır', async () => {
    const { info, dump } = await sourceBackup(11);
    const { device } = await newDevice();
    const g = gate();
    interceptor = async (path, request, next) => {
      if (path.startsWith('/v1/backups/')) await g.wait;
      return next();
    };
    requests = [];
    const restoring = restoreBackup(asExpo(device), info, async () => true);
    try {
      await until(() => requests.some((r) => r.path.startsWith('/v1/backups/')));
      await autoBackupIfDue(asExpo(device), Date.now() + 100 * HOUR);
      expect(puts()).toHaveLength(0);
    } finally {
      g.open();
    }
    await expect(restoring).resolves.toBe('restored');
    expect(withoutSettings(dumpAllTables(device.raw), isDeviceKey)).toEqual(withoutSettings(dump, isDeviceKey));
  });

  test('onay penceresi hata fırlatırsa kilit yine bırakılır', async () => {
    const { info } = await sourceBackup(12);
    const { device } = await newDevice({ seed: 13 });
    interceptor = async (path, request, next) =>
      request.method === 'PUT' ? new Response('', { status: 503 }) : next();
    await rejection(
      restoreBackup(asExpo(device), info, async () => {
        throw new Error('pencere kapandı');
      }),
    );
    interceptor = null;
    await expect(backupNow(asExpo(device))).resolves.toBeDefined();
  });
});

describe('geri yükleme: boş yeni kurulum (uygulama silinip yeniden kurulmuş)', () => {
  test('her tablonun her satırı yedekle aynı; telefona özgü ayarlar telefonun; güvenlik yedeği yok', async () => {
    const { info, dump } = await sourceBackup(14);
    const { device } = await newDevice({
      paired: false,
      settings: { gadgetbridge_export_dir_uri: 'content://yeni-telefon/tree' },
    });
    const confirm = jest.fn(async () => true);
    requests = [];

    await expect(restoreBackup(asExpo(device), info, confirm)).resolves.toBe('restored');

    expect(confirm).not.toHaveBeenCalled();
    expect(puts()).toHaveLength(0);
    const after = dumpAllTables(device.raw);
    expect(withoutSettings(after, isDeviceKey)).toEqual(withoutSettings(dump, isDeviceKey));
    const settings = Object.fromEntries(after.settings!.map((row) => [row.key, row.value]));
    expect(settings.backup_server_url).toBe(server.baseUrl);
    expect(settings.gadgetbridge_export_dir_uri).toBe('content://yeni-telefon/tree');
    for (const key of ['health_last_read_at', ...LEGACY_BACKUP_STATUS_KEYS]) {
      expect([key, settings[key]]).toEqual([key, undefined]);
    }
    // Geri yükleme telefonu bu sunucuyla eşleştirir (sonraki otomatik yedek soru beklemez).
    expect((await loadBackupStatus()).pairedServerUrl).toBe(server.baseUrl);
    // Ön koşul: yedekte bu anahtar eski telefonun değeriyle vardı (atıldığı gerçekten sınandı).
    expect(dump.settings!.some((row) => row.key === 'health_last_read_at')).toBe(true);
    expect(settings.profile).toBe(dump.settings!.find((row) => row.key === 'profile')!.value);
    expect(after.log_entries).toHaveLength(40);

    expect(device.raw.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' });
    expect(device.raw.prepare('PRAGMA quick_check').get()).toEqual({ quick_check: 'ok' });
    expect((device.raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(SUPPORTED);
    assertNoToken(device);
  });

  test('eski şema sürümlü yedek geri yüklenir ve migration ile yükseltilir; veri korunur', async () => {
    const path = join(tmp.dir, 'eski-surum.db');
    createRealisticDbFile(path, { migrations: 1, seed: 15 });
    const old = new DatabaseSync(path, { readOnly: true });
    const before = dumpAllTables(old);
    old.close();
    const bytes = readBytes(path);
    forceRollbackJournal(bytes);
    const info = await uploadRaw(bytes, 1);

    const { device } = await newDevice();
    await expect(restoreBackup(asExpo(device), info, async () => true)).resolves.toBe('restored');
    const after = dumpAllTables(device.raw);
    expect((device.raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(SUPPORTED);
    expect(after.log_entries).toEqual(before.log_entries);
    expect(after.weight_entries).toEqual(before.weight_entries);
    expect(after.custom_foods!.map((row) => row.name)).toEqual(before.custom_foods!.map((row) => row.name));
    expect(after.custom_foods!.every((row) => row.kind === 'manual')).toBe(true);
  });
});

describe('geri yükleme: telefonda veri varken', () => {
  test('önce telefondaki veri yedeklenir (değiştirmeden ÖNCE); "son yedek" güvenlik yedeğini gösterir', async () => {
    const { info, dump } = await sourceBackup(16);
    const { device } = await newDevice({ seed: 17, paired: false });
    const phoneBefore = dumpAllTables(device.raw);
    fakeSqliteState.events = [];
    requests = [];

    await expect(restoreBackup(asExpo(device), info, async () => true)).resolves.toBe('restored');

    const events = fakeSqliteState.events;
    const download = events.indexOf(`GET /v1/backups/${info.id}`);
    const safety = events.indexOf('PUT /v1/backups');
    expect(download).toBeGreaterThanOrEqual(0);
    expect(safety).toBeGreaterThan(download);
    expect(events.indexOf('deserialize')).toBeGreaterThan(safety);
    expect(events.indexOf('backupDatabase')).toBeGreaterThan(safety);

    const safetyInfo = await latestInfo();
    expect(userView(await serverDump(safetyInfo.id))).toEqual(userView(phoneBefore));
    expect(await loadBackupStatus()).toMatchObject({ lastBackupId: safetyInfo.id, pairedServerUrl: server.baseUrl });
    expect(withoutSettings(dumpAllTables(device.raw), isDeviceKey)).toEqual(withoutSettings(dump, isDeviceKey));
  });

  test('güvenlik yedeği alınamaz + kullanıcı vazgeçer → cancelled, veri değişmez, değiştirme adımına hiç gelinmez', async () => {
    const { info } = await sourceBackup(18);
    const { device } = await newDevice({ seed: 19 });
    const before = userView(dumpAllTables(device.raw));
    interceptor = async (path, request, next) =>
      request.method === 'PUT' ? new Response('{"error":"internal"}', { status: 500 }) : next();
    const confirm = jest.fn(async () => false);
    fakeSqliteState.events = [];

    await expect(restoreBackup(asExpo(device), info, confirm)).resolves.toBe('cancelled');
    expect(confirm).toHaveBeenCalledTimes(1);
    const [[shownError]] = confirm.mock.calls as unknown as [[BackupError]];
    expect(shownError.code).toBe('server_error');
    expect(fakeSqliteState.events).not.toContain('deserialize');
    expect(userView(dumpAllTables(device.raw))).toEqual(before);
  });

  test('güvenlik yedeği alınamaz + kullanıcı "yine de" der → geri yüklenir', async () => {
    const { info, dump } = await sourceBackup(20);
    const { device } = await newDevice({ seed: 21 });
    interceptor = async (path, request, next) => (request.method === 'PUT' ? new Response('', { status: 503 }) : next());
    await expect(restoreBackup(asExpo(device), info, async () => true)).resolves.toBe('restored');
    expect(withoutSettings(dumpAllTables(device.raw), isDeviceKey)).toEqual(withoutSettings(dump, isDeviceKey));
  });
});

describe('doğrulama ve hata yolları telefondaki veriyi DEĞİŞTİRMEZ', () => {
  async function expectUnchanged(
    makeInfo: () => Promise<BackupInfo>,
    expectedCode: string | null,
    setup: () => void = () => {},
  ) {
    const info = await makeInfo();
    const { device } = await newDevice({ seed: 22 });
    const before = userView(dumpAllTables(device.raw));
    setup();
    const error = await rejection(restoreBackup(asExpo(device), info, async () => true));
    if (expectedCode !== null) expect((error as BackupError).code).toBe(expectedCode);
    expect(String(error)).not.toContain(server.token);
    expect(userView(dumpAllTables(device.raw))).toEqual(before);
    expect(fakeSqliteState.events).not.toContain('backupDatabase');
    interceptor = null;
    fakeSqliteState.failBackupDatabase = false;
    await expect(backupNow(asExpo(device))).resolves.toBeDefined(); // kilit bırakıldı
    return { error, device };
  }

  const flipByte = (bytes: ArrayBuffer) => {
    const copy = new Uint8Array(bytes.slice(0));
    copy[3000] = copy[3000]! ^ 0xff;
    return copy;
  };

  test('listede şema sürümü yeni → newer_schema, hiçbir şey indirilmez', async () => {
    const { info } = await sourceBackup(23);
    requests = [];
    await expectUnchanged(async () => ({ ...info, schemaVersion: SUPPORTED + 1 }), 'newer_schema');
    expect(requests.filter((r) => r.path.startsWith('/v1/backups/'))).toHaveLength(0);
  });

  test('liste sürüm söylemiyor/yanlış söylüyor ama dosyanın user_version\'ı yeni → newer_schema, güvenlik yedeği bile alınmaz', async () => {
    const path = join(tmp.dir, 'yeni-surum.db');
    const raw = new DatabaseSync(path);
    applyMigrations(raw);
    raw.exec(`PRAGMA user_version = ${SUPPORTED + 1}`);
    raw.close();
    const info = await uploadRaw(readBytes(path), SUPPORTED);
    requests = [];
    await expectUnchanged(async () => ({ ...info, schemaVersion: null }), 'newer_schema');
    expect(puts()).toHaveLength(1); // yalnız sondaki kilit denetimi yedeği
  });

  test('indirilen bayt değişmiş → checksum_mismatch', async () => {
    const { info } = await sourceBackup(24);
    await expectUnchanged(async () => info, 'checksum_mismatch', () => {
      interceptor = async (path, request, next) => {
        const res = (await next()) as Response;
        if (!path.startsWith('/v1/backups/')) return res;
        return new Response(flipByte(await res.arrayBuffer()), { status: 200, headers: res.headers });
      };
    });
  });

  test('indirme yarıda kesilmiş → checksum_mismatch', async () => {
    const { info } = await sourceBackup(25);
    await expectUnchanged(async () => info, 'checksum_mismatch', () => {
      interceptor = async (path, request, next) => {
        const res = (await next()) as Response;
        if (!path.startsWith('/v1/backups/')) return res;
        const body = await res.arrayBuffer();
        const headers = new Headers(res.headers);
        headers.delete('content-length');
        return new Response(body.slice(0, body.byteLength / 2), { status: 200, headers });
      };
    });
  });

  test('X-Backup-Sha256 başlığı yok → hata', async () => {
    const { info } = await sourceBackup(26);
    await expectUnchanged(async () => info, 'bad_response', () => {
      interceptor = async (path, request, next) => {
        const res = (await next()) as Response;
        if (!path.startsWith('/v1/backups/')) return res;
        const headers = new Headers(res.headers);
        headers.delete('x-backup-sha256');
        return new Response(await res.arrayBuffer(), { status: 200, headers });
      };
    });
  });

  test('sqlite olmayan gövde (özeti tutarlı, ör. vekil sunucunun HTML sayfası) → invalid_backup', async () => {
    const { info } = await sourceBackup(27);
    await expectUnchanged(async () => info, 'invalid_backup', () => {
      interceptor = async (path, request, next) => {
        if (!path.startsWith('/v1/backups/')) return next();
        const html = new TextEncoder().encode('<html><body>bakımda</body></html>'.repeat(20));
        return new Response(html, { status: 200, headers: { 'X-Backup-Sha256': sha(html), 'X-Backup-Id': info.id } });
      };
    });
  });

  test('yedek sunucuda yok (bu arada silinmiş) → not_found', async () => {
    const { info } = await sourceBackup(28);
    await expectUnchanged(async () => ({ ...info, id: '20200101T000000Z-00000000' }), 'not_found');
  });

  test('indirirken ağ koptu → unreachable', async () => {
    const { info } = await sourceBackup(29);
    await expectUnchanged(async () => info, 'unreachable', () => {
      interceptor = async (path, request, next) => {
        if (path.startsWith('/v1/backups/')) throw new TypeError('fetch failed');
        return next();
      };
    });
  });

  test('sunucudaki dosya bozuk (başlık geçerli, sayfalar çöp; özet tutarlı) → reddedilir', async () => {
    const path = join(tmp.dir, 'bozuk-kaynak.db');
    createRealisticDbFile(path, { seed: 30 });
    const bytes = readBytes(path);
    forceRollbackJournal(bytes);
    bytes.set(randomBytes(bytes.length - 4096), 4096);
    const { error } = await expectUnchanged(async () => uploadRaw(bytes), null);
    expect((error as Error).message).toMatch(/malformed|bozuk|corrupt/i);
  });

  test('sunucudaki dosya yarım (başlık geçerli, özet tutarlı) → reddedilir', async () => {
    const path = join(tmp.dir, 'yarim-kaynak.db');
    createRealisticDbFile(path, { seed: 31 });
    const bytes = readBytes(path);
    forceRollbackJournal(bytes);
    const half = new Uint8Array(new ArrayBuffer(Math.floor(bytes.length / 2 / 4096) * 4096));
    half.set(bytes.subarray(0, half.length));
    const { error } = await expectUnchanged(async () => uploadRaw(half), null);
    // node:sqlite hatası başka bir "realm"in Error'u: instanceof yerine mesaj.
    expect((error as Error).message).toMatch(/malformed|bozuk|corrupt/i);
  });

  test('son kopyalama adımı (sqlite3_backup) başarısız → reddedilir, bellek içi kopya kapatılır', async () => {
    const { info } = await sourceBackup(32);
    const { device } = await newDevice({ seed: 33 });
    const before = userView(dumpAllTables(device.raw));
    fakeSqliteState.failBackupDatabase = true;
    await rejection(restoreBackup(asExpo(device), info, async () => true));
    fakeSqliteState.failBackupDatabase = false;
    expect(userView(dumpAllTables(device.raw))).toEqual(before);
    await expect(backupNow(asExpo(device))).resolves.toBeDefined();
  });
});

describe('eski sürümün durum satırları (backup_last_*)', () => {
  test('açılışta silinir; eski biçimli yedek geri yüklenince satırlar bir sonraki açılışta silinir, durum bunlardan okunmaz', async () => {
    // createRealisticDbFile eski sürüm gibi backup_last_* satırları yazar; newDevice açılışı (initExpoDatabase) siler.
    const { device } = await newDevice({ seed: 35, paired: false });
    const keysOf = () => (device.raw.prepare('SELECT key FROM settings').all() as { key: string }[]).map((r) => r.key);
    for (const key of LEGACY_BACKUP_STATUS_KEYS) expect(keysOf()).not.toContain(key);

    // Eski sürümün yüklediği yedek (satırlar içinde) doğrudan sunucuya.
    const path = join(tmp.dir, 'eski-bicim.db');
    createRealisticDbFile(path, { seed: 36 });
    const bytes = readBytes(path);
    forceRollbackJournal(bytes);
    const info = await uploadRaw(bytes);

    const { device: phone } = await newDevice({ paired: false });
    await restoreBackup(asExpo(phone), info, async () => true);
    const status = await loadBackupStatus();
    expect(status.lastBackupId).not.toBe('20231114T221320Z-deadbeef');
    expect(status.lastSuccessAtMs).not.toBe(1_700_000_000_000);

    await initExpoDatabase(asExpo(phone)); // sonraki açılış
    const keys = (phone.raw.prepare('SELECT key FROM settings').all() as { key: string }[]).map((r) => r.key);
    for (const key of LEGACY_BACKUP_STATUS_KEYS) expect(keys).not.toContain(key);
    expect(keys).toContain('profile');
  });
});

describe('otomatik yedek: eşleşmemiş telefon (Y-04 kararı)', () => {
  test('sunucuda yedek varken YÜKLEMEZ, "bekliyor" yazar; 1 saat dolmadan yeniden bakmaz; günler geçse de yüklemez', async () => {
    const { info } = await sourceBackup(37);
    const { device } = await newDevice({ seed: 38, paired: false });
    requests = [];
    const start = Date.now();

    await autoBackupIfDue(asExpo(device), start);
    expect(puts()).toHaveLength(0);
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['GET /v1/backups']);
    const waiting = await loadBackupStatus();
    expect(waiting.lastError).toBe(BACKUP_ERROR_MESSAGES.needs_choice);
    expect(waiting.pairedServerUrl).toBeNull();

    await autoBackupIfDue(asExpo(device), waiting.lastAttemptAtMs! + 59 * 60_000);
    expect(requests).toHaveLength(1);

    for (let day = 1; day <= 7; day++) await autoBackupIfDue(asExpo(device), start + day * 24 * HOUR);
    expect(puts()).toHaveLength(0);
    expect(requests.length).toBe(8);
    expect((await listBackups(direct)).some((b) => b.id === info.id)).toBe(true);
  });

  test('sunucu boşsa sormadan yükler ve eşleşir', async () => {
    const empty = await startBackupServer();
    try {
      const { device } = await newDevice({ seed: 39, paired: false, target: empty });
      await autoBackupIfDue(asExpo(device));
      expect(puts()).toHaveLength(1);
      expect(await loadBackupStatus()).toMatchObject({ pairedServerUrl: empty.baseUrl, lastError: null });
    } finally {
      await empty.stop();
    }
  });

  test('liste alınamazsa (ağ) yüklemez, hata yazar', async () => {
    const { device } = await newDevice({ seed: 40, paired: false });
    interceptor = async () => {
      throw new TypeError('fetch failed');
    };
    await autoBackupIfDue(asExpo(device));
    expect(puts()).toHaveLength(0);
    expect((await loadBackupStatus()).lastError).toBe(BACKUP_ERROR_MESSAGES.unreachable);
  });

  test('telefon boşsa ağa hiç çıkmaz', async () => {
    const { device } = await newDevice({ paired: false });
    await autoBackupIfDue(asExpo(device));
    expect(requests).toHaveLength(0);
  });
});

describe('sahiplenme senaryoları (her biri kendi boş sunucusunda)', () => {
  let own: RunningBackupServer;
  beforeEach(async () => {
    own = await startBackupServer();
  });
  afterEach(async () => {
    await own.stop();
  });

  const ownList = () => listBackups({ baseUrl: own.baseUrl, token: own.token, fetch: (u, r) => fetch(u, r) });
  async function ownDump(id: string): Promise<TableDump> {
    const downloaded = await downloadBackup({ baseUrl: own.baseUrl, token: own.token, fetch: (u, r) => fetch(u, r) }, id);
    const path = join(tmp.dir, `kendi-${id}.db`);
    writeFileSync(path, downloaded.bytes);
    const raw = new DatabaseSync(path, { readOnly: true });
    const dump = dumpAllTables(raw);
    raw.close();
    return dump;
  }

  /** Eski telefon tam yedeğini aldı; sonra uygulama silinip yeniden kuruldu, tek kalem eklendi, token girildi. */
  async function reinstalledPhone() {
    const { device: oldPhone } = await newDevice({ seed: 41, target: own });
    const full = await backupNow(asExpo(oldPhone));
    const fullDump = await ownDump(full.id);
    const { device } = await newDevice({ paired: false, target: own });
    await addLogEntry(device);
    requests = [];
    return { device, full, fullDump };
  }

  test('(a) otomatik yedek yüklemez, tam yedek durur; soru tam yedeği gösterir', async () => {
    const { device, full } = await reinstalledPhone();
    for (let day = 0; day <= 5; day++) await autoBackupIfDue(asExpo(device), Date.now() + day * 24 * HOUR);
    expect(puts()).toHaveLength(0);
    expect((await ownList()).map((b) => b.id)).toEqual([full.id]);
    expect((await findUnpairedServerBackup(asExpo(device)))?.id).toBe(full.id);
  });

  test('(a) "Geri yükle": eski veri gelir; tek kalemli veri önce güvenlik yedeği olarak sunucuda; eşleşir; tam yedek kalır', async () => {
    const { device, full, fullDump } = await reinstalledPhone();
    const latest = await findUnpairedServerBackup(asExpo(device));
    await expect(restoreBackup(asExpo(device), latest!, async () => true)).resolves.toBe('restored');

    expect(withoutSettings(dumpAllTables(device.raw), isDeviceKey)).toEqual(withoutSettings(fullDump, isDeviceKey));
    const list = await ownList();
    expect(list).toHaveLength(2);
    expect(list[1]!.id).toBe(full.id);
    const safety = await ownDump(list[0]!.id);
    expect(safety.log_entries!.map((row) => row.food_name)).toEqual(['Tek kalem: çay']);
    expect((await loadBackupStatus()).pairedServerUrl).toBe(own.baseUrl);
    expect(await findUnpairedServerBackup(asExpo(device))).toBeNull();

    await autoBackupIfDue(asExpo(device), Date.now() + 21 * HOUR);
    expect(puts()).toHaveLength(2); // güvenlik yedeği + sonraki otomatik yedek
    expect((await ownList()).some((b) => b.id === full.id)).toBe(true);
  });

  test('(a) "Bu telefonla devam": hemen yükler ve eşleşir; sonra otomatik yedek sormadan çalışır', async () => {
    const { device, full } = await reinstalledPhone();
    const result = await continueWithPhoneData(asExpo(device));
    expect(result).not.toBeNull();
    expect(result!.unchanged).toBe(false);
    expect((await ownList()).map((b) => b.id)).toEqual([result!.id, full.id]);
    expect(await loadBackupStatus()).toMatchObject({ pairedServerUrl: own.baseUrl, lastBackupId: result!.id, lastError: null });
    expect(await findUnpairedServerBackup(asExpo(device))).toBeNull();
    await addLogEntry(device, 'ikinci kalem');
    await autoBackupIfDue(asExpo(device), Date.now() + 21 * HOUR);
    expect(puts()).toHaveLength(2);
  });

  test('(a) "Bu telefonla devam" telefon boşken: yükleme yok, eşleşir', async () => {
    const { device: oldPhone } = await newDevice({ seed: 42, target: own });
    await backupNow(asExpo(oldPhone));
    const { device } = await newDevice({ paired: false, target: own });
    requests = [];
    await expect(continueWithPhoneData(asExpo(device))).resolves.toBeNull();
    expect(puts()).toHaveLength(0);
    expect((await loadBackupStatus()).pairedServerUrl).toBe(own.baseUrl);
  });

  test('(b) eşleşmiş telefonda adres yedekleri olan başka sunucuya değişince yeniden sorar; eskisine dönünce sormaz', async () => {
    const other = await startBackupServer();
    try {
      const { device: stranger } = await newDevice({ seed: 43, target: other });
      const strangerBackup = await backupNow(asExpo(stranger));

      const { device, db } = await newDevice({ seed: 44, target: own, paired: false });
      await expect(continueWithPhoneData(asExpo(device))).resolves.not.toBeNull();
      await saveBackupServerUrl(db, other.baseUrl);
      await saveBackupToken(other.token);
      requests = [];

      await autoBackupIfDue(asExpo(device), Date.now() + 21 * HOUR);
      expect(puts()).toHaveLength(0);
      expect((await loadBackupStatus()).lastError).toBe(BACKUP_ERROR_MESSAGES.needs_choice);
      expect((await findUnpairedServerBackup(asExpo(device)))?.id).toBe(strangerBackup.id);

      await saveBackupServerUrl(db, own.baseUrl);
      await saveBackupToken(own.token);
      expect(await findUnpairedServerBackup(asExpo(device))).toBeNull();
    } finally {
      await other.stop();
    }
  });

  test('(c) token silinip yeniden girilince (eşleşme kalkar) yeniden sorar; token yokken hiçbir istek yok', async () => {
    const { device } = await newDevice({ seed: 45, target: own });
    const own1 = await backupNow(asExpo(device));
    // BackupSection.removeToken / saveToken'ın yaptığı: token sil + clearPairing; token kaydet + clearPairing.
    await deleteBackupToken();
    await clearPairing();
    requests = [];
    await autoBackupIfDue(asExpo(device), Date.now() + 21 * HOUR);
    expect(requests).toHaveLength(0);

    await saveBackupToken(own.token);
    await clearPairing();
    expect((await findUnpairedServerBackup(asExpo(device)))?.id).toBe(own1.id);
    await addLogEntry(device);
    await autoBackupIfDue(asExpo(device), Date.now() + 21 * HOUR);
    expect(puts()).toHaveLength(0);
  });

  test('(d) sunucu boşken sormaz: soru yok, otomatik yedek yükler', async () => {
    const { device } = await newDevice({ seed: 46, target: own, paired: false });
    expect(await findUnpairedServerBackup(asExpo(device))).toBeNull();
    await autoBackupIfDue(asExpo(device));
    expect(puts()).toHaveLength(1);
    expect((await loadBackupStatus()).pairedServerUrl).toBe(own.baseUrl);
  });

  // Y-06 (belgeleme, karar gerektirir): "Geri yükle" seçilip güvenlik yedeği alındıktan sonra son adım başarısız
  // olursa telefon, güvenlik yedeği "başarılı yedek" sayıldığı için eşleşmiş kalır; otomatik yedek artık sormaz.
  test('Y-06 belgeleme: geri yükleme güvenlik yedeğinden sonra başarısız olursa telefon eşleşmiş kalır, otomatik yedek sormadan yükler', async () => {
    const { device, full } = await reinstalledPhone();
    fakeSqliteState.failBackupDatabase = true;
    await rejection(restoreBackup(asExpo(device), full, async () => true));
    fakeSqliteState.failBackupDatabase = false;
    expect(dumpAllTables(device.raw).log_entries).toHaveLength(1); // telefon değişmedi
    expect((await loadBackupStatus()).pairedServerUrl).toBe(own.baseUrl);
    await addLogEntry(device, 'ertesi gün');
    await autoBackupIfDue(asExpo(device), Date.now() + 21 * HOUR);
    expect(puts()).toHaveLength(2); // güvenlik yedeği + sorusuz otomatik yedek
  });

  test('eşleşmiş telefonda findUnpairedServerBackup ağa çıkmaz', async () => {
    const { device } = await newDevice({ seed: 47, target: own });
    await backupNow(asExpo(device));
    requests = [];
    expect(await findUnpairedServerBackup(asExpo(device))).toBeNull();
    expect(requests).toHaveLength(0);
  });
});
