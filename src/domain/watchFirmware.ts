/**
 * Saat yazılım sürümüne göre imzasız kadranın yüklenip yüklenemeyeceği (docs/arastirma/kadran.md §1.4, §7.3):
 * GT 6'da 6.0.0.188 eski yöntemle çalışan son sürüm olarak bildirilmiş; 6.0.0.328 ve HarmonyOS 6.1 (6.1.x)
 * sonrasında Huawei sunucu imzası olmadan kadran görünmüyor. İki eşik arası kanıtsız: "bilinmiyor".
 */

export type FirmwareVerdict = 'expected_to_work' | 'blocked' | 'unknown';

export const LAST_KNOWN_WORKING_FIRMWARE: readonly number[] = [6, 0, 0, 188];
export const FIRST_KNOWN_BLOCKED_FIRMWARE: readonly number[] = [6, 0, 0, 328];

/**
 * Huawei sürümleri dört parçalı ("6.0.0.188"); eksik parçalar her iki uca doldurularak yorumlanır, daha çok
 * parçalı dizi tanınmayan biçimdir.
 */
const VERSION_PART_COUNT = 4;
/** GT 6 yazılımlarının hepsi 6.x; daha küçük ana sürüm büyük olasılıkla HarmonyOS etiketi ya da başka bir sayı. */
const GT6_FIRST_MAJOR_VERSION = 6;
/** Bundan büyük "ana sürüm" sürüm değil, yapı numarası ya da yıl gibi başka bir sayıdır ("188", "2026.11"). */
const MAX_PLAUSIBLE_MAJOR_VERSION = 20;

/**
 * Serbest metindeki sürüm ("6.0.0.188(C00E1R2P1)", "HarmonyOS 6.1", "6.1.0.117") → karar.
 * Eksik parçalı sürümün bütün olası değerleri aynı tarafta kalıyorsa karar verilir:
 * "6.1" her durumda ≥ 6.0.0.328 → "çalışmaz"; "6.0" iki eşiği de kapsar → "bilinmiyor".
 * Ana sürümü 6'dan küçük ya da akıl dışı büyük sayı, dörtten çok parçalı dizi GT 6 yazılımı olamaz →
 * "bilinmiyor" (yanlış güvence verilmez).
 */
export function firmwareVerdict(text: string): FirmwareVerdict {
  const parts = parseFirmwareVersion(text);
  if (!parts || !isPlausibleGt6Version(parts)) return 'unknown';
  const lowest = padVersion(parts, 0);
  const highest = padVersion(parts, Number.POSITIVE_INFINITY);
  if (compareVersions(highest, LAST_KNOWN_WORKING_FIRMWARE) <= 0) return 'expected_to_work';
  if (compareVersions(lowest, FIRST_KNOWN_BLOCKED_FIRMWARE) >= 0) return 'blocked';
  return 'unknown';
}

/**
 * Metindeki "sayı(.sayı)*" dizilerinden en çok parçalı olanı: dört parçalı
 * yazılım sürümü, yanındaki "HarmonyOS 5.1" ya da yapı kodundaki sayılara ("C00E185") üstün gelir.
 * Sürüm yoksa ya da en çok parçalı adaylar birbirini tutmuyorsa null.
 */
export function parseFirmwareVersion(text: string): number[] | null {
  const candidates = (text.match(/\d+(?:\.\d+)*/g) ?? []).map((match) => match.split('.').map(Number));
  const mostParts = Math.max(0, ...candidates.map((parts) => parts.length));
  const [best, ...rest] = candidates.filter((parts) => parts.length === mostParts);
  if (!best) return null;
  return rest.every((parts) => compareVersions(parts, best) === 0) ? best : null;
}

/** Negatif: a < b, 0: eşit, pozitif: a > b. Eksik parça 0 sayılır. */
export function compareVersions(a: readonly number[], b: readonly number[]): number {
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

function isPlausibleGt6Version(parts: readonly number[]): boolean {
  const major = parts[0] ?? 0;
  return parts.length <= VERSION_PART_COUNT && major >= GT6_FIRST_MAJOR_VERSION && major <= MAX_PLAUSIBLE_MAJOR_VERSION;
}

function padVersion(parts: readonly number[], filler: number): number[] {
  return [...parts, ...Array<number>(Math.max(0, VERSION_PART_COUNT - parts.length)).fill(filler)];
}
