// Search key exactly as the app builds it (src/domain/text.ts `searchKey`); keep the two in step.
// Two names with the same key tie as an exact match in the app's search.

const FOLDED_LETTERS = {
  ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u',
  â: 'a', î: 'i', û: 'u', é: 'e', è: 'e', ê: 'e', á: 'a', à: 'a', ó: 'o', í: 'i', ñ: 'n',
};
const FOLDABLE = new RegExp(`[${Object.keys(FOLDED_LETTERS).join('')}]`, 'g');

export function searchKey(text) {
  const lower = text.replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase();
  return lower
    .replace(FOLDABLE, (letter) => FOLDED_LETTERS[letter] ?? letter)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
