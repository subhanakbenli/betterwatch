import type { NewRecipeFood } from '../../data/customFoodRepository';
import type { Food } from '../../domain/food';
import { parseDecimal, toInputText } from '../../domain/numberFormat';
import { parseGrams } from '../../domain/quantity';
import type { RecipeIngredient, RecipePortion } from '../../domain/recipe';

export type PortionMode = 'none' | 'servings' | 'grams';

export interface IngredientDraft {
  /** Liste anahtarı; aynı yemek iki kez eklenebilir. */
  key: string;
  ingredient: Omit<RecipeIngredient, 'grams'>;
  gramsText: string;
  /** Düzenlemede kayıtlı gram: kutu değiştirilmediyse bu kaydedilir (kutudaki yuvarlanmış metin değil). */
  savedGrams?: number;
}

export interface RecipeForm {
  name: string;
  ingredients: IngredientDraft[];
  cookedText: string;
  portionMode: PortionMode;
  portionText: string;
  /** Düzenlemede kayıtlı değerler; kutusu değiştirilmeyen alan bunları korur. */
  savedCookedGrams?: number;
  savedPortion?: NonNullable<RecipePortion>;
}

export const EMPTY_RECIPE_FORM: RecipeForm = { name: '', ingredients: [], cookedText: '', portionMode: 'none', portionText: '' };

export function ingredientFromFood(food: Food): Omit<RecipeIngredient, 'grams'> {
  return { foodId: food.id, foodName: food.name, per100g: food.per100g, estimated: food.estimated };
}

/** Gramı geçerli olan malzemeler (önizleme için; kaydederken hepsi geçerli olmalı). Gramda "1.200" binliktir. */
export function validIngredients(drafts: readonly IngredientDraft[]): RecipeIngredient[] {
  return drafts.flatMap((draft) => {
    const grams = editedValue(draft.gramsText, draft.savedGrams, parseGrams);
    return grams !== null && grams > 0 ? [{ ...draft.ingredient, grams }] : [];
  });
}

/** Boşsa null (malzeme toplamı kullanılır), geçersizse undefined. */
export function parseCookedGrams(text: string, saved?: number): number | null | undefined {
  if (!text.trim()) return null;
  const grams = editedValue(text, saved, parseGrams);
  return grams !== null && grams > 0 ? grams : undefined;
}

/** Geçerliyse kaydedilecek tarif, değilse kullanıcıya gösterilecek hata metni. */
export function toNewRecipe(form: RecipeForm): NewRecipeFood | string {
  const name = form.name.trim();
  if (!name) return 'Tarifin adını yaz.';
  if (form.ingredients.length === 0) return 'En az bir malzeme ekle.';
  const ingredients = validIngredients(form.ingredients);
  if (ingredients.length !== form.ingredients.length) return 'Her malzeme için gram gir (0\'dan büyük).';
  const cookedGrams = parseCookedGrams(form.cookedText, form.savedCookedGrams);
  if (cookedGrams === undefined) return 'Pişmiş ağırlık için gram gir ya da boş bırak.';
  const portion = parsePortion(form.portionMode, form.portionText, form.savedPortion);
  if (portion === 'invalid') return 'Porsiyon için 0\'dan büyük bir sayı gir ya da "Porsiyon yok"u seç.';
  return { name, ingredients, cookedGrams, portion };
}

export function parsePortion(mode: PortionMode, text: string, saved?: NonNullable<RecipePortion>): RecipePortion | 'invalid' {
  if (mode === 'none') return null;
  const value =
    mode === 'servings'
      ? editedValue(text, saved && 'servings' in saved ? saved.servings : undefined, parseDecimal)
      : editedValue(text, saved && 'grams' in saved ? saved.grams : undefined, parseGrams);
  if (value === null || value <= 0) return 'invalid';
  return mode === 'servings' ? { servings: value } : { grams: value };
}

/**
 * Kutudaki değer açılışta önerilen (yuvarlanmış) değerle aynıysa kullanıcı alanı değiştirmemiştir: kayıtlı
 * değer döner, yuvarlanmış değerle ezilmez (kalem düzenleme ekranındaki kuralın aynısı).
 */
function editedValue(text: string, saved: number | undefined, parse: (text: string) => number | null): number | null {
  const value = parse(text);
  if (saved === undefined || value === null) return value;
  return value === parse(toInputText(saved)) ? saved : value;
}

/** Kayıtlı tarif → düzenleme formu. */
export function toRecipeForm(recipe: NewRecipeFood, nextKey: () => string): RecipeForm {
  const portion = recipe.portion;
  return {
    name: recipe.name,
    ingredients: recipe.ingredients.map(({ grams, ...ingredient }) => ({
      key: nextKey(),
      ingredient,
      gramsText: toInputText(grams),
      savedGrams: grams,
    })),
    cookedText: recipe.cookedGrams === null ? '' : toInputText(recipe.cookedGrams),
    portionMode: portion === null ? 'none' : 'servings' in portion ? 'servings' : 'grams',
    portionText: portion === null ? '' : toInputText('servings' in portion ? portion.servings : portion.grams),
    savedCookedGrams: recipe.cookedGrams ?? undefined,
    savedPortion: portion ?? undefined,
  };
}
