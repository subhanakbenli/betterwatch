import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  addRecipeFood,
  CUSTOM_FOOD_ID_PREFIX,
  deleteCustomFood,
  getRecipe,
  updateRecipeFood,
  type NewRecipeFood,
} from '../src/data/customFoodRepository';
import type { Food } from '../src/domain/food';
import { formatAmount } from '../src/domain/numberFormat';
import { isCookedWeightImplausible, totalIngredientGrams } from '../src/domain/recipe';
import { AppText } from '../src/ui/components/AppText';
import { Button } from '../src/ui/components/Button';
import { Card } from '../src/ui/components/Card';
import { FoodSearch } from '../src/ui/components/FoodSearch';
import { Screen } from '../src/ui/components/Screen';
import { SegmentedControl } from '../src/ui/components/SegmentedControl';
import { TextField } from '../src/ui/components/TextField';
import { confirm } from '../src/ui/confirm';
import { IngredientList } from '../src/ui/recipe/IngredientList';
import {
  EMPTY_RECIPE_FORM,
  ingredientFromFood,
  parseCookedGrams,
  parsePortion,
  toNewRecipe,
  toRecipeForm,
  validIngredients,
  type PortionMode,
  type RecipeForm,
} from '../src/ui/recipe/recipeForm';
import { RecipeSummary } from '../src/ui/recipe/RecipeSummary';
import { reportError } from '../src/ui/reportError';
import { useDatabase } from '../src/ui/useDatabase';
import { useFoods } from '../src/ui/useFoods';

const PORTION_OPTIONS = [
  { value: 'none', label: 'Porsiyon yok' },
  { value: 'servings', label: 'Kaç porsiyon' },
  { value: 'grams', label: '1 porsiyon kaç g' },
] as const;

const PORTION_LABELS: Record<Exclude<PortionMode, 'none'>, { label: string; placeholder: string }> = {
  servings: { label: 'Tarif kaç porsiyon', placeholder: 'ör. 4' },
  grams: { label: '1 porsiyon (g)', placeholder: 'ör. 250' },
};

export default function RecipeScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const rowId = params.id ? Number(params.id) : null;
  const db = useDatabase();
  const { index } = useFoods();
  const [form, setForm] = useState<RecipeForm>(EMPTY_RECIPE_FORM);
  const [searching, setSearching] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const keyCounter = useRef(0);
  const nextKey = () => String(++keyCounter.current);

  useEffect(() => {
    if (rowId === null) return;
    getRecipe(db, rowId)
      .then((recipe) => recipe && setForm(toRecipeForm(recipe, () => String(++keyCounter.current))))
      .catch(reportError);
  }, [db, rowId]);

  // Tarif kendisinin malzemesi olamaz.
  const ingredientIndex = useMemo(
    () => (rowId === null ? index : index.filter((item) => item.food.id !== `${CUSTOM_FOOD_ID_PREFIX}${rowId}`)),
    [index, rowId],
  );

  const addIngredient = (food: Food) => {
    const key = nextKey();
    setForm({ ...form, ingredients: [...form.ingredients, { key, ingredient: ingredientFromFood(food), gramsText: '' }] });
    setFocusKey(key);
    setSearching(false);
  };
  const changeGrams = (key: string, gramsText: string) =>
    setForm({ ...form, ingredients: form.ingredients.map((draft) => (draft.key === key ? { ...draft, gramsText } : draft)) });
  const removeIngredient = (key: string) =>
    setForm({ ...form, ingredients: form.ingredients.filter((draft) => draft.key !== key) });

  const save = async () => {
    const recipe = toNewRecipe(form);
    if (typeof recipe === 'string') {
      Alert.alert('Eksik bilgi', recipe);
      return;
    }
    if (isCookedWeightImplausible(recipe.ingredients, recipe.cookedGrams) && !(await confirmCookedWeight(recipe))) return;
    await (rowId === null ? addRecipeFood(db, recipe) : updateRecipeFood(db, rowId, recipe));
    router.back();
  };
  const remove = async () => {
    if (rowId === null) return;
    const message = `${form.name} silinsin mi? Geçmiş günlük kayıtların değişmez.`;
    if (!(await confirm('Tarifi sil', message, 'Sil', true))) return;
    await deleteCustomFood(db, rowId);
    router.back();
  };

  const summary = toSummaryInput(form);
  const portionField = form.portionMode === 'none' ? null : PORTION_LABELS[form.portionMode];

  return (
    <Screen>
      <Stack.Screen options={{ title: rowId === null ? 'Kendi tarifini ekle' : 'Tarifi düzenle' }} />
      <Card>
        <TextField
          label="Tarif adı"
          placeholder="ör. Annemin kuru fasulyesi"
          value={form.name}
          onChangeText={(name) => setForm({ ...form, name })}
        />
        <AppText variant="small">
          Her malzemeyi seçtiğin kayda uygun gramla gir (ör. &quot;kuru&quot; bir kayıt seçtiysen kuru gramı). Su da bir
          malzeme: aramada &quot;su&quot; yaz (0 kcal).
        </AppText>
      </Card>
      <Card>
        <AppText variant="title">Malzemeler</AppText>
        <IngredientList drafts={form.ingredients} focusKey={focusKey} onChangeGrams={changeGrams} onRemove={removeIngredient} />
        {searching ? (
          <>
            <FoodSearch index={ingredientIndex} onSelect={addIngredient} />
            <Button title="Vazgeç" variant="secondary" onPress={() => setSearching(false)} />
          </>
        ) : (
          <Button title="Malzeme ekle" variant="secondary" onPress={() => setSearching(true)} />
        )}
      </Card>
      <Card>
        <TextField
          label="Pişmiş toplam ağırlık (g, isteğe bağlı)"
          placeholder="boşsa malzemelerin toplamı"
          value={form.cookedText}
          onChangeText={(cookedText) => setForm({ ...form, cookedText })}
          keyboardType="decimal-pad"
        />
        <AppText variant="small">
          Pişince tencereyi tartarsan (tencerenin darasını düşerek) sonuç daha doğru olur: su buharlaşınca 100 g&apos;daki
          kalori artar.
        </AppText>
        <SegmentedControl
          options={PORTION_OPTIONS}
          value={form.portionMode}
          onChange={(portionMode) => setForm({ ...form, portionMode })}
        />
        {portionField ? (
          <TextField
            label={portionField.label}
            placeholder={portionField.placeholder}
            value={form.portionText}
            onChangeText={(portionText) => setForm({ ...form, portionText })}
            keyboardType="decimal-pad"
          />
        ) : null}
      </Card>
      {summary ? <RecipeSummary {...summary} /> : null}
      <Button title="Kaydet" onPress={() => save().catch(reportError)} />
      {rowId !== null ? <Button title="Sil" variant="danger" onPress={() => remove().catch(reportError)} /> : null}
    </Screen>
  );
}

function confirmCookedWeight(recipe: NewRecipeFood): Promise<boolean> {
  const cooked = formatAmount(recipe.cookedGrams ?? 0);
  const total = formatAmount(totalIngredientGrams(recipe.ingredients));
  const message =
    `Pişmiş ağırlık ${cooked} g, malzemelerin toplamı ${total} g. Pişince ağırlık genelde bu kadar değişmez; ` +
    'yazım hatası olabilir (ör. 1.200 yerine 1,2). 100 g değerleri bu ağırlığa göre hesaplanır.';
  return confirm('Pişmiş ağırlığı kontrol et', message, 'Yine de kaydet');
}

/** Önizleme yalnız bütün malzemelerin gramı ve pişmiş ağırlık geçerliyse gösterilir (yarım sonuç yanıltır). */
function toSummaryInput(form: RecipeForm) {
  const ingredients = validIngredients(form.ingredients);
  const cookedGrams = parseCookedGrams(form.cookedText, form.savedCookedGrams);
  if (ingredients.length === 0 || ingredients.length !== form.ingredients.length || cookedGrams === undefined) return null;
  const portion = parsePortion(form.portionMode, form.portionText, form.savedPortion);
  return { ingredients, cookedGrams, portion: portion === 'invalid' ? null : portion };
}
