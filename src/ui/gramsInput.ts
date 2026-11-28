import { toInputText } from '../domain/numberFormat';
import { parseGrams } from '../domain/quantity';

/**
 * Gram kutusundaki geçerli (0'dan büyük) değer, değilse null. Uygulamadaki bütün gram kutuları bu kuralı
 * kullanır: "1.200" → 1200 (binlik), "1,5" ve "1.5" → 1,5 (bkz. `parseGrams`).
 */
export function parsePositiveGrams(text: string): number | null {
  const grams = parseGrams(text);
  return grams !== null && grams > 0 ? grams : null;
}

/** Kutudaki değer açılışta önerilen (yuvarlanmış) değerden farklıysa kullanıcı gramı değiştirmiştir. */
export function isGramsChanged(text: string, savedGrams: number): boolean {
  return parseGrams(text) !== parseGrams(toInputText(savedGrams));
}
