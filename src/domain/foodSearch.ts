import type { Food } from './food';
import { searchKey } from './text';

/** Bir adın arama biçimi; kelimeler her aramada yeniden bölünmesin diye bir kez ayrılır. */
export interface SearchName {
  key: string;
  words: string[];
}

export interface IndexedFood {
  food: Food;
  /** İlk eleman yemeğin asıl adı; ardından İngilizce ad ve eş adlar. */
  names: SearchName[];
}

/**
 * Eşleşme düzeyleri (açıklanabilir sıralama):
 * 4 tam eşleşme > 3 ad sorgunun tamamıyla başlıyor (kelime sınırında) > 2 sorgunun her kelimesi addaki
 * bir kelimenin başı ("pilav" → "pirinç pilavı", "mercimek ç" → "mercimek çorbası") > 1 sorgunun her kelimesi
 * addaki bir kelimenin içinde ("yağ" → "zeytinyağı"; Türkçede bitişik yazılan adlar için).
 */
export const MATCH_EXACT = 4;
export const MATCH_PREFIX = 3;
export const MATCH_WORDS = 2;
export const MATCH_SUBSTRING = 1;
const NO_MATCH = 0;

/** Bir-iki harfte alt dizge neredeyse her adı getirir; bu düzey ancak bu uzunluktaki sorguda denenir. */
const MIN_SUBSTRING_QUERY_LENGTH = 3;

interface ScoredFood {
  food: Food;
  /** Adlar (eş adlar dahil) içindeki en iyi düzey. */
  score: number;
  /** Asıl adın düzeyi: aynı eş ada sahip yemeklerde asıl adı uyan önce gelir. */
  primaryScore: number;
  /** En iyi eşleşen adın uzunluğu: kısa (daha öz) ad önce gelir. */
  matchedLength: number;
  /** Dizideki sıra: son eşitlikte katalogu üretenin sırası korunur. */
  position: number;
}

export function indexFoods(foods: readonly Food[]): IndexedFood[] {
  return foods.map((food) => ({ food, names: foodNames(food) }));
}

export function toSearchName(text: string): SearchName {
  const key = searchKey(text);
  return { key, words: key.split(' ') };
}

export function searchFoods(index: readonly IndexedFood[], query: string, limit = 20): Food[] {
  const target = toSearchName(query);
  if (target.key.length === 0) return [];
  const scored: ScoredFood[] = [];
  index.forEach((item, position) => {
    const result = scoreFood(item, target, position);
    if (result) scored.push(result);
  });
  return scored
    .sort(compareScored)
    .slice(0, limit)
    .map((result) => result.food);
}

export function bestMatch(index: readonly IndexedFood[], query: string): Food | null {
  return searchFoods(index, query, 1)[0] ?? null;
}

export function matchScore(name: SearchName, query: SearchName): number {
  if (name.key === query.key) return MATCH_EXACT;
  if (name.key.startsWith(`${query.key} `)) return MATCH_PREFIX;
  if (everyWordFound(name, query, (nameWord, word) => nameWord.startsWith(word))) return MATCH_WORDS;
  if (query.key.length < MIN_SUBSTRING_QUERY_LENGTH) return NO_MATCH;
  return everyWordFound(name, query, (nameWord, word) => nameWord.includes(word)) ? MATCH_SUBSTRING : NO_MATCH;
}

function everyWordFound(name: SearchName, query: SearchName, matches: (nameWord: string, word: string) => boolean): boolean {
  return query.words.every((word) => name.words.some((nameWord) => matches(nameWord, word)));
}

function foodNames(food: Food): SearchName[] {
  const texts = [food.name, food.nameEn, ...food.aliases].filter((text): text is string => Boolean(text));
  return texts.map(toSearchName).filter((name) => name.key.length > 0);
}

function scoreFood(item: IndexedFood, query: SearchName, position: number): ScoredFood | null {
  let score = NO_MATCH;
  let matchedLength = Infinity;
  for (const name of item.names) {
    const nameScore = matchScore(name, query);
    if (nameScore > score || (nameScore === score && nameScore > NO_MATCH && name.key.length < matchedLength)) {
      score = nameScore;
      matchedLength = name.key.length;
    }
  }
  if (score === NO_MATCH) return null;
  const primary = item.names[0];
  const primaryScore = primary ? matchScore(primary, query) : NO_MATCH;
  return { food: item.food, score, primaryScore, matchedLength, position };
}

/**
 * Düzey eşitse: asıl adı daha iyi uyan > kısa (öz) ad > katalog sırası. Eş adı sorguyla tam eşleşen kayıt
 * zaten en üst düzeydedir. Malzeme/hazır yemek (`kind`) ayrımı bilerek kullanılmadı: "tavuk"ta yardım ediyor
 * ama "kuru fasulye" ve "nohut"ta yemeği değil çiğ kuru baklagili öne getiriyor. Genel kelimenin hangi kayda
 * gideceğini katalog belirler: o kelime yalnız varsayılan kaydın eş adıdır ve tam eşleşir.
 */
function compareScored(a: ScoredFood, b: ScoredFood): number {
  return (
    b.score - a.score ||
    b.primaryScore - a.primaryScore ||
    a.matchedLength - b.matchedLength ||
    a.position - b.position
  );
}
