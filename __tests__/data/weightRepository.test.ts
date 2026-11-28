import { latestWeight, listRecentWeights, saveWeight } from '../../src/data/weightRepository';
import { migratedDb } from '../yardimci/testVeriTabani';

describe('kilo', () => {
  test('günde tek kayıt: aynı güne yeni kayıt eskisinin yerine geçer', async () => {
    const { raw, db } = await migratedDb();
    await saveWeight(db, { day: '2026-11-28', kg: 80.2 }, 1000);
    await saveWeight(db, { day: '2026-11-28', kg: 79.6 }, 2000);
    expect(await listRecentWeights(db, 10)).toEqual([{ day: '2026-11-28', kg: 79.6 }]);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM weight_entries').get()).toEqual(expect.objectContaining({ n: 1 }));
  });

  test('liste en yeni gün önce, limitli', async () => {
    const { db } = await migratedDb();
    await saveWeight(db, { day: '2026-11-20', kg: 81 });
    await saveWeight(db, { day: '2026-11-28', kg: 79.5 });
    await saveWeight(db, { day: '2026-11-24', kg: 80 });
    expect(await listRecentWeights(db, 2)).toEqual([
      { day: '2026-11-28', kg: 79.5 },
      { day: '2026-11-24', kg: 80 },
    ]);
  });

  test('en son kilo, en son girilen değil en yeni gündür (geçmişe sonradan giriş)', async () => {
    const { db } = await migratedDb();
    await saveWeight(db, { day: '2026-11-28', kg: 79.5 }, 1000);
    await saveWeight(db, { day: '2026-11-01', kg: 83 }, 2000);
    expect(await latestWeight(db)).toEqual({ day: '2026-11-28', kg: 79.5 });
  });

  test('kayıt yoksa en son kilo null', async () => {
    const { db } = await migratedDb();
    expect(await latestWeight(db)).toBeNull();
  });

  test.each([[0], [-80]])('kilo %p kaydedilemez ve eski kayıt bozulmaz', async (kg) => {
    const { db } = await migratedDb();
    await saveWeight(db, { day: '2026-11-28', kg: 79.5 });
    await expect(saveWeight(db, { day: '2026-11-28', kg })).rejects.toThrow();
    expect(await latestWeight(db)).toEqual({ day: '2026-11-28', kg: 79.5 });
  });
});
