import { getDocumentAsync } from 'expo-document-picker';

import { MAX_WATCHFACE_BYTES } from '../../src/domain/watchface';
import { pickWatchfaceFile } from '../../src/integrations/watchface/watchfaceFiles';

/**
 * Gereksinim (3. tur ürün kararı): 50 MB'tan büyük dosya reddedilir ve belleğe okunmaz (seçici bütün türleri
 * gösterdiği için yanlışlıkla bir video seçilebilir). Yerel modüller taklit edilir: yalnız karar mantığı sınanır.
 */
const mockFiles = new Map<string, { size: number; bytes: jest.Mock; delete: jest.Mock; exists: boolean }>();

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((uri: string) => mockFiles.get(uri)),
  Directory: jest.fn(),
  Paths: { document: 'file:///doc/' },
}));

const pickerMock = jest.mocked(getDocumentAsync);

function pickFile(name: string, size: number) {
  const uri = `file:///cache/${name}`;
  const file = { size, bytes: jest.fn(async () => new Uint8Array([1, 2, 3])), delete: jest.fn(), exists: true };
  mockFiles.set(uri, file);
  pickerMock.mockResolvedValue({ canceled: false, assets: [{ uri, name, size, mimeType: undefined, lastModified: 0 }] } as never);
  return file;
}

test('sınır 50 MB (50 × 1024 × 1024 bayt)', () => {
  expect(MAX_WATCHFACE_BYTES).toBe(52_428_800);
});

test('50 MB\'tan 1 bayt büyük dosya reddedilir, belleğe okunmaz, önbellek kopyası silinir', async () => {
  const file = pickFile('video.mp4', MAX_WATCHFACE_BYTES + 1);
  await expect(pickWatchfaceFile()).resolves.toEqual({ kind: 'too_large', name: 'video.mp4', sizeBytes: MAX_WATCHFACE_BYTES + 1 });
  expect(file.bytes).not.toHaveBeenCalled();
  expect(file.delete).toHaveBeenCalled();
});

test('tam 50 MB kabul edilir ve okunur', async () => {
  const file = pickFile('buyuk.hwt', MAX_WATCHFACE_BYTES);
  const result = await pickWatchfaceFile();
  expect(result.kind).toBe('picked');
  expect(file.bytes).toHaveBeenCalledTimes(1);
});

test('vazgeçilirse "cancelled"', async () => {
  pickerMock.mockResolvedValue({ canceled: true, assets: null } as never);
  await expect(pickWatchfaceFile()).resolves.toEqual({ kind: 'cancelled' });
});
