import { formatCount, formatDistance, formatDuration, formatOneDecimal } from '../../src/domain/numberFormat';
import { findExportFileUri } from '../../src/integrations/gadgetbridge/exportUri';

/** Gereksinim (kod belgesi ve README): süre "7 sa 5 dk" / "45 dk" / "8 sa"; mesafe 1 km altı metre, üstü bir ondalık km. */

describe('formatDuration', () => {
  test.each([
    [0, '0 dk'],
    [45, '45 dk'],
    [59.4, '59 dk'],
    [59.6, '1 sa'],
    [60, '1 sa'],
    [425, '7 sa 5 dk'],
    [480, '8 sa'],
    [24 * 60 + 1, '24 sa 1 dk'],
  ])('%p dk → %p', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });
});

describe('formatDistance', () => {
  test.each([
    [0, '0 m'],
    [850, '850 m'],
    [999.4, '999 m'],
    [1000, '1 km'],
    [1049, '1 km'],
    [1050, '1,1 km'],
    [5234, '5,2 km'],
    [42195, '42,2 km'],
  ])('%p m → %p', (meters, expected) => {
    expect(formatDistance(meters)).toBe(expected);
  });
});

describe('formatOneDecimal / formatCount', () => {
  test('bir ondalık, virgüllü', () => {
    expect(formatOneDecimal(36.44)).toBe('36,4');
    expect(formatOneDecimal(36.45)).toBe('36,5');
    expect(formatOneDecimal(45)).toBe('45');
  });

  test('binlik ayraçlı tam sayı', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
    expect(formatCount(8432)).toBe('8.432');
    expect(formatCount(1_234_567)).toBe('1.234.567');
    expect(formatCount(8431.6)).toBe('8.432');
  });
});

describe('findExportFileUri (SAF klasör listesinden Gadgetbridge.db)', () => {
  const tree = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FGadgetbridge/document/';
  const uri = (name: string) => `${tree}primary%3ADocuments%2FGadgetbridge%2F${encodeURIComponent(name)}`;

  test('adı tam Gadgetbridge.db olan bulunur', () => {
    const list = [uri('notlar.txt'), uri('Gadgetbridge.db'), uri('foto.jpg')];
    expect(findExportFileUri(list)).toBe(uri('Gadgetbridge.db'));
  });

  test.each(['Gadgetbridge (1).db', 'Gadgetbridge.db-journal', 'Gadgetbridge.db-wal', 'eski-Gadgetbridge.db', 'Gadgetbridge.db.bak'])(
    'benzer ad %p bulunmaz',
    (name) => {
      expect(findExportFileUri([uri(name)])).toBeNull();
    },
  );

  test('boş liste → null', () => {
    expect(findExportFileUri([])).toBeNull();
  });

  test('bozuk yüzde kodlaması çökertmez', () => {
    expect(() => findExportFileUri(['content://x/document/%E0%A4%A', uri('Gadgetbridge.db')])).not.toThrow();
    expect(findExportFileUri(['content://x/document/%E0%A4%A', uri('Gadgetbridge.db')])).toBe(uri('Gadgetbridge.db'));
  });

  test('Türkçe karakterli klasör adı', () => {
    const turkish = `${tree}primary%3ABelgeler%2F${encodeURIComponent('Sağlık')}%2FGadgetbridge.db`;
    expect(findExportFileUri([turkish])).toBe(turkish);
  });

  test('başka dosya adı verilebilir', () => {
    expect(findExportFileUri([uri('gb.sqlite')], 'gb.sqlite')).toBe(uri('gb.sqlite'));
  });
});
