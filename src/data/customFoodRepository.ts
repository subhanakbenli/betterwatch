import type { Food } from '../domain/food';
import type { Nutrients } from '../domain/nutrition';
import {
  isRecipeEstimated,
  RECIPE_PORTION_NAME,
  recipePer100g,
  recipePortionGrams,
  recipeWeight,
  type RecipeIngredient,
  type RecipePortion,
} from '../domain/recipe';
import type { SqlDatabase, SqlValue } from './sqlDatabase';

export const CUSTOM_FOOD_ID_PREFIX = 'custom:';
export const CUSTOM_FOOD_SOURCE = 'kullanıcı';

export interface NewCustomFood {
  name: string;
  per100g: Nutrients;
  portion: { name: string; grams: number } | null;
}

interface CustomFoodRow {
  id: number;
  name: string;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  fiber_100g: number | null;
  portion_name: string | null;
  portion_grams: number | null;
  kind: CustomFoodKind;
  estimated: number;
  cooked_grams: number | null;
  servings: number | null;
}

export async function addCustomFood(db: SqlDatabase, food: NewCustomFood, now: number = Date.now()): Promise<Food> {
  const result = await db.run(
    `INSERT INTO custom_foods
      (name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, portion_name, portion_grams, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      food.name,
      food.per100g.kcal,
      food.per100g.protein,
      food.per100g.carbs,
      food.per100g.fat,
      food.per100g.fiber ?? null,
      food.portion?.name ?? null,
      food.portion?.grams ?? null,
      now,
    ],
  );
  const row = await db.getFirst<CustomFoodRow>('SELECT * FROM custom_foods WHERE id = ?', [result.lastInsertRowId]);
  if (!row) throw new Error('Eklenen yemek okunamadı.');
  return toFood(row);
}

export async function listCustomFoods(db: SqlDatabase): Promise<Food[]> {
  const rows = await db.getAll<CustomFoodRow>('SELECT * FROM custom_foods ORDER BY name');
  return rows.map(toFood);
}

function toFood(row: CustomFoodRow): Food {
  const portion =
    row.portion_name !== null && row.portion_grams !== null ? [{ name: row.portion_name, grams: row.portion_grams }] : [];
  const id = String(row.id);
  return {
    id: `${CUSTOM_FOOD_ID_PREFIX}${id}`,
    name: row.name,
    aliases: [],
    per100g: {
      kcal: row.kcal_100g,
      protein: row.protein_100g,
      carbs: row.carbs_100g,
      fat: row.fat_100g,
      fiber: row.fiber_100g ?? undefined,
    },
    portions: portion,
    source: { name: CUSTOM_FOOD_SOURCE, id },
    estimated: row.estimated === 1,
  };
}

export type CustomFoodKind = 'manual' | 'recipe';

/** Kendi yemekleri listesi ve düzenleme ekranları için: satır kimliği ve türüyle birlikte yemek. */
export interface CustomFoodRecord {
  rowId: number;
  kind: CustomFoodKind;
  food: Food;
}

export interface NewRecipeFood {
  name: string;
  ingredients: RecipeIngredient[];
  /** Pişmiş toplam ağırlık; null ise malzemelerin toplamı. */
  cookedGrams: number | null;
  portion: RecipePortion;
}

interface RecipeIngredientRow {
  food_id: string;
  food_name: string;
  grams: number;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  fiber_100g: number | null;
  food_estimated: number;
}

/** "custom:12" → 12; kendi yemeği kimliği değilse null. */
export function customFoodRowId(foodId: string): number | null {
  if (!foodId.startsWith(CUSTOM_FOOD_ID_PREFIX)) return null;
  const rowId = Number(foodId.slice(CUSTOM_FOOD_ID_PREFIX.length));
  return Number.isInteger(rowId) && rowId > 0 ? rowId : null;
}

export async function listCustomFoodRecords(db: SqlDatabase): Promise<CustomFoodRecord[]> {
  const rows = await db.getAll<CustomFoodRow>('SELECT * FROM custom_foods ORDER BY name');
  return rows.map(toRecord);
}

export async function getCustomFoodRecord(db: SqlDatabase, rowId: number): Promise<CustomFoodRecord | null> {
  const row = await db.getFirst<CustomFoodRow>('SELECT * FROM custom_foods WHERE id = ?', [rowId]);
  return row ? toRecord(row) : null;
}

/** Elle girilmiş yemeği günceller. Geçmiş günlük kalemleri değişmez: kalem 100 g değerlerini kendisi saklar. */
export async function updateCustomFood(
  db: SqlDatabase,
  rowId: number,
  food: NewCustomFood,
  now: number = Date.now(),
): Promise<void> {
  await db.run(
    `UPDATE custom_foods
     SET name = ?, kcal_100g = ?, protein_100g = ?, carbs_100g = ?, fat_100g = ?, fiber_100g = ?,
         portion_name = ?, portion_grams = ?, updated_at = ?
     WHERE id = ? AND kind = 'manual'`,
    [
      food.name,
      food.per100g.kcal,
      food.per100g.protein,
      food.per100g.carbs,
      food.per100g.fat,
      food.per100g.fiber ?? null,
      food.portion?.name ?? null,
      food.portion?.grams ?? null,
      now,
      rowId,
    ],
  );
}

/**
 * Yemeği (tarifse malzemeleriyle) siler. Geçmiş günlük kalemleri bozulmaz: kalem adı ve 100 g değerleri
 * kalemde saklıdır. Kimlikler AUTOINCREMENT olduğundan silinen kimlik yeni bir yemeğe verilmez.
 */
export async function deleteCustomFood(db: SqlDatabase, rowId: number): Promise<void> {
  await inTransaction(db, async () => {
    await db.run('DELETE FROM recipe_ingredients WHERE custom_food_id = ?', [rowId]);
    await db.run('DELETE FROM custom_foods WHERE id = ?', [rowId]);
  });
}

/** Tarifi kendi yemeği olarak ekler: 100 g değerleri malzemelerden hesaplanır, malzemeler de saklanır. */
export async function addRecipeFood(db: SqlDatabase, recipe: NewRecipeFood, now: number = Date.now()): Promise<Food> {
  const values = recipeColumnValues(recipe);
  const rowId = await inTransaction(db, async () => {
    const result = await db.run(
      `INSERT INTO custom_foods
        (name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, portion_name, portion_grams,
         estimated, cooked_grams, servings, kind, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recipe', ?)`,
      [...values, now],
    );
    await insertIngredients(db, result.lastInsertRowId, recipe.ingredients);
    return result.lastInsertRowId;
  });
  const record = await getCustomFoodRecord(db, rowId);
  if (!record) throw new Error('Eklenen tarif okunamadı.');
  return record.food;
}

export async function updateRecipeFood(
  db: SqlDatabase,
  rowId: number,
  recipe: NewRecipeFood,
  now: number = Date.now(),
): Promise<void> {
  const values = recipeColumnValues(recipe);
  await inTransaction(db, async () => {
    const result = await db.run(
      `UPDATE custom_foods
       SET name = ?, kcal_100g = ?, protein_100g = ?, carbs_100g = ?, fat_100g = ?, fiber_100g = ?,
           portion_name = ?, portion_grams = ?, estimated = ?, cooked_grams = ?, servings = ?, updated_at = ?
       WHERE id = ? AND kind = 'recipe'`,
      [...values, now, rowId],
    );
    if (result.changes === 0) throw new Error('Düzenlenecek tarif bulunamadı.');
    await db.run('DELETE FROM recipe_ingredients WHERE custom_food_id = ?', [rowId]);
    await insertIngredients(db, rowId, recipe.ingredients);
  });
}

/** Düzenleme ekranı için tarifin girdileri; kayıt yoksa ya da tarif değilse null. */
export async function getRecipe(db: SqlDatabase, rowId: number): Promise<NewRecipeFood | null> {
  const row = await db.getFirst<CustomFoodRow>("SELECT * FROM custom_foods WHERE id = ? AND kind = 'recipe'", [rowId]);
  if (!row) return null;
  const ingredientRows = await db.getAll<RecipeIngredientRow>(
    'SELECT * FROM recipe_ingredients WHERE custom_food_id = ? ORDER BY position',
    [rowId],
  );
  return {
    name: row.name,
    ingredients: ingredientRows.map(toIngredient),
    cookedGrams: row.cooked_grams,
    portion: toRecipePortion(row),
  };
}

/** custom_foods sütun sırası: ad, 100 g değerleri (5), porsiyon adı/gramı, tahmini, pişmiş ağırlık, porsiyon sayısı. */
function recipeColumnValues(recipe: NewRecipeFood): SqlValue[] {
  if (recipe.ingredients.length === 0) throw new Error('Tarifte en az bir malzeme olmalı.');
  const per100g = recipePer100g(recipe.ingredients, recipe.cookedGrams);
  if (!per100g) throw new Error('Tarifin ağırlığı 0 olamaz.');
  const portionGrams = recipePortionGrams(recipeWeight(recipe.ingredients, recipe.cookedGrams), recipe.portion);
  const servings = recipe.portion !== null && 'servings' in recipe.portion ? recipe.portion.servings : null;
  return [
    recipe.name,
    per100g.kcal,
    per100g.protein,
    per100g.carbs,
    per100g.fat,
    per100g.fiber ?? null,
    portionGrams === null ? null : RECIPE_PORTION_NAME,
    portionGrams,
    isRecipeEstimated(recipe.ingredients) ? 1 : 0,
    recipe.cookedGrams,
    servings,
  ];
}

async function insertIngredients(db: SqlDatabase, rowId: number, ingredients: readonly RecipeIngredient[]): Promise<void> {
  for (const [position, ingredient] of ingredients.entries()) {
    await db.run(
      `INSERT INTO recipe_ingredients
        (custom_food_id, position, food_id, food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g,
         fiber_100g, food_estimated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        rowId,
        position,
        ingredient.foodId,
        ingredient.foodName,
        ingredient.grams,
        ingredient.per100g.kcal,
        ingredient.per100g.protein,
        ingredient.per100g.carbs,
        ingredient.per100g.fat,
        ingredient.per100g.fiber ?? null,
        ingredient.estimated ? 1 : 0,
      ],
    );
  }
}

/** Birden çok yazımın ya hep birlikte ya hiç uygulanması için (migration'daki düzenle aynı). */
async function inTransaction<T>(db: SqlDatabase, work: () => Promise<T>): Promise<T> {
  await db.exec('BEGIN');
  try {
    const result = await work();
    await db.exec('COMMIT');
    return result;
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }
}

function toRecord(row: CustomFoodRow): CustomFoodRecord {
  return { rowId: row.id, kind: row.kind === 'recipe' ? 'recipe' : 'manual', food: toFood(row) };
}

function toRecipePortion(row: CustomFoodRow): RecipePortion {
  if (row.servings !== null) return { servings: row.servings };
  return row.portion_grams !== null ? { grams: row.portion_grams } : null;
}

function toIngredient(row: RecipeIngredientRow): RecipeIngredient {
  return {
    foodId: row.food_id,
    foodName: row.food_name,
    grams: row.grams,
    per100g: {
      kcal: row.kcal_100g,
      protein: row.protein_100g,
      carbs: row.carbs_100g,
      fat: row.fat_100g,
      fiber: row.fiber_100g ?? undefined,
    },
    estimated: row.food_estimated === 1,
  };
}
