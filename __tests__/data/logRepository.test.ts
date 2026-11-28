import {
  addLogEntries,
  addLogEntry,
  deleteLogEntry,
  getLogEntry,
  listLogEntriesForDay,
  listRecentDayTotals,
  listRecentFoodIds,
  updateLogEntryGrams,
} from '../../src/data/logRepository';
import { newEntryFromFood, totalNutrients, type NewLogEntry } from '../../src/domain/logEntry';
import type { MealType } from '../../src/domain/meal';
import { migratedDb } from '../yardimci/testVeriTabani';
import { food, nutrients } from '../yardimci/yemek';

const make = (overrides: Partial<NewLogEntry> = {}): NewLogEntry => ({
  day: '2026-11-28',
  meal: 'lunch',
  foodId: 'usda-1',
  foodName: 'Ekmek',
  per100g: nutrients(263, 9.5, 47.8, 2.8, 2.2),
  grams: 50,
  foodEstimated: false,
  gramsEstimated: false,
  ...overrides,
});

describe('günlük kalemi yaz/oku', () => {
  test('tüm alanlar gidiş-dönüşte korunur', async () => {
    const { db } = await migratedDb();
    const entry = make({ meal: 'breakfast', grams: 33.3, foodEstimated: true, gramsEstimated: true });
    const id = await addLogEntry(db, entry, 1_764_300_000_000);
    expect(await getLogEntry(db, id)).toEqual({ ...entry, id, createdAt: 1_764_300_000_000 });
  });

  test('lif bilinmiyorsa okununca da bilinmiyor; lif 0 ise 0', async () => {
    const { db } = await migratedDb();
    const unknown = await addLogEntry(db, make({ per100g: nutrients(100, 1, 1, 1) }));
    const zero = await addLogEntry(db, make({ per100g: nutrients(100, 1, 1, 1, 0) }));
    expect((await getLogEntry(db, unknown))?.per100g.fiber).toBeUndefined();
    expect((await getLogEntry(db, zero))?.per100g.fiber).toBe(0);
  });

  test('olmayan kalem → null', async () => {
    const { db } = await migratedDb();
    expect(await getLogEntry(db, 999)).toBeNull();
  });

  test('kalem yemeğin o anki değerlerini saklar: katalog sonra değişse de geçmiş değişmez', async () => {
    const { db } = await migratedDb();
    const pilav = food({ id: 'tarif-pilav', name: 'Pilav', per100g: nutrients(169, 3, 30, 4, 0.5), estimated: true });
    const id = await addLogEntry(db, newEntryFromFood(pilav, { day: '2026-11-01', meal: 'dinner', grams: 200, gramsEstimated: false }));
    // Katalog güncellendi: aynı kimlik, yeni değer ve ad.
    const updated = food({ id: 'tarif-pilav', name: 'Pilav (yeni tarif)', per100g: nutrients(140, 3, 28, 2, 0.5), estimated: false });
    await addLogEntry(db, newEntryFromFood(updated, { day: '2026-11-02', meal: 'dinner', grams: 200, gramsEstimated: false }));
    const old = await getLogEntry(db, id);
    expect(old?.per100g).toEqual(nutrients(169, 3, 30, 4, 0.5));
    expect(old?.foodName).toBe('Pilav');
    expect(old?.foodEstimated).toBe(true);
    const [oldDay] = await listRecentDayTotals(db, 10).then((rows) => rows.filter((r) => r.day === '2026-11-01'));
    expect(oldDay?.kcal).toBeCloseTo(338, 10);
  });

  test.each([[0], [-50], [Number.NaN]])('gram %p kaydedilemez', async (grams) => {
    const { db } = await migratedDb();
    await expect(addLogEntry(db, make({ grams }))).rejects.toThrow();
    expect(await listLogEntriesForDay(db, '2026-11-28')).toEqual([]);
  });
});

describe('gün listesi', () => {
  test('yalnız o günün kalemleri, eklenme sırasıyla', async () => {
    const { db } = await migratedDb();
    const a = await addLogEntry(db, make({ foodId: 'a' }), 3000);
    await addLogEntry(db, make({ foodId: 'other-day', day: '2026-11-29' }), 1000);
    const b = await addLogEntry(db, make({ foodId: 'b' }), 1000);
    const c = await addLogEntry(db, make({ foodId: 'c' }), 1000);
    const list = await listLogEntriesForDay(db, '2026-11-28');
    expect(list.map((e) => e.id)).toEqual([b, c, a]);
    expect(await listLogEntriesForDay(db, '2026-11-30')).toEqual([]);
  });
});

describe('gram düzeltme ve silme', () => {
  test('gram düzeltilince gram-tahmini bayrağı kalkar, yemek-tahmini bayrağı kalır', async () => {
    const { db } = await migratedDb();
    const id = await addLogEntry(db, make({ grams: 250, foodEstimated: true, gramsEstimated: true }));
    await updateLogEntryGrams(db, id, 180);
    const entry = await getLogEntry(db, id);
    expect(entry?.grams).toBe(180);
    expect(entry?.gramsEstimated).toBe(false);
    expect(entry?.foodEstimated).toBe(true);
  });

  test.each([[0], [-1]])('gram %p ile düzeltme reddedilir, eski değer kalır', async (grams) => {
    const { db } = await migratedDb();
    const id = await addLogEntry(db, make({ grams: 250, gramsEstimated: true }));
    await expect(updateLogEntryGrams(db, id, grams)).rejects.toThrow();
    const entry = await getLogEntry(db, id);
    expect(entry?.grams).toBe(250);
    expect(entry?.gramsEstimated).toBe(true);
  });

  test('silinen kalem gelmez, diğerleri kalır', async () => {
    const { db } = await migratedDb();
    const a = await addLogEntry(db, make());
    const b = await addLogEntry(db, make());
    await deleteLogEntry(db, a);
    expect(await getLogEntry(db, a)).toBeNull();
    expect((await listLogEntriesForDay(db, '2026-11-28')).map((e) => e.id)).toEqual([b]);
  });
});

describe('SQL gün toplamları = domain toplamları', () => {
  const days: { day: string; meal: MealType; kcal: number; grams: number }[] = [
    { day: '2026-11-26', meal: 'breakfast', kcal: 263, grams: 50 },
    { day: '2026-11-26', meal: 'lunch', kcal: 123, grams: 250 },
    { day: '2026-11-27', meal: 'lunch', kcal: 100, grams: 33.3 },
    { day: '2026-11-27', meal: 'lunch', kcal: 100, grams: 33.3 },
    { day: '2026-11-27', meal: 'dinner', kcal: 100, grams: 33.3 },
    { day: '2026-11-28', meal: 'snack', kcal: 884, grams: 13.7 },
    { day: '2026-11-28', meal: 'snack', kcal: 52, grams: 182 },
    { day: '2026-11-28', meal: 'dinner', kcal: 251, grams: 40 },
  ];

  test('her gün için SQL toplamı domain toplamına eşit, en yeni gün önce', async () => {
    const { db } = await migratedDb();
    for (const d of days) await addLogEntry(db, make({ day: d.day, meal: d.meal, grams: d.grams, per100g: nutrients(d.kcal, 1, 1, 1) }));
    const totals = await listRecentDayTotals(db, 10);
    expect(totals.map((t) => t.day)).toEqual(['2026-11-28', '2026-11-27', '2026-11-26']);
    for (const total of totals) {
      const domain = totalNutrients(await listLogEntriesForDay(db, total.day)).kcal;
      expect(total.kcal).toBeCloseTo(domain, 9);
    }
    // Elle: 26 → 131,5 + 307,5 = 439; 27 → 3 × 33,3 = 99,9; 28 → 121,108 + 94,64 + 100,4 = 316,148
    expect(totals[0]?.kcal).toBeCloseTo(316.148, 9);
    expect(totals[1]?.kcal).toBeCloseTo(99.9, 9);
    expect(totals[2]?.kcal).toBeCloseTo(439, 9);
  });

  test('gün sınırı: limit en yeni N günü verir, kaydı olmayan gün listede yok', async () => {
    const { db } = await migratedDb();
    for (const day of ['2026-11-20', '2026-11-25', '2026-11-28', '2026-11-27']) await addLogEntry(db, make({ day }));
    expect((await listRecentDayTotals(db, 2)).map((t) => t.day)).toEqual(['2026-11-28', '2026-11-27']);
    expect((await listRecentDayTotals(db, 10)).map((t) => t.day)).toEqual(['2026-11-28', '2026-11-27', '2026-11-25', '2026-11-20']);
  });

  test('boş veri tabanı → boş liste', async () => {
    const { db } = await migratedDb();
    expect(await listRecentDayTotals(db, 7)).toEqual([]);
  });

  test('yıl değişimi: 2027-01-01, 2026-12-31\'den yeni sayılır', async () => {
    const { db } = await migratedDb();
    await addLogEntry(db, make({ day: '2027-01-01' }));
    await addLogEntry(db, make({ day: '2026-12-31' }));
    expect((await listRecentDayTotals(db, 1)).map((t) => t.day)).toEqual(['2027-01-01']);
  });
});

describe('son yenen yemekler', () => {
  test('farklı yemekler, en son eklenen önce, limitli', async () => {
    const { db } = await migratedDb();
    await addLogEntry(db, make({ foodId: 'a' }), 1000);
    await addLogEntry(db, make({ foodId: 'b' }), 2000);
    await addLogEntry(db, make({ foodId: 'c' }), 3000);
    await addLogEntry(db, make({ foodId: 'a' }), 4000);
    expect(await listRecentFoodIds(db, 10)).toEqual(['a', 'c', 'b']);
    expect(await listRecentFoodIds(db, 2)).toEqual(['a', 'c']);
  });

  test('aynı anda eklenenlerde (toplu ekleme) sonra eklenen önce', async () => {
    const { db } = await migratedDb();
    await addLogEntries(db, [make({ foodId: 'x' }), make({ foodId: 'y' }), make({ foodId: 'z' })], 5000);
    expect(await listRecentFoodIds(db, 10)).toEqual(['z', 'y', 'x']);
    await addLogEntries(db, [make({ foodId: 'x' })], 5000);
    expect(await listRecentFoodIds(db, 10)).toEqual(['x', 'z', 'y']);
  });

  test('boş → boş liste', async () => {
    const { db } = await migratedDb();
    expect(await listRecentFoodIds(db, 5)).toEqual([]);
  });
});
