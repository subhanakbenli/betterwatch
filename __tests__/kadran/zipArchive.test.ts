import { decodeUtf8, looksLikeZip, readStoredEntry, readZipEntries } from '../../src/domain/zipArchive';
import { buildZip, bytes } from '../yardimci/kadranZip';

function text(data: Uint8Array | null): string | null {
  return data === null ? null : Buffer.from(data).toString('utf8');
}

describe('zip okuyucu (merkezi dizin)', () => {
  test('girdi adlarını, yöntemini ve sıkıştırmasız girdinin içeriğini okur', () => {
    const zip = buildZip([
      { name: 'a.txt', data: 'merhaba' },
      { name: 'klasor/b.bin', data: 'x'.repeat(500), method: 8 },
    ]);
    expect(looksLikeZip(zip)).toBe(true);
    const entries = readZipEntries(zip);
    expect(entries?.map((entry) => [entry.name, entry.method])).toEqual([
      ['a.txt', 0],
      ['klasor/b.bin', 8],
    ]);
    expect(text(readStoredEntry(zip, entries![0]!))).toBe('merhaba');
    // Sıkıştırılmış girdi açılmaz (uydurma içerik dönmez).
    expect(readStoredEntry(zip, entries![1]!)).toBeNull();
  });

  test('boş zip (yalnız EOCD) → boş liste', () => {
    const zip = buildZip([]);
    expect(readZipEntries(zip)).toEqual([]);
  });

  test('zip yorumu olan dosya okunur', () => {
    const zip = buildZip([{ name: 'a.txt', data: 'x' }], { comment: 'Bu bir yorum, içinde Türkçe: ğüşıöç' });
    expect(readZipEntries(zip)?.map((entry) => entry.name)).toEqual(['a.txt']);
  });

  test('en uzun (65535 bayt) yorum da okunur', () => {
    const zip = buildZip([{ name: 'a.txt', data: 'x' }], { comment: 'y'.repeat(0xffff) });
    expect(readZipEntries(zip)?.map((entry) => entry.name)).toEqual(['a.txt']);
  });

  test('Türkçe karakterli girdi adı UTF-8 olarak çözülür', () => {
    const zip = buildZip([{ name: 'görseller/şık_ğüİı.png', data: 'x' }]);
    expect(readZipEntries(zip)?.[0]?.name).toBe('görseller/şık_ğüİı.png');
  });

  test('çok sayıda girdi (5000) okunur', () => {
    const inputs = Array.from({ length: 5000 }, (_, index) => ({ name: `res/${index}.png`, data: 'p' }));
    const entries = readZipEntries(buildZip(inputs));
    expect(entries).toHaveLength(5000);
    expect(entries?.[4999]?.name).toBe('res/4999.png');
  });

  test.each([
    ['boş dosya', new Uint8Array()],
    ['3 bayt', new Uint8Array([0x50, 0x4b, 0x03])],
    ['zip olmayan metin', bytes('<html>bu bir zip değil</html>')],
  ])('%s → zip değil, çökmez', (_label, input) => {
    expect(looksLikeZip(input)).toBe(false);
    expect(readZipEntries(input)).toBeNull();
  });

  test('kesik dosya (sonu kesilmiş) → null', () => {
    const zip = buildZip([{ name: 'a.txt', data: 'x'.repeat(100) }]);
    expect(readZipEntries(zip.subarray(0, zip.length - 5))).toBeNull();
    expect(readZipEntries(zip.subarray(0, 40))).toBeNull();
  });

  test('merkezi dizin ofseti dosya dışını gösteriyorsa → null', () => {
    const zip = buildZip([{ name: 'a.txt', data: 'x' }], { overrideDirectoryOffset: 0x00ffffff });
    expect(readZipEntries(zip)).toBeNull();
  });

  test('ZIP64 işareti (merkezi dizin ofseti 0xffffffff) → null, çökmez', () => {
    const zip = buildZip([{ name: 'a.txt', data: 'x' }], { overrideDirectoryOffset: 0xffffffff });
    expect(readZipEntries(zip)).toBeNull();
  });

  test('ZIP64 işareti (girdi boyutu 0xffffffff) → null, çökmez', () => {
    const zip = buildZip([{ name: 'a.txt', data: 'x' }], { overrideCompressedSize: 0xffffffff });
    expect(readZipEntries(zip)).toBeNull();
  });

  test('girdinin boyutu dosyadan büyükse içerik okunmaz (null)', () => {
    const zip = buildZip([{ name: 'a.txt', data: 'abc' }]);
    const entry = readZipEntries(zip)![0]!;
    expect(readStoredEntry(zip, { ...entry, compressedSize: 10_000 })).toBeNull();
    expect(readStoredEntry(zip, { ...entry, localHeaderOffset: zip.length + 1 })).toBeNull();
  });
});

describe('decodeUtf8', () => {
  test('ASCII, Türkçe ve 4 baytlık karakterler', () => {
    expect(decodeUtf8(bytes('abc'))).toBe('abc');
    expect(decodeUtf8(bytes('Çiçek Şık ğüİı'))).toBe('Çiçek Şık ğüİı');
    expect(decodeUtf8(bytes('saat ⌚ 🙂'))).toBe('saat ⌚ 🙂');
  });

  test('yarım kalmış çok baytlı dizi çökertmez (yerine U+FFFD)', () => {
    expect(decodeUtf8(new Uint8Array([0x61, 0xc4]))).toBe('a�');
    expect(decodeUtf8(new Uint8Array([0xe2, 0x28, 0xa1]))).toContain('(');
  });

  // S2-03 (düzeldi, 3. tur): 0xF5-0xF7 ile başlayan 4 baytlık dizi U+10FFFF'ten büyük kod noktası üretir;
  // eskiden String.fromCodePoint RangeError fırlatıyordu. Gereksinim: bozuk girdide çökme yok, dizi U+FFFD olur.
  test('U+10FFFF üstüne çıkan bozuk 4 baytlık dizi çökertmez, U+FFFD olur [S2-03]', () => {
    expect(() => decodeUtf8(new Uint8Array([0xf7, 0xbf, 0xbf, 0xbf]))).not.toThrow();
    const text = decodeUtf8(new Uint8Array([0x61, 0xf7, 0xbf, 0xbf, 0xbf, 0x62]));
    expect(text.startsWith('a\uFFFD')).toBe(true);
    expect(text.endsWith('b')).toBe(true);
    expect([...text].every((ch) => ch === 'a' || ch === 'b' || ch === '\uFFFD')).toBe(true);
  });

  test('vekil (surrogate) kod noktası kodlayan dizi (ED A0 80 = U+D800) U+FFFD olur, çökmez', () => {
    const text = decodeUtf8(new Uint8Array([0xed, 0xa0, 0x80]));
    expect([...text].every((ch) => ch === '\uFFFD')).toBe(true);
  });

  test('sınır: U+10FFFF (F4 8F BF BF) geçerli, U+110000 (F4 90 80 80) değil', () => {
    expect(decodeUtf8(new Uint8Array([0xf4, 0x8f, 0xbf, 0xbf]))).toBe(String.fromCodePoint(0x10ffff));
    expect(decodeUtf8(new Uint8Array([0xf4, 0x90, 0x80, 0x80]))).not.toContain(String.fromCodePoint(0x10ffff));
    expect(() => decodeUtf8(new Uint8Array([0xf4, 0x90, 0x80, 0x80]))).not.toThrow();
  });

  test('her tek baytlık ve rastgele 4 baytlık girdi fırlatmaz (F0-FF başlangıçlarının hepsi)', () => {
    for (let first = 0; first <= 0xff; first++) {
      for (const rest of [[0xbf, 0xbf, 0xbf], [0x80, 0x80, 0x80], [0x41], []]) {
        expect(() => decodeUtf8(new Uint8Array([first, ...rest]))).not.toThrow();
      }
    }
  });
});
