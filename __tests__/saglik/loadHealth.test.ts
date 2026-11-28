import { saveExportDirUri } from '../../src/data/healthSettingsRepository';
import type { HealthConnectDay } from '../../src/domain/health';
import { refreshExportCopy, withExportCopy } from '../../src/integrations/gadgetbridge/exportFile';
import { isSafTreeUri } from '../../src/integrations/gadgetbridge/exportUri';
import type { GadgetbridgeReadResult } from '../../src/integrations/gadgetbridge/queries';
import { grantedReadTypes, healthConnectAvailability, readHealthConnectDay } from '../../src/integrations/healthConnect/healthConnect';
import { loadHealth } from '../../src/ui/health/loadHealth';
import { migratedDb } from '../yardimci/testVeriTabani';

/**
 * Sağlık sekmesinin veri akışı (yerel modüller sahte). Gereksinim: iki kaynak (Health Connect, Gadgetbridge
 * DB dosyası) birbirinden bağımsız; birinin hatası diğerinin verisini ve kurulum bölümünü (klasörü değiştir
 * düğmesi) götürmemeli. HealthView, `loadHealth` reddedilirse "Okunuyor…"da kalır ve kurulum bölümünü hiç
 * göstermez (snapshot null) — bu yüzden reddedilen her `loadHealth` ekranı kilitler.
 */
jest.mock('../../src/integrations/gadgetbridge/exportFile', () => ({
  refreshExportCopy: jest.fn(),
  withExportCopy: jest.fn(),
}));
jest.mock('../../src/integrations/gadgetbridge/installedApps', () => ({
  isAppInstalled: jest.fn(async () => true),
}));
jest.mock('../../src/integrations/healthConnect/healthConnect', () => ({
  healthConnectAvailability: jest.fn(async () => 'available'),
  grantedReadTypes: jest.fn(async () => new Set(['Steps'])),
  readHealthConnectDay: jest.fn(),
}));

const HC_DAY: HealthConnectDay = {
  steps: 8432,
  distanceMeters: 6100,
  activeKcal: 320,
  heartRate: null,
  sleep: null,
  spo2: null,
  hrvMs: null,
  skinTemperatureC: null,
  vo2Max: null,
  workouts: [],
};

const refreshMock = jest.mocked(refreshExportCopy);
const withCopyMock = jest.mocked(withExportCopy);
const readHcMock = jest.mocked(readHealthConnectDay);

beforeEach(() => {
  refreshMock.mockReset();
  withCopyMock.mockReset();
  readHcMock.mockReset();
  readHcMock.mockResolvedValue(HC_DAY);
});

test('klasör seçilmediyse dosya okunmaz, Health Connect verisi gelir', async () => {
  const { db } = await migratedDb();
  const snapshot = await loadHealth(db, '2026-11-28', false);
  expect(snapshot.healthConnect).toEqual(HC_DAY);
  expect(snapshot.exportState).toEqual({ kind: 'not_selected' });
  expect(refreshMock).not.toHaveBeenCalled();
});

test('klasörde dosya yoksa durum "bulunamadı", Health Connect verisi korunur', async () => {
  const { db } = await migratedDb();
  await saveExportDirUri(db, 'content://com.android.externalstorage.documents/tree/primary%3ADocuments');
  refreshMock.mockResolvedValue({ status: 'file_not_found' });
  const snapshot = await loadHealth(db, '2026-11-28', false);
  expect(snapshot.exportState).toEqual({ kind: 'file_not_found' });
  expect(snapshot.healthConnect).toEqual(HC_DAY);
});

// S2-01 (düzeldi, 3. tur): dosya tarafındaki hata (İndirilenler kısayolu, izin geri alınmış klasör, bozuk/yarım
// kopya → "file is not a database") eskiden bütün okumayı reddediyordu. Karar: iki kaynak bağımsız.
test('İndirilenler kısayolu seçildiyse yalnız dosya durumu hata olur; Health Connect verisi ve ekran gelir [S2-01]', async () => {
  const { db } = await migratedDb();
  await saveExportDirUri(db, 'content://com.android.providers.downloads.documents/tree/downloads');
  refreshMock.mockRejectedValue(new Error('not a Storage Access Framework URI'));
  const snapshot = await loadHealth(db, '2026-11-28', false);
  expect(snapshot.healthConnect).toEqual(HC_DAY);
  expect(snapshot.healthConnectError).toBeNull();
  // Klasör yerel modüle hiç verilmeden kullanıcıya ne yapacağı söylenir.
  expect(refreshMock).not.toHaveBeenCalled();
  expect(snapshot.exportState.kind).toBe('error');
  if (snapshot.exportState.kind === 'error') expect(snapshot.exportState.message).toMatch(/İndirilenler/);
});

test('SAF klasörü kopyalanamazsa (izin geri alınmış) yalnız dosya durumu hata olur; ham hata metni ayrıntıda durur [S2-01]', async () => {
  const { db } = await migratedDb();
  await saveExportDirUri(db, 'content://com.android.externalstorage.documents/tree/primary%3ADocuments');
  refreshMock.mockRejectedValue(new Error('Permission Denial: reading com.android.externalstorage'));
  const snapshot = await loadHealth(db, '2026-11-28', false);
  expect(snapshot.healthConnect).toEqual(HC_DAY);
  expect(snapshot.exportState).toEqual({
    kind: 'error',
    message: expect.stringMatching(/okunamadı/),
    detail: 'Permission Denial: reading com.android.externalstorage',
  });
});

test('kopya sqlite olarak açılamazsa Health Connect verisi yine gelir [S2-01]', async () => {
  const { db } = await migratedDb();
  await saveExportDirUri(db, 'content://com.android.externalstorage.documents/tree/primary%3ADocuments');
  refreshMock.mockResolvedValue({ status: 'ready', copiedAtMs: 1 });
  withCopyMock.mockRejectedValue(new Error('file is not a database'));
  const snapshot = await loadHealth(db, '2026-11-28', false);
  expect(snapshot.healthConnect).toEqual(HC_DAY);
  expect(snapshot.exportState).toMatchObject({ kind: 'error', detail: 'file is not a database' });
});

test('Health Connect okuması hata verirse (ör. istek kotası) dosya verisi ve ekran yine gelir [S2-01]', async () => {
  const { db } = await migratedDb();
  readHcMock.mockRejectedValue(new Error('API call quota exceeded'));
  const snapshot = await loadHealth(db, '2026-11-28', false);
  expect(snapshot.exportState).toEqual({ kind: 'not_selected' });
  expect(snapshot.healthConnect).toBeNull();
  // Hata yutulmaz: kullanıcıya gösterilecek metin dolu (Kurulum bölümünde ve kartlarda "okunamadı").
  expect(snapshot.healthConnectError).not.toBeNull();
});

test('Health Connect hatası ve dosya verisi birlikte: dosya "hazır", Health Connect "okunamadı"', async () => {
  const { db } = await migratedDb();
  await saveExportDirUri(db, 'content://com.android.externalstorage.documents/tree/primary%3ADocuments');
  readHcMock.mockRejectedValue(new Error('quota'));
  refreshMock.mockResolvedValue({ status: 'ready', copiedAtMs: 5 });
  const read: GadgetbridgeReadResult = { schemaVersion: 160, watchFound: true, day: { stress: null, restingHeartRate: 55, sleepScore: null } };
  withCopyMock.mockResolvedValue(read);
  const snapshot = await loadHealth(db, '2026-11-28', false);
  expect(snapshot.exportState).toEqual({ kind: 'ready', copiedAtMs: 5, read });
  expect(snapshot.healthConnectError).not.toBeNull();
  expect(snapshot.settings.lastReadAtMs).not.toBeNull();
});

test('iki kaynak da okunamazsa son okuma zamanı ilerlemez (eski veri yeni gibi görünmez)', async () => {
  const { db } = await migratedDb();
  await saveExportDirUri(db, 'content://com.android.externalstorage.documents/tree/primary%3ADocuments');
  readHcMock.mockRejectedValue(new Error('quota'));
  refreshMock.mockRejectedValue(new Error('io'));
  const snapshot = await loadHealth(db, '2026-11-28', false);
  expect(snapshot.settings.lastReadAtMs).toBeNull();
  expect(snapshot.healthConnectError).not.toBeNull();
  expect(snapshot.exportState.kind).toBe('error');
});

// S3-06 (düzeldi, kapanış turu): Health Connect hatasında ham metin `detail`'de durur (dosya tarafı gibi); durum
// sorulamadıysa "yok" (unavailable) değil "unknown" denir.
describe('Health Connect hata ayrıntısı ve durum [S3-06]', () => {
  test('okuma hatası: kullanıcı metni + ham ayrıntı; durum "available" korunur', async () => {
    const { db } = await migratedDb();
    readHcMock.mockRejectedValue(new Error('API call quota exceeded'));
    const snapshot = await loadHealth(db, '2026-11-28', false);
    expect(snapshot.healthConnectError).toEqual({ message: expect.stringMatching(/Health Connect/), detail: 'API call quota exceeded' });
    expect(snapshot.availability).toBe('available');
  });

  test('durum çağrısı (getSdkStatus) hata verirse availability "unknown", "yok" değil', async () => {
    const { db } = await migratedDb();
    jest.mocked(healthConnectAvailability).mockRejectedValueOnce(new Error('Binder died'));
    const snapshot = await loadHealth(db, '2026-11-28', false);
    expect(snapshot.availability).toBe('unknown');
    expect(snapshot.healthConnectError?.detail).toBe('Binder died');
    expect(snapshot.healthConnect).toBeNull();
  });

  test('izin listesi okunamazsa (initialize false) durum "available", izin kümesi boş, ayrıntı dolu', async () => {
    const { db } = await migratedDb();
    jest.mocked(grantedReadTypes).mockRejectedValueOnce(new Error('Health Connect başlatılamadı.'));
    const snapshot = await loadHealth(db, '2026-11-28', false);
    expect(snapshot.availability).toBe('available');
    expect(snapshot.grantedTypes.size).toBe(0);
    expect(snapshot.healthConnectError?.detail).toBe('Health Connect başlatılamadı.');
  });

  test('Error olmayan red değeri de metne çevrilir', async () => {
    const { db } = await migratedDb();
    readHcMock.mockRejectedValue('düz metin');
    expect((await loadHealth(db, '2026-11-28', false)).healthConnectError?.detail).toBe('düz metin');
  });

  test('hata yokken healthConnectError null', async () => {
    const { db } = await migratedDb();
    expect((await loadHealth(db, '2026-11-28', false)).healthConnectError).toBeNull();
  });
});

describe('isSafTreeUri (expo-file-system legacy isSAFUri: content:// + com.android.externalstorage…)', () => {
  test.each([
    ['content://com.android.externalstorage.documents/tree/primary%3ADocuments', true],
    ['content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FGadgetbridge', true],
    ['content://com.android.providers.downloads.documents/tree/downloads', false],
    ['content://com.android.providers.downloads.documents/tree/msd%3A123', false],
    ['content://com.google.android.apps.docs.storage/tree/abc', false],
    ['file:///storage/emulated/0/Documents', false],
    ['', false],
    ['com.android.externalstorage.documents/tree/x', false],
  ])('%p → %p', (uri, expected) => {
    expect(isSafTreeUri(uri)).toBe(expected);
  });
});
