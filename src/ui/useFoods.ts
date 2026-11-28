import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { getCatalogIndex } from '../data/catalog';
import { listCustomFoods } from '../data/customFoodRepository';
import type { Food } from '../domain/food';
import { indexFoods, type IndexedFood } from '../domain/foodSearch';
import { reportError } from './reportError';
import { useDatabase } from './useDatabase';

export interface Foods {
  index: IndexedFood[];
  findFood: (id: string) => Food | null;
}

/** Gömülü katalog + kullanıcının kendi yemekleri. Ekran her öne geldiğinde kendi yemekleri yeniden okunur. */
export function useFoods(): Foods {
  const db = useDatabase();
  const [customIndex, setCustomIndex] = useState<IndexedFood[]>([]);

  useFocusEffect(
    useCallback(() => {
      listCustomFoods(db)
        .then((foods) => setCustomIndex(indexFoods(foods)))
        .catch(reportError);
    }, [db]),
  );

  return useMemo(() => {
    const index = [...customIndex, ...getCatalogIndex()];
    const byId = new Map(index.map((item) => [item.food.id, item.food]));
    return { index, findFood: (id: string) => byId.get(id) ?? null };
  }, [customIndex]);
}
