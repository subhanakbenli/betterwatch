import { nutrientsForGrams, sumNutrients, type Nutrients } from './nutrition';

/**
 * Kullanıcının kendi tarifi: malzemeler (katalogdan ya da kendi yemeklerinden) + gram.
 * Malzemenin 100 g değerleri eklendiği anki haliyle saklanır; katalog değişse de tarif aynı kalır.
 */
export interface RecipeIngredient {
  foodId: string;
  foodName: string;
  per100g: Nutrients;
  grams: number;
  /** Malzemenin kendi değerleri tarif/tahmin tabanlı (`Food.estimated`). */
  estimated: boolean;
}

/** Porsiyon iki yoldan biriyle verilir: tarif kaç porsiyon ya da bir porsiyon kaç gram. */
export type RecipePortion = { servings: number } | { grams: number } | null;

export const RECIPE_PORTION_NAME = '1 porsiyon';

export function totalIngredientGrams(ingredients: readonly RecipeIngredient[]): number {
  return ingredients.reduce((total, ingredient) => total + ingredient.grams, 0);
}

/** Pişmiş ağırlık girilmediyse malzemelerin toplam ağırlığı kullanılır (pişirmede kayıp yok sayılır). */
export function recipeWeight(ingredients: readonly RecipeIngredient[], cookedGrams: number | null): number {
  return cookedGrams ?? totalIngredientGrams(ingredients);
}

/**
 * Pişince ağırlık su kaybıyla azalır ya da emdiği suyla artar, ama bu sınırların dışına pek çıkmaz. Dışındaysa
 * büyük olasılıkla yazım hatasıdır (ör. "1.200" yerine "1,2" g); kaydetmeden önce uyarılır, engellenmez.
 */
export const COOKED_WEIGHT_MIN_RATIO = 0.3;
export const COOKED_WEIGHT_MAX_RATIO = 3;

/** Pişmiş ağırlık malzeme toplamının 3 katından fazla ya da %30'undan azsa true; girilmediyse false. */
export function isCookedWeightImplausible(ingredients: readonly RecipeIngredient[], cookedGrams: number | null): boolean {
  const total = totalIngredientGrams(ingredients);
  if (cookedGrams === null || !(total > 0)) return false;
  const ratio = cookedGrams / total;
  return ratio > COOKED_WEIGHT_MAX_RATIO || ratio < COOKED_WEIGHT_MIN_RATIO;
}

/**
 * Bütün tencerenin besin değeri. Lif yalnız her malzemede biliniyorsa toplanır: bilinmeyeni 0 saymak
 * tarifin lifini olduğundan az gösterir (su ve tuz gibi kayıtlarda lif 0 olarak yazılıdır).
 */
export function recipeTotals(ingredients: readonly RecipeIngredient[]): Nutrients {
  const totals = sumNutrients(ingredients.map((ingredient) => nutrientsForGrams(ingredient.per100g, ingredient.grams)));
  const fiberKnown = ingredients.every((ingredient) => ingredient.per100g.fiber !== undefined);
  return { ...totals, fiber: fiberKnown ? totals.fiber : undefined };
}

/** 100 g değerleri = toplam besin değeri / pişmiş ağırlık × 100. Ağırlık 0 ise hesaplanamaz (null). */
export function recipePer100g(ingredients: readonly RecipeIngredient[], cookedGrams: number | null): Nutrients | null {
  const weight = recipeWeight(ingredients, cookedGrams);
  if (!(weight > 0)) return null;
  const totals = recipeTotals(ingredients);
  const factor = 100 / weight;
  return {
    kcal: totals.kcal * factor,
    protein: totals.protein * factor,
    carbs: totals.carbs * factor,
    fat: totals.fat * factor,
    fiber: totals.fiber === undefined ? undefined : totals.fiber * factor,
  };
}

/** Bir porsiyonun gramı; porsiyon verilmediyse ya da hesaplanamıyorsa null. */
export function recipePortionGrams(weight: number, portion: RecipePortion): number | null {
  if (portion === null) return null;
  const grams = 'servings' in portion ? weight / portion.servings : portion.grams;
  return grams > 0 && Number.isFinite(grams) ? grams : null;
}

/**
 * Kullanıcının ölçtüğü gramlar tahmin değildir; ama değerleri tahmini olan bir malzeme (ör. katalogdaki
 * tarif tabanlı bir yemek) tarifin sonucunu da tahmini yapar. Bu yüzden tarif, malzemelerinden biri
 * tahminiyse "tahmini" işaretlenir, hiçbiri değilse işaretlenmez.
 */
export function isRecipeEstimated(ingredients: readonly RecipeIngredient[]): boolean {
  return ingredients.some((ingredient) => ingredient.estimated);
}
