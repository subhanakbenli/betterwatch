import { formatAmount, formatKcal } from '../../domain/numberFormat';
import { nutrientsForGrams } from '../../domain/nutrition';
import {
  isRecipeEstimated,
  recipePer100g,
  recipePortionGrams,
  recipeWeight,
  totalIngredientGrams,
  type RecipeIngredient,
  type RecipePortion,
} from '../../domain/recipe';
import { AppText } from '../components/AppText';
import { Badge } from '../components/Badge';
import { Card } from '../components/Card';

interface Props {
  ingredients: readonly RecipeIngredient[];
  cookedGrams: number | null;
  portion: RecipePortion;
}

/** Kaydetmeden önce hesabın sonucu: kullanıcı neyin kaydedileceğini görür. */
export function RecipeSummary({ ingredients, cookedGrams, portion }: Props) {
  const per100g = recipePer100g(ingredients, cookedGrams);
  if (!per100g) return null;
  const weight = recipeWeight(ingredients, cookedGrams);
  const portionGrams = recipePortionGrams(weight, portion);
  return (
    <Card>
      <AppText variant="title">Sonuç</AppText>
      <AppText variant="small">
        Malzemeler {formatAmount(totalIngredientGrams(ingredients))} g · hesapta kullanılan ağırlık {formatAmount(weight)} g
        {cookedGrams === null ? ' (pişmiş ağırlık girilmedi, malzeme toplamı)' : ' (pişmiş)'}
      </AppText>
      <AppText>
        100 g: {formatKcal(per100g.kcal)} kcal · P {formatAmount(per100g.protein)} g · K {formatAmount(per100g.carbs)} g · Y{' '}
        {formatAmount(per100g.fat)} g
      </AppText>
      {portionGrams !== null ? (
        <AppText>
          1 porsiyon ({formatAmount(portionGrams)} g): {formatKcal(nutrientsForGrams(per100g, portionGrams).kcal)} kcal
        </AppText>
      ) : null}
      {isRecipeEstimated(ingredients) ? (
        <>
          <Badge label="tahmini" color="warning" />
          <AppText variant="small">
            Gramlar senin ölçün, ama &quot;tahmini&quot; işaretli bir malzemenin değerleri tahmin; bu yüzden tarif de tahmini
            gösterilir.
          </AppText>
        </>
      ) : null}
    </Card>
  );
}
