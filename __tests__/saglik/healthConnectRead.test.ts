import { aggregateRecord, readRecords } from 'react-native-health-connect';

import { readHealthConnectDay, READ_RECORD_TYPES, type HealthReadType } from '../../src/integrations/healthConnect/healthConnect';

/**
 * Gereksinim (3. tur ürün kararı): Health Connect'te tek bir türün okuma hatası yalnız o kartı "okunamadı" yapar;
 * diğer türler okunur, hata bütün okumayı düşürmez. İzin verilmeyen tür okunmaz ("veri yok", hata değil).
 * Yerel modül sahte; yalnız entegrasyon katmanının hata yalıtımı sınanır.
 */
jest.mock('react-native-health-connect', () => ({
  SdkAvailabilityStatus: { SDK_AVAILABLE: 3, SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2 },
  initialize: jest.fn(async () => true),
  aggregateRecord: jest.fn(),
  readRecords: jest.fn(async () => ({ records: [] })),
  getGrantedPermissions: jest.fn(),
  getSdkStatus: jest.fn(),
  openHealthConnectSettings: jest.fn(),
  requestPermission: jest.fn(),
}));

const aggregateMock = jest.mocked(aggregateRecord);
const readMock = jest.mocked(readRecords);
const ORIGIN = 'nodomain.freeyourgadget.gadgetbridge';
const ALL = new Set<HealthReadType>(READ_RECORD_TYPES);

type AggregateRequest = Parameters<typeof aggregateRecord>[0];

function aggregateAnswer(request: AggregateRequest): Promise<never> {
  const origins = [ORIGIN];
  switch (request.recordType) {
    case 'Steps':
      return Promise.resolve({ dataOrigins: origins, COUNT_TOTAL: 8432 } as never);
    case 'Distance':
      return Promise.reject(new Error('API call quota exceeded'));
    case 'ActiveCaloriesBurned':
      return Promise.resolve({ dataOrigins: origins, ACTIVE_CALORIES_TOTAL: { inKilocalories: 321 } } as never);
    default:
      return Promise.reject(new Error(`beklenmeyen tür ${String(request.recordType)}`));
  }
}

beforeEach(() => {
  aggregateMock.mockReset();
  readMock.mockReset();
  readMock.mockResolvedValue({ records: [] } as never);
  aggregateMock.mockImplementation(aggregateAnswer);
});

test('mesafe okuması hata verirse yalnız mesafe "okunamadı"; adım ve aktif kalori gelir', async () => {
  const day = await readHealthConnectDay('2026-11-28', ORIGIN, ALL);
  expect(day.steps).toBe(8432);
  expect(day.activeKcal).toBe(321);
  expect(day.distanceMeters).toBeNull();
  expect(day.unreadable).toEqual(['distanceMeters']);
});

test('kayıt okuyan türlerden biri (nabız) hata verirse yalnız o "okunamadı"', async () => {
  readMock.mockImplementation(((type: string) =>
    type === 'HeartRate' ? Promise.reject(new Error('SecurityException')) : Promise.resolve({ records: [] })) as never);
  const day = await readHealthConnectDay('2026-11-28', ORIGIN, ALL);
  expect(day.unreadable).toEqual(expect.arrayContaining(['heartRate', 'distanceMeters']));
  expect(day.unreadable).toHaveLength(2);
  expect(day.steps).toBe(8432);
  expect(day.sleep).toBeNull();
  expect(day.workouts).toEqual([]);
});

test('izin verilmeyen tür okunmaz, hata sayılmaz ("veri yok")', async () => {
  const day = await readHealthConnectDay('2026-11-28', ORIGIN, new Set<HealthReadType>(['Steps']));
  expect(day.steps).toBe(8432);
  expect(day.distanceMeters).toBeNull();
  expect(day.unreadable).toEqual([]);
  expect(aggregateMock).toHaveBeenCalledTimes(1);
  expect(readMock).not.toHaveBeenCalled();
});

test('her okuma tek kaynağa süzülür (dataOriginFilter = seçili Gadgetbridge paketi)', async () => {
  await readHealthConnectDay('2026-11-28', ORIGIN, ALL);
  for (const [request] of aggregateMock.mock.calls) expect(request.dataOriginFilter).toEqual([ORIGIN]);
  for (const call of readMock.mock.calls) expect((call[1] as { dataOriginFilter?: string[] }).dataOriginFilter).toEqual([ORIGIN]);
});

test('Health Connect başlatılamazsa (initialize false) her tür "okunamadı" olur, fonksiyon fırlatmaz', async () => {
  // Başlatma sonucu modül içinde önbelleğe alındığı için temiz bir modül kopyasıyla denenir.
  jest.resetModules();
  const native = jest.requireMock<{ initialize: jest.Mock }>('react-native-health-connect');
  native.initialize.mockResolvedValue(false);
  const fresh = jest.requireActual<typeof import('../../src/integrations/healthConnect/healthConnect')>(
    '../../src/integrations/healthConnect/healthConnect',
  );
  const day = await fresh.readHealthConnectDay('2026-11-28', ORIGIN, ALL);
  expect([...(day.unreadable ?? [])].sort()).toEqual(
    ['activeKcal', 'distanceMeters', 'heartRate', 'hrvMs', 'skinTemperatureC', 'sleep', 'spo2', 'steps', 'vo2Max', 'workouts'].sort(),
  );
});
