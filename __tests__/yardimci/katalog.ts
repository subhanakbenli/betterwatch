import { getCatalogIndex } from '../../src/data/catalog';
import type { Food } from '../../src/domain/food';
import type { IndexedFood } from '../../src/domain/foodSearch';

/** Ham JSON kaydı (yalnız testin baktığı alanlar). */
export interface RawFood {
  id: string;
  name: string;
  nameLang?: string;
  nameEn?: string | null;
  aliases?: string[];
  kind?: string;
  per100g: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; fiber?: number | null; alcohol?: number };
  source?: { db?: string; id?: string };
  portions?: { name: string; grams: number; src?: string }[];
  estimate?: unknown;
}

const raw = require('../../veri/islenmis/foods.json') as { meta: unknown; foods: RawFood[] };

export const rawFoods: readonly RawFood[] = raw.foods;
export const rawMeta = raw.meta;

export function catalogIndex(): IndexedFood[] {
  return getCatalogIndex();
}

export function catalogFood(id: string): Food {
  const found = catalogIndex().find((item) => item.food.id === id);
  if (!found) throw new Error(`Katalogda yok: ${id}`);
  return found.food;
}
