import {
  ACTIVITY_FACTORS,
  ageFromBirthYear,
  basalMetabolicRate,
  calculateTarget,
  dailyEnergyExpenditure,
  dailyKcalAdjustment,
  DEFAULT_TARGET_SETTING,
  isBodyProfile,
  isTargetSetting,
  resolveDailyTargetKcal,
  targetStatus,
} from '../../src/domain/goals';

// Beklenen değerler elle hesaplandı (Mifflin-St Jeor: 10·kg + 6,25·cm − 5·yaş, erkek +5 / kadın −161).
describe('Mifflin-St Jeor bazal metabolizma', () => {
  test('erkek 80 kg, 180 cm, 30 yaş → 800 + 1125 − 150 + 5 = 1780', () => {
    expect(basalMetabolicRate({ sex: 'male', weightKg: 80, heightCm: 180, age: 30 })).toBeCloseTo(1780, 10);
  });
  test('kadın 60 kg, 165 cm, 25 yaş → 600 + 1031,25 − 125 − 161 = 1345,25', () => {
    expect(basalMetabolicRate({ sex: 'female', weightKg: 60, heightCm: 165, age: 25 })).toBeCloseTo(1345.25, 10);
  });
  test('aynı ölçülerde erkek ile kadın arasındaki fark 166 kcal', () => {
    const metrics = { weightKg: 72.5, heightCm: 171.5, age: 41 };
    const male = basalMetabolicRate({ sex: 'male', ...metrics });
    const female = basalMetabolicRate({ sex: 'female', ...metrics });
    expect(male - female).toBeCloseTo(166, 10);
  });
});

describe('aktivite çarpanları', () => {
  test('1,2 / 1,375 / 1,55 / 1,725 / 1,9', () => {
    expect(ACTIVITY_FACTORS).toEqual({ sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 });
  });
  test('günlük harcama = BMR × çarpan', () => {
    expect(dailyEnergyExpenditure(1780, 'moderate')).toBeCloseTo(2759, 10);
    expect(dailyEnergyExpenditure(1345.25, 'sedentary')).toBeCloseTo(1614.3, 10);
    expect(dailyEnergyExpenditure(1000, 'light')).toBeCloseTo(1375, 10);
    expect(dailyEnergyExpenditure(1000, 'active')).toBeCloseTo(1725, 10);
    expect(dailyEnergyExpenditure(1000, 'very_active')).toBeCloseTo(1900, 10);
  });
});

describe('kilo hedefi (1 kg ≈ 7700 kcal)', () => {
  test('haftada 0,5 kg vermek → günde 550 kcal açık', () => {
    expect(dailyKcalAdjustment('lose', 0.5)).toBeCloseTo(-550, 10);
  });
  test('haftada 1 kg vermek → günde 1100 kcal açık', () => {
    expect(dailyKcalAdjustment('lose', 1)).toBeCloseTo(-1100, 10);
  });
  test('haftada 0,25 kg almak → günde 275 kcal fazla', () => {
    expect(dailyKcalAdjustment('gain', 0.25)).toBeCloseTo(275, 10);
  });
  test('kiloyu korumak → 0 (haftalık kg ne olursa olsun)', () => {
    expect(dailyKcalAdjustment('maintain', 1)).toBe(0);
  });
});

describe('calculateTarget ve güvenli alt sınır', () => {
  test('erkek 80/180/30, orta aktif, haftada 0,5 kg ver → 2759 − 550 = 2209, kırpılmaz', () => {
    const result = calculateTarget({ sex: 'male', weightKg: 80, heightCm: 180, age: 30 }, 'moderate', 'lose', 0.5);
    expect(result.bmr).toBeCloseTo(1780, 10);
    expect(result.tdee).toBeCloseTo(2759, 10);
    expect(result.unclampedKcal).toBeCloseTo(2209, 10);
    expect(result.kcal).toBeCloseTo(2209, 10);
    expect(result.clampedToSafeMinimum).toBe(false);
  });

  test('kadın: hesap 1200 altına inerse 1200 olur ve bildirilir', () => {
    // 50 kg, 155 cm, 60 yaş: 500 + 968,75 − 300 − 161 = 1007,75; ×1,2 = 1209,3; −1100 = 109,3
    const result = calculateTarget({ sex: 'female', weightKg: 50, heightCm: 155, age: 60 }, 'sedentary', 'lose', 1);
    expect(result.unclampedKcal).toBeCloseTo(109.3, 10);
    expect(result.kcal).toBe(1200);
    expect(result.clampedToSafeMinimum).toBe(true);
  });

  test('erkek: hesap 1500 altına inerse 1500 olur ve bildirilir', () => {
    // 55 kg, 160 cm, 70 yaş: 550 + 1000 − 350 + 5 = 1205; ×1,2 = 1446; −550 = 896
    const result = calculateTarget({ sex: 'male', weightKg: 55, heightCm: 160, age: 70 }, 'sedentary', 'lose', 0.5);
    expect(result.unclampedKcal).toBeCloseTo(896, 10);
    expect(result.kcal).toBe(1500);
    expect(result.clampedToSafeMinimum).toBe(true);
  });

  test('kadın için 1200 üstü ama erkek sınırı (1500) altı hedef kırpılmaz', () => {
    // 60 kg, 165 cm, 25 yaş: 1345,25 × 1,2 = 1614,3; −275 = 1339,3
    const result = calculateTarget({ sex: 'female', weightKg: 60, heightCm: 165, age: 25 }, 'sedentary', 'lose', 0.25);
    expect(result.kcal).toBeCloseTo(1339.3, 10);
    expect(result.clampedToSafeMinimum).toBe(false);
  });

  test('tam sınırda (1200) kırpılmış sayılmaz', () => {
    // 50 kg, 153,76 cm, 60 yaş kadın: 500 + 961 − 300 − 161 = 1000; ×1,2 = 1200
    const result = calculateTarget({ sex: 'female', weightKg: 50, heightCm: 153.76, age: 60 }, 'sedentary', 'maintain', 0);
    expect(result.kcal).toBeCloseTo(1200, 10);
    expect(result.clampedToSafeMinimum).toBe(false);
  });

  test('kilo almak hedefi alt sınırla ilgilenmez', () => {
    const result = calculateTarget({ sex: 'male', weightKg: 80, heightCm: 180, age: 30 }, 'sedentary', 'gain', 0.5);
    // 1780 × 1,2 = 2136; +550 = 2686
    expect(result.kcal).toBeCloseTo(2686, 10);
  });
});

describe('resolveDailyTargetKcal', () => {
  const profile = { sex: 'male' as const, birthYear: 1996, heightCm: 180, activity: 'moderate' as const };

  test('elle girilen hedef kırpılmaz (alt sınırın altında olsa bile)', () => {
    expect(resolveDailyTargetKcal({ mode: 'manual', kcal: 900 }, profile, 80, 2026)).toBe(900);
    expect(resolveDailyTargetKcal({ mode: 'manual', kcal: 1000 }, null, null, 2026)).toBe(1000);
  });

  test('hesaplanan hedef: yaş doğum yılından (2026 − 1996 = 30)', () => {
    expect(ageFromBirthYear(1996, 2026)).toBe(30);
    expect(resolveDailyTargetKcal({ mode: 'calculated', goal: 'lose', weeklyKg: 0.5 }, profile, 80, 2026)).toBeCloseTo(2209, 10);
  });

  test('hesaplanan hedef alt sınırla kırpılır', () => {
    const small = { sex: 'female' as const, birthYear: 1966, heightCm: 155, activity: 'sedentary' as const };
    expect(resolveDailyTargetKcal({ mode: 'calculated', goal: 'lose', weeklyKg: 1 }, small, 50, 2026)).toBe(1200);
  });

  test('profil ya da kilo yoksa hesaplanan hedef yok (null)', () => {
    expect(resolveDailyTargetKcal(DEFAULT_TARGET_SETTING, null, 80, 2026)).toBeNull();
    expect(resolveDailyTargetKcal(DEFAULT_TARGET_SETTING, profile, null, 2026)).toBeNull();
  });

  test('varsayılan ayar: hesapla, kiloyu koru', () => {
    expect(DEFAULT_TARGET_SETTING).toMatchObject({ mode: 'calculated', goal: 'maintain' });
  });
});

describe('saklanmış veriden profil/hedef doğrulama (bozuk veri çökertmez)', () => {
  const valid = { sex: 'female', birthYear: 1990, heightCm: 165.5, activity: 'light' };

  test('geçerli profil kabul edilir', () => {
    expect(isBodyProfile(valid)).toBe(true);
  });

  test.each([
    ['null', null],
    ['dizi', [valid]],
    ['sayı', 42],
    ['metin', 'profil'],
    ['boş nesne', {}],
    ['bilinmeyen cinsiyet', { ...valid, sex: 'other' }],
    ['yıl metin', { ...valid, birthYear: '1990' }],
    ['boy NaN', { ...valid, heightCm: Number.NaN }],
    ['boy sonsuz', { ...valid, heightCm: Number.POSITIVE_INFINITY }],
    ['boy negatif', { ...valid, heightCm: -170 }],
    ['boy 0', { ...valid, heightCm: 0 }],
    ['aktivite eksik', { sex: 'female', birthYear: 1990, heightCm: 165 }],
    ['bilinmeyen aktivite', { ...valid, activity: 'extreme' }],
  ])('bozuk profil reddedilir: %s', (_label, value) => {
    expect(isBodyProfile(value)).toBe(false);
  });

  test('geçerli hedef ayarları kabul edilir', () => {
    expect(isTargetSetting({ mode: 'manual', kcal: 1800 })).toBe(true);
    expect(isTargetSetting({ mode: 'calculated', goal: 'lose', weeklyKg: 0.5 })).toBe(true);
    expect(isTargetSetting({ mode: 'calculated', goal: 'maintain', weeklyKg: 0 })).toBe(true);
  });

  test.each([
    ['null', null],
    ['metin', 'manual'],
    ['mod yok', { kcal: 1800 }],
    ['elle kcal metin', { mode: 'manual', kcal: '1800' }],
    ['elle kcal 0', { mode: 'manual', kcal: 0 }],
    ['elle kcal negatif', { mode: 'manual', kcal: -5 }],
    ['elle kcal NaN', { mode: 'manual', kcal: Number.NaN }],
    ['bilinmeyen hedef', { mode: 'calculated', goal: 'bulk', weeklyKg: 0.5 }],
    ['haftalık negatif', { mode: 'calculated', goal: 'lose', weeklyKg: -0.5 }],
    ['haftalık metin', { mode: 'calculated', goal: 'lose', weeklyKg: '0.5' }],
    ['haftalık eksik', { mode: 'calculated', goal: 'lose' }],
    ['bilinmeyen mod', { mode: 'auto', kcal: 1800 }],
  ])('bozuk hedef ayarı reddedilir: %s', (_label, value) => {
    expect(isTargetSetting(value)).toBe(false);
  });
});

describe('targetStatus (±%5 hedefte)', () => {
  test('sınırlar', () => {
    expect(targetStatus(2000, 2000)).toBe('on_target');
    expect(targetStatus(1900, 2000)).toBe('on_target');
    expect(targetStatus(2100, 2000)).toBe('on_target');
    expect(targetStatus(1899, 2000)).toBe('under');
    expect(targetStatus(2101, 2000)).toBe('over');
  });
});
