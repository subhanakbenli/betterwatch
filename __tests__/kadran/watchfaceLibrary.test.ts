import {
  addWatchface,
  deleteWatchface,
  listWatchfaces,
  loadWatchFirmware,
  markWatchfaceSent,
  recordWatchfaceAppeared,
  saveWatchFirmware,
  type NewWatchface,
} from '../../src/data/watchfaceRepository';
import { formatFileSize, isAwaitingAnswer } from '../../src/domain/watchface';
import { migratedDb } from '../yardimci/testVeriTabani';

/**
 * Gereksinim: kitaplık kaydı gönderildi → yanıt bekliyor → evet/hayır; yeni gönderimde soru yeniden çıkar;
 * uyarılar saklanıp geri okunur (Gadgetbridge sonucu bildirmediği için kullanıcıya sorulur, kadran.md §2.3).
 */

function face(overrides: Partial<NewWatchface> = {}): NewWatchface {
  return {
    originalName: 'mavi.hwt',
    fileName: '1700000000000.hwt',
    sizeBytes: 1_234_567,
    title: 'Mavi',
    screenCode: 'HWHD09',
    warnings: [],
    ...overrides,
  };
}

describe('isAwaitingAnswer', () => {
  test('hiç gönderilmedi → soru yok', () => {
    expect(isAwaitingAnswer({ lastSentAt: null, answeredAt: null })).toBe(false);
  });
  test('gönderildi, yanıt yok → soru bekliyor', () => {
    expect(isAwaitingAnswer({ lastSentAt: 1000, answeredAt: null })).toBe(true);
  });
  test('gönderimden sonra yanıtlandı → soru yok', () => {
    expect(isAwaitingAnswer({ lastSentAt: 1000, answeredAt: 2000 })).toBe(false);
  });
  test('yanıttan sonra yeniden gönderildi → soru yeniden çıkar', () => {
    expect(isAwaitingAnswer({ lastSentAt: 3000, answeredAt: 2000 })).toBe(true);
  });
});

describe('kitaplık kaydı (sqlite)', () => {
  test('ekle → listele: alanlar ve boş uyarı listesi geri okunur', async () => {
    const { db } = await migratedDb();
    const id = await addWatchface(db, face(), 5000);
    const [saved] = await listWatchfaces(db);
    expect(saved).toEqual({
      id,
      originalName: 'mavi.hwt',
      fileName: '1700000000000.hwt',
      sizeBytes: 1_234_567,
      title: 'Mavi',
      screenCode: 'HWHD09',
      warnings: [],
      addedAt: 5000,
      lastSentAt: null,
      appeared: null,
      answeredAt: null,
    });
    expect(isAwaitingAnswer(saved!)).toBe(false);
  });

  test('uyarılar sırasıyla saklanıp geri okunur; başlık/ekran yoksa null', async () => {
    const { db } = await migratedDb();
    await addWatchface(db, face({ title: null, screenCode: null, warnings: ['not_hwt_extension', 'resolution_unknown'] }));
    const [saved] = await listWatchfaces(db);
    expect(saved?.warnings).toEqual(['not_hwt_extension', 'resolution_unknown']);
    expect(saved?.title).toBeNull();
    expect(saved?.screenCode).toBeNull();
  });

  test('tüm uyarı türleri birlikte geri okunur', async () => {
    const { db } = await migratedDb();
    const all = [
      'not_hwt_extension',
      'not_zip',
      'missing_description',
      'missing_payload',
      'missing_nested_binary',
      'resolution_mismatch',
      'resolution_unknown',
    ] as const;
    await addWatchface(db, face({ warnings: [...all] }));
    expect((await listWatchfaces(db))[0]?.warnings).toEqual([...all]);
  });

  test('veri tabanında bilinmeyen uyarı metni atılır, çökmez', async () => {
    const { raw, db } = await migratedDb();
    await addWatchface(db, face());
    raw.exec("UPDATE watchfaces SET warnings = 'not_zip,eski_uyari,,resolution_unknown'");
    expect((await listWatchfaces(db))[0]?.warnings).toEqual(['not_zip', 'resolution_unknown']);
  });

  test('gönder → soru bekler → hayır → soru kalkar → yeniden gönder → soru yeniden çıkar → evet', async () => {
    const { db } = await migratedDb();
    const id = await addWatchface(db, face(), 1000);
    const current = async () => (await listWatchfaces(db))[0]!;

    await markWatchfaceSent(db, id, 2000);
    expect(isAwaitingAnswer(await current())).toBe(true);
    expect((await current()).appeared).toBeNull();

    await recordWatchfaceAppeared(db, id, false, 3000);
    expect(isAwaitingAnswer(await current())).toBe(false);
    expect((await current()).appeared).toBe(false);

    await markWatchfaceSent(db, id, 4000);
    expect(isAwaitingAnswer(await current())).toBe(true);
    // Önceki yanıt tarih olarak durur (kart "saatte görünmedi" rozetini gösterebilir), ama soru yeniden sorulur.
    expect((await current()).lastSentAt).toBe(4000);

    await recordWatchfaceAppeared(db, id, true, 5000);
    const final = await current();
    expect(isAwaitingAnswer(final)).toBe(false);
    expect(final.appeared).toBe(true);
    expect(final.answeredAt).toBe(5000);
  });

  test('liste en son eklenen önce; silinen kayıt listeden çıkar, diğeri kalır', async () => {
    const { db } = await migratedDb();
    const first = await addWatchface(db, face({ fileName: 'a.hwt' }), 1000);
    const second = await addWatchface(db, face({ fileName: 'b.hwt' }), 2000);
    expect((await listWatchfaces(db)).map((item) => item.id)).toEqual([second, first]);
    await deleteWatchface(db, second);
    expect((await listWatchfaces(db)).map((item) => item.id)).toEqual([first]);
  });

  test('aynı kitaplık dosya adı iki kez eklenemez', async () => {
    const { db } = await migratedDb();
    await addWatchface(db, face({ fileName: 'ayni.hwt' }));
    await expect(addWatchface(db, face({ fileName: 'ayni.hwt' }))).rejects.toThrow();
  });

  test('yazılım sürümü: kayıt yoksa boş metin; baştaki/sondaki boşluk kırpılarak saklanır', async () => {
    const { db } = await migratedDb();
    expect(await loadWatchFirmware(db)).toBe('');
    await saveWatchFirmware(db, '  6.0.0.188(C00E185R1P2) \n');
    expect(await loadWatchFirmware(db)).toBe('6.0.0.188(C00E185R1P2)');
    await saveWatchFirmware(db, '6.1.0.117');
    expect(await loadWatchFirmware(db)).toBe('6.1.0.117');
  });
});

describe('formatFileSize', () => {
  test.each([
    [0, '0 KB'],
    [1, '1 KB'],
    [1024, '1 KB'],
    [1025, '2 KB'],
    [820 * 1024, '820 KB'],
    [1024 * 1024, '1 MB'],
    [Math.round(1.4 * 1024 * 1024), '1,4 MB'],
    [25 * 1024 * 1024, '25 MB'],
  ])('%p bayt → %p', (input, expected) => {
    expect(formatFileSize(input)).toBe(expected);
  });
});
