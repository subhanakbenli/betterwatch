/** Türkçe'ye duyarlı küçük harf: "I" → "ı", "İ" → "i" (JS'in toLowerCase'i bunu bilmez). */
export function lowerTr(text: string): string {
  return text.replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase();
}

const FOLDED_LETTERS: Record<string, string> = {
  ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u',
  â: 'a', î: 'i', û: 'u', é: 'e', è: 'e', ê: 'e', á: 'a', à: 'a', ó: 'o', í: 'i', ñ: 'n',
};
const FOLDABLE = new RegExp(`[${Object.keys(FOLDED_LETTERS).join('')}]`, 'g');

/**
 * Arama anahtarı: küçük harf, Türkçe harfler ASCII karşılığına indirgenmiş ("Çorba" → "corba"),
 * harf/rakam dışı her şey boşluk, boşluklar tek. Kullanıcı "corba" da yazsa "çorba" da yazsa eşleşir.
 */
export function searchKey(text: string): string {
  return foldTr(lowerTr(text))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Küçük harfli metindeki Türkçe/şapkalı harfleri ASCII'ye indirger; başka bir şeye dokunmaz. */
export function foldTr(lowerText: string): string {
  return lowerText.replace(FOLDABLE, (letter) => FOLDED_LETTERS[letter] ?? letter);
}
