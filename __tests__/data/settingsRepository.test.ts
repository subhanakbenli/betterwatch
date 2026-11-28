import {
  getSetting,
  loadProfile,
  loadTargetSetting,
  saveProfile,
  saveTargetSetting,
  setSetting,
} from '../../src/data/settingsRepository';
import { DEFAULT_TARGET_SETTING, type BodyProfile } from '../../src/domain/goals';
import { migratedDb } from '../yardimci/testVeriTabani';

const profile: BodyProfile = { sex: 'male', birthYear: 1990, heightCm: 178.5, activity: 'moderate' };

describe('ayar anahtarları', () => {
  test('yaz/oku/üzerine yaz', async () => {
    const { db } = await migratedDb();
    expect(await getSetting(db, 'x')).toBeNull();
    await setSetting(db, 'x', '1');
    await setSetting(db, 'x', 'iki');
    expect(await getSetting(db, 'x')).toBe('iki');
  });
});

describe('profil', () => {
  test('kayıt yoksa null', async () => {
    const { db } = await migratedDb();
    expect(await loadProfile(db)).toBeNull();
  });

  test('yazılan profil okunur, yenisi eskisinin yerine geçer', async () => {
    const { db } = await migratedDb();
    await saveProfile(db, profile);
    expect(await loadProfile(db)).toEqual(profile);
    const updated: BodyProfile = { ...profile, activity: 'light', heightCm: 179 };
    await saveProfile(db, updated);
    expect(await loadProfile(db)).toEqual(updated);
  });

  test.each([
    ['bozuk JSON', '{"sex": "male", birthYear'],
    ['boş metin', ''],
    ['null', 'null'],
    ['dizi', '[1,2,3]'],
    ['sayı', '42'],
    ['eksik alan', '{"sex":"male","birthYear":1990}'],
    ['yanlış tip', '{"sex":"male","birthYear":"1990","heightCm":178,"activity":"moderate"}'],
    ['bilinmeyen değer', '{"sex":"x","birthYear":1990,"heightCm":178,"activity":"moderate"}'],
  ])('bozuk saklanmış profil çökertmez, null döner: %s', async (_label, stored) => {
    const { db } = await migratedDb();
    await setSetting(db, 'profile', stored);
    await expect(loadProfile(db)).resolves.toBeNull();
  });
});

describe('hedef ayarı', () => {
  test('kayıt yoksa varsayılan', async () => {
    const { db } = await migratedDb();
    expect(await loadTargetSetting(db)).toEqual(DEFAULT_TARGET_SETTING);
  });

  test('elle hedef ve hesaplanan hedef gidiş-dönüş', async () => {
    const { db } = await migratedDb();
    await saveTargetSetting(db, { mode: 'manual', kcal: 1650 });
    expect(await loadTargetSetting(db)).toEqual({ mode: 'manual', kcal: 1650 });
    await saveTargetSetting(db, { mode: 'calculated', goal: 'lose', weeklyKg: 0.75 });
    expect(await loadTargetSetting(db)).toEqual({ mode: 'calculated', goal: 'lose', weeklyKg: 0.75 });
  });

  test.each([
    ['bozuk JSON', '{mode:'],
    ['boş metin', ''],
    ['metin', '"manual"'],
    ['kcal yok', '{"mode":"manual"}'],
    ['negatif haftalık', '{"mode":"calculated","goal":"lose","weeklyKg":-1}'],
  ])('bozuk saklanmış hedef çökertmez, varsayılan döner: %s', async (_label, stored) => {
    const { db } = await migratedDb();
    await setSetting(db, 'target', stored);
    await expect(loadTargetSetting(db)).resolves.toEqual(DEFAULT_TARGET_SETTING);
  });

  test('profil ve hedef birbirini ezmez', async () => {
    const { db } = await migratedDb();
    await saveProfile(db, profile);
    await saveTargetSetting(db, { mode: 'manual', kcal: 2000 });
    expect(await loadProfile(db)).toEqual(profile);
    expect(await loadTargetSetting(db)).toEqual({ mode: 'manual', kcal: 2000 });
  });
});
