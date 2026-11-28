import { backupDatabaseAsync, deserializeDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { forceRollbackJournal } from '../domain/backup';
import { writeDeviceSettings, type DeviceSettingsSnapshot } from './backupRepository';
import { fromExpoDatabase } from './expoSqlDatabase';
import { migrate } from './migrations';

/**
 * Açık veri tabanının tutarlı bir kopyası. Veri tabanı WAL modunda olduğundan dosyayı kopyalamak yerine
 * `serializeAsync` (sqlite3_serialize) kullanılır: sayfaları okuma işlemi içinde, WAL'deki henüz
 * aktarılmamış değişikliklerle birlikte okur.
 */
export async function snapshotDatabase(sqlite: SQLiteDatabase): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = withArrayBuffer(await sqlite.serializeAsync('main'));
  forceRollbackJournal(bytes);
  return bytes;
}

/** fetch gövdesi `ArrayBuffer` destekli dizi ister; tip daraltması kopyasız, olmazsa kopyalanır. */
function withArrayBuffer(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const { buffer } = bytes;
  return buffer instanceof ArrayBuffer ? new Uint8Array(buffer, bytes.byteOffset, bytes.byteLength) : Uint8Array.from(bytes);
}

/**
 * Açık veri tabanının içeriğini yedekle değiştirir. Yedek önce bellekte açılır, bütünlüğü denetlenir,
 * migration'larla bu sürümün şemasına yükseltilir ve telefona özgü ayarlar yazılır; telefondaki veri
 * tabanına ancak bunlar başarılıysa, tek adımda (sqlite3_backup, kendi işlemi içinde) kopyalanır.
 * Böylece yarıda kalan bir geri yükleme mevcut veriyi bozmaz. Aynı bağlantı kullanıldığı için uygulama
 * yeniden başlatılmaz; ekranlar veriyi odaklandıklarında yeniden okur.
 *
 * `bytes` baştan doğrulanmış olmalı (`checkDownloadedBackup`); başlığı yerinde değiştirilir.
 */
export async function replaceDatabase(
  sqlite: SQLiteDatabase,
  bytes: Uint8Array,
  deviceSettings: DeviceSettingsSnapshot,
): Promise<void> {
  forceRollbackJournal(bytes);
  const restored = await deserializeDatabaseAsync(bytes);
  try {
    const restoredDb = fromExpoDatabase(restored);
    const check = await restoredDb.getFirst<{ quick_check: string }>('PRAGMA quick_check');
    if (check?.quick_check !== 'ok') throw new Error(`Yedek bozuk: ${check?.quick_check ?? 'denetlenemedi'}`);
    await migrate(restoredDb);
    await writeDeviceSettings(restoredDb, deviceSettings);
    await backupDatabaseAsync({ sourceDatabase: restored, destDatabase: sqlite });
  } finally {
    await restored.closeAsync();
  }
}
