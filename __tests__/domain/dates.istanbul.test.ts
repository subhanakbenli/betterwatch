/**
 * @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 * @jest-environment-options {"tz": "Europe/Istanbul"}
 */
import { toLocalDay } from '../../src/domain/dates';
import { ortakTarihSenaryolari } from '../yardimci/tarihSenaryolari';

test('ön koşul: süreç Europe/Istanbul (UTC+3, yaz saati yok) diliminde', () => {
  expect(new Date(Date.UTC(2026, 0, 15, 12)).getTimezoneOffset()).toBe(-180);
  expect(new Date(Date.UTC(2026, 6, 15, 12)).getTimezoneOffset()).toBe(-180);
});

describe('Istanbul: gün UTC değil yerel saate göre', () => {
  test('UTC 20:59 = yerel 23:59 → aynı gün; UTC 21:01 = yerel 00:01 → ertesi gün', () => {
    expect(toLocalDay(new Date('2026-11-28T20:59:00Z'))).toBe('2026-11-28');
    expect(toLocalDay(new Date('2026-11-28T21:01:00Z'))).toBe('2026-11-29');
  });
  test('yıl sonu: UTC 2026-12-31 21:30 = yerel 2027-01-01 00:30', () => {
    expect(toLocalDay(new Date('2026-12-31T21:30:00Z'))).toBe('2027-01-01');
    expect(toLocalDay(new Date('2026-12-31T20:30:00Z'))).toBe('2026-12-31');
  });
});

ortakTarihSenaryolari();
