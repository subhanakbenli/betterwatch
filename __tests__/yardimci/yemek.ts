import type { Food, Portion } from '../../src/domain/food';
import type { Nutrients } from '../../src/domain/nutrition';

/** Testler için elle tanımlanmış yemek; değerler testte açıkça görülsün diye varsayılanlar sade. */
export function food(overrides: Partial<Food> & { id: string; name: string }): Food {
  return {
    aliases: [],
    per100g: { kcal: 100, protein: 10, carbs: 10, fat: 2 },
    portions: [],
    source: { name: 'test', id: overrides.id },
    estimated: false,
    ...overrides,
  };
}

export function nutrients(kcal: number, protein: number, carbs: number, fat: number, fiber?: number): Nutrients {
  return fiber === undefined ? { kcal, protein, carbs, fat } : { kcal, protein, carbs, fat, fiber };
}

export function portion(name: string, grams: number, estimated?: boolean): Portion {
  return estimated === undefined ? { name, grams } : { name, grams, estimated };
}
