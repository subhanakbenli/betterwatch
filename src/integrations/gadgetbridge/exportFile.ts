/**
 * Gadgetbridge'in dışa aktardığı `Gadgetbridge.db`'ye erişim. Kullanıcı dosyanın bulunduğu klasörü bir
 * kez SAF ile seçer (kalıcı izin). Orijinal dosya hiç açılmaz: kopyası cache'e alınır, yalnız kopya
 * salt okunur açılır (docs/arastirma/saat-verisi.md §3.2).
 */
import { StorageAccessFramework, cacheDirectory, copyAsync, getInfoAsync } from 'expo-file-system/legacy';
import { openDatabaseAsync } from 'expo-sqlite';

import { fromExpoDatabase } from '../../data/expoSqlDatabase';
import type { SqlDatabase } from '../../data/sqlDatabase';
import { shouldCopyExport } from '../../domain/gadgetbridge';
import { EXPORT_FILE_NAME, findExportFileUri } from './exportUri';

export type ExportCopyResult = { status: 'ready'; copiedAtMs: number } | { status: 'file_not_found' };

/**
 * Klasör seçicisini açar; kullanıcı vazgeçerse null. Legacy modülün okuyamadığı klasör ("İndirilenler"
 * kısayolu) de döner; okuma öncesinde `isSafTreeUri` ile ayıklanıp kullanıcıya söylenir.
 */
export async function pickExportDirectory(): Promise<string | null> {
  const result = await StorageAccessFramework.requestDirectoryPermissionsAsync();
  return result.granted ? result.directoryUri : null;
}

/** Cache'teki kopyanın yazıldığı an (ms); kopya yoksa null. */
export async function exportCopiedAtMs(): Promise<number | null> {
  const info = await getInfoAsync(copyFileUri());
  return info.exists ? info.modificationTime * 1000 : null;
}

/**
 * Kopya yoksa, eskiyse ya da `force` ise klasördeki `Gadgetbridge.db`'yi cache'e kopyalar.
 * Legacy `copyAsync` SAF kaynağını akış olarak kopyalar; yeni `File.copy()` content URI'de güvenilir değil.
 */
export async function refreshExportCopy(directoryUri: string, force: boolean, nowMs: number): Promise<ExportCopyResult> {
  const copiedAtMs = await exportCopiedAtMs();
  if (copiedAtMs !== null && !shouldCopyExport(copiedAtMs, nowMs, force)) return { status: 'ready', copiedAtMs };
  // DOĞRULANMADI: Gadgetbridge'in her dışa aktarımda aynı adlı dosyaya yazdığı (yeniden oluşturmadığı).
  const fileUri = findExportFileUri(await StorageAccessFramework.readDirectoryAsync(directoryUri));
  if (fileUri === null) return { status: 'file_not_found' };
  await copyAsync({ from: fileUri, to: copyFileUri() });
  return { status: 'ready', copiedAtMs: nowMs };
}

/** Kopyayı açar, sorgu süresince yazmayı kapatır (`query_only`), iş bitince kapatır. */
export async function withExportCopy<T>(task: (db: SqlDatabase) => Promise<T>): Promise<T> {
  const sqlite = await openDatabaseAsync(EXPORT_FILE_NAME, { useNewConnection: true }, copyDirectoryUri());
  try {
    const db = fromExpoDatabase(sqlite);
    await db.exec('PRAGMA query_only = 1');
    return await task(db);
  } finally {
    await sqlite.closeAsync();
  }
}

function copyDirectoryUri(): string {
  if (cacheDirectory === null) throw new Error('Uygulamanın cache dizini bulunamadı.');
  return `${cacheDirectory}gadgetbridge/`;
}

function copyFileUri(): string {
  return `${copyDirectoryUri()}${EXPORT_FILE_NAME}`;
}
