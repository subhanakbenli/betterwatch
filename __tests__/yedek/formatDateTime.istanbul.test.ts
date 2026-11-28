/**
 * @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 * @jest-environment-options {"tz": "Europe/Istanbul"}
 */
import { formatDateTime } from '../../src/domain/dates';

/** Gereksinim: yedek listesi yerel saatle gösterilir ("28 Kasım 2026 Cumartesi 07:05"). Istanbul = UTC+3. */
test('ön koşul: Europe/Istanbul', () => {
  expect(new Date(Date.UTC(2026, 10, 28)).getTimezoneOffset()).toBe(-180);
});

test.each([
  [Date.UTC(2026, 10, 28, 4, 5), '28 Kasım 2026 Cumartesi 07:05'],
  [Date.UTC(2026, 10, 28, 20, 59), '28 Kasım 2026 Cumartesi 23:59'],
  [Date.UTC(2026, 10, 28, 21, 0), '29 Kasım 2026 Pazar 00:00'],
  [Date.UTC(2026, 11, 31, 21, 30), '1 Ocak 2027 Cuma 00:30'],
  [Date.UTC(2024, 1, 29, 9, 9), '29 Şubat 2024 Perşembe 12:09'],
])('%i → %s', (ms, expected) => {
  expect(formatDateTime(ms)).toBe(expected);
});

test('sunucunun ISO zamanı (X-Backup-Created-At / createdAt) yerel saatle', () => {
  expect(formatDateTime(Date.parse('2026-11-28T10:14:04Z'))).toBe('28 Kasım 2026 Cumartesi 13:14');
});
