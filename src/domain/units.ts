import type { Food, Portion } from './food';
import { leadingAmount } from './quantity';
import { searchKey } from './text';

export type Unit =
  | 'g'
  | 'kg'
  | 'ml'
  | 'l'
  | 'piece'
  | 'slice'
  | 'plate'
  | 'bowl'
  | 'portion'
  | 'water_glass'
  | 'tea_glass'
  | 'tablespoon'
  | 'dessert_spoon'
  | 'teaspoon'
  | 'ladle'
  | 'handful';

type HouseholdUnit = Exclude<Unit, 'g' | 'kg' | 'ml' | 'l'>;

/**
 * Yazılan birim → birim. Anahtarlar `searchKey` biçiminde (küçük harf, Türkçe harfsiz).
 * İyelik ekli biçimler ("bardağı", "kaşığı") de yazılır çünkü "1 su bardağı süt" diye yazılır.
 */
export const UNIT_ALIASES: Record<string, Unit> = {
  g: 'g', gr: 'g', gram: 'g',
  kg: 'kg', kilo: 'kg', kilogram: 'kg',
  ml: 'ml', mililitre: 'ml',
  l: 'l', lt: 'l', litre: 'l',
  adet: 'piece', tane: 'piece',
  dilim: 'slice', dilimi: 'slice',
  tabak: 'plate', tabagi: 'plate',
  kase: 'bowl', kasesi: 'bowl',
  porsiyon: 'portion', porsiyonu: 'portion',
  bardak: 'water_glass', bardagi: 'water_glass',
  'su bardagi': 'water_glass', 'su bardak': 'water_glass',
  'cay bardagi': 'tea_glass', 'cay bardak': 'tea_glass',
  kasik: 'tablespoon', kasigi: 'tablespoon',
  'yemek kasigi': 'tablespoon', 'yemek kasik': 'tablespoon',
  'tatli kasigi': 'dessert_spoon', 'tatli kasik': 'dessert_spoon',
  'cay kasigi': 'teaspoon', 'cay kasik': 'teaspoon',
  kepce: 'ladle', kepcesi: 'ladle',
  avuc: 'handful',
};

/**
 * Yemeğin kendi porsiyonu yoksa kullanılan kaba ev ölçüsü varsayımları (gram).
 * Bir kaynağa dayanmaz; bu yüzden bunlarla hesaplanan kalem her zaman "tahmini" işaretlenir.
 */
export const DEFAULT_UNIT_GRAMS: Record<HouseholdUnit, number> = {
  piece: 50,
  slice: 30,
  plate: 250,
  bowl: 200,
  portion: 200,
  water_glass: 200,
  tea_glass: 100,
  tablespoon: 15,
  dessert_spoon: 10,
  teaspoon: 5,
  ladle: 100,
  handful: 30,
};

/**
 * Birimin yemeğin porsiyon adlarında aranan kökleri (`searchKey` biçiminde), öncelik sırasıyla.
 * Kök kullanıldı ki "su bardağı" ile "su bardak" ya da "tabak" ile "tabağı" aynı porsiyonu bulsun.
 * Yalnız adın parantezden önceki kısmına bakılır: "1 standart porsiyon (2 küçük kepçe)" bir kepçe değildir.
 */
const PORTION_KEYWORDS: Record<HouseholdUnit, readonly string[]> = {
  piece: ['adet', 'tane'],
  slice: ['dilim'],
  plate: ['taba'],
  bowl: ['kase'],
  portion: ['porsiyon', 'servis'],
  water_glass: ['su barda'],
  tea_glass: ['cay barda'],
  tablespoon: ['yemek kasi'],
  dessert_spoon: ['tatli kasi'],
  teaspoon: ['cay kasi'],
  ladle: ['kepce'],
  handful: ['avuc'],
};

/**
 * Birimin kendi porsiyonu yoksa denenen yakın ölçü. Bununla hesaplanan kalem "tahmini"dir: ör. TÜBER'in
 * "standart porsiyon"u bir diyet değişim birimidir, gerçek tabaktan küçüktür.
 */
const FALLBACK_KEYWORDS: Partial<Record<HouseholdUnit, readonly string[]>> = {
  plate: ['porsiyon'],
  portion: ['taba'],
};

/** Birimsiz miktar ("2 yumurta", "1 ayran") için aranan, "bir tane"yi karşılayan porsiyonlar, sırayla. */
const UNITLESS_KEYWORDS: readonly string[] = ['porsiyon', 'adet', 'tane', 'servis'];
/**
 * Bunlar yoksa su bardağı, o da yoksa ilk porsiyon. Kullanıcının "1 kaju" ile ne kastettiği bilinmediği için
 * bu gram tahminidir (istenen ölçü yokken başka porsiyona düşülen ev ölçüsüyle aynı ilke).
 */
const UNITLESS_FALLBACK_KEYWORDS: readonly string[] = ['su barda'];

/** Aynı birimin birden çok boyu varsa ("1 adet, büyük boy / orta boy", "1 dilim (orta)") orta boy tercih edilir. */
const PREFERRED_SIZE = 'orta';

/**
 * Birimsiz miktar bundan büyükse adet değil gram sayılır ("yoğurt 200" → 200 g, tahmini); bu ve altı
 * adet/porsiyondur ("2 yumurta", "12 zeytin"). 200 porsiyon yoğurt (≈ 41 kg) kimsenin kastettiği şey değildir.
 */
export const UNITLESS_GRAMS_THRESHOLD = 20;

export interface GramEstimate {
  grams: number;
  /** Gram varsayılan bir ölçüden geldiyse true. */
  estimated: boolean;
}

export function gramsForAmount(food: Food, amount: number, unit: Unit | null): GramEstimate {
  switch (unit) {
    case 'g':
      return { grams: amount, estimated: false };
    case 'kg':
      return { grams: amount * 1000, estimated: false };
    // Yoğunluk bilinmediği için 1 ml ≈ 1 g varsayılır; bu bir tahmindir.
    case 'ml':
      return { grams: amount, estimated: true };
    case 'l':
      return { grams: amount * 1000, estimated: true };
    case null:
      return amount > UNITLESS_GRAMS_THRESHOLD ? { grams: amount, estimated: true } : unitlessGrams(food, amount);
    default:
      return householdGrams(food, amount, unit);
  }
}

function unitlessGrams(food: Food, amount: number): GramEstimate {
  const own = findPortion(food.portions, UNITLESS_KEYWORDS);
  if (own) return portionGrams(own, amount);
  const fallback = findPortion(food.portions, UNITLESS_FALLBACK_KEYWORDS) ?? food.portions[0];
  return fallback ? { ...portionGrams(fallback, amount), estimated: true } : defaultGrams('portion', amount);
}

function householdGrams(food: Food, amount: number, unit: HouseholdUnit): GramEstimate {
  const own = findPortion(food.portions, PORTION_KEYWORDS[unit]);
  if (own) return portionGrams(own, amount);
  const fallback = findPortion(food.portions, FALLBACK_KEYWORDS[unit] ?? []);
  return fallback ? { ...portionGrams(fallback, amount), estimated: true } : defaultGrams(unit, amount);
}

function portionGrams(portion: Portion, amount: number): GramEstimate {
  return { grams: amount * gramsPerOne(portion), estimated: portion.estimated === true };
}

/** Yemeğin uygun porsiyonu yoksa kaba varsayılan; her zaman tahmini. */
function defaultGrams(unit: HouseholdUnit, amount: number): GramEstimate {
  return { grams: amount * DEFAULT_UNIT_GRAMS[unit], estimated: true };
}

/** "yarım porsiyon = 50 g" → bir porsiyon 100 g; adın başında miktar yoksa 1 sayılır. */
export function gramsPerOne(portion: Portion): number {
  const amount = leadingAmount(portion.name);
  return amount !== null && amount > 0 ? portion.grams / amount : portion.grams;
}

function findPortion(portions: readonly Portion[], keywords: readonly string[]): Portion | undefined {
  for (const keyword of keywords) {
    const matches = portions.filter((portion) => portionLabel(portion).includes(keyword));
    const portion = matches.find((match) => searchKey(match.name).includes(PREFERRED_SIZE)) ?? matches[0];
    if (portion) return portion;
  }
  return undefined;
}

function portionLabel(portion: Portion): string {
  return searchKey(portion.name.split('(')[0] ?? '');
}
