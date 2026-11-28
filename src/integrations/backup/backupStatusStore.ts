import * as SecureStore from 'expo-secure-store';

import { parseBackupStatus, type BackupStatus } from '../../domain/backup';

/**
 * Yedekleme durumu (son yedek, son deneme/hata, sunucuyla eşleşme) telefona özgüdür; veri tabanına
 * yazılsaydı her yedek bir sonraki yedeğin içeriğini değiştirirdi. Token'ın durduğu `expo-secure-store`'da
 * tek JSON değer olarak durur: ek bağımlılık ve dosya yolu gerekmez, uygulama silinince o da silinir.
 * Değer küçüktür (hata metni en çok 160 karakter); SecureStore'un sınırı 2048 bayt.
 */
const STATUS_KEY = 'backup_status';

export async function loadBackupStatus(): Promise<BackupStatus> {
  return parseBackupStatus(await SecureStore.getItemAsync(STATUS_KEY));
}

/** Başarılı yükleme: zamanlar, id, boyut yazılır, hata silinir; telefon bu sunucuyla eşleşmiş sayılır. */
export function recordBackupSuccess(backup: { id: string; bytes: number }, atMs: number, serverUrl: string): Promise<void> {
  return updateBackupStatus({
    lastSuccessAtMs: atMs,
    lastAttemptAtMs: atMs,
    lastBackupId: backup.id,
    lastBackupBytes: backup.bytes,
    lastError: null,
    pairedServerUrl: serverUrl,
  });
}

export function recordBackupFailure(message: string, atMs: number): Promise<void> {
  return updateBackupStatus({ lastAttemptAtMs: atMs, lastError: message });
}

/** Geri yükleme ya da kullanıcının "bu telefondaki veriyle devam et" seçimi; bekleme hatası da silinir. */
export function markPaired(serverUrl: string): Promise<void> {
  return updateBackupStatus({ pairedServerUrl: serverUrl, lastError: null });
}

/** Token silinince ya da değişince: sunucudaki yedeklerin bu telefondan olduğu artık bilinmez. */
export function clearPairing(): Promise<void> {
  return updateBackupStatus({ pairedServerUrl: null });
}

async function updateBackupStatus(change: Partial<BackupStatus>): Promise<void> {
  const status = await loadBackupStatus();
  await SecureStore.setItemAsync(STATUS_KEY, JSON.stringify({ ...status, ...change }));
}
