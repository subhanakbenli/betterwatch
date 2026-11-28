/** Besin değerleri. Katalogda 100 g başına, hesaplarda verilen gram için kullanılır. */
export interface Nutrients {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Lif her kaynakta yok; bilinmiyorsa undefined (0 değil). */
  fiber?: number;
}

export const ZERO_NUTRIENTS: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

export function nutrientsForGrams(per100g: Nutrients, grams: number): Nutrients {
  const factor = grams / 100;
  return {
    kcal: per100g.kcal * factor,
    protein: per100g.protein * factor,
    carbs: per100g.carbs * factor,
    fat: per100g.fat * factor,
    fiber: per100g.fiber === undefined ? undefined : per100g.fiber * factor,
  };
}

export function sumNutrients(items: readonly Nutrients[]): Nutrients {
  return items.reduce(addNutrients, ZERO_NUTRIENTS);
}

function addNutrients(a: Nutrients, b: Nutrients): Nutrients {
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
    fiber: addOptional(a.fiber, b.fiber),
  };
}

/** Toplam lif yalnız bilinen kalemlerin toplamıdır; hiçbiri bilinmiyorsa undefined kalır. */
function addOptional(a: number | undefined, b: number | undefined): number | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return a + b;
}
