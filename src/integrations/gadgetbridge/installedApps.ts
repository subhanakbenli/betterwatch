import { getApplicationIconAsync, openApplication } from 'expo-intent-launcher';

import { GADGETBRIDGE_PACKAGES, GADGETBRIDGE_VARIANTS, type GadgetbridgeVariant } from '../../domain/gadgetbridge';

/**
 * Gadgetbridge uygulamasıyla ilgili tek yer: paket kurulu mu, hangi paket kullanılacak, uygulamayı aç.
 * Sağlık (Health Connect kaynağı) ve Kadran (yükleyici) aynı sürüm seçimini kullanır.
 */

/**
 * Paket kurulu mu. expo-intent-launcher'da doğrudan "kurulu mu" yok; `getApplicationIconAsync`
 * paket bulunamazsa `PackageNotFoundException` ile reddediyor (IntentLauncherModule.kt), bunu kullanıyoruz.
 * Android 11+'ta paketin manifest `<queries>` içinde olması gerekir (app.json → expo-build-properties).
 */
export async function isAppInstalled(packageName: string): Promise<boolean> {
  try {
    await getApplicationIconAsync(packageName);
    return true;
  } catch {
    return false;
  }
}

/**
 * Kullanılacak Gadgetbridge paketi: Sağlık → Kurulum'da seçili sürüm kuruluysa o; değilse kurulu olan
 * diğer sürüm (kararlı → nightly sırasıyla). Hiçbiri kurulu değilse null.
 */
export async function findInstalledGadgetbridge(selected: GadgetbridgeVariant): Promise<string | null> {
  const order = [selected, ...GADGETBRIDGE_VARIANTS.filter((variant) => variant !== selected)];
  for (const variant of order) {
    const packageName = GADGETBRIDGE_PACKAGES[variant];
    if (await isAppInstalled(packageName)) return packageName;
  }
  return null;
}

/** Uygulamayı açar; kurulu değilse hata atar. */
export function openApp(packageName: string): void {
  openApplication(packageName);
}
