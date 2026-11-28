import type { Food, Portion } from '../domain/food';
import { indexFoods, type IndexedFood } from '../domain/foodSearch';
import type { Nutrients } from '../domain/nutrition';

export interface ParsedCatalog {
  foods: Food[];
  /** Biçimi bozuk olduğu için atlanan kayıt sayısı. */
  rejected: number;
}

/**
 * Gömülü katalog: araştırmacının ürettiği `veri/islenmis/foods.json` (`veri/betikler/uret.mjs`).
 * JSON `require` ile pakete gömülür ve ilk aramada bir kez okunur: sqlite'a aktarma adımı,
 * sürüm takibi ve güncelleme mantığı gerekmez; katalog salt okunurdur.
 */
function loadBundledJson(): unknown {
  return require('../../veri/islenmis/foods.json');
}

let catalogIndex: IndexedFood[] | null = null;

/** Katalog ilk kullanımda bir kez ayrıştırılıp dizinlenir. */
export function getCatalogIndex(): IndexedFood[] {
  catalogIndex ??= indexFoods(parseCatalog(loadBundledJson()).foods);
  return catalogIndex;
}

/** Ham JSON (`{ meta, foods: [...] }` ya da düz dizi) → geçerli `Food` kayıtları. */
export function parseCatalog(raw: unknown): ParsedCatalog {
  const records = Array.isArray(raw) ? raw : isRecord(raw) && Array.isArray(raw.foods) ? raw.foods : [];
  const foods: Food[] = [];
  for (const record of records) {
    const food = toFood(record);
    if (food) foods.push(food);
  }
  return { foods, rejected: records.length - foods.length };
}

/**
 * foods.json kaydı → `Food`. Kaynak adı `source.db`'de; tarif/tahmin kayıtlarında `estimate` nesnesi
 * bulunur. Zorunlu besin değeri eksik (null) kayıt atlanır: eksik değeri 0 saymak kaloriyi yanlış gösterir.
 */
export function toFood(record: unknown): Food | null {
  if (!isRecord(record) || !isNonEmptyString(record.id) || !isNonEmptyString(record.name)) return null;
  const per100g = toNutrients(record.per100g);
  if (!per100g) return null;
  const source = isRecord(record.source) ? record.source : {};
  const sourceName = isNonEmptyString(source.name) ? source.name : source.db;
  return {
    id: record.id,
    name: record.name,
    nameEn: isNonEmptyString(record.nameEn) ? record.nameEn : undefined,
    aliases: Array.isArray(record.aliases) ? record.aliases.filter(isNonEmptyString) : [],
    per100g,
    portions: Array.isArray(record.portions) ? record.portions.map(toPortion).filter(isPortion) : [],
    source: {
      name: isNonEmptyString(sourceName) ? sourceName : 'bilinmiyor',
      id: isNonEmptyString(source.id) ? source.id : record.id,
    },
    estimated: record.estimated === true || isRecord(record.estimate),
  };
}

function toNutrients(value: unknown): Nutrients | null {
  if (!isRecord(value)) return null;
  const { kcal, protein, carbs, fat, fiber } = value;
  if (!isAmount(kcal) || !isAmount(protein) || !isAmount(carbs) || !isAmount(fat)) return null;
  return { kcal, protein, carbs, fat, fiber: isAmount(fiber) ? fiber : undefined };
}

/** Porsiyon kaynağı (`src`) "varsayim" ile başlıyorsa gram bir varsayımdır. */
function toPortion(value: unknown): Portion | null {
  if (!isRecord(value) || !isNonEmptyString(value.name) || !isAmount(value.grams) || value.grams <= 0) return null;
  const estimated = value.estimated === true || (typeof value.src === 'string' && value.src.startsWith('varsayim'));
  return { name: value.name, grams: value.grams, estimated };
}

function isPortion(value: Portion | null): value is Portion {
  return value !== null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
