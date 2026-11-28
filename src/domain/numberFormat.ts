/**
 * Sayı biçimlendirme ve ayrıştırma. Yuvarlama yalnız burada ve yalnız gösterim içindir;
 * hesaplar ve kayıtlar yuvarlanmamış değerlerle yapılır.
 */

export function formatKcal(kcal: number): string {
  return String(Math.round(kcal));
}

/** Gram ve makrolar: 10'un altında bir ondalık, üstünde tam sayı (Türkçe virgülle). */
export function formatAmount(value: number): string {
  const rounded = Math.abs(value) < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return String(rounded).replace('.', ',');
}

/** Kilo: her zaman en çok bir ondalık ("79,5"). */
export function formatKg(kg: number): string {
  return String(Math.round(kg * 10) / 10).replace('.', ',');
}

/** "1,5", "1.5", "200" → sayı; boş ya da sayı olmayan girdi → null. */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(normalized)) return null;
  return Number(normalized);
}

/**
 * Giriş kutusuna önerilen değer (bir ondalığa yuvarlı, virgüllü). Kaydedilen değer kutuda
 * görünen değerdir; böylece kullanıcının onayladığı ile saklanan aynı olur.
 */
export function toInputText(value: number): string {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

/** Süre: "7 sa 5 dk", "45 dk", "8 sa". */
export function formatDuration(minutes: number): string {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} dk`;
  return rest === 0 ? `${hours} sa` : `${hours} sa ${rest} dk`;
}

/** Mesafe: 1 km altında metre ("850 m"), üstünde bir ondalık km ("5,2 km"). */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${formatOneDecimal(meters / 1000)} km`;
}

/** Bir ondalık, virgüllü ("36,4"). */
export function formatOneDecimal(value: number): string {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

/** Tam sayı, binlik ayraçlı ("8.432"). Intl'e güvenilmedi: Hermes'te yerel ayar desteği kısıtlı olabilir. */
export function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
