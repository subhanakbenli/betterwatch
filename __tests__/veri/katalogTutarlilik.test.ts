import { rawFoods, rawMeta, type RawFood } from '../yardimci/katalog';

/**
 * Katalog verisinin iç tutarlılığı (veri/islenmis/foods.json, araştırma raporu docs/arastirma/kalori-verisi.md §7).
 * Eşikler ve gerekçeleri her testin yanında.
 */

const MACROS = ['kcal', 'protein', 'carbs', 'fat'] as const;
const complete = rawFoods.filter((f) => MACROS.every((k) => typeof f.per100g[k] === 'number'));

/** AB/FAO genel çarpanları: carbs = kullanılabilir karbonhidrat (lif hariç), lif 2 kcal/g, alkol 7 kcal/g. */
function atwaterKcal(f: RawFood): number {
  const p = f.per100g;
  return 4 * (p.protein ?? 0) + 4 * (p.carbs ?? 0) + 9 * (p.fat ?? 0) + 2 * (p.fiber ?? 0) + 7 * (p.alcohol ?? 0);
}

/**
 * Sapma eşiği: |yazan − hesaplanan| > 20 kcal VE > büyük olanın %20'si.
 * Gerekçe: kaynakların kcal'ı besine özgü Atwater çarpanlarıyla hesaplanır (protein 2,4-4,3; yağ 8,4-9,0;
 * karbonhidrat 3,6-4,2 kcal/g); genel 4/4/9 ile sıradan gıdalarda ±%10-15 fark doğaldır. 20 kcal'lık mutlak
 * taban düşük enerjili gıdalarda (sebze, içecek) yuvarlama gürültüsünü eler. Bunun üstü ya veri hatası
 * ya da özel ürün (şeker alkolü, lifçe zengin toz, kabartma tozu) demektir.
 */
function deviates(f: RawFood): boolean {
  const written = f.per100g.kcal ?? 0;
  const calc = atwaterKcal(f);
  const diff = Math.abs(written - calc);
  return diff > 20 && diff > 0.2 * Math.max(written, calc);
}

const isTurkishFacing = (f: RawFood) => f.nameLang === 'tr' || f.kind === 'dish';
const describeFood = (f: RawFood) => `${f.id} "${f.name}" yazan ${f.per100g.kcal} hesap ${atwaterKcal(f).toFixed(0)}`;

describe('kimlik ve ad', () => {
  test('id benzersiz ve boş değil', () => {
    const ids = rawFoods.map((f) => f.id);
    expect(ids.every((id) => typeof id === 'string' && id.trim().length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('boş ad yok; eş adlar boş olmayan metin', () => {
    const bad = rawFoods.filter(
      (f) => typeof f.name !== 'string' || f.name.trim().length === 0 || (f.aliases ?? []).some((a) => typeof a !== 'string' || a.trim().length === 0),
    );
    expect(bad.map((f) => f.id)).toEqual([]);
  });

  test('aynı ad + aynı değerlerle yinelenen kayıt yok', () => {
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const f of rawFoods) {
      const key = `${f.name.toLocaleLowerCase('tr').trim()}|${JSON.stringify(f.per100g)}`;
      const previous = seen.get(key);
      if (previous) duplicates.push(`${previous} = ${f.id}`);
      seen.set(key, f.id);
    }
    expect(duplicates).toEqual([]);
  });
});

describe('besin değerleri', () => {
  // V-03 kararı (3. tur): önceki beklenti "yalnız bls-N630000 boş" idi; kaynaktaki "TR" (eser) artık 0 okunuyor.
  test('zorunlu değeri (kcal/P/K/Y) boş olan kayıt yok (V-03 kararı, rapor §10.4)', () => {
    expect(rawFoods.filter((f) => !complete.includes(f)).map((f) => f.id)).toEqual([]);
  });

  test('bls-N630000 (siyah çay): protein "TR" → 0 ve kayda not düşülmüş; kcal/makro 0 (BLS ham hücreleriyle aynı)', () => {
    // Ham BLS 4.0 (veri/ham/bls, satır N630000): ENERCC 0, PROT625 "TR" (Datenherkunft "Spuren"), FAT 0, CHO 0.
    // Eser protein (< 0,05 g/100 g) enerjiye en çok ~0,2 kcal/100 g katar; 0 okumak kaloriyi değiştirmez.
    const tea = rawFoods.find((f) => f.id === 'bls-N630000') as (RawFood & { notes?: string[] }) | undefined;
    expect(tea?.per100g).toMatchObject({ kcal: 0, protein: 0, carbs: 0, fat: 0 });
    expect(tea?.notes).toEqual(expect.arrayContaining([expect.stringMatching(/protein.*TR/)]));
  });

  test('eser/ölçüm sınırı altı ("TR", "<LOD") 0 okunan değerler yalnız notlu kayıtlarda ve enerjisi düşük gıdalarda', () => {
    // Karar "TR → 0" yalnız eser miktarda makul: notlu kaydın kcal'ı da düşük olmalı (yüksek enerjili gıdada
    // zorunlu makronun eser olması beklenmez, olursa elle bakılmalı).
    const withTraceNote = (rawFoods as (RawFood & { notes?: string[] })[]).filter((f) =>
      (f.notes ?? []).some((note) => /kaynakta "(TR|Tr|<LOD|<LOQ)"/.test(note) && /^(kcal|protein|carbs|fat):/.test(note)),
    );
    expect(withTraceNote.map((f) => f.id)).toEqual(['bls-N630000']);
    expect(withTraceNote.every((f) => (f.per100g.kcal ?? 0) <= 5)).toBe(true);
  });

  test('negatif değer yok', () => {
    const bad = rawFoods.filter((f) => Object.values(f.per100g).some((v) => typeof v === 'number' && v < 0));
    expect(bad.map(describeFood)).toEqual([]);
  });

  test('değerler sonlu sayı ya da null', () => {
    const bad = rawFoods.filter((f) => Object.values(f.per100g).some((v) => v !== null && !(typeof v === 'number' && Number.isFinite(v))));
    expect(bad.map((f) => f.id)).toEqual([]);
  });

  test('kcal ≤ 905/100 g (saf yağ tavandır; USDA hayvansal yağ/balık yağını 9,02 kcal/g ile 902 verir)', () => {
    expect(rawFoods.filter((f) => (f.per100g.kcal ?? 0) > 905).map(describeFood)).toEqual([]);
  });

  test('tek makro ≤ 100 g, makro+lif+alkol toplamı ≤ 105 g (100 g gıdada; %5 yuvarlama payı)', () => {
    const bad = rawFoods.filter((f) => {
      const p = f.per100g;
      const parts = [p.protein, p.carbs, p.fat, p.fiber, p.alcohol].map((v) => v ?? 0);
      return parts.some((v) => v > 100) || parts.reduce((a, b) => a + b, 0) > 105;
    });
    expect(bad.map((f) => `${f.id} ${JSON.stringify(f.per100g)}`)).toEqual([]);
  });

  test('yağ kalorisi toplam kaloriyi belirgin aşmaz (yağ × 9 ≤ kcal × 1,2 + 20)', () => {
    // Yağ en kesin ölçülen makrodur; payı genel sapma eşiğiyle aynı (%20 + 20 kcal): soya lesitini (yağ 100 g,
    // 763 kcal) gibi fosfolipitler USDA'da düşük çarpanla hesaplanır, bu meşrudur. Bunun ötesi birim/kayma hatasıdır.
    const bad = complete.filter((f) => (f.per100g.fat ?? 0) * 9 > (f.per100g.kcal ?? 0) * 1.2 + 20);
    expect(bad.map(describeFood)).toEqual([]);
  });
});

describe('makrolardan hesaplanan kalori ile yazan kalori', () => {
  test('kJ/kcal karışıklığı yok (yazan/hesaplanan oranı 3,6-4,8 arasında kayıt yok)', () => {
    const bad = complete.filter((f) => {
      const calc = atwaterKcal(f);
      const ratio = (f.per100g.kcal ?? 0) / calc;
      return calc >= 20 && ratio > 3.6 && ratio < 4.8;
    });
    expect(bad.map(describeFood)).toEqual([]);
  });

  test('eşiği aşan sapmalar yalnız USDA SR Legacy malzemelerinde (raporun iddiası: 24 kayıt, hepsi SR Legacy)', () => {
    const deviating = complete.filter(deviates);
    const notSr = deviating.filter((f) => f.source?.db !== 'usda-sr-legacy' || f.kind !== 'ingredient');
    expect(notSr.map(describeFood)).toEqual([]);
    expect(deviating.length).toBeLessThanOrEqual(24);
  });

  test('kullanıcının en çok gördüğü kayıtlarda (Türkçe adlı + hazır yemek + tarif) sapma yok', () => {
    // Tek bilinen ve gerekçeli istisna: usda-169593 Kakao tozu. USDA kakao için özel çarpanlar kullanır
    // (protein 1,83, yağ 8,37, karbonhidrat 1,33 kcal/g); yazan 228 kcal USDA SR Legacy'nin kendi değeridir.
    const KNOWN = new Set(['usda-169593']);
    const bad = complete.filter((f) => isTurkishFacing(f) && deviates(f) && !KNOWN.has(f.id));
    expect(bad.map(describeFood)).toEqual([]);
  });

  test('tarif tabanlı yemeklerde makro-kalori sapması %10 içinde (aynı betik iki değeri de malzemeden hesaplar)', () => {
    const bad = complete.filter((f) => f.id.startsWith('tarif-')).filter((f) => {
      const calc = atwaterKcal(f);
      return Math.abs((f.per100g.kcal ?? 0) - calc) > Math.max(5, 0.1 * calc);
    });
    expect(bad.map(describeFood)).toEqual([]);
  });
});

describe('porsiyonlar', () => {
  const allPortions = rawFoods.flatMap((f) => (f.portions ?? []).map((p) => ({ food: f, ...p })));
  const ml = (rawMeta as { measuresMl: Record<string, number> }).measuresMl;
  const VOLUME: [string, number][] = [
    ['1 su bardağı', ml.suBardagi ?? 200],
    ['1 çay bardağı', ml.cayBardagi ?? 100],
    ['1 yemek kaşığı', ml.yemekKasigi ?? 15],
    ['1 tatlı kaşığı', ml.tatliKasigi ?? 10],
    ['1 çay kaşığı', ml.cayKasigi ?? 5],
  ];

  test('adı boş değil, gramı pozitif', () => {
    const bad = allPortions.filter((p) => typeof p.name !== 'string' || p.name.trim().length === 0 || !(p.grams > 0));
    expect(bad.map((p) => `${p.food.id} ${p.name} ${p.grams}`)).toEqual([]);
  });

  test('gram makul: ≤ 3000 g (en büyük gerçek porsiyon bütün kuzu but ~2,7 kg)', () => {
    const bad = allPortions.filter((p) => p.grams > 3000);
    expect(bad.map((p) => `${p.food.id} ${p.name} ${p.grams}`)).toEqual([]);
  });

  test('[V-01, V-02 düzeldi] hacim porsiyonlarında yoğunluk ≤ 1,5 g/mL (bal/şurup ~1,4 en yoğun yaygın gıda)', () => {
    const bad = allPortions.flatMap((p) => {
      const volume = VOLUME.find(([prefix]) => p.name === prefix || p.name.startsWith(`${prefix},`) || p.name.startsWith(`${prefix} `));
      if (!volume) return [];
      const density = p.grams / volume[1];
      return density > 1.5 ? [`${p.food.id} "${p.food.name}" "${p.name}" ${p.grams} g (${density.toFixed(2)} g/mL, src ${p.src})`] : [];
    });
    expect(bad).toEqual([]);
  });

  test('[V-01 düzeldi] "1 su bardağı" ile "1 su bardağı, pişmiş" çelişmez (pişmiş yemeğin düz bardağı pişmişin 1,4 katından ağır olamaz)', () => {
    const bad = rawFoods.flatMap((f) => {
      const plain = f.portions?.find((p) => p.name === '1 su bardağı');
      const cooked = f.portions?.find((p) => p.name.startsWith('1 su bardağı, pişmiş'));
      return plain && cooked && plain.grams > 1.4 * cooked.grams ? [`${f.id} "${f.name}" düz ${plain.grams} g, pişmiş ${cooked.grams} g`] : [];
    });
    expect(bad).toEqual([]);
  });

  test('ölçüler birbiriyle tutarlı: su bardağı = 2 × çay bardağı, yemek kaşığı = 1,5 × tatlı kaşığı (meta.measuresMl)', () => {
    const bad: string[] = [];
    for (const f of rawFoods) {
      for (const p of f.portions ?? []) {
        const pairs: [string, string, number][] = [
          ['su bardağı', 'çay bardağı', (ml.suBardagi ?? 200) / (ml.cayBardagi ?? 100)],
          ['yemek kaşığı', 'tatlı kaşığı', (ml.yemekKasigi ?? 15) / (ml.tatliKasigi ?? 10)],
        ];
        for (const [big, small, ratio] of pairs) {
          if (!p.name.startsWith(`1 ${big}`)) continue;
          const other = f.portions?.find((q) => q.name === p.name.replace(big, small));
          if (other && Math.abs(p.grams - ratio * other.grams) > 0.2) bad.push(`${f.id} ${p.name} ${p.grams} / ${other.name} ${other.grams}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
