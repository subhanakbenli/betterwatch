/**
 * Zip dosyasının yalnız merkezi dizinini okuyan küçük okuyucu: girdi adlarını listeler ve
 * sıkıştırılmadan saklanmış (method 0) bir girdinin baytlarını verir. Sıkıştırılmış (deflate)
 * girdiyi açmaz; bunun için zip kütüphanesi gerekir, kadran doğrulaması için de şart değil.
 * Biçim: PKWARE APPNOTE.TXT (End of Central Directory + Central Directory File Header + Local File Header).
 */

export const ZIP_METHOD_STORED = 0;

export interface ZipEntry {
  name: string;
  /** 0 = saklanmış (sıkıştırmasız), 8 = deflate. */
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
}

const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const END_OF_CENTRAL_DIRECTORY_SIZE = 22;
const MAX_COMMENT_LENGTH = 0xffff;
const CENTRAL_HEADER_SIZE = 46;
const LOCAL_HEADER_SIZE = 30;
/** ZIP64 dosyada 32 bitlik alanlar bu değerle doldurulur; ZIP64 desteklenmez (kadranlar küçük). */
const ZIP64_MARKER = 0xffffffff;

/** Bayt dizisi zip başlığıyla ("PK\x03\x04") mı başlıyor. */
export function looksLikeZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && readUint32(bytes, 0) === LOCAL_HEADER_SIGNATURE;
}

/** Merkezi dizindeki girdiler; dosya zip değilse, bozuksa ya da ZIP64 ise null. */
export function readZipEntries(bytes: Uint8Array): ZipEntry[] | null {
  const end = findEndOfCentralDirectory(bytes);
  if (end === null) return null;
  const count = readUint16(bytes, end + 10);
  const directoryOffset = readUint32(bytes, end + 16);
  if (directoryOffset === ZIP64_MARKER) return null;

  const entries: ZipEntry[] = [];
  let offset = directoryOffset;
  for (let index = 0; index < count; index++) {
    const entry = readCentralHeader(bytes, offset);
    if (!entry) return null;
    entries.push(entry.entry);
    offset = entry.next;
  }
  return entries;
}

/** Saklanmış (sıkıştırmasız) girdinin baytları; sıkıştırılmışsa ya da okunamıyorsa null. */
export function readStoredEntry(bytes: Uint8Array, entry: ZipEntry): Uint8Array | null {
  if (entry.method !== ZIP_METHOD_STORED) return null;
  const header = entry.localHeaderOffset;
  if (header + LOCAL_HEADER_SIZE > bytes.length || readUint32(bytes, header) !== LOCAL_HEADER_SIGNATURE) return null;
  const nameLength = readUint16(bytes, header + 26);
  const extraLength = readUint16(bytes, header + 28);
  const start = header + LOCAL_HEADER_SIZE + nameLength + extraLength;
  const finish = start + entry.compressedSize;
  if (finish > bytes.length) return null;
  return bytes.subarray(start, finish);
}

/**
 * UTF-8 baytları → metin. Hermes'te `TextDecoder` olup olmadığına bağlı kalmamak için elle çözülür.
 * Girdi güvenilmez (kullanıcının seçtiği dosya): geçersiz her dizi U+FFFD olur, hiçbir girdide hata fırlatılmaz.
 */
export function decodeUtf8(bytes: Uint8Array): string {
  let text = '';
  let index = 0;
  while (index < bytes.length) {
    const { codePoint, length } = readCodePoint(bytes, index);
    text += String.fromCodePoint(codePoint);
    index += length;
  }
  return text;
}

const REPLACEMENT_CHARACTER = 0xfffd;
const MAX_CODE_POINT = 0x10ffff;
const SURROGATE_FIRST = 0xd800;
const SURROGATE_LAST = 0xdfff;

function readCodePoint(bytes: Uint8Array, index: number): { codePoint: number; length: number } {
  const first = bytes[index] ?? 0;
  const length = first < 0x80 ? 1 : first >> 5 === 0b110 ? 2 : first >> 4 === 0b1110 ? 3 : first >> 3 === 0b11110 ? 4 : 0;
  if (length === 0 || index + length > bytes.length) return { codePoint: REPLACEMENT_CHARACTER, length: 1 };
  if (length === 1) return { codePoint: first, length };
  let codePoint = first & (0xff >> (length + 1));
  for (let offset = 1; offset < length; offset++) {
    const next = bytes[index + offset] ?? 0;
    if (next >> 6 !== 0b10) return { codePoint: REPLACEMENT_CHARACTER, length: 1 };
    codePoint = (codePoint << 6) | (next & 0x3f);
  }
  // 0xF5-0xF7 ile başlayan dizi U+10FFFF'i aşar (`String.fromCodePoint` RangeError fırlatır); vekil
  // kod noktaları da UTF-8'de geçersizdir.
  if (!isScalarValue(codePoint)) return { codePoint: REPLACEMENT_CHARACTER, length: 1 };
  return { codePoint, length };
}

/** Unicode skaler değeri: U+10FFFF'e kadar, vekil (surrogate) aralığı hariç. */
export function isScalarValue(codePoint: number): boolean {
  return codePoint <= MAX_CODE_POINT && (codePoint < SURROGATE_FIRST || codePoint > SURROGATE_LAST);
}

/** EOCD kaydı dosyanın sonunda, en çok 65535 baytlık yorumdan önce durur; sondan geriye aranır. */
function findEndOfCentralDirectory(bytes: Uint8Array): number | null {
  const lowest = Math.max(0, bytes.length - END_OF_CENTRAL_DIRECTORY_SIZE - MAX_COMMENT_LENGTH);
  for (let offset = bytes.length - END_OF_CENTRAL_DIRECTORY_SIZE; offset >= lowest; offset--) {
    if (readUint32(bytes, offset) === END_OF_CENTRAL_DIRECTORY_SIGNATURE) return offset;
  }
  return null;
}

function readCentralHeader(bytes: Uint8Array, offset: number): { entry: ZipEntry; next: number } | null {
  if (offset + CENTRAL_HEADER_SIZE > bytes.length || readUint32(bytes, offset) !== CENTRAL_DIRECTORY_SIGNATURE) return null;
  const method = readUint16(bytes, offset + 10);
  const compressedSize = readUint32(bytes, offset + 20);
  const nameLength = readUint16(bytes, offset + 28);
  const extraLength = readUint16(bytes, offset + 30);
  const commentLength = readUint16(bytes, offset + 32);
  const localHeaderOffset = readUint32(bytes, offset + 42);
  const nameStart = offset + CENTRAL_HEADER_SIZE;
  if (nameStart + nameLength > bytes.length) return null;
  if (compressedSize === ZIP64_MARKER || localHeaderOffset === ZIP64_MARKER) return null;
  const name = decodeUtf8(bytes.subarray(nameStart, nameStart + nameLength));
  return {
    entry: { name, method, compressedSize, localHeaderOffset },
    next: nameStart + nameLength + extraLength + commentLength,
  };
}

function readUint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (readUint16(bytes, offset) + readUint16(bytes, offset + 2) * 0x10000) >>> 0;
}
