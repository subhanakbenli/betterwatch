import type { LocalDay } from './dates';
import type { Food } from './food';
import { MEAL_TYPES, type MealType } from './meal';
import { nutrientsForGrams, sumNutrients, type Nutrients } from './nutrition';

/**
 * Günlük kalemi. Yemeğin o anki 100 g değerleri kalemle birlikte saklanır:
 * katalog sonradan güncellenirse geçmiş günlerin toplamı değişmez.
 */
export interface LogEntry {
  id: number;
  day: LocalDay;
  meal: MealType;
  foodId: string;
  foodName: string;
  per100g: Nutrients;
  grams: number;
  /** Yemeğin değerleri tarif/tahmin tabanlı (kayıt anındaki `Food.estimated`). */
  foodEstimated: boolean;
  /** Gram varsayılan ev ölçüsünden hesaplandı; kullanıcı gramı düzeltince false olur. */
  gramsEstimated: boolean;
  /** Unix zaman damgası (ms). */
  createdAt: number;
}

export type NewLogEntry = Omit<LogEntry, 'id' | 'createdAt'>;

export interface NewEntryInput {
  day: LocalDay;
  meal: MealType;
  grams: number;
  /** Gram varsayılan ölçüden mi geldi (yemeğin kendi tahmin bayrağından bağımsız). */
  gramsEstimated: boolean;
}

export function newEntryFromFood(food: Food, input: NewEntryInput): NewLogEntry {
  return {
    day: input.day,
    meal: input.meal,
    foodId: food.id,
    foodName: food.name,
    per100g: food.per100g,
    grams: input.grams,
    foodEstimated: food.estimated,
    gramsEstimated: input.gramsEstimated,
  };
}

/** Arayüzde "tahmini" işareti: yemek ya da gram tahminse. */
export function isEntryEstimated(entry: Pick<LogEntry, 'foodEstimated' | 'gramsEstimated'>): boolean {
  return entry.foodEstimated || entry.gramsEstimated;
}

export function entryNutrients(entry: Pick<LogEntry, 'per100g' | 'grams'>): Nutrients {
  return nutrientsForGrams(entry.per100g, entry.grams);
}

export function totalNutrients(entries: readonly Pick<LogEntry, 'per100g' | 'grams'>[]): Nutrients {
  return sumNutrients(entries.map(entryNutrients));
}

export function groupByMeal<T extends Pick<LogEntry, 'meal'>>(entries: readonly T[]): Record<MealType, T[]> {
  const groups = Object.fromEntries(MEAL_TYPES.map((meal) => [meal, [] as T[]])) as Record<MealType, T[]>;
  for (const entry of entries) groups[entry.meal].push(entry);
  return groups;
}

/** Hedefe göre kalan kalori; hedef aşıldıysa negatiftir. */
export function remainingKcal(targetKcal: number, consumedKcal: number): number {
  return targetKcal - consumedKcal;
}
