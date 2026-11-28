import type { LocalDay } from '../../domain/dates';
import type { Food } from '../../domain/food';
import { newEntryFromFood, type NewLogEntry } from '../../domain/logEntry';
import type { MealType } from '../../domain/meal';
import type { DraftItem } from '../../domain/mealTextParser';
import { parsePositiveGrams } from '../gramsInput';

/** Metinden ekle onay listesindeki bir satır. */
export interface DraftRow {
  key: number;
  draft: DraftItem;
  gramsText: string;
  /** Kullanıcı gramı elle düzelttiyse varsayılan ölçü tahmini artık geçerli değildir. */
  gramsEdited: boolean;
  picking: boolean;
}

export function isRowEstimated(row: DraftRow, food: Food): boolean {
  const gramsEstimated = row.draft.status === 'matched' && row.draft.gramsEstimated && !row.gramsEdited;
  return food.estimated || gramsEstimated;
}

/** Kaydedilecek kalem; yemek seçilmemişse ya da gram geçersizse null. */
export function toEntry(row: DraftRow, day: LocalDay, meal: MealType): NewLogEntry | null {
  if (row.draft.status !== 'matched') return null;
  const grams = parsePositiveGrams(row.gramsText);
  if (grams === null) return null;
  const gramsEstimated = row.draft.gramsEstimated && !row.gramsEdited;
  return newEntryFromFood(row.draft.food, { day, meal, grams, gramsEstimated });
}
