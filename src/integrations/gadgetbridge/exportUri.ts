/** Gadgetbridge "Auto export database" ekranının önerdiği dosya adı. */
export const EXPORT_FILE_NAME = 'Gadgetbridge.db';

/**
 * SAF klasör listesindeki (`content://…/document/primary%3ADocuments%2FGadgetbridge%2FGadgetbridge.db`)
 * URI'lerden adı tam olarak `fileName` olanı bulur. Ad, URI'nin çözülmüş son yol parçasıdır.
 */
export function findExportFileUri(uris: readonly string[], fileName: string = EXPORT_FILE_NAME): string | null {
  return uris.find((uri) => lastPathSegment(uri) === fileName) ?? null;
}

function lastPathSegment(uri: string): string {
  const decoded = safeDecode(uri);
  return decoded.slice(decoded.lastIndexOf('/') + 1);
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * expo-file-system legacy modülünün SAF saydığı (klasörünü listeleyebildiği) URI: `content://` ve sağlayıcı
 * `com.android.externalstorage…` (FileSystemLegacyModule.kt `isSAFUri`). "İndirilenler" kısayolundan seçilen
 * klasör (`com.android.providers.downloads.documents`) bu koşulu karşılamaz ve okunamaz.
 */
export function isSafTreeUri(uri: string): boolean {
  return /^content:\/\/com\.android\.externalstorage/.test(uri);
}
