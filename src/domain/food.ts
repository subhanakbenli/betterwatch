import type { Nutrients } from './nutrition';

export interface Portion {
  /** Ör. "1 dilim", "1 su bardağı". */
  name: string;
  grams: number;
  /** Gram bir kaynaktan değil varsayımdan geliyorsa true; bu porsiyonla hesaplanan kalem "tahmini" olur. */
  estimated?: boolean;
}

export interface FoodSource {
  /** Ör. "USDA FoodData Central", "kullanıcı". */
  name: string;
  /** Kaynaktaki kayıt kimliği. */
  id: string;
}

export interface Food {
  /** Kalıcı kimlik: günlük kayıtları bu kimliğe başvurur, değişmemeli. */
  id: string;
  name: string;
  nameEn?: string;
  aliases: string[];
  per100g: Nutrients;
  portions: Portion[];
  source: FoodSource;
  /** Değerler tarif/tahmin tabanlıysa true; bu yemekten gelen kalemler "tahmini" gösterilir. */
  estimated: boolean;
}
