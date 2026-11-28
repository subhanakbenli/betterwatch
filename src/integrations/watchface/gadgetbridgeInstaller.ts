import { startActivityAsync } from 'expo-intent-launcher';

/**
 * Kadranı Gadgetbridge'in dışa açık `FileInstallerActivity`'sine explicit intent ile verir; onay ve yükleme
 * Gadgetbridge ekranında olur, sonuç bize dönmez (docs/arastirma/kadran.md §2, "Geliştirici için özet").
 * Hangi paketin kullanılacağı ve "kurulu mu" denetimi `integrations/gadgetbridge/installedApps.ts`'te; paket
 * adlarının tek tanımı `domain/gadgetbridge` (aynı liste app.json `<queries>`'te).
 */

const FILE_INSTALLER_ACTIVITY = 'nodomain.freeyourgadget.gadgetbridge.activities.install.FileInstallerActivity';
const ACTION_VIEW = 'android.intent.action.VIEW';
const WATCHFACE_MIME_TYPE = 'application/octet-stream';
/** `Intent.FLAG_GRANT_READ_URI_PERMISSION`. `FLAG_ACTIVITY_NEW_TASK` bilerek yok (rapor §5). */
const FLAG_GRANT_READ_URI_PERMISSION = 0x00000001;

/**
 * Dosyayı Gadgetbridge'in yükleyicisine gönderir. Promise, Gadgetbridge'in yükleyici ekranı kapanınca
 * çözülür; dönen sonuç anlamsızdır (Gadgetbridge `finish()` eder → resultCode 0), kullanılmaz.
 * DOĞRULANMADI: uçtan uca cihaz denemesi (content URI okuma izninin onay ekranına taşınması ve onay
 * ekranı yükleme bitmeden kapatılırsa iznin sürüp sürmediği).
 */
export async function sendToGadgetbridge(packageName: string, contentUri: string): Promise<void> {
  await startActivityAsync(ACTION_VIEW, {
    packageName,
    className: FILE_INSTALLER_ACTIVITY,
    data: contentUri,
    type: WATCHFACE_MIME_TYPE,
    flags: FLAG_GRANT_READ_URI_PERMISSION,
  });
}
