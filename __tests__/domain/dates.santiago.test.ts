/**
 * @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 * @jest-environment-options {"tz": "America/Santiago"}
 */
import { addDays, formatDayLong, isLocalDay, parseLocalDay, toLocalDay } from '../../src/domain/dates';
import { ortakTarihSenaryolari } from '../yardimci/tarihSenaryolari';

// Şili'de yaz saati GECE YARISI değişir: o gün 00:00 hiç yaşanmaz (Eylül) ya da iki kez yaşanır (Nisan).
// "Gün öğle saatiyle temsil edilir" varsayımı en sert burada sınanır.
const SEPTEMBER_GAP = new Date(2026, 8, 6, 0, 30); // yaşanmayan yerel 00:30

test('ön koşul: America/Santiago, 2026-09-06 yerel gece yarısı yaşanmıyor', () => {
  expect(SEPTEMBER_GAP.getHours()).not.toBe(0);
  expect(new Date(2026, 8, 5, 12).getTimezoneOffset()).toBe(240);
  expect(new Date(2026, 8, 6, 12).getTimezoneOffset()).toBe(180);
});

describe('gece yarısı yaz saati geçişi', () => {
  test('2026-09-06 (00:00 yok) geçerli gün ve kendisine döner', () => {
    expect(isLocalDay('2026-09-06')).toBe(true);
    expect(parseLocalDay('2026-09-06').getDate()).toBe(6);
    expect(formatDayLong('2026-09-06')).toBe('6 Eylül 2026 Pazar');
  });

  test('addDays atlamaz/çiftlemez', () => {
    expect(addDays('2026-09-05', 1)).toBe('2026-09-06');
    expect(addDays('2026-09-06', 1)).toBe('2026-09-07');
    expect(addDays('2026-09-07', -2)).toBe('2026-09-05');
    expect(addDays('2026-04-04', 1)).toBe('2026-04-05');
    expect(addDays('2026-04-05', -1)).toBe('2026-04-04');
  });

  test('anlık zamandan gün', () => {
    // 2026-09-06 04:00Z: yerel 23:59 (-04) bir dakika öncesi ve 01:00 (-03)
    expect(toLocalDay(new Date('2026-09-06T03:59:00Z'))).toBe('2026-09-05');
    expect(toLocalDay(new Date('2026-09-06T04:00:00Z'))).toBe('2026-09-06');
    // Nisan: 2026-04-05 03:00Z'de yerel 00:00 (-03) → 23:00 (-04), 4 Nisan 23:xx iki kez yaşanır
    expect(toLocalDay(new Date('2026-04-05T02:30:00Z'))).toBe('2026-04-04');
    expect(toLocalDay(new Date('2026-04-05T03:30:00Z'))).toBe('2026-04-04');
    expect(toLocalDay(new Date('2026-04-05T04:01:00Z'))).toBe('2026-04-05');
  });
});

ortakTarihSenaryolari();
