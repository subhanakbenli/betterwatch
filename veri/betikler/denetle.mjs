#!/usr/bin/env node
// Sanity checks for veri/islenmis/foods.json. Usage: node veri/betikler/denetle.mjs [--liste]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { volumeMlOf } from './lib/porsiyon.mjs';
import { searchKey } from './lib/metin.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.resolve(HERE, '..', 'islenmis', 'foods.json');
const SHOW_LIST = process.argv.includes('--liste');
const { meta, foods } = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const DEFAULT_WORDS = JSON.parse(fs.readFileSync(path.join(HERE, 'varsayilan-kelimeler.json'), 'utf8')).kelimeler;

const countBy = (arr, key) => arr.reduce((m, x) => m.set(key(x), (m.get(key(x)) || 0) + 1), new Map());
const MACROS = ['kcal', 'protein', 'carbs', 'fat'];

// EU/FAO general factors; carbs here are available carbohydrate, fibre counted at 2 kcal/g.
function atwaterKcal(p) {
  return 4 * p.protein + 4 * p.carbs + 9 * p.fat + 2 * (p.fiber ?? 0) + 7 * (p.alcohol ?? 0);
}

const missing = foods.filter((f) => MACROS.some((k) => f.per100g[k] == null));
const fiberMissing = foods.filter((f) => f.per100g.fiber == null);
const negative = foods.filter((f) => Object.values(f.per100g).some((v) => v != null && v < 0));
const overMass = foods.filter((f) => {
  const p = f.per100g;
  return (p.protein ?? 0) + (p.carbs ?? 0) + (p.fat ?? 0) + (p.fiber ?? 0) + (p.alcohol ?? 0) > 105;
});
const deviation = foods
  .filter((f) => !MACROS.some((k) => f.per100g[k] == null))
  .map((f) => ({ f, calc: atwaterKcal(f.per100g) }))
  .filter(({ f, calc }) => Math.abs(f.per100g.kcal - calc) > 20 && Math.abs(f.per100g.kcal - calc) / Math.max(f.per100g.kcal, calc, 1) > 0.2);

const idDup = [...countBy(foods, (f) => f.id)].filter(([, n]) => n > 1);
const norm = (s) => s.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
const nameDup = [...countBy(foods, (f) => norm(f.name))].filter(([, n]) => n > 1);
const valueDup = [...countBy(foods, (f) => `${norm(f.name)}|${JSON.stringify(f.per100g)}`)].filter(([, n]) => n > 1);
const badPortions = foods.filter((f) => f.portions.some((p) => !(p.grams > 0)));
const withPortions = foods.filter((f) => f.portions.length > 0);

// Volume portions: grams per mL. Densest common foods are honey/molasses (~1.4) and table salt (~1.2); uret.mjs
// drops anything above 1.5. The lightest real ones are popcorn (~0.034, USDA 1 cup = 8 g) and freeze-dried herbs
// (~0.01-0.03), so values below 0.05 are listed for review, not treated as errors.
const MAX_DENSITY = 1.5;
const REVIEW_DENSITY = 0.05;
const volumePortions = foods.flatMap((f) => f.portions
  .map((p) => ({ f, p, ml: volumeMlOf(p.name, meta.measuresMl) }))
  .filter((x) => x.ml != null)
  .map((x) => ({ ...x, density: x.p.grams / x.ml })));
const tooDense = volumePortions.filter((x) => x.density > MAX_DENSITY);
const veryLight = volumePortions.filter((x) => x.density < REVIEW_DENSITY);
// A plain cup of a cooked food cannot weigh much more than its "cooked" cup (V-01: "1 cup dry, yields" as a cup).
const cupContradiction = foods.filter((f) => {
  const plain = f.portions.find((p) => p.name === '1 su bardağı');
  const cooked = f.portions.find((p) => p.name.startsWith('1 su bardağı, pişmiş'));
  return plain && cooked && plain.grams > 1.4 * cooked.grams;
});

// Same exact search name on several records: the app ranks them by name length and catalogue order, so the
// result for that word is accidental. Groups made only of English names are left out (Turkish users do not type them).
const recordsByKey = new Map();
for (const f of foods) {
  const keys = new Map();
  const add = (text, turkish) => { const k = text && searchKey(text); if (k) keys.set(k, keys.get(k) || turkish); };
  add(f.name, f.nameLang === 'tr');
  add(f.nameEn, false);
  for (const a of f.aliases) add(a, true);
  for (const [k, turkish] of keys) recordsByKey.set(k, [...(recordsByKey.get(k) || []), { f, turkish }]);
}
const sharedExact = [...recordsByKey].filter(([, list]) => list.length > 1 && list.some((x) => x.turkish));
const foodById = new Map(foods.map((f) => [f.id, f]));
const defaultWordErrors = DEFAULT_WORDS.flatMap(({ kelime, id }) => {
  const list = recordsByKey.get(searchKey(kelime)) || [];
  return list.length === 1 && list[0].f.id === id ? [] : [`${kelime} → ${id}: tam eşleşen ${list.map((x) => x.f.id).join(', ') || 'yok'}`];
});

// Portion the app takes for "1 <word>" with no unit (src/domain/units.ts UNITLESS_KEYWORDS; keep in step).
const UNITLESS_KEYWORDS = ['porsiyon', 'adet', 'tane', 'servis', 'su barda'];
function unitlessPortion(food) {
  const label = (p) => searchKey(p.name.split('(')[0]);
  for (const k of UNITLESS_KEYWORDS) {
    const matches = food.portions.filter((p) => label(p).includes(k));
    const found = matches.find((p) => label(p).includes('orta')) ?? matches[0];
    if (found) return found;
  }
  return food.portions[0];
}

const line = (label, value) => console.log(`${label.padEnd(52)} ${value}`);
console.log(`Dosya: ${FILE} (${(fs.statSync(FILE).size / 1024 / 1024).toFixed(2)} MB)`);
line('Toplam kayıt', foods.length);
for (const [db, n] of countBy(foods, (f) => f.source.db)) line(`  kaynak ${db}`, n);
for (const [k, n] of countBy(foods, (f) => f.kind)) line(`  tür ${k}`, n);
line('Türkçe adlı kayıt', foods.filter((f) => f.nameLang === 'tr').length);
line('Porsiyonu olan kayıt', withPortions.length);
line('Toplam porsiyon satırı', foods.reduce((s, f) => s + f.portions.length, 0));
line('kcal/protein/karbonhidrat/yağdan biri boş', missing.length);
line('Lif boş (bilinmiyor)', fiberMissing.length);
line('Negatif değer', negative.length);
line('P+K+Y+lif+alkol > 105 g/100 g', overMass.length);
line('Atwater sapması > %20 ve > 20 kcal', deviation.length);
for (const [db, n] of countBy(deviation, (d) => d.f.source.db)) line(`  sapma ${db}`, n);
line('Yinelenen id', idDup.length);
line('Aynı ad (normalize)', nameDup.length);
line('Aynı ad + aynı değerler', valueDup.length);
line('Gramı ≤ 0 olan porsiyon', badPortions.length);
line(`Hacim porsiyonu (bardak/kaşık) satırı`, volumePortions.length);
line(`  yoğunluk > ${MAX_DENSITY} g/mL (hata)`, tooDense.length);
line(`  yoğunluk < ${REVIEW_DENSITY} g/mL (incelenecek)`, veryLight.length);
line('"1 su bardağı" > 1,4 × "1 su bardağı, pişmiş"', cupContradiction.length);
line('Aynı tam arama adı birden çok kayıtta', sharedExact.length);
line('Varsayılan kelime', DEFAULT_WORDS.length);
line('  hedefinden başka kayda da tam eşleşen / hedefsiz', defaultWordErrors.length);

if (SHOW_LIST) {
  console.log('\nAtwater sapmaları (ilk 40, |fark| büyükten küçüğe):');
  for (const { f, calc } of deviation.sort((a, b) => Math.abs(b.f.per100g.kcal - b.calc) - Math.abs(a.f.per100g.kcal - a.calc)).slice(0, 40)) {
    console.log(`  ${f.id.padEnd(22)} yazan ${String(f.per100g.kcal).padStart(4)} hesap ${calc.toFixed(0).padStart(4)}  ${f.nameEn || f.name}`);
  }
  console.log('\nAynı ad (ilk 20):');
  for (const [n, c] of nameDup.slice(0, 20)) console.log(`  ${c}× ${n}`);
  console.log('\nBoş makrolu kayıtlar:');
  for (const f of missing) console.log(`  ${f.id} ${f.name} ${JSON.stringify(f.per100g)}`);
  console.log('\nP+K+Y > 105:');
  for (const f of overMass) console.log(`  ${f.id} ${f.name} ${JSON.stringify(f.per100g)}`);
  const showVolume = (x) => `  ${x.density.toFixed(3)} g/mL  ${x.f.id.padEnd(16)} ${x.p.name} = ${x.p.grams} g  ${x.f.nameEn || x.f.name}`;
  console.log(`\nHacim porsiyonu, yoğunluk > ${MAX_DENSITY} g/mL:`);
  tooDense.forEach((x) => console.log(showVolume(x)));
  console.log(`\nHacim porsiyonu, yoğunluk < ${REVIEW_DENSITY} g/mL (incele):`);
  veryLight.sort((a, b) => a.density - b.density).forEach((x) => console.log(showVolume(x)));
  console.log('\n"1 su bardağı" ile "1 su bardağı, pişmiş" çelişkisi:');
  for (const f of cupContradiction) console.log(`  ${f.id} ${f.name}`);
  console.log('\nAynı tam arama adı birden çok kayıtta:');
  for (const [k, list] of sharedExact) console.log(`  ${k.padEnd(24)} ${list.map((x) => x.f.id).join(' ')}`);
  console.log('\nVarsayılan kelime hataları:');
  defaultWordErrors.forEach((e) => console.log(`  ${e}`));
  console.log('\nVarsayılan kelimeler: birimsiz "1 <kelime>" yazınca seçilen porsiyon:');
  for (const { kelime, id } of DEFAULT_WORDS) {
    const f = foodById.get(id);
    const p = f && unitlessPortion(f);
    console.log(`  ${kelime.padEnd(20)} ${id.padEnd(22)} ${p ? `${p.name} = ${p.grams} g` : 'porsiyon yok (uygulama varsayılanı)'}`);
  }
}
