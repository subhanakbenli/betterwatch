import { inspectWatchface } from '../../src/domain/watchfaceArchive';
import { readZipEntries } from '../../src/domain/zipArchive';
import { buildZip, descriptionXml, FAKE_BIN, seededRandom, validHwt } from '../yardimci/kadranZip';

/**
 * Bulanık test: rastgele ve bozulmuş girdilerde kadran denetimi çökmemeli ve takılmamalı.
 * Tohum sabit: her koşu aynı girdileri üretir, düşen bir durum yeniden üretilebilir.
 */
const SEED = 20261128;

function randomBytes(random: () => number, length: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let index = 0; index < length; index++) out[index] = Math.floor(random() * 256);
  return out;
}

/** Geçerli bir kadranın baytlarını rastgele bozar: bayt değiştir, kes, araya bayt ekle. */
function mutate(random: () => number, source: Uint8Array): Uint8Array {
  const out = Array.from(source);
  const operations = 1 + Math.floor(random() * 8);
  for (let index = 0; index < operations; index++) {
    const position = Math.floor(random() * Math.max(1, out.length));
    const kind = random();
    if (kind < 0.6) out[position] = Math.floor(random() * 256);
    else if (kind < 0.8) out.length = position;
    else out.splice(position, 0, Math.floor(random() * 256));
  }
  return new Uint8Array(out);
}

function cases(): { label: string; input: Uint8Array }[] {
  const random = seededRandom(SEED);
  const base = [
    validHwt(),
    validHwt({ descriptionMethod: 8 }),
    buildZip([
      { name: 'description.xml', data: descriptionXml({ title: 'Türkçe ğüşİ' }) },
      { name: 'com.huawei.watchface', data: buildZip([{ name: 'watchface.bin', data: FAKE_BIN }]) },
    ]),
  ];
  const list: { label: string; input: Uint8Array }[] = [];
  for (let index = 0; index < 300; index++) {
    list.push({ label: `rastgele #${index}`, input: randomBytes(random, Math.floor(random() * 2048)) });
  }
  for (let index = 0; index < 600; index++) {
    const source = base[index % base.length]!;
    list.push({ label: `bozulmuş #${index}`, input: mutate(random, source) });
  }
  // PK başlığıyla başlayan rastgele kuyruk: zip yolu kesin denensin.
  for (let index = 0; index < 100; index++) {
    const tail = randomBytes(random, Math.floor(random() * 512));
    const input = new Uint8Array(4 + tail.length);
    input.set([0x50, 0x4b, 0x03, 0x04]);
    input.set(tail, 4);
    list.push({ label: `PK + rastgele #${index}`, input });
  }
  return list;
}

const ALL_CASES = cases();

function failures(): string[] {
  const failed: string[] = [];
  for (const { label, input } of ALL_CASES) {
    try {
      const result = inspectWatchface('bulanik.hwt', input);
      if (!Array.isArray(result.warnings)) failed.push(`${label}: uyarı listesi yok`);
    } catch (error) {
      failed.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return failed;
}

test('takılma yok: 1000 bulanık girdinin hepsi kısa sürede biter (atılan hata dahil)', () => {
  const started = Date.now();
  for (const { input } of ALL_CASES) {
    const one = Date.now();
    try {
      inspectWatchface('bulanik.hwt', input);
      readZipEntries(input);
    } catch {
      // Çökme ayrı testte; burada yalnız süre ölçülür.
    }
    expect(Date.now() - one).toBeLessThan(2000);
  }
  expect(Date.now() - started).toBeLessThan(20_000);
});

test('çökme yok: 1000 bulanık girdinin hiçbiri hata fırlatmaz', () => {
  expect(failures()).toEqual([]);
});

/** Girdi adları rastgele baytlardan oluşan zip'ler (geçersiz UTF-8 dahil). */
function randomNameZips(): Uint8Array[] {
  const random = seededRandom(SEED + 1);
  return Array.from({ length: 2000 }, () =>
    buildZip([
      { name: randomBytes(random, 1 + Math.floor(random() * 24)), data: 'x' },
      { name: 'description.xml', data: descriptionXml() },
      { name: 'com.huawei.watchface', data: FAKE_BIN },
    ]),
  );
}

// S2-03 (düzeldi, 3. tur): rastgele girdi adlarında decodeUtf8 eskiden RangeError fırlatıyordu.
test('çökme yok: rastgele baytlı girdi adlarıyla 2000 zip [S2-03]', () => {
  const thrown = randomNameZips().filter((zip) => {
    try {
      inspectWatchface('bulanik.hwt', zip);
      return false;
    } catch {
      return true;
    }
  });
  expect(thrown).toHaveLength(0);
});
