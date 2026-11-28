import type { NewCustomFood } from '../data/customFoodRepository';
import type { Food } from '../domain/food';
import { parseDecimal, toInputText } from '../domain/numberFormat';
import { parsePositiveGrams } from './gramsInput';

/** Kendi yemeğini ekle formu; değerler giriş kutusundaki metindir. */
export interface CustomFoodForm {
  name: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  portionName: string;
  portionGrams: string;
}

export const EMPTY_CUSTOM_FOOD_FORM: CustomFoodForm = {
  name: '',
  kcal: '',
  protein: '',
  carbs: '',
  fat: '',
  fiber: '',
  portionName: '',
  portionGrams: '',
};

/** Kayıtlı yemek → form (değerler giriş kutusu biçiminde). */
export function toCustomFoodForm(food: Food): CustomFoodForm {
  const portion = food.portions[0];
  return {
    name: food.name,
    kcal: toInputText(food.per100g.kcal),
    protein: toInputText(food.per100g.protein),
    carbs: toInputText(food.per100g.carbs),
    fat: toInputText(food.per100g.fat),
    fiber: food.per100g.fiber === undefined ? '' : toInputText(food.per100g.fiber),
    portionName: portion?.name ?? '',
    portionGrams: portion ? toInputText(portion.grams) : '',
  };
}

/**
 * Geçerliyse yeni yemek, değilse kullanıcıya gösterilecek hata metni. Besin değerleri (100 g başına)
 * `parseDecimal` ile okunur ("1.200" orada binlik değildir); porsiyon gramı bütün gram kutularının kuralıyla.
 */
export function toNewCustomFood(form: CustomFoodForm): NewCustomFood | string {
  const name = form.name.trim();
  if (!name) return 'Yemeğin adını yaz.';
  const [kcal, protein, carbs, fat] = [form.kcal, form.protein, form.carbs, form.fat].map(parseDecimal);
  if (kcal == null || protein == null || carbs == null || fat == null) {
    return 'Kalori, protein, karbonhidrat ve yağ için sayı gir (bilmiyorsan 0).';
  }
  const fiber = form.fiber.trim() ? parseDecimal(form.fiber) : undefined;
  if (fiber === null) return 'Lif için geçerli bir sayı gir ya da boş bırak.';
  const portion = toPortion(form.portionName, form.portionGrams);
  if (portion === 'invalid') return 'Porsiyon için hem ad hem gram gir (gram 0\'dan büyük) ya da ikisini de boş bırak.';
  return { name, per100g: { kcal, protein, carbs, fat, fiber }, portion };
}

function toPortion(nameText: string, gramsText: string): NewCustomFood['portion'] | 'invalid' {
  const name = nameText.trim();
  if (!name && !gramsText.trim()) return null;
  const grams = parsePositiveGrams(gramsText);
  if (!name || grams === null) return 'invalid';
  return { name, grams };
}
