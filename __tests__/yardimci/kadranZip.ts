import { crc32, deflateRawSync } from 'node:zlib';

/**
 * Kadran testleri için elle zip üreticisi (PKWARE APPNOTE.TXT: yerel başlık + merkezi dizin + EOCD).
 * Uygulamanın zip okuyucusundan bağımsız yazıldı: test, okuyucunun beklediğini değil biçimin kendisini kurar.
 */
export interface ZipInput {
  /** Metin verilirse UTF-8 baytları kullanılır; ham bayt verilirse olduğu gibi (bozuk ad denemesi için). */
  name: string | Uint8Array;
  data: string | Uint8Array;
  /** 0 = saklanmış, 8 = deflate. */
  method?: 0 | 8;
}

export interface ZipOptions {
  comment?: string | Uint8Array;
  /** EOCD'deki merkezi dizin ofsetini bu değerle ez (ör. ZIP64 işareti 0xffffffff). */
  overrideDirectoryOffset?: number;
  /** Merkezi dizin girdilerinin sıkıştırılmış boyutunu bu değerle ez (ör. 0xffffffff). */
  overrideCompressedSize?: number;
}

const UTF8_FLAG = 0x0800;

export function bytes(input: string | Uint8Array): Uint8Array {
  return typeof input === 'string' ? new Uint8Array(Buffer.from(input, 'utf8')) : input;
}

export function buildZip(inputs: readonly ZipInput[], options: ZipOptions = {}): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const input of inputs) {
    const name = Buffer.from(bytes(input.name));
    const raw = Buffer.from(bytes(input.data));
    const method = input.method ?? 0;
    const stored = method === 8 ? deflateRawSync(raw) : raw;
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(UTF8_FLAG, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(stored.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    const localRecord = Buffer.concat([local, name, stored]);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(UTF8_FLAG, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(options.overrideCompressedSize ?? stored.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name]));

    locals.push(localRecord);
    offset += localRecord.length;
  }
  const directory = Buffer.concat(centrals);
  const comment = Buffer.from(bytes(options.comment ?? ''));
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(inputs.length, 8);
  end.writeUInt16LE(inputs.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(options.overrideDirectoryOffset ?? offset, 16);
  end.writeUInt16LE(comment.length, 20);
  return new Uint8Array(Buffer.concat([...locals, directory, end, comment]));
}

/** Gadgetbridge'in okuduğu biçimde description.xml (kadran.md §1.2: kök HwTheme/HnTheme, title, screen…). */
export function descriptionXml(fields: { root?: string; title?: string; screen?: string | null; extra?: string } = {}): string {
  const root = fields.root ?? 'HwTheme';
  const screen = fields.screen === null ? '' : `<screen>${fields.screen ?? 'HWHD09'}</screen>`;
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<${root}>\n` +
    `<title>${fields.title ?? 'Deneme Kadranı'}</title>\n<title-cn>test</title-cn>\n<author>sqa</author>\n` +
    `<designer>sqa</designer>\n${screen}\n<version>1.0.0</version>\n<font>Default</font>\n${fields.extra ?? ''}</${root}>\n`
  );
}

/** Sahte watchface.bin içeriği (biçimi belgesiz; yalnız var olması gerekir). */
export const FAKE_BIN = new Uint8Array([0x48, 0x57, 0x00, 0x01, 0x02, 0x03, 0xff, 0xfe]);

/** Kurallara tam uyan bir GT 6 kadranı: description.xml + com.huawei.watchface + önizleme. */
export function validHwt(overrides: { description?: string; descriptionMethod?: 0 | 8 } = {}): Uint8Array {
  return buildZip([
    { name: 'description.xml', data: overrides.description ?? descriptionXml(), method: overrides.descriptionMethod ?? 0 },
    { name: 'preview/cover.jpg', data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) },
    { name: 'com.huawei.watchface', data: FAKE_BIN },
  ]);
}

/** Sabit tohumlu sözde rastgele üreteç (mulberry32); bulanık testler her koşuda aynı girdiyi üretir. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
