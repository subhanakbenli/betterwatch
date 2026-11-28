import type { GadgetbridgeVariant } from '../domain/gadgetbridge';
import type { ActivityLevel, Sex, WeightGoal } from '../domain/goals';
import type { SleepStage, StressLevel } from '../domain/health';
import type { MealType } from '../domain/meal';
import type { WatchfaceWarning } from '../domain/watchfaceArchive';
import type { FirmwareVerdict } from '../domain/watchFirmware';

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Kahvaltı',
  lunch: 'Öğle',
  dinner: 'Akşam',
  snack: 'Ara öğün',
};

export const SEX_LABELS: Record<Sex, string> = { female: 'Kadın', male: 'Erkek' };

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: 'Hareketsiz',
  light: 'Az hareketli',
  moderate: 'Orta',
  active: 'Hareketli',
  very_active: 'Çok hareketli',
};

export const GOAL_LABELS: Record<WeightGoal, string> = { lose: 'Kilo ver', maintain: 'Koru', gain: 'Kilo al' };

export const WATCHFACE_WARNING_LABELS: Record<WatchfaceWarning, string> = {
  not_hwt_extension: 'Dosya adı .hwt ile bitmiyor; yanlış dosya seçilmiş olabilir.',
  not_zip: 'Dosya zip değil ya da okunamadı; Gadgetbridge bunu kadran olarak tanımaz.',
  missing_description: 'İçinde description.xml yok; Gadgetbridge bunu kadran olarak tanımaz.',
  missing_payload: 'İçinde com.huawei.watchface girdisi yok; Gadgetbridge bunu kadran olarak tanımaz.',
  missing_nested_binary: 'com.huawei.watchface paketinin içinde watchface.bin yok.',
  resolution_mismatch: 'Kadran 466 × 466 (HWHD09) için yapılmamış; Gadgetbridge yüklemeyi kapatır.',
  resolution_unknown: 'Çözünürlük doğrulanamadı (description.xml sıkıştırılmış); Gadgetbridge onay ekranında kontrol eder.',
};

export const FIRMWARE_VERDICT_LABELS: Record<FirmwareVerdict, string> = {
  expected_to_work: 'Çalışması beklenir',
  blocked: 'Çalışmaz',
  unknown: 'Bilinmiyor',
};

export const SLEEP_STAGE_LABELS: Record<SleepStage, string> = {
  deep: 'Derin',
  light: 'Hafif',
  rem: 'REM',
  asleep: 'Uyku (evresiz)',
  awake: 'Uyanık',
  unknown: 'Evre bilinmiyor',
};

export const STRESS_LEVEL_LABELS: Record<StressLevel, string> = {
  relaxed: 'Rahat',
  mild: 'Hafif',
  moderate: 'Orta',
  high: 'Yüksek',
};

export const GADGETBRIDGE_VARIANT_LABELS: Record<GadgetbridgeVariant, string> = {
  stable: 'Kararlı (F-Droid)',
  nightly: 'Nightly',
  nightly_nopebble: "Nightly (Pebble'sız)",
};
