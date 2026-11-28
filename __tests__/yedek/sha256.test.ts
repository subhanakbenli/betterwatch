import { createHash, randomBytes } from 'node:crypto';

import { sha256Hex } from '../../src/domain/sha256';

/**
 * Gereksinim: indirilen yedek sunucunun bildirdiği sha256 ile karşılaştırılır; özet yanlış hesaplanırsa ya sağlam
 * yedek reddedilir ya da bozuk yedek kabul edilir. Beklenen değerler FIPS 180-4 / NIST örnekleri ve Node `crypto`.
 */
const text = (value: string) => new TextEncoder().encode(value);
const nodeSha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

describe('NIST / bilinen vektörler', () => {
  test('boş girdi', () => {
    expect(sha256Hex(new Uint8Array(0))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
  test('"abc"', () => {
    expect(sha256Hex(text('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  test('448 bitlik vektör (dolgu ikinci bloğa taşar)', () => {
    expect(sha256Hex(text('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });
  test('896 bitlik vektör', () => {
    const input =
      'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu';
    expect(sha256Hex(text(input))).toBe('cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1');
  });
  test("1 milyon 'a'", () => {
    expect(sha256Hex(new Uint8Array(1_000_000).fill(0x61))).toBe(
      'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0',
    );
  });
});

describe('Node crypto ile karşılaştırma', () => {
  test('0-300 baytın her uzunluğu (blok ve dolgu sınırları: 55, 56, 63, 64, 119, 120 …)', () => {
    for (let length = 0; length <= 300; length++) {
      const bytes = randomBytes(length);
      expect([length, sha256Hex(bytes)]).toEqual([length, nodeSha(bytes)]);
    }
  });

  test('büyük girdiler (64 KB, 1 MB + 7, 3 MB − 1)', () => {
    for (const length of [65_536, 1_048_583, 3 * 1024 * 1024 - 1]) {
      const bytes = randomBytes(length);
      expect(sha256Hex(bytes)).toBe(nodeSha(bytes));
    }
  });

  test('daha büyük bir tamponun parçası (byteOffset ≠ 0) yalnız kendi baytlarıyla özetlenir', () => {
    const big = randomBytes(1000);
    const view = new Uint8Array(big.buffer, big.byteOffset + 13, 517);
    expect(sha256Hex(view)).toBe(nodeSha(Buffer.from(view)));
  });

  test('sonuç her zaman 64 haneli küçük harf onaltılık', () => {
    expect(sha256Hex(randomBytes(77))).toMatch(/^[0-9a-f]{64}$/);
  });
});
