import { addDays, formatDayLong, formatDayShort, isLocalDay, parseLocalDay, todayLocalDay, toLocalDay, yearOf } from '../../src/domain/dates';

/**
 * Saat diliminden bağımsız olması gereken gün kuralları. Her saat dilimi dosyası bunu çağırır;
 * dilime özgü (anlık zaman, yaz saati) testler o dosyada.
 */
export function ortakTarihSenaryolari(): void {
  describe('yerel takvim günü (saat dilimi: ' + process.env.TZ + ')', () => {
    test('23:59 ile ertesi 00:01 farklı günlere düşer', () => {
      expect(toLocalDay(new Date(2026, 10, 28, 23, 59, 59, 999))).toBe('2026-11-28');
      expect(toLocalDay(new Date(2026, 10, 29, 0, 1))).toBe('2026-11-29');
      expect(toLocalDay(new Date(2026, 10, 29, 0, 0, 0, 0))).toBe('2026-11-29');
    });

    test('yıl sonu: 31 Aralık 23:59 → 2026-12-31, 1 Ocak 00:01 → 2027-01-01', () => {
      expect(toLocalDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
      expect(toLocalDay(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01');
      expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
      expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    });

    test('artık yıl', () => {
      expect(isLocalDay('2028-02-29')).toBe(true);
      expect(isLocalDay('2000-02-29')).toBe(true);
      expect(isLocalDay('2026-02-29')).toBe(false);
      expect(isLocalDay('2100-02-29')).toBe(false);
      expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
      expect(addDays('2028-02-29', 1)).toBe('2028-03-01');
      expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
      expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
      expect(addDays('2028-02-29', 365)).toBe('2029-02-28');
    });

    test.each([
      '2026-02-30', '2026-02-31', '2026-04-31', '2026-13-01', '2026-00-10', '2026-01-00', '2026-01-32',
      '2026-1-5', '26-01-05', '2026/01/05', '2026-01-05T00:00', ' 2026-01-05', '2026-01-05 ', '', 'bugün', '2026-1a-05',
    ])('geçersiz gün reddedilir: %p', (day) => {
      expect(isLocalDay(day)).toBe(false);
      expect(() => parseLocalDay(day)).toThrow();
      expect(() => addDays(day, 1)).toThrow();
    });

    test('geçerli günler', () => {
      for (const day of ['2026-01-01', '2026-12-31', '2026-03-29', '2026-10-25', '2026-09-06', '2026-04-05']) {
        expect(isLocalDay(day)).toBe(true);
        expect(toLocalDay(parseLocalDay(day))).toBe(day);
      }
    });

    test('iki yıl boyunca addDays(+1) her günü tam bir kez, sırayla verir', () => {
      const seen: string[] = [];
      let day = '2025-12-25';
      for (let i = 0; i < 800; i++) {
        seen.push(day);
        const next = addDays(day, 1);
        expect(addDays(next, -1)).toBe(day);
        day = next;
      }
      expect(new Set(seen).size).toBe(800);
      expect([...seen].sort()).toEqual(seen);
      // 2025-12-25 + 799 gün: 2026'da 365, 2027'de 365 gün → 2026-12-25 (+365), 2027-12-25 (+730), +69 → 2028-03-03
      expect(seen[799]).toBe('2028-03-03');
    });

    test('her saatteki an kendi takvim gününe düşer (tüm 2026 boyunca, saat başları)', () => {
      for (let hour = 0; hour < 365 * 24; hour++) {
        const date = new Date(2026, 0, 1, hour);
        const expected = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        expect(toLocalDay(date)).toBe(expected);
      }
    });

    test('büyük adımlar', () => {
      expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
      expect(addDays('2026-03-01', 31)).toBe('2026-04-01');
      expect(addDays('2026-11-28', -365)).toBe('2025-11-28');
      expect(addDays('2026-11-28', 0)).toBe('2026-11-28');
    });

    test('Türkçe biçim', () => {
      expect(formatDayLong('2026-11-28')).toBe('28 Kasım 2026 Cumartesi');
      expect(formatDayShort('2026-11-28')).toBe('28 Kasım Cumartesi');
      expect(formatDayLong('2028-02-29')).toBe('29 Şubat 2028 Salı');
      expect(formatDayLong('2027-01-01')).toBe('1 Ocak 2027 Cuma');
      expect(yearOf('2026-12-31')).toBe(2026);
      expect(yearOf('2027-01-01')).toBe(2027);
    });

    test('todayLocalDay verilen anın yerel günü', () => {
      expect(todayLocalDay(new Date(2026, 5, 15, 0, 30))).toBe('2026-06-15');
      expect(isLocalDay(todayLocalDay())).toBe(true);
    });
  });
}
