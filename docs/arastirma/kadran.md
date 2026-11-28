# Kadran (saat yüzü) yükleme: Huawei Watch GT 6 + Gadgetbridge

Tarih: 2026-11-28. Birincil kaynak: Gadgetbridge kaynak kodu, `git clone --depth 1 https://codeberg.org/Freeyourgadget/Gadgetbridge.git`
(commit `c4d337211123c3f9bef8a589d1af83aed27b02fd`, 2026-11-27), yerel kopyası `/tmp/kadran-arastirma/gb/` (yalnız okundu).
Aşağıda `G/` = `app/src/main/java/nodomain/freeyourgadget/gadgetbridge/`.
Issue'lar Codeberg API'sinden okundu (`https://codeberg.org/api/v1/repos/Freeyourgadget/Gadgetbridge/issues/<no>/comments`).
Expo paketleri npm'den indirilip (`/tmp/kadran-arastirma/npm/`) tip tanımları ve Android kodu okundu.

## Kısa sonuç (önce bunu oku)

- **Gadgetbridge GT 6'ya `.hwt` kadran yükleyebiliyor**, ama **yalnız eski saat yazılımında**. Huawei, 6.0.0.328 ve
  HarmonyOS 6.1 (6.1.x) yazılımlarında kadran yüklemeyi sunucuda imzalanan bir yetki bloğuna bağladı. Gadgetbridge
  geliştiricisine göre bu "çıkmaz sokak": imza anahtarı yalnız Huawei sunucusunda. Bu sürümlerde aktarım %100
  gösteriyor ama kadran saatte görünmüyor. **DOĞRULANDI** (issue #6005, #5968, #6199, #7127; ayrıntı §1.4).
- Kullanıcının saati 6.0.0.188 veya daha eskiyse özellik çalışır. 6.0.0.328 / 6.1.x ise **çalışmaz** ve bizim tarafta
  bunu düzeltecek bir yol yok.
- Eski yazılıma geri dönüş Huawei tarafından resmen desteklenmiyor ("Version rollback is not supported after an
  update"). Başarılı bir gayriresmi deneme, eski tam paket ya da bilinen bir yöntem bulamadım (§7).
- Bizim uygulama dosyayı Gadgetbridge'in dışa açık `FileInstallerActivity`'sine explicit intent ile verebilir. Onay
  ekranı Gadgetbridge'te açılır, kullanıcı "Install"a basar. Sonuç bize **bildirilmez**.
- Saatteki kadranları listeleme, etkinleştirme ve silme Gadgetbridge'te var ama **dışarıya açık değil**.
- Kendi `.hwt` dosyamızı üretmek **gerçekçi değil**: iç `watchface.bin` biçimi belgesiz, açık kaynaklı bir üretici
  bulamadım. 6.1'de üretsek bile imzasız kadran yüklenemez.

---

## 1. Gadgetbridge'de Huawei kadran yükleme

### 1.1 Sınıflar ve akış (DOĞRULANDI)
| Adım | Dosya |
|---|---|
| Koordinatör yükleyiciyi seçer: önce GPX, sonra `HuaweiInstallHandler` | `G/devices/huawei/HuaweiCoordinator.java:343-350` (`findInstallHandler`) |
| Dosyayı çözümler, türünü belirler | `G/service/devices/huawei/HuaweiFwHelper.java:82-99` (`parseFile`: offline map → firmware → müzik → uygulama → kadran sırası) |
| Kadran doğrulaması + onay ekranı metni | `G/devices/huawei/HuaweiInstallHandler.java:196-245` |
| Onay ekranı (activity) | `G/activities/install/FwAppInstallerActivity.java` (`getInstallActivity()` → `HuaweiInstallHandler.java:337-339`) |
| Yükleme (Bluetooth, servis 0x28 dosya aktarımı) | `G/service/devices/huawei/HuaweiSupportProvider.java:2555-2650` (`onInstallApp`) |
| Liste / etkinleştirme / silme | `G/service/devices/huawei/HuaweiWatchfaceManager.java:196-304` |

### 1.2 Kabul edilen dosya ve doğrulama (DOĞRULANDI)
- **Uzantıya bakılmaz.** Kadran tanıma içeriğe göre yapılır (`HuaweiFwHelper.java:322-380`):
  1. Dosya bir zip olmalı ve içinde `description.xml` olmalı (BOM varsa atılır).
  2. `description.xml` kökü `HwTheme` (Huawei) ya da `HnTheme` (Honor). Okunan alanlar: `title`, `title-cn`,
     `author`, `designer`, `screen`, `version`, `font`, `font-cn` (`HuaweiWatchfaceManager.java:95-146`).
  3. Varsa önizleme `preview/cover.jpg`.
  4. Asıl yük zip içindeki `com.huawei.watchface` girdisi (Honor'da `com.honor.watchface`). Bu girdi de zipse
     içinden `watchface.bin` alınır, değilse girdinin kendisi bin sayılır (`HuaweiFwHelper.java:352-366`).
- Pratikte bu yapı `.hwt` dosyasıdır. Uzantı fark etmez, `.zip` adlı ama aynı yapıda bir dosya da kabul edilir.
- Uygulama paketleri (`config.json` içeren Huawei bin uygulama) ayrı bir türdür (`parseAsApp`). `.hap` için ayrı bir
  kadran yolu yok.
- **Tek kontrol çözünürlük:** `description.xml` içindeki `screen` kodu, saatin bildirdiği `yükseklik*genişlik`
  değeriyle aynı olmalı (`HuaweiInstallHandler.java:198-207`, `HuaweiWatchfaceManager.java:50-93`).
  Kod tablosunda `HWHD09 = "466*466"` var. Uymazsa "Watchface resolution doesn't match device screen" uyarısı çıkar,
  Install düğmesi kapanır.
- Saatin bildirdiği `maxVersion` (kadran tema sürümü üst sınırı) okunuyor (`G/devices/huawei/packets/Watchface.java:116`)
  ama **hiçbir yerde karşılaştırılmıyor**: kodda başka kullanımı yok. Yani sürümü uymayan kadran onay ekranından
  geçer, saat reddeder.
- Yükleme hata kodları: 140004 "çok fazla kadran yüklü", 140008 "dosya zaten var", 140009 "yer yetersiz"
  (`HuaweiSupportProvider.java:2621-2632`). Saat yüklemeden sonra kadranı yeni bir rastgele adla kaydeder
  (`getRandomName`, `HuaweiWatchfaceManager.java:170-174`).

### 1.3 GT 6 desteği (DOĞRULANDI)
- Koordinatör `G/devices/huawei/huaweiwatchgt6/HuaweiWatchGT6Coordinator.java`, ad deseni `huawei watch gt 6-` ve
  `huawei watch gt 6 pro-` (`G/devices/huawei/HuaweiConstants.java:104-105`). `HuaweiBRCoordinator`'dan türer, kadranla
  ilgili ayrı bir override'ı yok.
- Kadran yönetimi tüm Huawei'lerde açık: `supportsWatchfaceManagement` → `supportsAppsManagement` → `HuaweiState`
  `getSupportsAppsManagement()` sabit `true`, `getSupportsFlashing()` sabit `true` (`HuaweiCoordinator.java:212-234`,
  `G/devices/huawei/HuaweiState.java:1005-1019`). Çözünürlüğü saat bağlantı sırasında bildirir (`GetWatchfaceParams`,
  servis 0x27 komut 0x01).
- **Ekran:** iki boyutta da 466 × 466 (46 mm: 1,47", 317 PPI; 41 mm: 1,32", 352 PPI). Huawei resmi özellik sayfası:
  https://consumer.huawei.com/en/wearables/watch-gt6/specs/. Dolayısıyla GT 6'ya uyan kadran `screen=HWHD09`
  (466*466) olmalı. GT 4 / GT 5 46 mm kadranları da 466×466.
- GT 6 desteği CHANGELOG'da "Initial support for Huawei Watch GT 6 (Pro)" (`CHANGELOG.md:959`). Issue #5428'deki
  test eden kişiye göre GT 6 kararlı sürümde değil, yalnız nightly'de vardı (2025-11). Bugünkü kararlı sürümlerde
  (2026.11.x) kod içinde mevcut.

### 1.4 "Kısmen çalışıyor" ne demek, GT 6'da ne çalışmıyor
- **#5428** (https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/5428). Test eden Me7c7 (2025-09-28): "watchfaces
  management - partial. I have only one custom watchface for GT4. It is failed to upload." Aynı gün başka bir
  kullanıcı "WF For gt4, gt5, 466x466, HWHD09, v 2.1.1" ekledi, Me7c7 de "The attached watchface has been successfully
  installed and deleted." dedi. Yani o tarihteki "kısmen", tek bir uyumsuz test kadranından kaynaklanıyordu: uyumlu
  HWHD09 kadranı yüklendi ve silindi. **DOĞRULANDI.**
- **Asıl sorun Huawei'nin sonradan yaptığı değişiklik.** Kaynaklar:
  [#6005](https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/6005) (açık),
  [#5968](https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/5968),
  [#6199](https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/6199),
  [#7127](https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/7127). **DOĞRULANDI** (geliştirici yorumları):
  - Yazılım 6.0.0.328 ve 6.1.x'te aktarım bitiyor ama saat "tamam" onayını göndermiyor, kadran görünmüyor (#5968,
    #6199: "after the progress bar is completed, there is no response").
  - Me7c7 (2026-05-23, #6005): Huawei Health kadranı indiriyor, kadran kimliği + sürüm + cihaz/hesap bilgisini Huawei
    sunucusuna imzalatıyor, gelen imzalı JSON'u (`contentSign` = RSA imzası; `watchContentHash` = bin dosyasının
    SHA özeti) yüklemeden önce saate gönderiyor. Bu ücretsiz ve ücretli kadranların ikisi için de geçerli.
  - Bu kısıt yalnız Çin'de değil: Almanya'da global yazılımlı bir GT 6 (6.1, Huawei hesabı yok) aynı şekilde
    başarısız oldu (MoTimo, 2026-09-08).
  - Me7c7 (2026-10-23 ve 2026-10-28): "Code with installation without signature check completely removed from
    firmware 6.1." / "it is dead end". Kaydedilen imzayı tekrar oynatmak da işe yaramıyor, saat yazılımı da imzalı.
- **Hangi sürüme kadar çalışıyor? KISMEN** (kullanıcı beyanları, birbirini tutuyor): GT 6 için "188 is the last version
  that can use old install method" (#6005, JerryZ). "systems before 6.0.0.328 can be installed" (#6199). GT 6'nın
  6.0.0.328 resmi sürümünde de çalışmadığı yazılmış (#5968). Bu durumda **≤ 6.0.0.188 çalışır, 6.0.0.328 ve 6.1.x
  çalışmaz.** Saat yazılımını geri almanın yolunu araştırmadım.
- **İmzalı / ücretli mağaza kadranları:** eski yazılımda bile Gadgetbridge yalnız dosyayı aktarır. Mağaza kadranının
  `.hwt` dosyasını edinmek ayrı bir iş (§4).
- **Not, DOĞRULANMADI:** #6005'in son yorumunda (2026-11-26) "WristMirror" (https://github.com/Escosis/WristMirror,
  Apache-2.0) anılıyor. README'ye göre yeni yazılımlarda saatteki bir kadranın kaynağını "değiştirme" yoluyla
  çalıştığını iddia ediyor. Ayrı bir Bluetooth uygulaması: Gadgetbridge ile aynı kanalı paylaşamaz ve Huawei hesap
  kimliği istiyor. Bizim mimarimize (Bluetooth'u yalnız Gadgetbridge konuşur) uymuyor, sınamadım.

## 2. Başka uygulamadan tetikleme

### 2.1 Manifest (DOĞRULANDI, `app/src/main/AndroidManifest.xml`)
- `FwAppInstallerActivity` **dışa açık değil** (`:444-447`, `exported` yok, intent-filter yok). Doğrudan çağrılamaz.
- `FileInstallerActivity` **dışa açık** (`:464-692`, `android:exported="true"`). Intent filtreleri:
  - `SEND` / `SEND_MULTIPLE`, `mimeType="*/*"`
  - `VIEW`, `scheme=file`, uzantı desenleri `.fw .ft .ft.en .res .gps .pbw .pbz .pbl` (`.hwt` yok)
  - `VIEW`, `mimeType="application/octet-stream"`
  - `VIEW`, `mimeType="application/zip"` ve `"application/x-zip-compressed"`
  - Explicit intent (component belirtilmiş) filtre eşleştirmesine takılmaz. Yine de `ACTION_VIEW` +
    `application/octet-stream` hem explicit hem implicit yolda tutarlı olur.
- Tam sınıf adı: `nodomain.freeyourgadget.gadgetbridge.activities.install.FileInstallerActivity`. Namespace sabit
  (`app/build.gradle.kts:67`), flavor'a göre değişmez.

### 2.2 Paket adları (DOĞRULANDI, `app/build.gradle.kts:79, 128-171`)
| Sürüm | applicationId |
|---|---|
| Kararlı (F-Droid, mainline release) | `nodomain.freeyourgadget.gadgetbridge` |
| Nightly | `nodomain.freeyourgadget.gadgetbridge.nightly` |
| Nightly, Pebble'sız | `nodomain.freeyourgadget.gadgetbridge.nightly_nopebble` |
| Bangle.js flavor (bizi ilgilendirmez) | `com.espruino.gadgetbridge.banglejs` |

### 2.3 Gadgetbridge içinde ne olur (DOĞRULANDI)
1. `FileInstallerActivity` URI'yi önce `intent.data`'dan, yoksa `EXTRA_STREAM`'den alır (`FileInstallerActivity.kt:59-65`).
2. Kayıtlı tüm cihazlar için yükleyici arar (bağlı olanlar önce, `FileInstallerViewModel.kt:45-98`). Huawei için
   `findInstallHandler` dosyayı okuyup ayrıştırır.
3. Tek uyumlu cihaz varsa onay ekranını doğrudan açar, birden çoksa cihaz listesi gösterir. Uyumlu cihaz yoksa
   "No compatible device found to install …" yazar (`FileInstallerActivity.kt:94-111`).
4. Onay ekranını yeni intent'le açar: `ACTION_VIEW`, aynı URI, **`FLAG_GRANT_READ_URI_PERMISSION`**, ardından
   `FLAG_ACTIVITY_NEW_TASK | FLAG_ACTIVITY_TASK_ON_HOME`, sonra `finish()` (`InstallLauncher.kt:28-37`,
   `FileInstallerActivity.kt:130-143`). Bizim verdiğimiz okuma izni böylece onay ekranına taşınır.
5. `FwAppInstallerActivity` saat bağlı değilse bağlanmayı dener. Kullanıcı **Install**'a basınca
   `deviceService(device).onInstallApp(uri, options)` çağrılır (`FwAppInstallerActivity.java:228-236`). Huawei
   tarafı URI'yi yükleme sırasında **tekrar açar** (`HuaweiSupportProvider.java:2556`).
6. **Sonuç geri bildirilmez.** `setResult` yok. İlerleme yalnız Gadgetbridge içi `LocalBroadcastManager` ile gider
   (`FwAppInstallerActivity.java:218-226`). `FileInstallerActivity` hemen `finish()` ettiği için
   `startActivityForResult` sonucu bizde "iptal" (`resultCode 0`) olarak döner. Bunun bir anlamı yok.

### 2.4 content:// + izin bayrağı çalışır mı
- Akış buna göre yazılmış: content URI kabul ediliyor ve izin onay ekranına aktarılıyor. **DOĞRULANDI** (kod).
- Uçtan uca cihazda **denemedim**. **DOĞRULANMADI:** okuma izni onay ekranının görev yığını yaşadıkça sürer
  (Android kuralı). Kullanıcı yükleme bitmeden onay ekranını kapatırsa, hizmetin URI'yi tekrar açması izin hatası
  verebilir. Huawei kadran yolunda bayt dizisi `HuaweiFwHelper` içinde okunduğu için risk düşük.
- `file://` URI verilmemeli: Android 7+'da başka uygulamaya `file://` göndermek `FileUriExposedException` verir.
  `expo-document-picker` varsayılan olarak `file://` döndürür (§5).

## 3. Saatteki kadranları yönetme
- Gadgetbridge listeliyor (`requestWatchfaceList` → `GetWatchfacesList` + `GetWatchfacesNames`), etkinleştiriyor
  (`setWatchface`, `operationActive`) ve siliyor (`deleteWatchface`, `operationDelete`)
  (`HuaweiWatchfaceManager.java:196-304`, `HuaweiSupportProvider.java:2694-2716`). Arayüzü
  `activities.appmanager.AppManagerActivity`. **DOĞRULANDI.**
- **Dışarıya açık değil.** `AppManagerActivity` manifestte exported değil (`AndroidManifest.xml:373-377`). Intent API
  (`G/externalevents/IntentApiReceiver.java:72-85`) yalnız `ACTIVITY_SYNC`, `TRIGGER_DATABASE_EXPORT`,
  `TRIGGER_ZIP_EXPORT`, `SEND_WATCH_APP_MESSAGE` ve debug komutlarını içeriyor. Kadran listeleme, etkinleştirme ya da
  silme komutu yok. **DOĞRULANDI.** Bizim uygulama bunları yapamaz. Kullanıcıyı ancak Gadgetbridge'i açmaya
  yönlendirebiliriz (`openApplication(paket)`).
- Saatteki kadran listesinin Gadgetbridge'in dışa aktardığı veri tabanına yazılıp yazılmadığına bakmadım
  (DOĞRULANMADI). Kod listeyi bellekte tutuyor (`setGbWatchFaces` → `GBDeviceEventAppInfo`).

## 4. Kadran dosyası nereden gelir
- **Biçim:** zip tabanlı `.hwt`. Yapısı §1.2'de, Gadgetbridge'in okuduğu haliyle (**DOĞRULANDI**, kod). Huawei'nin
  Theme Studio codelab'ı da çıktının HWT olduğunu söylüyor ("The resource package is generated as an HWT file").
  Kaynak: https://developer.huawei.com/consumer/en/codelab/theme-Watchface/index.html. İç `watchface.bin` biçimi için
  resmi belge bulamadım.
- **Resmi araç:** Huawei **Theme Studio** (Windows). Codelab'da yerel deneme, `.hwt` dosyasını telefona koyup
  Huawei Health'te "Watch Faces"e yüklemekle anlatılıyor; Huawei Developers'a kayıtlı HUAWEI ID ile giriş isteniyor
  (KISMEN: codelab metni, aracı kurmadım). 6.1'de Health de sunucu imzası istiyor. Me7c7'ye göre "users with developer
  account can install custom watchfaces" ama bunu kendisi de duyum olarak yazıyor (DOĞRULANMADI).
- **Açık kaynak üretici:** bulamadım. Bulduğum tek açık kaynak araç `BlackHatDevX/Huawei-Watchface-Extractor-Python`
  (MIT). Yalnız `.hwt` içinden görsel çıkarıyor, üretmiyor ya da paketlemiyor. Bunu arama sonucundan biliyorum, kodunu
  okumadım (KISMEN).
- **Gadgetbridge'te "fotoğraf kadranı":** Huawei'nin galeri kadranına arka plan resmi yükleyen PR
  [#5938](https://codeberg.org/Freeyourgadget/Gadgetbridge/pulls/5938) **açık, birleşmemiş** (2026-03'ten beri).
  Yalnız Huawei Band 10'da denenmiş. Bakımcının notu: "The gallery watchface on the Huawei Watch GT5Pro is not supported
  with this code". GT 6 için şu an bir yol değil. Birleşse bile intent ile dışa açılacağı belli değil. **DOĞRULANDI**
  (PR metni).
- **Hukuki durum (KISMEN, genel bilgi; hukuki görüş değil):** Huawei mağazasındaki kadranlar tasarımcısının ya da
  Huawei'nin telifli içeriği. Ücretlilerin lisansı hesaba bağlı. 6.1'de her yükleme hesap ve cihaz için sunucuda
  imzalanıyor (§1.4). Forum ve Telegram'da dağıtılan `.hwt` dosyalarının çoğu bu mağaza dosyalarının kopyası ve
  dağıtım izni belirsiz. Kullanıcının kendi Theme Studio ile yaptığı ya da yazarın açıkça izin verdiği kadranlar sorun
  değil.
- **Kendi kadranımızı üretmek (ör. kullanıcının fotoğrafından): gerçekçi değil.** Kabın (`description.xml` + zip)
  yapısı belli, ama `watchface.bin` belgesiz ikili bir biçim ve açık bir üreticisi yok. Ayrıca GT 6 6.1'de imzasız
  kadranı hiç kabul etmiyor. Çalışan yol kullanıcının Windows'ta Theme Studio ile kadran yapıp `.hwt`'yi bizim
  kitaplığa koyması, o da yalnız eski yazılımda yüklenir.

## 5. Bizim taraf (Expo SDK 54)
Sürümler, `expo@54.0.38` paketindeki `bundledNativeModules.json`'dan okundu (**DOĞRULANDI**):

| Paket | SDK 54 sürümü | Ne için |
|---|---|---|
| `expo-document-picker` | `~14.0.8` | dosya seçme |
| `expo-file-system` | `~19.0.24` | kitaplık klasörü + `content://` URI |
| `expo-intent-launcher` | `~13.0.8` | explicit intent |
| `expo-build-properties` | `~1.0.10` | manifest `<queries>` |
| `expo-sharing` | `~14.0.8` | yedek yol (paylaş menüsü), zorunlu değil |

- **`expo-document-picker`** (`build/index.d.ts`, `build/types.d.ts`, Android `DocumentPickerModule.kt`):
  `getDocumentAsync({ type?: string | string[], copyToCacheDirectory?: boolean (vars. true), multiple?: boolean })` →
  `{ canceled: false, assets: [{ name, size?, uri, mimeType?, lastModified }] } | { canceled: true }`.
  `ACTION_OPEN_DOCUMENT` kullanır. `copyToCacheDirectory: true` iken dosyayı `cacheDir/DocumentPicker/<uuid>.<uzantı>`
  altına kopyalar ve **`file://`** döndürür (`DocumentPickerModule.kt:76-95`). Android `.hwt` için MIME bilmez, bu
  yüzden `type: '*/*'` verilmeli ve uzantı `name` alanından kontrol edilmeli.
- **`expo-file-system` v19, yeni API** (`build/FileSystem.d.ts`, `build/ExpoFileSystem.types.d.ts`):
  `new File(Paths.document, 'kadranlar', ad)`, `file.copy(hedef)`, ve **`file.contentUri: string`** ("A content URI to
  the file that can be shared to external applications", Android). Kendi FileProvider'ını getirir:
  `expo.modules.filesystem.FileSystemFileProvider`, authority `${applicationId}.FileSystemFileProvider`,
  `grantUriPermissions="true"`, yollar `files-path .` ve `cache-path .` (paketin `AndroidManifest.xml` ve
  `res/xml/file_system_provider_paths.xml` dosyaları). **Ayrıca FileProvider tanımlamaya gerek yok.** Eski API'de
  karşılığı `getContentUriAsync(fileUri)` (`expo-file-system/legacy`).
- **`expo-intent-launcher`** (`build/IntentLauncher.d.ts`, `IntentLauncherModule.kt`):
  `startActivityAsync(action: string, params?: { type?, category?, extra?, data?, flags?, packageName?, className? })
  : Promise<{ resultCode, data?, extra? }>`. `className` ve `packageName` birlikte verilince
  `ComponentName(packageName, className)` kurulur. `data` ile `type` birlikte verilince `setDataAndType` çağrılır.
  `flags` için `addFlags` kullanılır. Activity `startActivityForResult` ile açılır, promise kullanıcı geri dönünce
  çözülür. Aynı anda ikinci çağrı `E_ACTIVITY_ALREADY_STARTED` hatası verir. `openApplication(packageName)` ve
  (ters yönde) `getApplicationIconAsync` da var. **İçerik URI'si + `flags: 1` (FLAG_GRANT_READ_URI_PERMISSION)
  yeterli.** `FLAG_ACTIVITY_NEW_TASK` verme: sonuç anında iptal döner, bir işe de yaramaz.
- **`expo-sharing`** (`SharingModule.kt`): `shareAsync(fileUrl, { mimeType?, dialogTitle? })` yerel `file://` alır,
  kendi `SharingFileProvider`'ıyla content URI'ye çevirir ve `ACTION_SEND` + `EXTRA_STREAM` ile **sistem seçicisini
  açar**. Hedef uygulamayı biz seçemeyiz, kullanıcı seçer. Gadgetbridge listede "File installer" adıyla çıkar
  (`SEND */*`). Gadgetbridge bulunamazsa yedek yol olarak işe yarar.
- **Android 11+ paket görünürlüğü:** `getPackageInfo` ve benzeri sorgular görünmeyen paketler için filtrelenir.
  Android belgesine göre kısıt "also affects explicit interactions with other apps, such as starting another app's
  service" (https://developer.android.com/training/package-visibility). Hangi Gadgetbridge sürümünün kurulu olduğunu
  bulmak için `<queries><package>` **gerekli** (DOĞRULANDI). Explicit activity başlatmanın onsuz da çalışıp
  çalışmadığını denemedim, yine de eklenmeli. Expo'da `app.json`'da doğrudan `queries` alanı yok.
  `expo-build-properties` eklentisinin `android.manifestQueries.package: string[]` seçeneği bunu yazar
  (`build/pluginConfig.d.ts:138, 475-493`). **DOĞRULANDI.**
- Kurulu paketi bulmak için hazır bir Expo API'si yok. `expo-intent-launcher`'ın `getApplicationIconAsync(paket)`
  fonksiyonu paket yoksa `PackageNotFoundException` fırlatır (`IntentLauncherModule.kt`), bu bir algılama yolu olarak
  kullanılabilir (KISMEN; amacı bu değil). Daha basiti: önce kararlı paketle başlat, `ActivityNotFoundException`
  gelirse nightly'yi dene.

## 6. Resmi yol (Huawei Wear Engine)
- Wear Engine telefon uygulamasına şunları sunuyor: cihaz sorgulama, yetki, durum aboneliği, saattaki eş uygulamayla
  mesaj/dosya alışverişi, şablon bildirim. **Kadran yükleme yok.** Erişim için: Huawei geliştirici hesabı + kimlik
  doğrulama, uygulama kimliği (paket adı + imza parmak izi), "Wear Engine" izin başvurusu ve onayı, telefonda
  **Huawei Health** (Huawei olmayan telefonda ayrıca HMS Core). Kaynak:
  https://developer.huawei.com/consumer/en/doc/connectivity-Guides/dev-process-0000001051058039. **DOĞRULANDI**
  (belge sayfası).
- Huawei Health şartı mimarimizle çelişiyor: saati Gadgetbridge yönetiyor, iki uygulama aynı anda bağlanmaz. Kadran
  için resmi bir üçüncü taraf API'si bulamadım.

## 7. Yazılımı eski sürüme düşürme

Soru: kadran yükleyebilmek için GT 6, imza şartından önceki bir yazılıma (≤ 6.0.0.188) geri alınabilir mi?
Kısa cevap: **resmi yol yok. Gayriresmi olarak başarılı bir deneme kaydı bulamadım. Bilinen bir yöntem yok.**
Hiçbir şey indirilmedi ve denenmedi.

### 7.1 Gadgetbridge'in Huawei yazılım güncelleme yolu (DOĞRULANDI, kod)
- Kabul edilen dosya: zip içinde `filelist.xml` ve `dpath`'i `.bin.apk` ile biten bir girdi
  (`G/service/devices/huawei/HuaweiFwHelper.java:176-233`). `filelist.xml` alanları: `component/name`, `compress`,
  dosya başına `spath`, `dpath`, `operation`, `md5`, `sha256`, `size`, `packageName`, `versionName`, `osVersion`,
  `versionCode` (`G/devices/huawei/ota/HuaweiOTAFileList.java`).
- Onay ekranında firmware için yorum aynen şöyle: "nothing to verify for now" (`HuaweiInstallHandler.java:156-157`).
  Gadgetbridge sürüm karşılaştırması yapmıyor. Yalnız boyutu ve `filelist.xml`'deki MD5/SHA-256 değerlerini kontrol
  ediyor (`G/service/devices/huawei/HuaweiOTAManager.java:182-280`).
- Akış: saate "yeni sürüm" bildirimi (`SendOTANotifyNewVersion`, `versionName` ile) → saatin yanıt kodu 100000 değilse
  iş iptal edilir (`HuaweiOTAManager.java:529-548`) → `SendOTAStartQuery` → aktarım. **Sürüm ve imza kararını saat
  veriyor.** Kodda "downgrade", "rollback" ya da "anti-rollback" geçen bir Huawei yeri yok (aradım; tek eşleşme
  eşleştirmeyle ilgili ilgisiz bir yorum, `HuaweiSupportProvider.java:643`).
- Gadgetbridge'in Huawei OTA desteğini ekleyen PR'da yalnız ileri yönde güncelleme denenmiş (GT 4,
  4.2.0.103 → 5.0.0.36): [#4536](https://codeberg.org/Freeyourgadget/Gadgetbridge/pulls/4536).
- gadgetbridge.org belgeleri (`Freeyourgadget/website`, `main`): Huawei sayfası yalnız "Basic support for firmware
  updates" diyor ve bir uyarı içeriyor: "HarmonyOS 6.1 and later are unable to install watchfaces - see #6199 … This
  might also apply to other recent firmware updates from 2026 onward." (`docs/basics/topics/huawei-honor.md:95,
  118-119`). Huawei için düşürmeden hiç söz edilmiyor. "Both upgrade and downgrade … is possible" notları yalnız
  Mi Band / Amazfit sayfalarında geçiyor. **DOĞRULANDI.**

### 7.2 Huawei'nin resmi tutumu (DOĞRULANDI)
- Huawei destek sayfası "Updating your HUAWEI watch/band": **"Version rollback is not supported after an update."**
  https://consumer.huawei.com/en/support/content/en-us00736897. Huawei Health'te ya da saatte geri alma seçeneği
  yok. Servis merkezinde düşürme yapıldığına dair bir bilgi bulamadım. Sayfada servis merkezi için yalnız konum
  bağlantısı var.

### 7.3 Topluluk denemeleri ve kanıtın gücü
- Codeberg'de "downgrade", "rollback", "older firmware" ve "huawei OTA" aramaları (Huawei filtreli): GT 6, GT 6 Pro,
  GT 5, Watch 5, Fit 4 ya da Fit 5 için **yazılım düşürmeyi deneyen hiçbir kayıt yok.** #7311'deki "downgrade"
  Gadgetbridge uygulamasının sürümüyle ilgili. **DOĞRULANDI** (arama yapıldı, sonuç yok).
- Gadgetbridge'in Huawei geliştiricisi Me7c7, #6005'te (2026-10-28): "Firmware also signed with private key. Custom
  firmware not possible too. So it is dead end. Only hope is private key leak or jailbreak of firmware." Bu yorum
  düşürmeyi doğrudan konu almıyor. Özel yazılımın imza yüzünden imkânsız olduğunu söylüyor. **DOĞRULANDI** (yorum).
- 4PDA "HUAWEI Watch & HONOR Watch – Циферблаты" başlığının ilk mesajında, arama sonucu özetine göre "откат на более
  ранние версии HarmonyOS невозможен" (eski HarmonyOS sürümlerine dönüş mümkün değil) ve "6.1.0 ve üstünde özel
  kadran kurulamaz" yazıyor (https://4pda.to/forum/index.php?showtopic=958866). Sayfa bana 403 döndü, kendim
  okuyamadım. **KISMEN.**
- **Eski yazılım dosyası:** #6005'te GT 6 için Huawei sunucusundaki iki OTA bağlantısı paylaşılmış: "165→173" ve
  "173→188" (JerryZ, 2026-06-06). Bunlar **artımlı paketler**: belirli bir kaynak sürümden bir sonrakine
  götürüyorlar. 6.1'den geriye götüren bir paket değiller. Bağlantılar da yalnız değiştirilmiş bir Huawei Health ile
  kullanılabiliyormuş (aynı yorum). #4536'da bir kullanıcı, `update.hicloud.com` bağlantılarıyla paketi doğrudan
  indiremediğini yazmış. GT 6 için tam (artımlı olmayan) eski bir paket arşivi bulamadım. XDA'daki "Huawei Watch GT
  firmware dump, mods and flashing" başlığı eski GT modelleriyle ilgili ve bana 403 döndü. **KISMEN / bulamadım.**
- **Anti-rollback sayacı:** saatte böyle bir sayaç olup olmadığını gösteren birincil kaynak bulamadım.
  **DOĞRULANMADI.** Bilinen şu: saat, Gadgetbridge'in gönderdiği sürüm bildirimine kendi kararıyla yanıt veriyor
  (§7.1) ve Huawei düşürmeyi desteklemediğini resmen söylüyor (§7.2).
- **İmza şartının geldiği sürüm (KISMEN, kullanıcı beyanları):** GT 6'da 6.0.0.188 eski yöntemle çalışan son sürüm
  (#6005, JerryZ). Bütün Huawei cihazlarında 6.0.0.328'den itibaren kadran kurulamıyor (#5968, Q98609:
  "once any Huawei device … is updated to version 6.0.0.328"). 6.1.0.117'de de çalışmıyor (#6199). Geliştiriciye göre
  imzasız yükleme yolu 6.1'de saat yazılımından tamamen çıkarılmış (#6005, #7127, #7181). 6.0.0.328'de durumun aynı
  mekanizma mı, yoksa ayrı bir protokol değişikliği mi olduğu kesin değil. #5974'teki küçük düzeltme bunun için
  "tahmin" olarak birleştirilmiş.

### 7.4 Riskler (genel; GT 6'ya özgü kanıt yok)
- **Kullanılamaz hale gelme (brick):** resmi olmayan bir paketi zorlamak saati açılmaz hale getirebilir. GT 6'da
  denenmiş bir örnek bulamadığım için olasılığı ölçemiyorum (DOĞRULANMADI). Gadgetbridge kendi metninde benzer bir
  uyarıyı kadran için bile yapıyor ("might brick your device", `res/values/strings.xml:1359-1361`).
- **Veri kaybı:** Huawei'nin önerdiği kurtarma adımı fabrika ayarlarına dönmek; bu saatteki verileri siler
  (Huawei güncelleme rehberi, ör. https://consumer.huawei.com/uk/support/watch-user-guide/upgrading/, KISMEN: arama
  özetinden).
- **Garanti:** düşürme ya da değiştirilmiş Huawei Health kullanımının garantiye etkisi için birincil kaynak
  bulamadım (DOĞRULANMADI).

### 7.5 Düşürme dışındaki yollar (yeni yazılımda)
| Yol | 6.1'de çalışıyor mu | Bizim mimariye uyar mı | Durum |
|---|---|---|---|
| Huawei Health mağazasından resmi kadran (ücretsiz/ücretli) | **Evet.** #6005'te 6.1'de HH ile hem ücretsiz hem ücretli kadran kurulumu HCI kaydıyla izlenmiş (Me7c7 2026-05-23, andrewlykov 2026-10-28). | Hayır: Huawei Health + Huawei hesabı gerekir. Gadgetbridge ile aynı anda bağlanmaz; geçişte "Authentication key negotiation failed" çıkar, hesap kimliğiyle yeniden ekleme gerekir (#7311, #6100; https://gadgetbridge.org/basics/pairing/huawei-honor-pairing/). | DOĞRULANDI |
| Kendi kadranını Theme Studio + geliştirici hesabıyla kurmak | Bilinmiyor. Me7c7: "I heard that users with developer account can install custom watchfaces" (duyum). Huawei codelab'ı yerel denemeyi Huawei Health üzerinden anlatıyor, 6.1'e değinmiyor. | Hayır (Huawei Health gerekir) | DOĞRULANMADI |
| Galeri/fotoğraf kadranı (Huawei Health'in yerleşik kadranına fotoğraf koymak) | 6.1'de Huawei Health ile çalıştığına dair GT 6 kanıtı bulamadım. İmza mekanizması mağaza kimliği (`hitopId`) olan indirilen kadranlar için tarif edilmiş, yerleşik galeri kadranı için değil. | Gadgetbridge'te yok: PR #5938 birleşmemiş, GT 5 Pro'da çalışmamış (§4). | DOĞRULANMADI |
| Saatteki bir kadranın kaynağını "değiştirme" (WristMirror, Apache-2.0) | README "yeni HarmonyOS sürümlerinde doğrudan kurulum başarısız olunca" bu yöntemi önerir, sonucun saat yazılımına bağlı olduğunu kendisi de söylüyor. Bağımsız doğrulama yok. Me7c7 bundan iki gün önce "No other ways to install watchfaces present in firmware" demişti. | Hayır: ayrı bir Bluetooth uygulaması, Huawei hesap kimliği istiyor, mevcut bir kadranın üzerine yazıyor. | DOĞRULANMADI |
| "Uyku modunda kurulur, yeniden başlatınca kaybolur" (coolapk, #6005'te JerryZ) | Kalıcı değil (iddiaya göre) | — | DOĞRULANMADI |

**Bölüm sonucu:** düşürme için resmi yol yok (Huawei açıkça desteklemiyor). Gayriresmi başarılı bir örnek, tam eski
paket ya da bilinen bir yöntem bulamadım; saat tarafındaki engelin tam mekanizması (anti-rollback sayacı var mı)
belirsiz. Kanıt orta güçte: Huawei'nin resmi beyanı ve Gadgetbridge geliştiricisinin "dead end" değerlendirmesi var;
GT 6 üzerinde fiilen denenmiş bir düşürme kaydı yok. Kullanıcıya önerilecek: düşürmeyi denememek. 6.1'deki saatte
kadran için tek kanıtlı yol Huawei Health mağazası, o da Gadgetbridge'le birlikte kullanımı zorlaştırıyor. Hâlâ
≤ 6.0.0.188 olan bir saatte yazılım güncellemesini kapatmak (Huawei Health'e bağlamamak, Gadgetbridge'ten yazılım
yüklememek) kadran yüklemeyi korur. Saat ayarlarında otomatik güncellemenin nasıl kapatıldığını doğrulamadım.

---

## Geliştirici için özet

**Yapılabilir mi:** kısmen. Akış kurulabilir, ama GT 6 yazılımı 6.0.0.328 / 6.1.x ise kadran saatte görünmez
(Huawei sunucu imzası). Arayüz bunu açıkça söylemeli.

**En basit akış (kitaplıklı):**
1. Kadranlar ekranı → "Kadran ekle" → `DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true })`.
2. `name` `.hwt` ile bitmiyorsa uyar (Gadgetbridge yine de içeriğe bakar, ama kullanıcı yanlış dosyayı seçmiş olabilir).
3. Önbellek kopyasını kitaplığa taşı: `new File(asset.uri).copy(new File(Paths.document, 'kadranlar', <benzersiz ad>.hwt))`.
   İsteğe bağlı: `description.xml`'den başlık, `screen` ve `preview/cover.jpg` okumak zip açmayı gerektirir; zip
   kütüphanesi yeni bağımlılık olur. KISS: ilk sürümde yalnız dosya adı göster.
4. "Saate yükle" → `File.contentUri` ile `content://` URI al → Gadgetbridge'e explicit intent gönder.
5. Gadgetbridge onay ekranı açılır, kullanıcı Install'a basar ve ilerlemeyi orada izler. Bize sonuç gelmez. Döndüğünde
   "Saatte göründü mü?" diye sorup cevabı kayda yazmak yeterli.

**Tam intent:**
```
action    : android.intent.action.VIEW
component : <paket>/nodomain.freeyourgadget.gadgetbridge.activities.install.FileInstallerActivity
            <paket> = nodomain.freeyourgadget.gadgetbridge  (yoksa ...gadgetbridge.nightly, ...gadgetbridge.nightly_nopebble)
data      : content://<applicationId>.FileSystemFileProvider/...   (File.contentUri)
type      : application/octet-stream
flags     : 1  (Intent.FLAG_GRANT_READ_URI_PERMISSION)  — NEW_TASK EKLEME
```
```ts
// expo-intent-launcher ~13.0.8
await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
  packageName: 'nodomain.freeyourgadget.gadgetbridge',
  className: 'nodomain.freeyourgadget.gadgetbridge.activities.install.FileInstallerActivity',
  data: file.contentUri,
  type: 'application/octet-stream',
  flags: 1,
});
// Dönen resultCode anlamsız (Gadgetbridge finish() eder → 0).
```
Yedek yol: `Sharing.shareAsync(file.uri, { mimeType: 'application/octet-stream', dialogTitle: 'Gadgetbridge ile yükle' })`.
Kullanıcı "File installer"ı seçer.

**Paketler:** `npx expo install expo-document-picker expo-file-system expo-intent-launcher expo-build-properties`
(SDK 54: ~14.0.8, ~19.0.24, ~13.0.8, ~1.0.10). `expo-sharing` (~14.0.8) yalnız yedek yol istenirse.

**`app.json` parçası:**
```json
{
  "expo": {
    "plugins": [
      ["expo-build-properties", {
        "android": {
          "manifestQueries": {
            "package": [
              "nodomain.freeyourgadget.gadgetbridge",
              "nodomain.freeyourgadget.gadgetbridge.nightly",
              "nodomain.freeyourgadget.gadgetbridge.nightly_nopebble"
            ]
          }
        }
      }]
    ]
  }
}
```
FileProvider için ek bir ayar gerekmez (`expo-file-system` kendi provider'ını ekliyor).

**Kullanıcıya gösterilecek dürüst uyarılar:**
- "Saat yazılımı 6.0.0.328 veya daha yeniyse (HarmonyOS 6.1 dahil) Huawei, Huawei sunucusunda imzalanmamış kadranları
  kabul etmiyor. Aktarım %100 olur ama kadran görünmez. Bunun bilinen bir çözümü yok." (Saatte: Ayarlar → Hakkında →
  yazılım sürümü.)
- "Eski yazılıma dönmek Huawei tarafından desteklenmiyor ve bilinen güvenli bir yöntemi yok. Saatin hâlâ
  6.0.0.188 veya daha eskiyse ve kadran yüklemek istiyorsan, yazılımı güncelleme." (§7)
- "Kadran 466×466 (`HWHD09`) için yapılmış olmalı. Başka boyuttaki kadranı Gadgetbridge reddeder."
- "Yükleme Gadgetbridge ekranında onaylanır ve izlenir. Sonucu bu uygulama göremez."
- "Saatteki kadranları seçmek ve silmek için Gadgetbridge'i kullan." (Bu iş için yalnız Gadgetbridge'i açan bir düğme
  koy.)
- "Gadgetbridge'in geliştiricileri bile başka bir cihazın kadranının saati bozabileceği uyarısını yapıyor. Yalnız
  saatine uygun kadran yükle." (Gadgetbridge metni: "A watchface for a different device might brick your device",
  `res/values/strings.xml:1359-1361`.)
- Mağazadan ya da forumdan alınmış ücretli kadran dosyalarının dağıtım izni şüpheli. Uygulama kadran indirmez ve
  dağıtmaz, yalnız kullanıcının kendi dosyasını aktarır.

**Kodda `// DOĞRULANMADI:` ile işaretlenecekler:** uçtan uca cihaz denemesi (content URI izni, onay ekranı
kapatılınca izin), `<queries>` olmadan explicit başlatmanın davranışı, saatteki kadran listesinin Gadgetbridge
dışa aktarımına girip girmediği.
