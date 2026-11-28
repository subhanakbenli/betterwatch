#!/usr/bin/env node
// Builds veri/islenmis/foods.json from the raw downloads in veri/ham/ (see indir.sh).
// Usage: nice -n 15 node --max-old-space-size=3000 veri/betikler/uret.mjs
// No dependencies. Reads data files only; never executes anything from veri/ham/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSheet } from './lib/xlsx.mjs';
import { turkishPortions, parseFnddsPortion, dedupePortions, conversionMeasureReason, volumeMlOf } from './lib/porsiyon.mjs';
import { searchKey } from './lib/metin.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VERI = path.resolve(HERE, '..');
const HAM = path.join(VERI, 'ham');
const OUT = path.join(VERI, 'islenmis', 'foods.json');

const FILES = {
  foundation: path.join(HAM, 'usda-fdc', 'FoodData_Central_foundation_food_json_2026-10-29.json'),
  srLegacy: path.join(HAM, 'usda-fdc', 'FoodData_Central_sr_legacy_food_json_2018-04.json'),
  fndds: path.join(HAM, 'usda-fdc', 'surveyDownload.json'),
  blsDir: path.join(HAM, 'bls', 'daten-xlsx'),
  cofidDir: path.join(HAM, 'cofid', 'xlsx'),
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const NAMES = readJson(path.join(HERE, 'turkce-adlar.json')).adlar;
const SELECTED = readJson(path.join(HERE, 'secilen-kayitlar.json'));
const MEASURES = readJson(path.join(HERE, 'porsiyon-olculeri.json'));
const RECIPES = readJson(path.join(HERE, 'tarifler.json'));
const DEFAULT_WORDS = readJson(path.join(HERE, 'varsayilan-kelimeler.json'));

/** Source portions left out on purpose; printed at the end so every drop is visible. */
const droppedPortions = [];

// Categories that are branded, regional (non-Turkish) or not adult food.
const EXCLUDED_USDA_CATEGORIES = new Set([
  'Baby Foods', 'Fast Foods', 'Restaurant Foods', 'American Indian/Alaska Native Foods',
]);
const NON_BRAND_CAPS = new Set(['USDA', "USDA'", "USDA'S", 'NFS', 'UHT', 'RTE', 'DHA', 'ARA']);
const BRAND_PREFIX = /^(Pillsbury|Kraft|Kellogg|General Mills|Keebler|Nabisco|Campbell|Oscar Mayer|Hormel|Kashi|Quaker|Post|Lean Cuisine|Healthy Choice|Stouffer|Archway|Mission|Martha White|Mars|Hershey|Nestle|Ovaltine|Pepperidge|Rice-A-Roni|Kentucky Fried|Burger King|Wendy|Taco Bell|Subway|Domino|Pizza Hut|Papa John|Little Caesars|Sbarro|Denny|Applebee|Olive Garden|Carrabba|T\.G\.I|On The Border|Cracker Barrel|Chick-fil|Popeyes|McDonald)/i;

const round = (x, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);

function isBranded(description) {
  if (BRAND_PREFIX.test(description)) return true;
  if (/[®™]/.test(description)) return true;
  const caps = description.match(/\b[A-Z][A-Z'&.]{2,}\b/g) || [];
  return caps.some((t) => !NON_BRAND_CAPS.has(t.toUpperCase()));
}

// ---------- USDA ----------

function usdaNutrient(food, ids) {
  for (const id of ids) {
    const n = food.foodNutrients.find((x) => x.nutrient && x.nutrient.id === id && typeof x.amount === 'number');
    if (n) return n.amount;
  }
  return null;
}

/** USDA "carbohydrate by difference" includes fibre; Turkish/EU labels show available carbohydrate. */
function usdaMacros(food, fallbackFiber = null) {
  const kcal = usdaNutrient(food, [1008, 2048, 2047]);
  const protein = usdaNutrient(food, [1003]);
  const fat = usdaNutrient(food, [1004, 1085]);
  const carbsByDifference = usdaNutrient(food, [1005, 1050]);
  // 2033 (AOAC 2011.25) also counts resistant starch (raw potato: 14.9 g), so it is not used.
  const ownFiber = usdaNutrient(food, [1079]);
  const fiberFromSr = ownFiber == null && fallbackFiber != null;
  const fiber = fiberFromSr ? fallbackFiber : ownFiber;
  const alcohol = usdaNutrient(food, [1018]);
  // By-difference values can be slightly negative for meat/fish (measurement noise).
  let carbs = carbsByDifference == null ? null : Math.max(0, carbsByDifference);
  let carbsIncludesFiber = false;
  if (carbs != null && fiber != null) carbs = Math.max(0, carbs - fiber);
  else if (carbs != null && carbs > 0) carbsIncludesFiber = true;
  return { kcal, protein, carbs, fat, fiber, alcohol, carbsIncludesFiber, fiberFromSr };
}

/** Source measure → Turkish portions, unless the measure weighs another state of the food (see porsiyon.mjs). */
function convertSourcePortion(food, amount, text, grams) {
  const portions = turkishPortions(amount, text, grams, MEASURES.olcuMl);
  const reason = portions.length ? conversionMeasureReason(text, food.description) : null;
  if (!reason) return portions;
  droppedPortions.push({ fdcId: food.fdcId, food: food.description, measure: `${amount} ${text} = ${grams} g`, reason });
  return [];
}

function usdaPortions(food) {
  const out = [];
  for (const p of food.foodPortions || []) {
    const unitName = p.measureUnit && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : '';
    const text = [unitName, p.modifier || ''].filter(Boolean).join(', ');
    const amount = p.amount || p.value || 1;
    out.push(...convertSourcePortion(food, amount, text, p.gramWeight));
  }
  return out;
}

function loadUsdaIngredients() {
  const foundation = readJson(FILES.foundation).FoundationFoods;
  const sr = readJson(FILES.srLegacy).SRLegacyFoods;
  const keep = (f) => !EXCLUDED_USDA_CATEGORIES.has(f.foodCategory?.description) && !isBranded(f.description);
  const byNdb = new Map();
  const stats = { foundationIn: foundation.length, srIn: sr.length, foundationNoKcal: 0, excluded: 0 };

  const srFiberByNdb = new Map();
  for (const f of sr) {
    srFiberByNdb.set(f.ndbNumber, usdaNutrient(f, [1079]));
    if (!keep(f)) { stats.excluded++; continue; }
    byNdb.set(f.ndbNumber, { food: f, db: 'usda-sr-legacy', portions: usdaPortions(f) });
  }
  for (const f of foundation) {
    if (!keep(f)) { stats.excluded++; continue; }
    const macros = usdaMacros(f);
    if (macros.kcal == null || macros.protein == null || macros.fat == null) { stats.foundationNoKcal++; continue; }
    const previous = byNdb.get(f.ndbNumber);
    const portions = dedupePortions([...usdaPortions(f), ...(previous ? previous.portions : [])]);
    byNdb.set(f.ndbNumber ?? `fdc${f.fdcId}`, { food: f, db: 'usda-foundation', portions });
  }

  const namesByNdb = new Map(NAMES.map((n) => [n.ndb, n]));
  const records = [];
  for (const [ndb, { food, db, portions }] of byNdb) {
    const m = usdaMacros(food, db === 'usda-foundation' ? srFiberByNdb.get(ndb) : null);
    if (m.kcal == null || m.protein == null || m.fat == null || m.carbs == null) continue;
    const tr = namesByNdb.get(ndb);
    records.push({
      id: `usda-${food.fdcId}`,
      name: tr ? tr.tr : food.description,
      nameLang: tr ? 'tr' : 'en',
      nameEn: food.description,
      aliases: tr ? tr.es : [],
      group: food.foodCategory?.description ?? null,
      kind: 'ingredient',
      per100g: per100g(m),
      source: { db, id: String(food.fdcId), ndb: food.ndbNumber ?? null },
      portions: dedupePortions(portions),
      ...usdaNotes(m),
    });
  }
  const missingNames = NAMES.filter((n) => !byNdb.has(n.ndb));
  if (missingNames.length) throw new Error(`Türkçe ad verilen ama tabloda olmayan NDB: ${missingNames.map((n) => n.ndb).join(', ')}`);
  return { records, stats };
}

function usdaNotes(m) {
  const notes = [];
  if (m.carbsIncludesFiber) notes.push('carbs: lif bilinmediği için fark yöntemiyle (lif dahil)');
  if (m.fiberFromSr) notes.push('fiber: aynı NDB numaralı SR Legacy kaydından');
  return notes.length ? { notes } : {};
}

function per100g(m) {
  const o = { kcal: round(m.kcal, 0), protein: round(m.protein), carbs: round(m.carbs), fat: round(m.fat), fiber: round(m.fiber) };
  if (m.alcohol > 0) o.alcohol = round(m.alcohol);
  return o;
}

function loadFndds() {
  const all = readJson(FILES.fndds).SurveyFoods;
  const byId = new Map(all.map((f) => [String(f.fdcId), f]));
  return SELECTED.fndds.map((sel) => {
    const f = byId.get(sel.id);
    if (!f) throw new Error(`FNDDS kaydı yok: ${sel.id}`);
    const m = usdaMacros(f);
    const portions = [];
    for (const p of f.foodPortions || []) {
      const parsed = parseFnddsPortion(p.portionDescription || '');
      if (parsed) portions.push(...convertSourcePortion(f, parsed.amount, parsed.unit, p.gramWeight));
    }
    return {
      id: `usda-${f.fdcId}`,
      name: sel.tr,
      nameLang: 'tr',
      nameEn: f.description,
      aliases: sel.es,
      group: f.wweiaFoodCategory?.wweiaFoodCategoryDescription ?? null,
      kind: 'dish',
      per100g: per100g(m),
      source: { db: 'usda-fndds-2021-2023', id: sel.id, foodCode: f.foodCode },
      portions: dedupePortions(portions.map((p) => ({ ...p, src: 'usda-fndds' + (p.src.includes('→') ? '→tr' : '') }))),
    };
  });
}

// ---------- BLS 4.0 ----------

function parseLabNumber(raw) {
  const v = String(raw ?? '').trim();
  if (v === '' || v === '-') return { value: null, note: null };
  // "TR" = Spuren (trace), like "<LOD": present below a measurable amount, so 0 is the source's own value.
  if (/^<\s*LOD$/i.test(v) || /^<\s*LOQ$/i.test(v) || /^TR$/i.test(v)) return { value: 0, note: v };
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? { value: n, note: null } : { value: null, note: v };
}

function loadBls() {
  const rows = readSheet(FILES.blsDir, 'BLS_4_0_Daten_2025_DE');
  const header = rows[0];
  const col = (code) => {
    const i = header.findIndex((h) => h.startsWith(`${code} `) && h.includes('/100g'));
    if (i < 0) throw new Error(`BLS sütunu yok: ${code}`);
    return i;
  };
  const c = { kcal: col('ENERCC'), protein: col('PROT625'), fat: col('FAT'), carbs: col('CHO'), fiber: col('FIBT'), alcohol: col('ALC') };
  const byCode = new Map(rows.slice(1).map((r) => [r[0], r]));
  return SELECTED.bls.map((sel) => {
    const r = byCode.get(sel.id);
    if (!r) throw new Error(`BLS kaydı yok: ${sel.id}`);
    const v = Object.fromEntries(Object.entries(c).map(([k, i]) => [k, parseLabNumber(r[i])]));
    const notes = Object.entries(v).filter(([, x]) => x.note).map(([k, x]) => `${k}: kaynakta "${x.note}"`);
    return {
      id: `bls-${sel.id}`,
      name: sel.tr,
      nameLang: 'tr',
      nameEn: r[2],
      aliases: [...sel.es, r[1]],
      group: null,
      kind: /^[XY]/.test(sel.id) ? 'dish' : 'ingredient',
      per100g: per100g(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.value]))),
      source: { db: 'bls-4.0', id: sel.id, nameDe: r[1] },
      portions: [],
      ...(notes.length ? { notes } : {}),
    };
  });
}

// ---------- CoFID 2021 ----------

function parseCofidNumber(raw) {
  const v = String(raw ?? '').trim();
  if (v === '' || v === 'N') return null; // N = present but not determined
  if (v === 'Tr') return 0; // trace
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function loadCofid() {
  const rows = readSheet(FILES.cofidDir, '1.3 Proximates');
  const codes = rows[1];
  const col = (code) => {
    const i = codes.indexOf(code);
    if (i < 0) throw new Error(`CoFID sütunu yok: ${code}`);
    return i;
  };
  const c = { kcal: col('KCALS'), protein: col('PROT'), fat: col('FAT'), carbs: col('CHO'), aoac: col('AOACFIB'), nsp: col('ENGFIB'), alcohol: col('ALCO') };
  const byCode = new Map(rows.slice(3).map((r) => [r[0], r]));
  return SELECTED.cofid.map((sel) => {
    const r = byCode.get(sel.id);
    if (!r) throw new Error(`CoFID kaydı yok: ${sel.id}`);
    const aoac = parseCofidNumber(r[c.aoac]);
    const nsp = parseCofidNumber(r[c.nsp]);
    const m = {
      kcal: parseCofidNumber(r[c.kcal]), protein: parseCofidNumber(r[c.protein]), fat: parseCofidNumber(r[c.fat]),
      carbs: parseCofidNumber(r[c.carbs]), fiber: aoac ?? nsp, alcohol: parseCofidNumber(r[c.alcohol]),
    };
    const notes = ['carbs: CoFID monosakkarit eşdeğeri (kullanılabilir karbonhidrat)'];
    if (aoac == null && nsp != null) notes.push('fiber: AOAC yok, NSP (Englyst) değeri');
    return {
      id: `cofid-${sel.id}`,
      name: sel.tr,
      nameLang: 'tr',
      nameEn: r[1],
      aliases: sel.es,
      group: null,
      kind: 'dish',
      per100g: per100g(m),
      source: { db: 'cofid-2021', id: sel.id },
      portions: [],
      notes,
    };
  });
}

// ---------- Recipe-based Turkish dishes ----------

// Animal products and fats have no dietary fibre; USDA often leaves it blank for them.
const FIBERLESS_GROUPS = new Set([
  'Dairy and Egg Products', 'Fats and Oils', 'Beef Products', 'Lamb, Veal, and Game Products', 'Poultry Products',
  'Pork Products', 'Finfish and Shellfish Products', 'Sausages and Luncheon Meats',
]);

function recipeFiber(food) {
  if (food.per100g.fiber != null) return food.per100g.fiber;
  if (FIBERLESS_GROUPS.has(food.group) || food.per100g.carbs <= 0.5) return 0;
  return null;
}

const unknownFiber = new Set();

function buildRecipes(byId) {
  const sum = (recipe) => {
    const total = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, alcohol: 0, grams: 0 };
    let fiberKnown = true;
    for (const ing of recipe.malzemeler) {
      total.grams += ing.g;
      if (ing.id === 'su' || ing.id === 'tuz') continue; // water and salt: 0 kcal
      const food = byId.get(ing.id);
      if (!food) throw new Error(`Tarif "${recipe.id}": malzeme yok: ${ing.id}`);
      const f = ing.g / 100;
      for (const k of ['kcal', 'protein', 'carbs', 'fat']) total[k] += food.per100g[k] * f;
      const fiber = recipeFiber(food);
      if (fiber == null) { fiberKnown = false; unknownFiber.add(ing.ad || ing.id); } else total.fiber += fiber * f;
    }
    const finalGrams = total.grams - (recipe.buharlasmaG || 0);
    const k = 100 / finalGrams;
    return {
      kcal: total.kcal * k, protein: total.protein * k, carbs: total.carbs * k, fat: total.fat * k,
      fiber: fiberKnown ? total.fiber * k : null, finalGrams,
    };
  };
  return RECIPES.tarifler.map((r) => {
    const s = sum(r);
    return {
      id: `tarif-${r.id}`,
      name: r.ad,
      nameLang: 'tr',
      nameEn: r.en || null,
      aliases: r.es || [],
      group: null,
      kind: 'dish',
      per100g: per100g(s),
      source: { db: 'tarif-hesabi', id: r.id },
      portions: [],
      estimate: {
        type: 'recipe',
        note: 'Tarif tabanlı tahmin: malzeme gramları varsayımdır, besin değerleri kaynaklı malzeme kayıtlarından hesaplandı.',
        recipe: r.malzemeler.map((m) => ({ id: m.id, g: m.g })),
        evaporationG: r.buharlasmaG || 0,
        cookedWeightG: round(s.finalGrams, 0),
        basis: r.kaynak,
      },
    };
  });
}

// ---------- Turkish dish portions ----------

/** Grams of the record's own portion named `name` (lets an input say "1 porsiyon = this record's 1 yemek kaşığı"). */
function sameAs(food, name) {
  const portion = food.portions.find((p) => p.name === name);
  if (!portion) throw new Error(`Porsiyon: ${food.id} kaydında "${name}" ölçüsü yok`);
  return portion.grams;
}

function applyDishPortions(byId) {
  for (const p of MEASURES.yemekPorsiyonlari) {
    for (const id of p.kayitlar) {
      const food = byId.get(id);
      if (!food) throw new Error(`Porsiyon: kayıt yok: ${id}`);
      food.portions = dedupePortions([...p.porsiyonlar.map((x) => ({ name: x.ad, grams: x.g ?? sameAs(food, x.olcu), src: x.kaynak })), ...food.portions]);
    }
  }
}

// ---------- Plausibility of volume portions ----------

// Densest common foods by volume: honey and molasses ~1.4 g/mL, table salt ~1.2 g/mL (USDA: 1 tsp = 6 g).
// A cup or spoon heavier than 1.5 g/mL is a source inconsistency; the food stays usable by grams.
const MAX_DENSITY_G_PER_ML = 1.5;

function dropImplausibleVolumes(foods) {
  for (const food of foods) {
    food.portions = food.portions.filter((p) => {
      const ml = volumeMlOf(p.name, MEASURES.olcuMl);
      if (ml == null || p.grams / ml <= MAX_DENSITY_G_PER_ML) return true;
      droppedPortions.push({ fdcId: food.source.id, food: food.nameEn || food.name, measure: `${p.name} = ${p.grams} g`, reason: `yoğunluk ${(p.grams / ml).toFixed(2)} g/mL > ${MAX_DENSITY_G_PER_ML}` });
      return false;
    });
  }
}

// ---------- Default record for common words ----------

/**
 * A common word ("peynir", "çay") must be an exact name of ONE record, the one a Turkish user most likely means:
 * the app ranks exact matches first and the meal parser takes the first result. The word is added to that record's
 * aliases and removed from every other record's aliases. A clash with another record's name is an input error.
 */
function applyDefaultWords(foods) {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const seen = new Set();
  const moved = [];
  for (const { kelime, id } of DEFAULT_WORDS.kelimeler) {
    const key = searchKey(kelime);
    if (seen.has(key)) throw new Error(`Varsayılan kelime iki kez: ${kelime}`);
    seen.add(key);
    const target = byId.get(id);
    if (!target) throw new Error(`Varsayılan kelime "${kelime}": kayıt yok: ${id}`);
    for (const food of foods) {
      if (food === target) continue;
      const clash = [food.name, food.nameEn].find((n) => n && searchKey(n) === key);
      if (clash) throw new Error(`Varsayılan kelime "${kelime}" (${id}) başka kaydın adıyla aynı: ${food.id} "${clash}"`);
      const kept = food.aliases.filter((a) => searchKey(a) !== key);
      if (kept.length !== food.aliases.length) moved.push(`${kelime}: ${food.id}`);
      food.aliases = kept;
    }
    if (![target.name, target.nameEn, ...target.aliases].some((n) => n && searchKey(n) === key)) target.aliases = [...target.aliases, kelime];
  }
  return moved;
}

function main() {
  const { records: usda, stats } = loadUsdaIngredients();
  const fndds = loadFndds();
  const bls = loadBls();
  const cofid = loadCofid();
  const base = [...usda, ...fndds, ...bls, ...cofid];
  const byId = new Map(base.map((r) => [r.id, r]));
  // Recipes may reference USDA records by NDB ("usda-ndb:16038") so they survive Foundation/SR swaps.
  for (const r of usda) if (r.source.ndb != null) byId.set(`usda-ndb:${r.source.ndb}`, r);
  const recipes = buildRecipes(byId);
  if (unknownFiber.size) console.log(`tariflerde lifi bilinmeyen malzemeler: ${[...unknownFiber].join(', ')}`);
  for (const r of recipes) byId.set(r.id, r);
  applyDishPortions(byId);

  const foods = [...recipes, ...bls, ...cofid, ...fndds, ...usda];
  dropImplausibleVolumes(foods);
  const movedAliases = applyDefaultWords(foods);
  const meta = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    generator: 'veri/betikler/uret.mjs',
    per: '100 g yenilebilir kısım',
    fields: {
      kcal: 'kcal (kaynağın kendi enerji değeri)',
      carbs: 'g, kullanılabilir karbonhidrat (lif hariç; USDA için fark yöntemi − lif)',
      fiber: 'g, toplam diyet lifi (null = bilinmiyor)',
      alcohol: 'g (yalnız > 0 ise)',
    },
    measuresMl: MEASURES.olcuMl,
    sources: MEASURES.kaynaklar,
    counts: {
      total: foods.length,
      recipes: recipes.length, bls: bls.length, cofid: cofid.length, fndds: fndds.length, usdaIngredients: usda.length,
      usdaTurkishNamed: usda.filter((r) => r.nameLang === 'tr').length,
      usdaExcluded: stats.excluded, usdaFoundationWithoutEnergy: stats.foundationNoKcal,
    },
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  // The app and tests read this file while it is regenerated: write aside, then swap in one step.
  const tmp = `${OUT}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ meta, foods }));
  fs.renameSync(tmp, OUT);
  console.log(JSON.stringify(meta.counts, null, 1));
  console.log(`\nbilerek alınmayan kaynak porsiyonları: ${droppedPortions.length}`);
  for (const d of droppedPortions) console.log(`  ${String(d.fdcId).padEnd(10)} ${d.reason} | ${d.measure} | ${d.food}`);
  console.log(`\nvarsayılan kelimeler: ${DEFAULT_WORDS.kelimeler.length}; başka kayıtlardan kaldırılan eş ad: ${movedAliases.length}`);
  for (const m of movedAliases) console.log(`  ${m}`);
  console.log(`yazıldı: ${OUT} (${(fs.statSync(OUT).size / 1024 / 1024).toFixed(2)} MB)`);
}

main();
