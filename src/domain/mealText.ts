import { parseThousands, readAmount, replaceSeparatorCommas, tokenize } from './quantity';
import { UNIT_ALIASES, type Unit } from './units';

/** Serbest metinden çıkarılmış tek kalem: "2 dilim ekmek" → 2, slice, "ekmek". */
export interface MealPhrase {
  /** Kullanıcının yazdığı parça (gösterim için). */
  sourceText: string;
  amount: number;
  unit: Unit | null;
  /** Yemek adı, `searchKey` biçiminde. Boş olabilir ("200 g" gibi). */
  query: string;
}

const MAX_UNIT_WORDS = 2;

/**
 * Nokta + 3 rakam bu birimlerde (ya da birimsiz) binlik ayırıcıdır: "1.000 g" = 1000 g. kg/l ve ev ölçülerinde
 * ondalıktır: "1.250 kg" = 1,25 kg. Virgül her zaman ondalıktır.
 */
const THOUSANDS_UNITS: ReadonlySet<Unit | null> = new Set<Unit | null>([null, 'g', 'ml']);

/** Sayı kelimesiyle başlayan yemek adı parçaları: "yarım yağlı süt" yarım bardak süt değil, bir süt türüdür. */
const NAME_PARTS_WITH_NUMBER_WORD: ReadonlySet<string> = new Set(['yarim yagli']);

/**
 * Kural tabanlı Türkçe ayrıştırıcı. Ayırıcılar: satır, virgül, noktalı virgül, "+", "ve".
 * Ondalık virgül ("1,5") ayırıcı sayılmaz; "1.000 g" binliktir (bkz. `THOUSANDS_UNITS`). Miktar başta
 * ("2 dilim ekmek") ya da sonda ("ekmek 2 dilim") olabilir; miktar yoksa 1 kabul edilir.
 */
export function parseMealText(text: string): MealPhrase[] {
  return splitPhrases(text)
    .map(parsePhrase)
    .filter((phrase): phrase is MealPhrase => phrase !== null);
}

export function splitPhrases(text: string): string[] {
  return replaceSeparatorCommas(text, '\n')
    .split(/[\n;+]|\s+ve\s+/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function parsePhrase(sourceText: string): MealPhrase | null {
  const tokens = tokenize(sourceText);
  if (tokens.length === 0) return null;
  const leading = readAmountAndUnit(tokens, 0);
  if (leading) {
    return { sourceText, amount: leading.amount, unit: leading.unit, query: tokens.slice(leading.next).join(' ') };
  }
  const trailing = findTrailingAmount(tokens);
  if (trailing) {
    return { sourceText, amount: trailing.amount, unit: trailing.unit, query: tokens.slice(0, trailing.start).join(' ') };
  }
  return { sourceText, amount: 1, unit: null, query: tokens.join(' ') };
}

interface AmountMatch {
  amount: number;
  unit: Unit | null;
  next: number;
}

function readAmountAndUnit(tokens: readonly string[], start: number): AmountMatch | null {
  if (NAME_PARTS_WITH_NUMBER_WORD.has(tokens.slice(start, start + 2).join(' '))) return null;
  const amount = readAmount(tokens, start);
  if (amount) {
    const match = readUnit(tokens, amount.next);
    const unit = match?.unit ?? null;
    return { amount: amountValue(tokens[start] ?? '', amount.value, unit), unit, next: match?.next ?? amount.next };
  }
  const unitOnly = readUnit(tokens, start);
  return unitOnly ? { amount: 1, unit: unitOnly.unit, next: unitOnly.next } : null;
}

function amountValue(token: string, value: number, unit: Unit | null): number {
  return THOUSANDS_UNITS.has(unit) ? (parseThousands(token) ?? value) : value;
}

/** Sondaki "2 dilim" ya da "200" gibi miktarı arar; yalnız ifadenin sonuna kadar uzanıyorsa kabul eder. */
function findTrailingAmount(tokens: readonly string[]): (AmountMatch & { start: number }) | null {
  for (let start = tokens.length - 1; start > 0; start--) {
    if (!readAmount(tokens, start)) continue;
    const match = readAmountAndUnit(tokens, start);
    if (match && match.next === tokens.length) return { ...match, start };
  }
  return null;
}

function readUnit(tokens: readonly string[], start: number): { unit: Unit; next: number } | null {
  for (let length = MAX_UNIT_WORDS; length >= 1; length--) {
    if (start + length > tokens.length) continue;
    const unit = UNIT_ALIASES[tokens.slice(start, start + length).join(' ')];
    if (unit) return { unit, next: start + length };
  }
  return null;
}
