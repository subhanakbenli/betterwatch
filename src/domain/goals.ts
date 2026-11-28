export type Sex = 'female' | 'male';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type WeightGoal = 'lose' | 'maintain' | 'gain';

export const SEXES: readonly Sex[] = ['female', 'male'];
export const ACTIVITY_LEVELS: readonly ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active', 'very_active'];
export const WEIGHT_GOALS: readonly WeightGoal[] = ['lose', 'maintain', 'gain'];

/** Yaygın kullanılan aktivite çarpanları (bazal metabolizma × çarpan = günlük harcama). */
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/** 1 kg vücut ağırlığı değişimi ≈ 7700 kcal (yaygın kabul edilen yaklaşık değer). */
export const KCAL_PER_KG = 7700;

/**
 * Güvenli alt sınır: hesaplanan hedef bunun altına inmez. Yaygın genel öneri
 * (kadın 1200, erkek 1500 kcal/gün); tıbbi gözetim dışında daha düşük hedef önerilmez.
 */
export const SAFE_MINIMUM_KCAL: Record<Sex, number> = { female: 1200, male: 1500 };

export interface BodyProfile {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  activity: ActivityLevel;
}

export type TargetSetting =
  | { mode: 'calculated'; goal: WeightGoal; weeklyKg: number }
  | { mode: 'manual'; kcal: number };

export const DEFAULT_TARGET_SETTING: TargetSetting = { mode: 'calculated', goal: 'maintain', weeklyKg: 0.5 };

export interface BodyMetrics {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
}

/** Mifflin-St Jeor: 10·kg + 6,25·cm − 5·yaş + (erkek +5 / kadın −161). */
export function basalMetabolicRate(metrics: BodyMetrics): number {
  const base = 10 * metrics.weightKg + 6.25 * metrics.heightCm - 5 * metrics.age;
  return metrics.sex === 'male' ? base + 5 : base - 161;
}

export function dailyEnergyExpenditure(bmr: number, activity: ActivityLevel): number {
  return bmr * ACTIVITY_FACTORS[activity];
}

/** Haftalık kilo hedefinin günlük kalori farkı: kilo vermede negatif, almada pozitif. */
export function dailyKcalAdjustment(goal: WeightGoal, weeklyKg: number): number {
  if (goal === 'maintain') return 0;
  const daily = (Math.abs(weeklyKg) * KCAL_PER_KG) / 7;
  return goal === 'lose' ? -daily : daily;
}

export interface CalculatedTarget {
  bmr: number;
  tdee: number;
  /** Güvenli alt sınır uygulanmadan önceki hedef. */
  unclampedKcal: number;
  kcal: number;
  clampedToSafeMinimum: boolean;
}

export function calculateTarget(
  metrics: BodyMetrics,
  activity: ActivityLevel,
  goal: WeightGoal,
  weeklyKg: number,
): CalculatedTarget {
  const bmr = basalMetabolicRate(metrics);
  const tdee = dailyEnergyExpenditure(bmr, activity);
  const unclampedKcal = tdee + dailyKcalAdjustment(goal, weeklyKg);
  const minimum = SAFE_MINIMUM_KCAL[metrics.sex];
  return {
    bmr,
    tdee,
    unclampedKcal,
    kcal: Math.max(unclampedKcal, minimum),
    clampedToSafeMinimum: unclampedKcal < minimum,
  };
}

/** Yaş doğum yılından yaklaşık hesaplanır (doğum günü bilinmez; en fazla 1 yıl sapar). */
export function ageFromBirthYear(birthYear: number, currentYear: number): number {
  return currentYear - birthYear;
}

/**
 * Günün kalori hedefi. Elle girilen hedef olduğu gibi kullanılır (alt sınır uygulanmaz: kullanıcının
 * bilinçli kararı). Hesaplanan hedef için profil ve kilo gerekir; eksikse null.
 */
export function resolveDailyTargetKcal(
  setting: TargetSetting,
  profile: BodyProfile | null,
  weightKg: number | null,
  currentYear: number,
): number | null {
  if (setting.mode === 'manual') return setting.kcal;
  if (!profile || weightKg === null) return null;
  const metrics: BodyMetrics = {
    sex: profile.sex,
    weightKg,
    heightCm: profile.heightCm,
    age: ageFromBirthYear(profile.birthYear, currentYear),
  };
  return calculateTarget(metrics, profile.activity, setting.goal, setting.weeklyKg).kcal;
}

export function isBodyProfile(value: unknown): value is BodyProfile {
  if (!isRecord(value)) return false;
  return (
    SEXES.includes(value.sex as Sex) &&
    isPositiveNumber(value.birthYear) &&
    isPositiveNumber(value.heightCm) &&
    ACTIVITY_LEVELS.includes(value.activity as ActivityLevel)
  );
}

export function isTargetSetting(value: unknown): value is TargetSetting {
  if (!isRecord(value)) return false;
  if (value.mode === 'manual') return isPositiveNumber(value.kcal);
  return (
    value.mode === 'calculated' &&
    WEIGHT_GOALS.includes(value.goal as WeightGoal) &&
    typeof value.weeklyKg === 'number' &&
    Number.isFinite(value.weeklyKg) &&
    value.weeklyKg >= 0
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export type TargetStatus = 'under' | 'on_target' | 'over';

/** Hedefin ±%5'i "hedefte" sayılır; günlük kayıtta tam isabet beklemek gerçekçi değil. */
export const ON_TARGET_TOLERANCE = 0.05;

export function targetStatus(consumedKcal: number, targetKcal: number): TargetStatus {
  const difference = consumedKcal - targetKcal;
  if (Math.abs(difference) <= targetKcal * ON_TARGET_TOLERANCE) return 'on_target';
  return difference < 0 ? 'under' : 'over';
}
