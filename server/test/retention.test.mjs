// Saklama kuralı (saf fonksiyon). Beklenen değerler gereksinimden elle hesaplandı:
// en yeni 3 her zaman kalır; son 30 günde her UTC gününün en sonu; 30 günden eskide her UTC takvim ayının en sonu.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { selectBackupsToDelete } from '../src/retention.mjs';
import { DAY, recordAt } from './helpers.mjs';

/** 2026-11-28T12:00:00.000Z */
const NOW = Date.UTC(2026, 10, 28, 12, 0, 0);
const HOUR = 60 * 60 * 1000;

const ids = (records) => records.map((record) => record.id);
const sorted = (values) => [...values].sort();
const deleted = (records, now = NOW) => sorted(selectBackupsToDelete(records, now));

/** Bugünün üç yedeği: her senaryoda "en yeni 3" bunlar olsun diye. */
const todayTop3 = () => [recordAt('2026-11-28T09:00:00Z', 'aaaa0001'), recordAt('2026-11-28T10:00:00Z', 'aaaa0002'), recordAt('2026-11-28T11:00:00Z', 'aaaa0003')];

describe('selectBackupsToDelete', () => {
  it('boş liste → hiçbir şey silinmez', () => {
    assert.deepEqual(selectBackupsToDelete([], NOW), []);
  });

  it('tek kayıt (çok eski bile olsa) → silinmez', () => {
    assert.deepEqual(selectBackupsToDelete([recordAt('2019-01-01T00:00:00Z')], NOW), []);
  });

  it('girdi dizisini değiştirmez', () => {
    const input = [recordAt('2026-11-01T00:00:00Z', '00000001'), ...todayTop3(), recordAt('2026-11-28T08:00:00Z', '00000002')];
    const copy = structuredClone(input);
    selectBackupsToDelete(input, NOW);
    assert.deepEqual(input, copy);
  });

  it('aynı gün 3 yedek → üçü de kalır (en yeni 3)', () => {
    assert.deepEqual(selectBackupsToDelete(todayTop3(), NOW), []);
  });

  it('aynı gün 5 yedek → en eski 2 silinir', () => {
    const older = [recordAt('2026-11-28T07:00:00Z', 'bbbb0001'), recordAt('2026-11-28T08:00:00Z', 'bbbb0002')];
    assert.deepEqual(deleted([...todayTop3(), ...older]), sorted(ids(older)));
  });

  it('en yeni 3, 30 günden eski ve aynı ayda olsa bile kalır; 4. yedek ay kuralına tabidir', () => {
    // Üçü de Mart 2026'da (30 günden eski, aynı ay): ay kuralı yalnız birini tutardı, "en yeni 3" üçünü de tutar.
    const top3 = [recordAt('2026-03-02T00:00:00Z', 'cccc0001'), recordAt('2026-03-03T00:00:00Z', 'cccc0002'), recordAt('2026-03-04T00:00:00Z', 'cccc0003')];
    assert.deepEqual(selectBackupsToDelete(top3, NOW), []);
    const march1 = recordAt('2026-03-01T00:00:00Z', 'cccc0004'); // aynı ay, Mart'ın en sonu zaten 4 Mart
    const feb27 = recordAt('2026-02-27T00:00:00Z', 'cccc0005'); // Şubat'ın en sonu
    const feb26 = recordAt('2026-02-26T00:00:00Z', 'cccc0006');
    assert.deepEqual(deleted([...top3, march1, feb27, feb26]), sorted([march1.id, feb26.id]));
  });

  it('son 30 günde her UTC gününün yalnız en sonu kalır', () => {
    const yesterday = [recordAt('2026-11-27T10:00:00Z', 'dddd0001'), recordAt('2026-11-27T11:00:00Z', 'dddd0002'), recordAt('2026-11-27T23:00:00Z', 'dddd0003')];
    assert.deepEqual(deleted([...todayTop3(), ...yesterday]), sorted(['20261127T100000Z-dddd0001', '20261127T110000Z-dddd0002']));
  });

  it('gün sınırı UTC: 23:59:59Z ve 00:00:00Z farklı günlerdir (İstanbul saati değil)', () => {
    const lastOf26 = recordAt('2026-11-26T23:59:59Z', 'eeee0001');
    const firstOf27 = recordAt('2026-11-27T00:00:00Z', 'eeee0002');
    // 26 Kasım 21:30Z, İstanbul'da (UTC+3) 27 Kasım 00:30 olurdu; UTC'de 26'sıdır ve 23:59:59Z'ye yenilir.
    const earlierOf26 = recordAt('2026-11-26T21:30:00Z', 'eeee0003');
    assert.deepEqual(deleted([...todayTop3(), lastOf26, firstOf27, earlierOf26]), [earlierOf26.id]);
  });

  it('30 gün sınırı: 29 gün önce günlük, 31 gün önce aylık kurala girer', () => {
    // NOW-29g = 2026-10-30T12:00Z (aynı gün 08:00 silinir), NOW-31g = 2026-10-28T12:00Z, NOW-32g = 2026-10-27T12:00Z.
    // Ekim 2026'nın "30 günden eski" kısmında en son olan 28 Ekim 12:00 kalır, 27 Ekim gider. 30 Ekim (günlük)
    // ayın en sonu olsa bile aylık seçimi etkilemez: aylık kural yalnız 30 günden eskiler arasında seçer.
    const day29 = recordAt(new Date(NOW - 29 * DAY).toISOString(), 'ffff0001');
    const day29Earlier = recordAt('2026-10-30T08:00:00Z', 'ffff0002');
    const day31 = recordAt(new Date(NOW - 31 * DAY).toISOString(), 'ffff0003');
    const day32 = recordAt(new Date(NOW - 32 * DAY).toISOString(), 'ffff0004');
    assert.equal(day29.createdAt, '2026-10-30T12:00:00.000Z');
    assert.equal(day31.createdAt, '2026-10-28T12:00:00.000Z');
    assert.deepEqual(deleted([...todayTop3(), day29, day29Earlier, day31, day32]), sorted([day29Earlier.id, day32.id]));
  });

  it('tam 30 gün önceki yedek "son 30 gün" içinde sayılır (kapsayıcı yorum)', () => {
    // Gereksinim tam sınırı söylemiyor; "son 30 gün içinde" kapsayıcı okundu. Kapsayıcıysa 29 Ekim 12:00 günlük
    // kurala, 29 Ekim 11:00 (30 gün 1 saat önce) aylık kurala girer ve ikisi de kalır.
    const exactly30 = recordAt(new Date(NOW - 30 * DAY).toISOString(), 'abab0001');
    const justOlder = recordAt(new Date(NOW - 30 * DAY - HOUR).toISOString(), 'abab0002');
    assert.equal(exactly30.createdAt, '2026-10-29T12:00:00.000Z');
    assert.deepEqual(selectBackupsToDelete([...todayTop3(), exactly30, justOlder], NOW), []);
    // 1 ms sonra (30 gün + 1 ms) ikisi de aynı aylık döneme düşer → eskisi silinir.
    assert.deepEqual(selectBackupsToDelete([...todayTop3(), exactly30, justOlder], NOW + 1), [justOlder.id]);
  });

  it('ay ve yıl dönümü: 31 Aralık 23:59:59Z Aralık\'a, 1 Ocak 00:00:00Z Ocak\'a aittir', () => {
    const dec15 = recordAt('2025-12-15T10:00:00Z', 'acac0001');
    const dec31 = recordAt('2025-12-31T23:59:59Z', 'acac0002');
    const jan01 = recordAt('2026-01-01T00:00:00Z', 'acac0003');
    const jan20 = recordAt('2026-01-20T10:00:00Z', 'acac0004');
    assert.deepEqual(deleted([...todayTop3(), dec15, dec31, jan01, jan20]), sorted([dec15.id, jan01.id]));
  });

  it('şubat 29 (artık yıl) ayın en sonu olarak kalır', () => {
    const feb28 = recordAt('2024-02-28T23:00:00Z', 'adad0001');
    const feb29 = recordAt('2024-02-29T01:00:00Z', 'adad0002');
    const mar01 = recordAt('2024-03-01T00:00:00Z', 'adad0003');
    assert.deepEqual(deleted([...todayTop3(), feb28, feb29, mar01]), [feb28.id]);
  });

  it('aynı saniyede iki yedek (farklı ms): sonraki kalır', () => {
    const first = { ...recordAt('2026-11-20T10:00:00.100Z', 'aeae0001') };
    const second = { ...recordAt('2026-11-20T10:00:00.900Z', 'aeae0002') };
    assert.equal(first.id.slice(0, 16), second.id.slice(0, 16)); // aynı saniye damgası
    assert.deepEqual(deleted([...todayTop3(), first, second]), [first.id]);
  });

  it('aynı milisaniyede iki yedek: tam biri silinir ve sonuç girdi sırasından bağımsızdır', () => {
    const a = recordAt('2026-11-20T10:00:00.500Z', 'afaf0001');
    const b = recordAt('2026-11-20T10:00:00.500Z', 'afaf0002');
    const forward = selectBackupsToDelete([...todayTop3(), a, b], NOW);
    const backward = selectBackupsToDelete([b, a, ...todayTop3().reverse()], NOW);
    assert.equal(forward.length, 1);
    assert.deepEqual(forward, backward);
  });

  it('sırasız girdi sıralı girdiyle aynı sonucu verir', () => {
    const records = [
      ...todayTop3(),
      recordAt('2026-11-27T10:00:00Z', 'b0b00001'),
      recordAt('2026-11-27T20:00:00Z', 'b0b00002'),
      recordAt('2026-09-05T00:00:00Z', 'b0b00003'),
      recordAt('2026-09-25T00:00:00Z', 'b0b00004'),
      recordAt('2026-08-31T23:00:00Z', 'b0b00005'),
    ];
    const expected = sorted(['20261127T100000Z-b0b00001', '20260905T000000Z-b0b00003']);
    assert.deepEqual(deleted(records), expected);
    // Birkaç farklı karıştırma (sabit permütasyonlar, rastgelelik yok)
    for (const order of [[7, 0, 3, 5, 1, 6, 4, 2], [2, 4, 6, 1, 5, 3, 0, 7], [5, 6, 7, 0, 1, 2, 3, 4]]) {
      assert.deepEqual(deleted(order.map((index) => records[index])), expected);
    }
  });

  it('gelecek tarihli yedekler (saat geri alınmış): bugünün en son yedeği ve dün silinmez', () => {
    // Sunucu saati bir ara 2027'yi gösterip düzeltilmiş: 2027 tarihli üç yedek "en yeni 3" olur.
    const future = [recordAt('2027-03-01T08:00:00Z', 'c0c00001'), recordAt('2027-03-01T09:00:00Z', 'c0c00002'), recordAt('2027-03-01T10:00:00Z', 'c0c00003')];
    const today = [recordAt('2026-11-28T09:00:00Z', 'c0c00004'), recordAt('2026-11-28T10:00:00Z', 'c0c00005'), recordAt('2026-11-28T11:00:00Z', 'c0c00006')];
    const yesterday = recordAt('2026-11-27T11:00:00Z', 'c0c00007');
    const result = deleted([...future, ...today, yesterday]);
    assert.ok(!result.includes('20261128T110000Z-c0c00006'), 'bugünün en son (gerçek en yeni) yedeği silinmemeli');
    assert.ok(!result.includes(yesterday.id));
    for (const record of future) assert.ok(!result.includes(record.id));
    assert.deepEqual(result, sorted(['20261128T090000Z-c0c00004', '20261128T100000Z-c0c00005']));
  });

  it('5 yıllık geçmiş (6 saatte bir, 7305 yedek): 93 kalır, doğru olanlar kalır', () => {
    // Yedekler NOW - k*6s, k = 0..7304 → en eskisi 2021-11-28T12:00Z (1826 gün; arada 29 Şubat 2024).
    // Elle sayım: en yeni 3 = 28 Kas 12:00, 06:00, 00:00. Günlük pencere [29 Eki 12:00, 28 Kas 12:00] (kapsayıcı)
    // → 29 Eki..28 Kas = 31 gün, her günün en sonu (28 Kas'ınki zaten en yeni 3'te) → 31 + 2 = 33.
    // 30 günden eskiler: Kasım 2021 .. Ekim 2026 = 60 ay, her ayın en sonu → 60. Toplam 93.
    const records = [];
    for (let k = 0; k <= 7304; k++) records.push(recordAt(new Date(NOW - k * 6 * HOUR).toISOString(), k.toString(16).padStart(8, '0')));
    assert.equal(records.at(-1).createdAt, '2021-11-28T12:00:00.000Z');
    const toDelete = new Set(selectBackupsToDelete(records, NOW));
    const kept = records.filter((record) => !toDelete.has(record.id)).map((record) => record.createdAt);
    assert.equal(toDelete.size, 7305 - 93);
    assert.equal(kept.length, 93);
    const mustKeep = [
      '2026-11-28T12:00:00.000Z',
      '2026-11-28T06:00:00.000Z',
      '2026-11-28T00:00:00.000Z',
      '2026-11-27T18:00:00.000Z',
      '2026-10-29T18:00:00.000Z', // günlük pencerenin ilk günü
      '2026-10-29T06:00:00.000Z', // Ekim 2026'nın 30 günden eski kısmının en sonu
      '2026-09-30T18:00:00.000Z',
      '2024-02-29T18:00:00.000Z', // artık yıl
      '2021-12-31T18:00:00.000Z',
      '2021-11-30T18:00:00.000Z', // en eski ay
    ];
    for (const createdAt of mustKeep) assert.ok(kept.includes(createdAt), `${createdAt} kalmalı`);
    for (const createdAt of ['2026-11-27T12:00:00.000Z', '2026-10-29T00:00:00.000Z', '2026-09-30T12:00:00.000Z', '2021-11-28T12:00:00.000Z']) {
      assert.ok(!kept.includes(createdAt), `${createdAt} silinmeli`);
    }
  });
});
