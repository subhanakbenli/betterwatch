/**
 * @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 * @jest-environment-options {"tz": "Europe/Berlin"}
 */
import { localDayRangeMs } from '../../src/domain/dates';
import { summarizeSleep, sleepDayOf } from '../../src/domain/health';
import { readGadgetbridgeDay } from '../../src/integrations/gadgetbridge/queries';
import { addDevice, addStress, gadgetbridgeDb } from '../yardimci/gadgetbridgeDb';

/** Gereksinim: gün aralığı yerel gece yarısından ertesi gece yarısına; yaz saati geçiş günlerinde 23/25 saat. */
const HOUR = 3_600_000;

test('ön koşul: Berlin 2026 geçişleri 29 Mart ve 25 Ekim', () => {
  expect(new Date(2026, 2, 28, 12).getTimezoneOffset()).toBe(-60);
  expect(new Date(2026, 2, 29, 12).getTimezoneOffset()).toBe(-120);
  expect(new Date(2026, 9, 25, 12).getTimezoneOffset()).toBe(-60);
});

describe('localDayRangeMs', () => {
  test('normal gün 24 saat, yerel gece yarısından başlar', () => {
    const range = localDayRangeMs('2026-11-28');
    expect(range.startMs).toBe(Date.parse('2026-11-27T23:00:00Z'));
    expect(range.endMs - range.startMs).toBe(24 * HOUR);
  });

  test('ilkbahar geçişi (29 Mart) 23 saat', () => {
    const range = localDayRangeMs('2026-03-29');
    expect(range.startMs).toBe(Date.parse('2026-03-28T23:00:00Z'));
    expect(range.endMs).toBe(Date.parse('2026-03-29T22:00:00Z'));
    expect(range.endMs - range.startMs).toBe(23 * HOUR);
  });

  test('sonbahar geçişi (25 Ekim) 25 saat', () => {
    const range = localDayRangeMs('2026-10-25');
    expect(range.startMs).toBe(Date.parse('2026-10-24T22:00:00Z'));
    expect(range.endMs).toBe(Date.parse('2026-10-25T23:00:00Z'));
    expect(range.endMs - range.startMs).toBe(25 * HOUR);
  });

  test('ardışık günler boşluksuz ve örtüşmesiz', () => {
    for (const [day, next] of [
      ['2026-03-28', '2026-03-29'],
      ['2026-03-29', '2026-03-30'],
      ['2026-10-24', '2026-10-25'],
      ['2026-10-25', '2026-10-26'],
    ] as const) {
      expect(localDayRangeMs(day).endMs).toBe(localDayRangeMs(next).startMs);
    }
  });
});

describe('geçiş günlerinde sağlık verisi', () => {
  test('25 Ekim (25 saat): yerel 23:30 stres ölçümü o güne girer', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, 'HUAWEIWATCHGT6', 'X');
    addStress(raw, watch, Date.parse('2026-10-25T22:30:00Z'), 40); // yerel 23:30 (+01)
    addStress(raw, watch, Date.parse('2026-10-25T00:30:00Z'), 20); // yerel 02:30 (+02, ilk kez)
    addStress(raw, watch, Date.parse('2026-10-25T01:30:00Z'), 30); // yerel 02:30 (+01, ikinci kez)
    const stress = (await readGadgetbridgeDay(db, '2026-10-25')).day.stress;
    expect(stress?.stats.count).toBe(3);
  });

  test('saat geri alınan gece uyku süresi gerçek süredir (8 saat değil 9 saat)', () => {
    // 24 Ekim 23:00 (+02) – 25 Ekim 07:00 (+01): duvar saatinde 8 saat, gerçekte 9 saat.
    const night = { startMs: Date.parse('2026-10-24T21:00:00Z'), endMs: Date.parse('2026-10-25T06:00:00Z'), stages: [] };
    expect(sleepDayOf(night)).toBe('2026-10-25');
    expect(summarizeSleep([night])?.asleepMinutes).toBe(540);
  });
});
