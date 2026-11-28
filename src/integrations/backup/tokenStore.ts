import * as SecureStore from 'expo-secure-store';

/**
 * Yedek sunucusunun token'ı veri tabanında değil, Android Keystore destekli `expo-secure-store`'da
 * durur: veri tabanı sunucuya yedeklendiği için token yedeğe girmemeli. Uygulama silinince token da
 * silinir; yeniden kurulumda yeniden girilir.
 */
const TOKEN_KEY = 'backup_token';

export function loadBackupToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export function saveBackupToken(token: string): Promise<void> {
  return SecureStore.setItemAsync(TOKEN_KEY, token);
}

export function deleteBackupToken(): Promise<void> {
  return SecureStore.deleteItemAsync(TOKEN_KEY);
}
