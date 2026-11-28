import { parseDecimal } from './numberFormat';
import { foldTr, lowerTr } from './text';

const NUMBER_WORDS: Record<string, number> = {
  yarim: 0.5, ceyrek: 0.25,
  bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10,
};
const HALF_SUFFIX = 'bucuk';

/** Küçük harf + Türkçe harfsiz kelimeler; sayılarda ".", "," ve "/" korunur, "200g" → "200 g". */
export function tokenize(text: string): string[] {
  return foldTr(lowerTr(replaceSeparatorCommas(text, ' ')))
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/[^a-z0-9.,/]+/g, ' ')
    .split(' ')
    .map(cleanToken)
    .filter((token) => token.length > 0);
}

/**
 * Rakamdan önceki virgül ondalıktır ve korunur: "1,5" ve satır başındaki ",5". Diğer her virgül `separator`
 * olur: satır içinde ",2" listedir ("ekmek,2 yumurta", "ekmek ,2 yumurta").
 */
export function replaceSeparatorCommas(text: string, separator: string): string {
  return text.replace(/,/g, (comma, index: number) => (isDecimalComma(text, index) ? comma : separator));
}

function isDecimalComma(text: string, index: number): boolean {
  if (!isDigit(text[index + 1])) return false;
  return isDigit(text[index - 1]) || /(^|\n)[ \t]*$/.test(text.slice(0, index));
}

/**
 * Binlik yazımıyla okunan değer ("1.000" → 1000, "2.500" → 2500: nokta + tam 3 rakam); başka biçim → null.
 * Aynı yazım ondalık da olabilir ("1.250 kg"); hangisi olduğuna birime bakarak çağıran karar verir.
 */
export function parseThousands(token: string): number | null {
  return /^\d{1,3}\.\d{3}$/.test(token) ? Number(token.replace('.', '')) : null;
}

/** Gram kutusu: "1.200" binliktir (metin ayrıştırıcısındaki g/ml kuralının aynısı), diğer yazımlar `parseDecimal`. */
export function parseGrams(text: string): number | null {
  return parseThousands(text.trim()) ?? parseDecimal(text);
}

/** `start`'taki miktarı okur: "2", "1.5", "1,5", "1/2", "iki", "yarım", "bir buçuk", "1 buçuk". */
export function readAmount(tokens: readonly string[], start: number): { value: number; next: number } | null {
  const token = tokens[start];
  if (token === undefined) return null;
  const value = parseNumberToken(token);
  if (value === null) return null;
  if (tokens[start + 1] === HALF_SUFFIX) return { value: value + 0.5, next: start + 2 };
  return { value, next: start + 1 };
}

/** Metnin başındaki miktar ("yarım porsiyon" → 0,5); yoksa null. */
export function leadingAmount(text: string): number | null {
  return readAmount(tokenize(text), 0)?.value ?? null;
}

/**
 * Sayı değilse ".", "," ve "/" atılır; sondaki nokta ("200." ya da "1/2.") sayıyı bozmaz, baştaki ayırıcı
 * ondalıktır (".5" → "0.5"), "1.000,5" → "1000,5".
 */
function cleanToken(token: string): string {
  const trimmed = dropThousandsDots(
    token
      .replace(/[.,/]+$/, '')
      .replace(/^[.,/]*([.,]\d)/, '0$1')
      .replace(/^[.,/]+/, ''),
  );
  return isNumeric(trimmed) ? trimmed : trimmed.replace(/[.,/]/g, '');
}

/** Binlik nokta + ondalık virgül birlikteyse ("1.000,5") noktalar binliktir: "1000,5". Başka yazım olduğu gibi. */
function dropThousandsDots(token: string): string {
  return /^\d{1,3}(\.\d{3})+,\d+$/.test(token) ? token.replace(/\./g, '') : token;
}

function parseNumberToken(token: string): number | null {
  const fraction = /^(\d+)\/(\d+)$/.exec(token);
  if (fraction) {
    const denominator = Number(fraction[2]);
    return denominator === 0 ? null : Number(fraction[1]) / denominator;
  }
  return parseDecimal(token) ?? NUMBER_WORDS[token] ?? null;
}

function isNumeric(token: string): boolean {
  return /^\d+([.,/]\d+)?$/.test(token);
}

function isDigit(character: string | undefined): boolean {
  return character !== undefined && character >= '0' && character <= '9';
}
