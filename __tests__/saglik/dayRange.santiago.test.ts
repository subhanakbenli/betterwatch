/**
 * @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 * @jest-environment-options {"tz": "America/Santiago"}
 */
import { localDayRangeMs } from '../../src/domain/dates';

/**
 * Şili'de yaz saati geçişi tam gece yarısında: 6 Eylül 2026 00:00 yok (saat 01:00'e atlar), 5 Nisan 2026'da
 * 00:00'da saat 23:00'e döner. Gün aralığı yine 23/25 saat olmalı ve ardışık günler boşluksuz kalmalı.
 */
const HOUR = 3_600_000;

test('ön koşul: Santiago 2026 geçişleri', () => {
  expect(new Date(2026, 8, 5, 12).getTimezoneOffset()).toBe(240);
  expect(new Date(2026, 8, 6, 12).getTimezoneOffset()).toBe(180);
  expect(new Date(2026, 3, 4, 12).getTimezoneOffset()).toBe(180);
  expect(new Date(2026, 3, 5, 12).getTimezoneOffset()).toBe(240);
});

test('gece yarısı olmayan gün (6 Eylül) 23 saat, 01:00\'de başlar', () => {
  const range = localDayRangeMs('2026-09-06');
  expect(range.startMs).toBe(Date.parse('2026-09-06T04:00:00Z'));
  expect(range.endMs - range.startMs).toBe(23 * HOUR);
  expect(localDayRangeMs('2026-09-05').endMs).toBe(range.startMs);
});

test('saatin geri alındığı günden önceki gün (4 Nisan) 25 saat', () => {
  const range = localDayRangeMs('2026-04-04');
  expect(range.endMs - range.startMs).toBe(25 * HOUR);
  expect(range.endMs).toBe(localDayRangeMs('2026-04-05').startMs);
  expect(localDayRangeMs('2026-04-05').endMs - localDayRangeMs('2026-04-05').startMs).toBe(24 * HOUR);
});
