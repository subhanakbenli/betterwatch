import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';

import { MAX_WATCHFACE_BYTES } from '../../domain/watchface';

/**
 * Kadran dosyaları uygulamanın kalıcı klasöründe (`Paths.document/kadranlar/`) durur. Bu klasör
 * expo-file-system'in kendi FileProvider'ının kapsamında (`files-path .`), böylece `File.contentUri`
 * ile Gadgetbridge'e content:// URI verilebilir (docs/arastirma/kadran.md §5).
 */
const LIBRARY_DIRECTORY = 'kadranlar';
const LIBRARY_EXTENSION = '.hwt';

export interface PickedWatchface {
  name: string;
  /** Seçicinin önbellek kopyası (`file://`). */
  file: File;
  bytes: Uint8Array;
}

export type PickResult =
  | { kind: 'cancelled' }
  | { kind: 'too_large'; name: string; sizeBytes: number }
  | { kind: 'picked'; watchface: PickedWatchface };

/**
 * Dosya seçtirir. Android `.hwt` için MIME türü bilmediğinden bütün türler seçilebilir;
 * uzantı ve içerik sonra denetlenir. `MAX_WATCHFACE_BYTES`'tan büyük dosya belleğe okunmadan reddedilir.
 */
export async function pickWatchfaceFile(): Promise<PickResult> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return { kind: 'cancelled' };
  const file = new File(asset.uri);
  const sizeBytes = file.size;
  if (sizeBytes > MAX_WATCHFACE_BYTES) {
    deleteQuietly(file);
    return { kind: 'too_large', name: asset.name, sizeBytes };
  }
  return { kind: 'picked', watchface: { name: asset.name, file, bytes: await file.bytes() } };
}

/** Seçilen dosyayı kitaplığa kopyalar, önbellek kopyasını siler; kitaplıktaki dosya adını döndürür. */
export function copyToLibrary(picked: PickedWatchface, now: number = Date.now()): string {
  const directory = new Directory(Paths.document, LIBRARY_DIRECTORY);
  directory.create({ intermediates: true, idempotent: true });
  const fileName = `${now}${LIBRARY_EXTENSION}`;
  picked.file.copy(new File(directory, fileName));
  deleteQuietly(picked.file);
  return fileName;
}

export function libraryFile(fileName: string): File {
  return new File(Paths.document, LIBRARY_DIRECTORY, fileName);
}

/** Yedekten geri yüklemeden sonra kaydı olup dosyası bu telefonda olmayan kadranlar için. */
export function libraryFileExists(fileName: string): boolean {
  return libraryFile(fileName).exists;
}

export function deleteFromLibrary(fileName: string): void {
  deleteQuietly(libraryFile(fileName));
}

/** Yoksa sorun değil: amaç dosyanın orada olmaması. */
function deleteQuietly(file: File): void {
  if (file.exists) file.delete();
}

/** Kullanıcı uyarıdan sonra vazgeçerse önbellek kopyası silinir. */
export function discardPicked(picked: PickedWatchface): void {
  deleteQuietly(picked.file);
}
