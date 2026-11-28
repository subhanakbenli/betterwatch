import { hasHwtExtension, inspectWatchface, parseDescriptionXml, payloadEntryForScreenCode } from '../../src/domain/watchfaceArchive';
import { FAKE_BIN, buildZip, bytes, descriptionXml, validHwt } from '../yardimci/kadranZip';

/**
 * Gereksinim (docs/arastirma/kadran.md §1.2, §1.3): geçerli kadran = zip; içinde description.xml ve
 * com.huawei.watchface (Honor: com.honor.watchface); screen kodu HWHD09/HNHD01 (466×466) GT 6'ya uyar,
 * başka kod uymaz; description.xml sıkıştırılmışsa çözünürlük "doğrulanamadı" (uyuyor/uymuyor değil).
 */

describe('geçerli kadran', () => {
  test('saklanmış description.xml + com.huawei.watchface + HWHD09 → uyarı yok', () => {
    const result = inspectWatchface('mavi.hwt', validHwt());
    expect(result).toEqual({ title: 'Deneme Kadranı', screenCode: 'HWHD09', warnings: [] });
  });

  test('Honor: HnTheme + HNHD01 + com.honor.watchface → uyarı yok', () => {
    const zip = buildZip([
      { name: 'description.xml', data: descriptionXml({ root: 'HnTheme', screen: 'HNHD01' }) },
      { name: 'com.honor.watchface', data: FAKE_BIN },
    ]);
    expect(inspectWatchface('honor.hwt', zip).warnings).toEqual([]);
  });

  test('uzantı büyük harf ya da boşluklu olsa da .hwt sayılır', () => {
    expect(hasHwtExtension('KADRAN.HWT')).toBe(true);
    expect(hasHwtExtension(' kadran.hwt ')).toBe(true);
    expect(hasHwtExtension('kadran.hwt.zip')).toBe(false);
    expect(hasHwtExtension('hwt')).toBe(false);
  });

  test('uzantı .zip ama içerik doğru → yalnız uzantı uyarısı (Gadgetbridge uzantıya bakmaz)', () => {
    expect(inspectWatchface('kadran.zip', validHwt()).warnings).toEqual(['not_hwt_extension']);
  });

  test('iç içe zip yük (saklanmış) içinde watchface.bin varsa uyarı yok', () => {
    const nested = buildZip([{ name: 'watchface.bin', data: FAKE_BIN }]);
    const zip = buildZip([
      { name: 'description.xml', data: descriptionXml() },
      { name: 'com.huawei.watchface', data: nested },
    ]);
    expect(inspectWatchface('a.hwt', zip).warnings).toEqual([]);
  });

  test('iç içe zip yükte watchface.bin yoksa uyarı', () => {
    const nested = buildZip([{ name: 'baska.bin', data: FAKE_BIN }]);
    const zip = buildZip([
      { name: 'description.xml', data: descriptionXml() },
      { name: 'com.huawei.watchface', data: nested },
    ]);
    expect(inspectWatchface('a.hwt', zip).warnings).toEqual(['missing_nested_binary']);
  });
});

describe('çözünürlük', () => {
  test('description.xml sıkıştırılmış (deflate) → "doğrulanamadı"; uyuyor da uymuyor da denmez', () => {
    const result = inspectWatchface('a.hwt', validHwt({ descriptionMethod: 8 }));
    expect(result.warnings).toEqual(['resolution_unknown']);
    expect(result.warnings).not.toContain('resolution_mismatch');
    // Okunamayan bilgi uydurulmaz.
    expect(result.screenCode).toBeNull();
    expect(result.title).toBeNull();
  });

  test('sıkıştırılmış description.xml yanlış çözünürlüklü olsa da "uymuyor" denemez, yalnız "doğrulanamadı"', () => {
    const result = inspectWatchface('a.hwt', validHwt({ description: descriptionXml({ screen: 'HWHD02' }), descriptionMethod: 8 }));
    expect(result.warnings).toEqual(['resolution_unknown']);
  });

  test.each(['HWHD02', 'HWHD01', 'HWHD10', 'HNHD02', 'hwhd09', '466*466', 'HWHD09X'])(
    'başka ekran kodu %p → uymuyor',
    (screen) => {
      const result = inspectWatchface('a.hwt', validHwt({ description: descriptionXml({ screen }) }));
      expect(result.warnings).toEqual(['resolution_mismatch']);
      expect(result.screenCode).toBe(screen);
    },
  );

  test('screen öğesi yok → uymuyor sayılır (Gadgetbridge boş kodu reddeder), "geçti" denmez', () => {
    const result = inspectWatchface('a.hwt', validHwt({ description: descriptionXml({ screen: null }) }));
    expect(result.warnings).toEqual(['resolution_mismatch']);
    expect(result.screenCode).toBeNull();
  });

  test('screen boş ya da yalnız boşluk → uymuyor', () => {
    for (const screen of ['', '   ']) {
      const result = inspectWatchface('a.hwt', validHwt({ description: descriptionXml({ screen }) }));
      expect(result.warnings).toEqual(['resolution_mismatch']);
    }
  });

  test('screen değerindeki baştaki/sondaki boşluk ve öznitelik sorun değil', () => {
    const xml = descriptionXml({ screen: null, extra: '<screen type="round">\n  HWHD09\n</screen>\n' });
    expect(inspectWatchface('a.hwt', validHwt({ description: xml })).warnings).toEqual([]);
  });
});

describe('eksik girdiler', () => {
  test('description.xml yok → uyarı; çözünürlük için "geçti" denmez', () => {
    const zip = buildZip([{ name: 'com.huawei.watchface', data: FAKE_BIN }]);
    const result = inspectWatchface('a.hwt', zip);
    expect(result.warnings).toContain('missing_description');
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  test('com.huawei.watchface yok → uyarı', () => {
    const zip = buildZip([{ name: 'description.xml', data: descriptionXml() }]);
    expect(inspectWatchface('a.hwt', zip).warnings).toEqual(['missing_payload']);
  });

  test('ikisi de yok → iki uyarı', () => {
    const zip = buildZip([{ name: 'baska.txt', data: 'x' }]);
    const warnings = inspectWatchface('a.hwt', zip).warnings;
    expect(warnings).toEqual(expect.arrayContaining(['missing_description', 'missing_payload']));
  });

  test('Huawei kökü (HwTheme) ile yalnız com.honor.watchface → yük eksik (Gadgetbridge yükü köke göre seçer)', () => {
    const zip = buildZip([
      { name: 'description.xml', data: descriptionXml({ root: 'HwTheme' }) },
      { name: 'com.honor.watchface', data: FAKE_BIN },
    ]);
    expect(inspectWatchface('a.hwt', zip).warnings).toEqual(['missing_payload']);
  });

  test('description.xml bir alt klasörde → kökte yok sayılır', () => {
    const zip = buildZip([
      { name: 'alt/description.xml', data: descriptionXml() },
      { name: 'com.huawei.watchface', data: FAKE_BIN },
    ]);
    expect(inspectWatchface('a.hwt', zip).warnings).toContain('missing_description');
  });
});

describe('zip olmayan / bozuk dosyalar', () => {
  test.each([
    ['boş dosya', new Uint8Array()],
    ['rastgele bayt', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])],
    ['metin', bytes('description.xml com.huawei.watchface HWHD09')],
    ['PK ile başlayan ama EOCD yok', new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0])],
  ])('%s → not_zip, çökmez, bilgi uydurulmaz', (_label, input) => {
    const result = inspectWatchface('a.hwt', input);
    expect(result).toEqual({ title: null, screenCode: null, warnings: ['not_zip'] });
  });

  test('kesik dosya → not_zip', () => {
    const zip = validHwt();
    expect(inspectWatchface('a.hwt', zip.subarray(0, Math.floor(zip.length / 2))).warnings).toEqual(['not_zip']);
  });

  test('ZIP64 işaretli dosya çökmez ve "geçti" denmez', () => {
    const zip = buildZip(
      [
        { name: 'description.xml', data: descriptionXml() },
        { name: 'com.huawei.watchface', data: FAKE_BIN },
      ],
      { overrideDirectoryOffset: 0xffffffff },
    );
    expect(inspectWatchface('a.hwt', zip).warnings.length).toBeGreaterThan(0);
  });

  test('zip yorumu olan geçerli kadran geçer', () => {
    const zip = buildZip(
      [
        { name: 'description.xml', data: descriptionXml() },
        { name: 'com.huawei.watchface', data: FAKE_BIN },
      ],
      { comment: 'Theme Studio ile üretildi' },
    );
    expect(inspectWatchface('a.hwt', zip).warnings).toEqual([]);
  });

  test('çok sayıda girdi: description.xml ve yük en sonda olsa da bulunur', () => {
    const filler = Array.from({ length: 3000 }, (_, index) => ({ name: `res/img_${index}.png`, data: 'p' }));
    const zip = buildZip([
      ...filler,
      { name: 'description.xml', data: descriptionXml() },
      { name: 'com.huawei.watchface', data: FAKE_BIN },
    ]);
    expect(inspectWatchface('a.hwt', zip).warnings).toEqual([]);
  });

  // S2-03 (düzeldi, 3. tur)
  test('girdi adında geçersiz UTF-8 (U+10FFFF üstü) olan zip çökertmez [S2-03]', () => {
    const zip = buildZip([
      { name: new Uint8Array([0x61, 0xf7, 0xbf, 0xbf, 0xbf]), data: 'x' },
      { name: 'description.xml', data: descriptionXml() },
      { name: 'com.huawei.watchface', data: FAKE_BIN },
    ]);
    expect(() => inspectWatchface('a.hwt', zip)).not.toThrow();
  });

  test('description.xml içinde geçersiz UTF-8 baytı çökertmez [S2-03]', () => {
    const xml = Buffer.concat([Buffer.from(descriptionXml({ title: 'X' })), Buffer.from([0xf5, 0x80, 0x80, 0x80])]);
    const zip = buildZip([
      { name: 'description.xml', data: new Uint8Array(xml) },
      { name: 'com.huawei.watchface', data: FAKE_BIN },
    ]);
    expect(() => inspectWatchface('a.hwt', zip)).not.toThrow();
  });
});

describe('description.xml ayrıştırma', () => {
  test('Türkçe karakterli başlık', () => {
    const zip = validHwt({ description: descriptionXml({ title: 'Gece Mavisi – Çiçek Şık İğne' }) });
    expect(inspectWatchface('a.hwt', zip).title).toBe('Gece Mavisi – Çiçek Şık İğne');
  });

  test('UTF-8 BOM ile başlayan dosya okunur (kök, başlık, ekran)', () => {
    const xml = '﻿' + descriptionXml({ title: 'BOM' });
    expect(parseDescriptionXml(xml)).toEqual({ title: 'BOM', screenCode: 'HWHD09', isHonor: false });
    const zip = validHwt({ description: xml });
    expect(inspectWatchface('a.hwt', zip)).toEqual({ title: 'BOM', screenCode: 'HWHD09', warnings: [] });
  });

  test('CDATA içindeki başlık ve ekran kodu', () => {
    const xml = descriptionXml({ title: '<![CDATA[Yıldız <Ay>]]>', screen: '<![CDATA[HWHD09]]>' });
    const result = parseDescriptionXml(xml);
    expect(result.title).toBe('Yıldız <Ay>');
    expect(result.screenCode).toBe('HWHD09');
  });

  test('title-cn başlık sanılmaz', () => {
    const xml = '<HwTheme><title-cn>中文</title-cn><title>Latin</title><screen>HWHD09</screen></HwTheme>';
    expect(parseDescriptionXml(xml).title).toBe('Latin');
  });

  test('kök öğe tanınmıyorsa isHonor null', () => {
    expect(parseDescriptionXml('<Tema><screen>HWHD09</screen></Tema>').isHonor).toBeNull();
  });

  // S2-07 (düzeldi, 3. tur): Gadgetbridge başlığı DOM getTextContent() ile okur; XML varlıkları çözülür.
  test('XML varlığı (&amp;) başlıkta çözülür [S2-07]', () => {
    expect(parseDescriptionXml(descriptionXml({ title: 'Yıldız &amp; Ay' })).title).toBe('Yıldız & Ay');
  });

  test.each([
    ['&lt;Ay&gt;', '<Ay>'],
    ['&quot;Gece&quot; &apos;23&apos;', '"Gece" \'23\''],
    ['A&#38;B', 'A&B'],
    ['A&#x26;B', 'A&B'],
    ['&#x130;stanbul &#350;ık', 'İstanbul Şık'],
    ['&amp;lt;', '&lt;'],
    ['<![CDATA[&amp;]]>', '&amp;'],
    ['Ön &amp; <![CDATA[<arka>]]>', 'Ön & <arka>'],
  ])('varlık çözümü: %p → %p', (raw, expected) => {
    expect(parseDescriptionXml(descriptionXml({ title: raw })).title).toBe(expected);
  });

  test.each([
    ['tanınmayan ad', '&nbsp;x', '&nbsp;x'],
    ['U+10FFFF üstü sayı', '&#x110000;', '&#x110000;'],
    ['vekil kod noktası', '&#xD800;', '&#xD800;'],
    ['çok büyük sayı', '&#99999999999999999999;', '&#99999999999999999999;'],
    ['noktalı virgülsüz', '&amp x', '&amp x'],
  ])('geçersiz varlık çökertmez, olduğu gibi kalır (%s)', (_label, raw, expected) => {
    expect(() => parseDescriptionXml(descriptionXml({ title: raw }))).not.toThrow();
    expect(parseDescriptionXml(descriptionXml({ title: raw })).title).toBe(expected);
  });

  test('ekran kodunda varlık da çözülür (Gadgetbridge aynı getTextContent ile okur)', () => {
    expect(parseDescriptionXml(descriptionXml({ screen: 'HWHD&#48;9' })).screenCode).toBe('HWHD09');
  });
});

describe('kartta gösterilen yük girdisi (S2-K7, düzeldi 3. tur)', () => {
  test('Honor ekran kodu (HN…) → com.honor.watchface; Huawei kodu ya da kod yok → com.huawei.watchface', () => {
    expect(payloadEntryForScreenCode('HNHD01')).toBe('com.honor.watchface');
    expect(payloadEntryForScreenCode('HWHD09')).toBe('com.huawei.watchface');
    expect(payloadEntryForScreenCode(null)).toBe('com.huawei.watchface');
  });
});
