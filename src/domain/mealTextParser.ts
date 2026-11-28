import type { Food } from './food';
import { bestMatch, type IndexedFood } from './foodSearch';
import { parseMealText, type MealPhrase } from './mealText';
import { gramsForAmount, type Unit } from './units';

/** Ayrıştırılmış, kullanıcının onayını bekleyen kalem. Eşleşmeyen kalem atılmaz, "not_found" döner. */
export type DraftItem =
  | { status: 'matched'; sourceText: string; amount: number; unit: Unit | null; food: Food; grams: number; gramsEstimated: boolean }
  | { status: 'not_found'; sourceText: string; amount: number; unit: Unit | null; query: string };

/**
 * Serbest metni kalemlere çeviren her şeyin ortak arayüzü. İlk uygulama kural tabanlı;
 * yapay zekalı uygulama ileride aynı arayüzü uygular (bu yüzden async).
 */
export interface MealTextParser {
  parse(text: string): Promise<DraftItem[]>;
}

export function createRuleBasedParser(index: readonly IndexedFood[]): MealTextParser {
  return {
    parse: async (text) => parseMealText(text).map((phrase) => resolvePhrase(phrase, index)),
  };
}

export function resolvePhrase(phrase: MealPhrase, index: readonly IndexedFood[]): DraftItem {
  const food = phrase.query ? bestMatch(index, phrase.query) : null;
  if (!food) {
    return { status: 'not_found', sourceText: phrase.sourceText, amount: phrase.amount, unit: phrase.unit, query: phrase.query };
  }
  return matchedDraft(phrase.sourceText, phrase.amount, phrase.unit, food);
}

/** Kullanıcı bir kalemin yemeğini değiştirdiğinde de aynı miktar/birimle gram yeniden hesaplanır. */
export function matchedDraft(sourceText: string, amount: number, unit: Unit | null, food: Food): DraftItem {
  const { grams, estimated } = gramsForAmount(food, amount, unit);
  return { status: 'matched', sourceText, amount, unit, food, grams, gramsEstimated: estimated };
}

/** Onay listesinde uyarı eşikleri: tek kalem bunları aşıyorsa miktar büyük olasılıkla yanlış okunmuştur. */
export const SUSPICIOUS_ITEM_GRAMS = 2000;
export const SUSPICIOUS_ITEM_KCAL = 3000;

/** Kaydı engellemez; yalnız kullanıcıya gramı kontrol etmesini söyleyen uyarıyı açar. */
export function isSuspiciousItem(grams: number, kcal: number): boolean {
  return grams > SUSPICIOUS_ITEM_GRAMS || kcal > SUSPICIOUS_ITEM_KCAL;
}
