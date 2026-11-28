/**
 * @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 * @jest-environment-options {"tz": "Europe/Berlin"}
 */
import { addDays, parseLocalDay, toLocalDay } from '../../src/domain/dates';
import { ortakTarihSenaryolari } from '../yardimci/tarihSenaryolari';

// 2026 yaz saati: 29 Mart 02:00 → 03:00 (gün 23 saat), 25 Ekim 03:00 → 02:00 (gün 25 saat).
test('ön koşul: süreç Europe/Berlin diliminde, 2026 geçişleri beklenen günlerde', () => {
  expect(new Date(2026, 2, 28, 12).getTimezoneOffset()).toBe(-60);
  expect(new Date(2026, 2, 29, 12).getTimezoneOffset()).toBe(-120);
  expect(new Date(2026, 9, 24, 12).getTimezoneOffset()).toBe(-120);
  expect(new Date(2026, 9, 25, 12).getTimezoneOffset()).toBe(-60);
});

describe('Berlin yaz saati geçiş günleri', () => {
  test('ilkbahar (23 saatlik gün): gün sınırları', () => {
    expect(toLocalDay(new Date('2026-03-28T22:59:00Z'))).toBe('2026-03-28'); // yerel 23:59 (+01)
    expect(toLocalDay(new Date('2026-03-28T23:01:00Z'))).toBe('2026-03-29'); // yerel 00:01 (+01)
    expect(toLocalDay(new Date('2026-03-29T01:30:00Z'))).toBe('2026-03-29'); // yerel 03:30 (+02)
    expect(toLocalDay(new Date('2026-03-29T21:59:00Z'))).toBe('2026-03-29'); // yerel 23:59 (+02)
    expect(toLocalDay(new Date('2026-03-29T22:01:00Z'))).toBe('2026-03-30'); // yerel 00:01 (+02)
  });

  test('sonbahar (25 saatlik gün): iki kez yaşanan 02:30 da aynı gün', () => {
    expect(toLocalDay(new Date('2026-10-24T21:59:00Z'))).toBe('2026-10-24'); // yerel 23:59 (+02)
    expect(toLocalDay(new Date('2026-10-24T22:01:00Z'))).toBe('2026-10-25'); // yerel 00:01 (+02)
    expect(toLocalDay(new Date('2026-10-25T00:30:00Z'))).toBe('2026-10-25'); // yerel 02:30 (+02)
    expect(toLocalDay(new Date('2026-10-25T01:30:00Z'))).toBe('2026-10-25'); // yerel 02:30 (+01)
    expect(toLocalDay(new Date('2026-10-25T22:59:00Z'))).toBe('2026-10-25'); // yerel 23:59 (+01)
    expect(toLocalDay(new Date('2026-10-25T23:01:00Z'))).toBe('2026-10-26'); // yerel 00:01 (+01)
  });

  test('addDays geçiş günlerini atlamaz ve çiftlemez', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-03-30', -2)).toBe('2026-03-28');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(addDays('2026-10-26', -2)).toBe('2026-10-24');
    expect(addDays('2026-03-01', 240)).toBe('2026-10-27');
  });

  test('parseLocalDay geçiş gününü kendi takvim gününde verir', () => {
    expect(parseLocalDay('2026-03-29').getDate()).toBe(29);
    expect(parseLocalDay('2026-10-25').getDate()).toBe(25);
  });
});

ortakTarihSenaryolari();
