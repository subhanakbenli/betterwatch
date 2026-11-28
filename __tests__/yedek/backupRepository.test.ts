import {
  deleteLegacyBackupStatus,
  hasUserData,
  loadBackupSettings,
  readDeviceSettings,
  saveBackupServerUrl,
  writeDeviceSettings,
} from '../../src/data/backupRepository';
import { getSetting, setSetting } from '../../src/data/settingsRepository';
import { DEFAULT_BACKUP_SERVER_URL } from '../../src/domain/backup';
import { migratedDb, type TestDb } from '../yardimci/testVeriTabani';
import { DEVICE_KEYS_FROM_REQUIREMENT, LEGACY_BACKUP_STATUS_KEYS } from '../yardimci/yedekVeri';

/**
 * Gereksinim: otomatik yedek ve güvenlik yedeği yalnız "kullanıcı verisi" (günlük kalemi / kilo / kendi
 * yemeği-tarifi) varken; yalnız ayar veri sayılmaz. 2. tur: veri tabanında yedeklemeyle ilgili yalnız sunucu adresi
 * kalır; yedekleme durumu güvenli depoda (`backupStatus.test.ts`). Telefona özgü ayarlar: adres, Gadgetbridge
 * klasörü, son sağlık okuma. Eski `backup_last_*` satırları açılışta silinir.
 */
let t: TestDb;
beforeEach(async () => {
  t = await migratedDb();
});
afterEach(() => t.raw.close());

function addLog() {
  t.raw
    .prepare(
      `INSERT INTO log_entries (day, meal, food_id, food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g, created_at)
       VALUES ('2026-11-28', 'lunch', 'tr-1', 'Mercimek', 250, 56, 3.4, 8, 1.3, 1)`,
    )
    .run();
}
function addWeight() {
  t.raw.prepare("INSERT INTO weight_entries (day, kg, created_at) VALUES ('2026-11-28', 81.3, 1)").run();
}
function addCustomFood(kind: 'manual' | 'recipe') {
  t.raw
    .prepare(
      `INSERT INTO custom_foods (name, kcal_100g, protein_100g, carbs_100g, fat_100g, created_at, kind)
       VALUES ('Kendi yemeğim', 100, 1, 2, 3, 1, ?)`,
    )
    .run(kind);
}
const allSettings = () =>
  Object.fromEntries(
    (t.raw.prepare('SELECT key, value FROM settings ORDER BY key').all() as { key: string; value: string }[]).map((r) => [
      r.key,
      r.value,
    ]),
  );

describe('hasUserData', () => {
  test('boş yeni kurulum → veri yok', async () => {
    expect(await hasUserData(t.db)).toBe(false);
  });
  test('yalnız kilo → var', async () => {
    addWeight();
    expect(await hasUserData(t.db)).toBe(true);
  });
  test('yalnız günlük kalemi → var', async () => {
    addLog();
    expect(await hasUserData(t.db)).toBe(true);
  });
  test('yalnız kendi yemeği → var', async () => {
    addCustomFood('manual');
    expect(await hasUserData(t.db)).toBe(true);
  });
  test('yalnız tarif → var', async () => {
    addCustomFood('recipe');
    expect(await hasUserData(t.db)).toBe(true);
  });
  test('yalnız ayarlar (profil, hedef, yedek adresi, eski durum satırları) → veri sayılmaz', async () => {
    await setSetting(t.db, 'profile', '{"sex":"female"}');
    await setSetting(t.db, 'target', '{"kind":"maintain"}');
    await saveBackupServerUrl(t.db, 'https://ornek.com/api');
    for (const key of LEGACY_BACKUP_STATUS_KEYS) await setSetting(t.db, key, '1');
    expect(await hasUserData(t.db)).toBe(false);
  });
  test('veri silinince yeniden "veri yok"', async () => {
    addLog();
    t.raw.exec('DELETE FROM log_entries');
    expect(await hasUserData(t.db)).toBe(false);
  });
});

describe('veri tabanındaki yedekleme ayarı: yalnız adres', () => {
  test('hiç ayar yokken varsayılan adres; başka alan yok', async () => {
    expect(await loadBackupSettings(t.db)).toEqual({ serverUrl: DEFAULT_BACKUP_SERVER_URL });
  });
  test('adres kaydedilir', async () => {
    await saveBackupServerUrl(t.db, 'https://ornek.com/betterwatch-api');
    expect(await loadBackupSettings(t.db)).toEqual({ serverUrl: 'https://ornek.com/betterwatch-api' });
  });
  test('eski durum satırları veri tabanında dursa bile okunmaz', async () => {
    for (const key of LEGACY_BACKUP_STATUS_KEYS) await setSetting(t.db, key, '1700000000000');
    expect(await loadBackupSettings(t.db)).toEqual({ serverUrl: DEFAULT_BACKUP_SERVER_URL });
  });
});

describe('deleteLegacyBackupStatus (açılışta)', () => {
  test('beş eski durum satırını siler; adres, profil ve diğer ayarlara dokunmaz', async () => {
    for (const key of LEGACY_BACKUP_STATUS_KEYS) await setSetting(t.db, key, 'eski');
    await saveBackupServerUrl(t.db, 'https://ornek.com/api');
    await setSetting(t.db, 'profile', '{"sex":"male"}');
    await setSetting(t.db, 'gadgetbridge_export_dir_uri', 'content://x');
    await setSetting(t.db, 'backup_last_success_at_yeni', 'benzer ad, dokunulmamalı');

    await deleteLegacyBackupStatus(t.db);

    expect(allSettings()).toEqual({
      backup_server_url: 'https://ornek.com/api',
      profile: '{"sex":"male"}',
      gadgetbridge_export_dir_uri: 'content://x',
      backup_last_success_at_yeni: 'benzer ad, dokunulmamalı',
    });
  });
  test('satır yokken ve art arda çağrılınca sorunsuz (her açılışta koşar)', async () => {
    await deleteLegacyBackupStatus(t.db);
    await deleteLegacyBackupStatus(t.db);
    expect(allSettings()).toEqual({});
  });
  test('kullanıcı verisine dokunmaz', async () => {
    addLog();
    addWeight();
    await deleteLegacyBackupStatus(t.db);
    expect(await hasUserData(t.db)).toBe(true);
  });
});

describe('telefona özgü ayarlar (geri yüklemede korunanlar)', () => {
  test('anlık kopya tam olarak: sunucu adresi, Gadgetbridge klasörü, son sağlık okuma', async () => {
    const snapshot = await readDeviceSettings(t.db);
    expect([...snapshot.keys()].sort()).toEqual([...DEVICE_KEYS_FROM_REQUIREMENT].sort());
  });

  test('profil, hedef, Gadgetbridge sürümü, saat yazılımı ve eski durum satırları anlık kopyada YOK', async () => {
    const snapshot = await readDeviceSettings(t.db);
    for (const key of ['profile', 'target', 'gadgetbridge_variant', 'watchFirmwareVersion', ...LEGACY_BACKUP_STATUS_KEYS]) {
      expect([key, snapshot.has(key)]).toEqual([key, false]);
    }
  });

  test('telefondaki değerler yedektekilerin üstüne yazılır; telefonda olmayan anahtar silinir; diğerleri dokunulmaz', async () => {
    await saveBackupServerUrl(t.db, 'https://yeni-telefon.example/api');
    await setSetting(t.db, 'gadgetbridge_export_dir_uri', 'content://yeni-telefon/tree');
    const phone = await readDeviceSettings(t.db);

    const restored = await migratedDb();
    for (const key of DEVICE_KEYS_FROM_REQUIREMENT) await setSetting(restored.db, key, `eski:${key}`);
    await setSetting(restored.db, 'profile', '{"sex":"male"}');
    await setSetting(restored.db, 'gadgetbridge_variant', 'nightly');

    await writeDeviceSettings(restored.db, phone);

    expect(await getSetting(restored.db, 'backup_server_url')).toBe('https://yeni-telefon.example/api');
    expect(await getSetting(restored.db, 'gadgetbridge_export_dir_uri')).toBe('content://yeni-telefon/tree');
    expect(await getSetting(restored.db, 'health_last_read_at')).toBeNull();
    expect(await getSetting(restored.db, 'profile')).toBe('{"sex":"male"}');
    expect(await getSetting(restored.db, 'gadgetbridge_variant')).toBe('nightly');
    restored.raw.close();
  });
});
