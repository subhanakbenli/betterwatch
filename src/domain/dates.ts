/**
 * Tarih yardımcıları. Günlük kayıtları cihazın yerel takvim gününe göre tutulur:
 * `LocalDay` = "YYYY-MM-DD" dizgesi. Saat dilimi dönüşümü yapılmaz; gün sınırı yerel gece yarısıdır.
 */
export type LocalDay = string;

const LOCAL_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const MONTHS_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];
const WEEKDAYS_TR = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

export function toLocalDay(date: Date): LocalDay {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayLocalDay(now: Date = new Date()): LocalDay {
  return toLocalDay(now);
}

export function isLocalDay(value: string): boolean {
  const match = LOCAL_DAY_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = localNoon(year, month, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/**
 * Günün yerel saatle öğlesini döndürür. Öğle seçildi çünkü yaz saati geçişleri gece yarısına
 * denk gelebilir; öğle her zaman aynı takvim gününde kalır.
 */
export function parseLocalDay(day: LocalDay): Date {
  if (!isLocalDay(day)) throw new Error(`Geçersiz gün: ${day}`);
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return localNoon(year, month, date);
}

export function addDays(day: LocalDay, count: number): LocalDay {
  const date = parseLocalDay(day);
  return toLocalDay(localNoon(date.getFullYear(), date.getMonth() + 1, date.getDate() + count));
}

/** "28 Kasım 2026 Cumartesi" */
export function formatDayLong(day: LocalDay): string {
  const date = parseLocalDay(day);
  return `${date.getDate()} ${MONTHS_TR[date.getMonth()]} ${date.getFullYear()} ${WEEKDAYS_TR[date.getDay()]}`;
}

/** "28 Kasım Cumartesi" */
export function formatDayShort(day: LocalDay): string {
  const date = parseLocalDay(day);
  return `${date.getDate()} ${MONTHS_TR[date.getMonth()]} ${WEEKDAYS_TR[date.getDay()]}`;
}

export function yearOf(day: LocalDay): number {
  return parseLocalDay(day).getFullYear();
}

function localNoon(year: number, month: number, day: number): Date {
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

/**
 * Günün yerel gece yarısından ertesi günün gece yarısına kadarki aralığı (bitiş hariç), epoch ms.
 * Sağlık verisi (adım, nabız vb.) bu aralıkla sorgulanır.
 */
export function localDayRangeMs(day: LocalDay): { startMs: number; endMs: number } {
  return { startMs: localMidnightMs(day), endMs: localMidnightMs(addDays(day, 1)) };
}

/** "07:05" (yerel saat). */
export function formatClock(ms: number): string {
  const date = new Date(ms);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** "28 Kasım 2026 Cumartesi 07:05" (yerel saat). */
export function formatDateTime(ms: number): string {
  return `${formatDayLong(toLocalDay(new Date(ms)))} ${formatClock(ms)}`;
}

function localMidnightMs(day: LocalDay): number {
  const noon = parseLocalDay(day);
  return new Date(noon.getFullYear(), noon.getMonth(), noon.getDate(), 0, 0, 0, 0).getTime();
}
