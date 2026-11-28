// Converts source household measures (USDA English labels) into Turkish portion entries.

const US_CUP_ML = 236.588; // US customary cup (8 US fl oz)
const US_TBSP_ML = 14.787;
const US_TSP_ML = 4.929;

const COUNT_UNITS = new Map([
  ['slice', 'dilim'], ['slices', 'dilim'], ['piece', 'parça'], ['pieces', 'parça'],
  ['fruit', 'adet'], ['unit', 'adet'], ['item', 'adet'], ['each', 'adet'], ['egg', 'adet'],
  ['steak', 'parça'], ['fillet', 'fileto'], ['chop', 'pirzola'], ['thigh', 'but'],
  ['drumstick', 'baget'], ['breast', 'göğüs'], ['wing', 'kanat'], ['leg', 'bacak'],
  ['patty', 'köfte'], ['cookie', 'adet'], ['cracker', 'adet'], ['bar', 'adet'],
  ['leaf', 'yaprak'], ['head', 'baş (bütün)'], ['ear', 'koçan'], ['stalk', 'sap'],
  ['clove', 'diş'], ['link', 'adet'], ['roll', 'adet'], ['muffin', 'adet'],
  ['pancake', 'adet'], ['biscuit', 'adet'], ['doughnut', 'adet'], ['scoop', 'top'],
  ['potato', 'adet'], ['onion', 'adet'], ['banana', 'adet'], ['tomatoes', 'adet'],
  ['tomato', 'adet'], ['olive', 'adet'], ['spear', 'adet'], ['sandwich', 'adet'],
  ['pita', 'adet'], ['tortilla', 'adet'], ['burger', 'adet'], ['bun', 'adet'],
  ['pepper', 'adet'], ['date', 'adet'], ['fig', 'adet'], ['nut', 'adet'], ['kernel', 'adet'],
  ['almond', 'adet'], ['cucumber', 'adet'], ['eggplant', 'adet'], ['wedge', 'dilim'],
  ['serving', 'servis (ABD)'], ['portion', 'porsiyon (ABD)'], ['half', 'yarım'],
]);

const SIZE_WORDS = new Map([
  ['extra large', 'çok büyük boy'], ['large', 'büyük boy'], ['medium', 'orta boy'], ['small', 'küçük boy'],
]);

const QUALIFIERS = new Map([
  ['chopped', 'doğranmış'], ['sliced', 'dilimlenmiş'], ['slices', 'dilimlenmiş'], ['diced', 'küp doğranmış'],
  ['shredded', 'rendelenmiş'], ['grated', 'rendelenmiş'], ['mashed', 'ezilmiş'], ['whole', 'bütün'],
  ['halves', 'yarım'], ['pieces', 'parça'], ['cooked', 'pişmiş'], ['unpacked', 'bastırılmamış'],
  ['packed', 'bastırılmış'], ['sifted', 'elenmiş'], ['crumbled', 'ufalanmış'], ['cubes', 'küp'],
  ['cubed', 'küp'], ['pureed', 'püre'], ['ground', 'öğütülmüş'], ['drained', 'süzülmüş'],
]);

// US packaging and weight units say nothing about Turkish household use.
const SKIP_UNITS = /^(oz|ounce|lb|pound|fl|quart|pint|gallon|cubic|inch|jar|package|can|container|bottle|packet|bag|box|carton|nlea|racc|milliliter|ml|g|gram|kg|tub|pouch|cup,? fluid)\b/;

function formatGrams(g) {
  return Math.round(g * 10) / 10;
}

function qualifierFrom(text) {
  for (const [en, tr] of QUALIFIERS) if (new RegExp(`\\b${en}\\b`).test(text)) return tr;
  return '';
}

function sizeFrom(text) {
  for (const [en, tr] of SIZE_WORDS) if (new RegExp(`\\b${en}\\b`).test(text)) return tr;
  return '';
}

/**
 * @param {number} amount   number of units in the source portion (e.g. 0.5 for "1/2 cup")
 * @param {string} unitText English unit + modifier, lower case (e.g. "cup, chopped", "medium (2-3/4\" dia)")
 * @param {number} grams    gram weight of `amount` units
 * @param {object} measures Turkish measure definitions in ml (suBardagi, yemekKasigi, ...)
 * @returns {{name: string, grams: number, src: string}[]}
 */
export function turkishPortions(amount, unitText, grams, measures) {
  if (!(grams > 0) || !(amount > 0)) return [];
  const text = unitText.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text || SKIP_UNITS.test(text)) return [];
  const perUnit = grams / amount;
  const q = qualifierFrom(text);
  const suffix = q ? `, ${q}` : '';

  if (/^cups?\b/.test(text)) {
    const mlToGram = perUnit / US_CUP_ML;
    return [
      { name: `1 su bardağı${suffix}`, grams: formatGrams(mlToGram * measures.suBardagi), src: 'usda-cup→tr' },
      { name: `1 çay bardağı${suffix}`, grams: formatGrams(mlToGram * measures.cayBardagi), src: 'usda-cup→tr' },
    ];
  }
  if (/^(tbsp|tablespoons?)\b/.test(text)) {
    const mlToGram = perUnit / US_TBSP_ML;
    return [
      { name: `1 yemek kaşığı${suffix}`, grams: formatGrams(mlToGram * measures.yemekKasigi), src: 'usda-tbsp→tr' },
      { name: `1 tatlı kaşığı${suffix}`, grams: formatGrams(mlToGram * measures.tatliKasigi), src: 'usda-tbsp→tr' },
    ];
  }
  if (/^(tsp|teaspoons?)\b/.test(text)) {
    const mlToGram = perUnit / US_TSP_ML;
    return [{ name: `1 çay kaşığı${suffix}`, grams: formatGrams(mlToGram * measures.cayKasigi), src: 'usda-tsp→tr' }];
  }

  const size = sizeFrom(text);
  const firstWord = text.split(/[ ,]/)[0];
  if (size && (firstWord === 'large' || firstWord === 'medium' || firstWord === 'small' || firstWord === 'extra')) {
    return [{ name: `1 adet, ${size}`, grams: formatGrams(perUnit), src: 'usda' }];
  }
  const word = [...COUNT_UNITS.keys()].find((k) => firstWord === k || firstWord === `${k}s`);
  if (word) {
    const tail = size ? `, ${size}` : '';
    return [{ name: `1 ${COUNT_UNITS.get(word)}${tail}`, grams: formatGrams(perUnit), src: 'usda' }];
  }
  return [];
}

// A cup or spoon weight is only a volume measure of the food when it weighs that food in that state.
// "1 cup, dry, yields 528 g" is the cooked weight that one cup of DRY couscous gives; "1 cup, with pits, yields" and
// "1 cup, in shell, edible yield" likewise weigh the edible part of a cup of something else. A count unit with a
// yield ("1 ear yields 102 g") is the edible part of one item, which is exactly what a count portion means, so it
// stays, as do "1 piece/steak/chop (yield from ... raw meat)" (a cooked piece of meat). Only the abstract "unit" with a
// weight yield ("unit (yield from 1 lb ready-to-cook chicken)" = 52 g of breast meat) is not an item, so it would
// become a misleading "1 adet". A bracketed note such as
// "1/3 cup (makes 1 cup reconstituted milk)" still weighs the measured volume, so only text outside brackets counts
// for yields.
const VOLUME_UNIT = /^(\d[\d/ .]*\s+)?(cups?|tbsp|tablespoons?|tsp|teaspoons?)\b/;
const YIELD_WORDS = /\b(yields?|makes)\b/;
const UNIT_YIELD_FROM = /^(\d[\d/ .]*\s+)?units?\b.*\byield from\b/;
// A dry/unprepared cup on a cooked/prepared food weighs another state of the food than the record describes.
const RAW_STATE_WORDS = /\b(dry|unprepared|uncooked|powder)\b/;
const PREPARED_FOOD = /\b(cooked|prepared|boiled|brewed|reconstituted)\b/i;
const UNPREPARED_FOOD = /\b(unprepared|uncooked|raw)\b/i;

/**
 * Why a source household measure must not become a Turkish portion (null = usable).
 * @param {string} unitText        English unit + modifier as in the source, brackets included
 * @param {string} foodDescription USDA description of the food the portion belongs to
 */
export function conversionMeasureReason(unitText, foodDescription) {
  const text = unitText.toLowerCase().trim();
  const outsideBrackets = text.replace(/\([^)]*\)/g, ' ');
  if (UNIT_YIELD_FROM.test(text)) return "'unit' = ağırlıktan verim (yield from), adet değil";
  // "1 fruit yields 86 g" on orange juice is the juice of one orange, not one item of juice.
  if (/\bjuice\b/i.test(foodDescription) && YIELD_WORDS.test(outsideBrackets)) return 'meyveden çıkan meyve suyu (fruit yields)';
  if (!VOLUME_UNIT.test(text)) return null;
  if (YIELD_WORDS.test(outsideBrackets)) return 'hacim değil, verim ölçüsü (yields)';
  const preparedFood = PREPARED_FOOD.test(foodDescription) && !UNPREPARED_FOOD.test(foodDescription);
  if (preparedFood && RAW_STATE_WORDS.test(text)) return 'kuru/hazırlanmamış hacim, pişmiş/hazırlanmış kayıtta';
  return null;
}

/** Parses FNDDS portion descriptions like "1 cup", "1/2 sandwich", "Quantity not specified". */
export function parseFnddsPortion(description) {
  const d = description.trim();
  if (/^quantity not specified/i.test(d)) return { amount: 1, unit: 'portion' };
  const m = d.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s+(.*)$/);
  if (!m) return null;
  const amountText = m[1];
  let amount;
  if (amountText.includes(' ')) {
    const [whole, frac] = amountText.split(/\s+/);
    const [a, b] = frac.split('/').map(Number);
    amount = Number(whole) + a / b;
  } else if (amountText.includes('/')) {
    const [a, b] = amountText.split('/').map(Number);
    amount = a / b;
  } else amount = Number(amountText);
  return { amount, unit: m[2] };
}

const VOLUME_PREFIXES = [
  ['1 su bardağı', 'suBardagi'], ['1 çay bardağı', 'cayBardagi'], ['1 yemek kaşığı', 'yemekKasigi'],
  ['1 tatlı kaşığı', 'tatliKasigi'], ['1 çay kaşığı', 'cayKasigi'],
];

/** Volume (mL) of a Turkish household portion such as "1 su bardağı, doğranmış"; null if it is not a volume. */
export function volumeMlOf(portionName, measures) {
  const match = VOLUME_PREFIXES.find(([prefix]) => portionName === prefix || /^[ ,(]/.test(portionName.slice(prefix.length)) && portionName.startsWith(prefix));
  return match ? measures[match[1]] : null;
}

/** Removes duplicate portion names, keeping the first. */
export function dedupePortions(portions) {
  const seen = new Set();
  return portions.filter((p) => (seen.has(p.name) ? false : (seen.add(p.name), true)));
}
