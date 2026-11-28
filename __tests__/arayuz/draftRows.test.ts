import { isRowEstimated, toEntry, type DraftRow } from '../../src/ui/add/draftRows';
import type { DraftItem } from '../../src/domain/mealTextParser';
import { food, nutrients, portion } from '../yardimci/yemek';

/**
 * Gereksinim: metinden ekle onay listesi. Gramı elle düzeltilen kalemin gram kaynaklı "tahmini" işareti kalkar;
 * yemeğin kendisi tahminiyse kalır. Gram kutusu ortak kuralla okunur ("1.200" → 1200); geçersiz gram ya da
 * eşleşmeyen kalem kaydedilmez.
 */
const yogurt = food({ id: 'y', name: 'Yoğurt', per100g: nutrients(77, 4.4, 4.7, 4.6), portions: [portion('1 kase', 200)] });
const tarif = food({ id: 't', name: 'Kuru fasulye', estimated: true });

function matched(gramsEstimated: boolean, base = yogurt): DraftItem {
  return { status: 'matched', sourceText: 'x', amount: 1, unit: null, food: base, grams: 200, gramsEstimated };
}
function row(draft: DraftItem, gramsText: string, gramsEdited = false): DraftRow {
  return { key: 1, draft, gramsText, gramsEdited, picking: false };
}

describe('toEntry', () => {
  test('eşleşen kalem: gram kutudan, tahmini bayrağı taslaktan', () => {
    const entry = toEntry(row(matched(true), '200'), '2026-11-28', 'lunch');
    expect(entry).toMatchObject({ foodId: 'y', grams: 200, gramsEstimated: true, foodEstimated: false, day: '2026-11-28', meal: 'lunch' });
  });

  test('gram elle düzeltildiyse gram tahmini değil', () => {
    expect(toEntry(row(matched(true), '150', true), '2026-11-28', 'lunch')).toMatchObject({ grams: 150, gramsEstimated: false });
  });

  test('gram kutusunda "1.200" → 1200 g, "1,5" → 1,5 g (S3-04)', () => {
    expect(toEntry(row(matched(false), '1.200', true), '2026-11-28', 'lunch')?.grams).toBe(1200);
    expect(toEntry(row(matched(false), '1,5', true), '2026-11-28', 'lunch')?.grams).toBe(1.5);
  });

  test.each([[''], ['0'], ['-5'], ['abc'], ['1.200,5']])('geçersiz gram %p → kaydedilmez (null)', (text) => {
    expect(toEntry(row(matched(false), text, true), '2026-11-28', 'lunch')).toBeNull();
  });

  test('eşleşmeyen kalem kaydedilmez', () => {
    const notFound: DraftItem = { status: 'not_found', sourceText: 'xyz', amount: 1, unit: null, query: 'xyz' };
    expect(toEntry(row(notFound, '100'), '2026-11-28', 'lunch')).toBeNull();
  });
});

describe('isRowEstimated', () => {
  test.each<[boolean, boolean, boolean, boolean]>([
    // [yemek tahmini, gram tahmini, gram düzeltildi, beklenen]
    [false, false, false, false],
    [false, true, false, true],
    [false, true, true, false],
    [true, false, false, true],
    [true, true, true, true],
  ])('yemek %p, gram %p, düzeltildi %p → %p', (foodEstimated, gramsEstimated, edited, expected) => {
    const base = foodEstimated ? tarif : yogurt;
    expect(isRowEstimated(row(matched(gramsEstimated, base), '200', edited), base)).toBe(expected);
  });

  test('eşleşmeyen satırda yalnız seçilen yemeğin kendi işareti', () => {
    const notFound: DraftItem = { status: 'not_found', sourceText: 'xyz', amount: 1, unit: null, query: 'xyz' };
    expect(isRowEstimated(row(notFound, ''), yogurt)).toBe(false);
    expect(isRowEstimated(row(notFound, ''), tarif)).toBe(true);
  });
});
