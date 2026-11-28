import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Gadgetbridge paket listesinin tek tanımı domain modülünde (3. tur; kadran ve sağlık aynı kaydı kullanır).
import { GADGETBRIDGE_PACKAGES, GADGETBRIDGE_VARIANTS } from '../../src/domain/gadgetbridge';
import { READ_RECORD_TYPES } from '../../src/integrations/healthConnect/healthConnect';

// Yerel modüller Node'da yok; yalnız sabitler sınanıyor.
jest.mock('react-native-health-connect', () => ({}));

/**
 * Gereksinim: okunan her Health Connect türünün Android okuma izni manifest'te olmalı (yoksa izin ekranında
 * çıkmaz); geçmiş veri izni; Gadgetbridge ve Health Connect paketleri <queries>'de (saat-verisi.md §5.1,
 * "app.json parçaları"; kadran.md §2.2, §5). İzin adları Android Health Connect belgesinden elle yazıldı.
 */
const PERMISSION_FOR_TYPE: Record<string, string> = {
  Steps: 'android.permission.health.READ_STEPS',
  Distance: 'android.permission.health.READ_DISTANCE',
  ActiveCaloriesBurned: 'android.permission.health.READ_ACTIVE_CALORIES_BURNED',
  HeartRate: 'android.permission.health.READ_HEART_RATE',
  SleepSession: 'android.permission.health.READ_SLEEP',
  ExerciseSession: 'android.permission.health.READ_EXERCISE',
  OxygenSaturation: 'android.permission.health.READ_OXYGEN_SATURATION',
  HeartRateVariabilityRmssd: 'android.permission.health.READ_HEART_RATE_VARIABILITY',
  SkinTemperature: 'android.permission.health.READ_SKIN_TEMPERATURE',
  Vo2Max: 'android.permission.health.READ_VO2_MAX',
};

interface AppJson {
  expo: {
    android: { permissions: string[] };
    plugins: (string | [string, { android?: { manifestQueries?: { package?: string[] }; minSdkVersion?: number } }])[];
  };
}

const root = join(__dirname, '../..');
const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')) as AppJson;
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };

function buildProperties() {
  const entry = appJson.expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties');
  return Array.isArray(entry) ? entry[1].android : undefined;
}

test('okunan her tür için okuma izni manifest\'te; fazladan sağlık izni yok', () => {
  const expected = READ_RECORD_TYPES.map((type) => PERMISSION_FOR_TYPE[type]);
  expect(expected.every((permission) => permission !== undefined)).toBe(true);
  const health = appJson.expo.android.permissions.filter((permission) => permission.startsWith('android.permission.health.'));
  expect([...health].sort()).toEqual([...expected, 'android.permission.health.READ_HEALTH_DATA_HISTORY'].sort());
});

test('yazma ve arka plan izni istenmiyor (yalnız ön planda okuma)', () => {
  const permissions = appJson.expo.android.permissions;
  expect(permissions.some((permission) => permission.includes('WRITE_'))).toBe(false);
  expect(permissions).not.toContain('android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND');
});

test('Health Connect config plugin\'i var; expo-health-connect kurulu değil (çift sınıf hatası)', () => {
  expect(appJson.expo.plugins).toContain('react-native-health-connect');
  expect(packageJson.dependencies['expo-health-connect']).toBeUndefined();
});

test('minSdkVersion 26 (connect-client 1.1.0)', () => {
  expect(buildProperties()?.minSdkVersion).toBe(26);
});

test('<queries>: üç Gadgetbridge paketi ve Health Connect', () => {
  expect(buildProperties()?.manifestQueries?.package).toEqual(
    expect.arrayContaining([
      'nodomain.freeyourgadget.gadgetbridge',
      'nodomain.freeyourgadget.gadgetbridge.nightly',
      'nodomain.freeyourgadget.gadgetbridge.nightly_nopebble',
      'com.google.android.apps.healthdata',
    ]),
  );
});

test('her Gadgetbridge sürümünün paketi tanımlı, birbirinden farklı ve <queries>\'de', () => {
  const packages = GADGETBRIDGE_VARIANTS.map((variant) => GADGETBRIDGE_PACKAGES[variant]);
  expect(new Set(packages).size).toBe(GADGETBRIDGE_VARIANTS.length);
  expect(Object.keys(GADGETBRIDGE_PACKAGES).sort()).toEqual([...GADGETBRIDGE_VARIANTS].sort());
  const queries = buildProperties()?.manifestQueries?.package ?? [];
  expect(packages.every((name) => queries.includes(name))).toBe(true);
});
