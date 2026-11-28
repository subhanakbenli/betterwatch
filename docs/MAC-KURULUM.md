# Mac'te kurulum, build ve telefonda test kılavuzu

Bu belge, kullanıcının Mac'inde çalışan Claude oturumu için yazıldı. Kullanıcı kod yazmayacak:
ortamı kurmak, build almak, telefona yüklemek, hataları ayıklayıp düzeltmek senin işin.
Kullanıcıdan yalnız fiziksel adımları iste (bkz. [Yalnız kullanıcının yapabileceği adımlar](#9-yalnız-kullanıcının-yapabileceği-adımlar)).

Önce şunları oku: `CLAUDE.md` (kurallar, mimari), `README.md` (özellikler, bilinen sınırlar).

## 1. Proje nedir, ne durumda

Tek kullanıcılı kişisel Android uygulaması: öğün bazlı yemek günlüğü + kalori hesabı, Huawei
Watch GT 6 verileri (adım, uyku, nabız, stres…), kadran kitaplığı, sunucuya günlük yedek.

- React Native 0.81 + Expo SDK 54 kütüphaneleri, TypeScript, yalnız Android, yeni mimari açık.
- **Expo hesabı, Expo Go ve EAS (bulut build) KULLANILMAZ.** "Expo" burada yalnız kütüphane ve
  yerel build aracıdır: build Mac'te Gradle ile yerelde alınır. Expo Go ile çalışmaz (yerel
  Android modülleri var: Health Connect, güvenli depo, sqlite).
- Saatle Bluetooth'u **Gadgetbridge** (ayrı, açık kaynak Android uygulaması) konuşur. Bizim
  uygulama veriyi Health Connect'ten ve Gadgetbridge'in dışa aktardığı veri tabanından okur.
- Yedek sunucusu yayında: `https://www.subhanakbenli.com/betterwatch-api` (kaynak `server/`).

**Doğrulanmış olan:** 1.722 birim testi + 97 sunucu testi geçiyor; typecheck/lint temiz; JS
paketi derleniyor (`expo export`); yedek sunucusu gerçek adresten uçtan uca denendi.

**HİÇ doğrulanmamış olan:** uygulama bugüne kadar hiçbir cihazda çalıştırılmadı, APK hiç
alınmadı, `android/` klasörü hiç üretilmedi. İlk build'de ve ilk açılışta sorun çıkması
beklenen bir durumdur; bu belgenin 6. ve 10. bölümleri en olası yerleri sıralar. Kodda
kaynağından okunamayan her varsayım `// DOĞRULANMADI:` ile işaretli: `grep -rn "DOĞRULANMADI" src app`.

## 2. Önce öğrenilecek iki şey (kullanıcıya sor)

1. **Telefonun markası/modeli ve Android sürümü.** En az Android 8.0 (minSdk 26) gerekir.
   Health Connect Android 14+'ta sistemin parçasıdır; Android 9-13'te Play Store'dan "Health
   Connect" uygulaması kurulur. **Google servisleri olmayan Huawei/HarmonyOS telefonda Health
   Connect YOKTUR**: o durumda Sağlık sekmesinin Health Connect kısmı çalışmaz (yalnız
   Gadgetbridge veri tabanından gelenler görünür) ve bu, planı değiştirir — kullanıcıya açıkça
   söyle, sunucu tarafındaki oturuma bildir.
2. **Saat şu an Huawei Health'e bağlı mı?** Gadgetbridge'e geçiş Huawei Health ile aynı anda
   çalışmaz (bölüm 7). Kullanıcı hazır olmadan saat eşleştirmesine başlama; yemek günlüğü ve
   yedekleme saat olmadan da test edilebilir.

Saatin yazılımı 6.1.0.118 (HarmonyOS 6.1): bu sürümde **kadran yükleme çalışmaz** (Huawei
imza şartı; `docs/arastirma/kadran.md` §7). Kadran sekmesi bunu söyleyecek; hata sayma.

## 3. Mac ortamı

Gerekenler (yoksa kur; Xcode gerekmez):

| Araç | Sürüm | Kurulum / denetim |
|---|---|---|
| Node.js | 22 LTS ya da 24 (en az 20.19) | `node -v` · `brew install node@22` |
| JDK | 17 | `brew install --cask zulu@17` · `/usr/libexec/java_home -v 17` |
| Android SDK | Platform 36, Build-Tools 36.0.0, Platform-Tools, Command-line Tools | Android Studio → SDK Manager, ya da `sdkmanager` |
| NDK | 27.1.12297006 | Gradle lisans kabulüyle kendisi indirir; yoksa SDK Manager → "NDK (Side by side)" |
| Watchman (isteğe bağlı) | — | `brew install watchman` |

Ortam değişkenleri (`~/.zshrc`):

```sh
export JAVA_HOME="$(/usr/libexec/java_home -v 17)"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
```

Denetim: `java -version` (17), `adb version`, `sdkmanager --list_installed | grep -E "platforms;android-36|build-tools;36"`,
lisanslar için `yes | sdkmanager --licenses`.

## 4. Depoyu al ve doğrula

```sh
git clone https://github.com/subhanakbenli/betterwatch.git
cd betterwatch
npm ci
npm test                 # 1.722 test, ~25 sn
npm run typecheck
npm run lint
npx expo-doctor          # 18/18 beklenir
(cd server && npm test)  # 97 test; yalnız sunucu koduna dokunursan gerekir
```

Depo adı `betterwatch`; `package.json`/`app.json` içindeki ad hâlâ çalışma adı ("Kalori Takip",
Android paketi `com.suakbenli.kalori`). Paket adını DEĞİŞTİRME: telefonda kurulu uygulamanın
verisi paket adına bağlıdır.

`CLAUDE.md`'deki "`nice -n 15`", "`/root/workspace`" ve "APK build alınmaz" satırları yalnız
geliştirme sunucusu (subhan-server) içindir; Mac'te geçerli değildir. Build Mac'te alınır.

## 5. Build ve telefona yükleme (tamamen yerel)

`android/` klasörü depoda yoktur (`.gitignore`); `app.json`'daki ayarlardan üretilir. Yerel
ayar değişikliği gerekiyorsa `android/` içini elle düzenleme, `app.json` / config plugin
üzerinden yap (yoksa bir sonraki üretimde kaybolur). `android/` commit edilmez.

```sh
# 1) Yerel Android projesini üret (bir kez; app.json değişince yeniden)
npx expo prebuild --platform android

# 2) Telefon USB ile bağlı ve yetkili mi
adb devices               # "device" yazmalı ("unauthorized" ise telefonda izin ver)

# 3a) Günlük kullanım için: bağımsız çalışan sürüm (JS paketi APK'nın içinde)
cd android && ./gradlew assembleRelease && cd ..
adb install -r android/app/build/outputs/apk/release/app-release.apk

# 3b) Hata ayıklarken: Metro'ya bağlı geliştirme sürümü (Mac açık ve aynı ağda/USB'de olmalı)
npx expo run:android --device
```

- İlk build 10-25 dakika sürebilir (Gradle + NDK indirir, C++ derler).
- `assembleRelease`, şablonun hata ayıklama anahtarıyla imzalar; kişisel kullanım için yeterli.
  Mağazaya yüklenmeyecek, ayrı anahtar gerekmez.
- **Uygulamayı KALDIRMA (uninstall) veriyi siler.** Güncellerken her zaman `adb install -r`.
  `INSTALL_FAILED_UPDATE_INCOMPATIBLE` (imza farklı) alırsan kaldırmadan önce uygulamada
  Ayarlar → Yedekleme → "Şimdi yedekle" yaptır ve yedeğin sunucuda göründüğünü doğrula.
- 3a ve 3b aynı paket adını kullanır; biri diğerinin üstüne kurulur.

Log: `adb logcat '*:S' ReactNative:V ReactNativeJS:V AndroidRuntime:E`

## 6. İlk build / ilk açılışta en olası sorunlar

Hiçbiri denenmedi; sırayla bak.

1. **`react-native-health-connect` 4.1.3 + Expo SDK 54 hiç derlenmedi.** `compileSdk 36`,
   `minSdk 26` şartı `app.json`'da `expo-build-properties` ile verildi. `expo-health-connect`
   paketini EKLEME (aynı sınıflar artık ana paketin içinde; çift sınıf hatası verir). İzin
   temsilcisi Expo projelerinde otomatik kaydedilir (paketin `android-expo` modülü); izin
   istenirken `lateinit property requestPermission has not been initialized` çökmesi görürsen
   bu otomatik kayıt çalışmamıştır (autolinking'e bak).
2. **SDK/NDK eksikliği:** "Failed to install the following SDK components" → lisansları kabul et,
   Platform 36 / Build-Tools 36.0.0 / NDK 27.1.12297006 kur.
3. **Gömülü yemek tablosu büyük** (`veri/islenmis/foods.json`, ~3 MB, `require` ile pakete
   girer): Hermes paketi ~5 MB. Ekle ekranının ilk açılışında tabloyu ayrıştırma arayüzü kısa
   süre dondurabilir; süreyi ölç, rahatsız ediciyse bildir.
4. **Sağlık sekmesi:** adım/mesafe/aktif kalori veri olduğu halde "veri yok" derse →
   `src/integrations/healthConnect/mappers.ts` içindeki `dataOrigins` varsayımı
   (`// DOĞRULANMADI`). Tüm kartlar boşsa → Kurulum'da seçili Gadgetbridge sürümü (kararlı /
   nightly) yanlıştır ya da Gadgetbridge Health Connect'e yazmıyordur.
5. **Gadgetbridge veri tabanı klasörü:** İndirilenler kısayolundan seçilen klasör okunamaz;
   `Belgeler/Gadgetbridge` gibi bir alt klasör seçilmeli (uygulama bunu söyler).
6. **Yedekleme:** ikili dosyanın gidip gelmesi (`expo/fetch` + `Uint8Array`) ve geri yüklemenin
   açık veri tabanı bağlantısına yazması (`backupDatabaseAsync`) cihazda denenmedi. Hata olursa
   ilk bakılacak yerler: `src/integrations/backup/backupClient.ts` (`appFetch`),
   `src/data/expoDatabaseBackup.ts`.
7. **Kadran:** bu saatte çalışmayacağı biliniyor (bölüm 2). Dosya ekleme ve "Gadgetbridge'e
   gönder" akışı yine de denenebilir; kadranın saatte görünmemesi beklenen sonuçtur.

## 7. Gadgetbridge ve saat (kullanıcı hazır olunca)

Ayrıntı ve kaynaklar: `docs/arastirma/saat-verisi.md` (kurulum adımları ve tuzaklar bölümü);
uygulamanın Sağlık → Kurulum rehberi aynı adımları gösterir.

Özet:
1. Gadgetbridge'i **F-Droid**'den kur (Play Store'da yok). GT 6 desteği 0.88.0'dan beri kararlı
   sürümde; güncel sürüm 2026.11.x.
2. Saati Huawei Health'ten **"eşleşmeyi kaldır" ile SİLME** (kimlik anahtarı geçersiz olur).
   Huawei Health'in Bluetooth/yakındaki cihazlar iznini kapat ya da uygulamayı durdur; iki
   uygulama aynı anda bağlanamaz.
3. Gadgetbridge'de Huawei Watch GT 6'yı ekle; istenen **Huawei hesap kimliği**ni gir (belgede
   17 hane yazıyor, iki GT 6 kullanıcısı 18 hane bildirdi: görünen değeri olduğu gibi gir).
   Kimliğin nasıl bulunacağı `saat-verisi.md`'de.
4. Gadgetbridge ayarları: External Integrations → Health Connect (dışa aktarımı aç, GT 6'yı seç,
   "Sync after device sync"i aç); Automations → "Auto fetch activity data" ve "Auto export
   database" (hedef: `Belgeler/Gadgetbridge`, İndirilenler DEĞİL).
5. Bizim uygulamada Sağlık → Kurulum: Health Connect izinleri, Gadgetbridge sürümü, klasör seçimi.

Bilinen riskler (hata sayma, kaydet): saatin 6.1 yazılımında eşleşme/veri çekme için doğrulanmış
kayıt yok (testler 6.0.0.165'te yapılmıştı); günlük adım saattekinin yarısı çıkabilir
(Gadgetbridge açık hatası #7311); GPS rotası ve HRV gelmeyebilir; EKG ve canlı nabız yok.
Gadgetbridge'de cihazı SİLMEK tüm verisini götürür; sorun olursa silmeden yeniden ekle.

## 8. Yedekleme

- Sunucu adresi uygulamada hazır dolu gelir: `https://www.subhanakbenli.com/betterwatch-api`
  (yalnız `https://` kabul edilir). Sağlık denetimi: `curl https://www.subhanakbenli.com/betterwatch-api/health` → `{"ok":true}`.
- **Token bu depoda YOKTUR ve hiçbir zaman commit edilmez** (depo herkese açık). Kullanıcı sana
  ayrı bir dosyada verir; ya da sunucuda `/root/workspace/secrets/betterwatch-api.txt` içindedir.
  Token'ı koda, teste, commit mesajına, loga yazma.
- Telefonda: Ayarlar → Yedekleme → token'ı yapıştır → "Bağlantıyı sına" → "Şimdi yedekle".
  Token'ı telefona taşımak için: `adb shell input text '<token>'` (alan odaktayken) ya da
  kullanıcının panosu.
- Otomatik yedek: uygulama öne geldiğinde, son başarılı yedekten ≥ 20 saat geçmişse. Arka plan
  görevi yok (veri yalnız uygulama açıkken değişir).
- Sunucuda yedek varken yeni/yeniden kurulmuş telefon ilk eşleşmede sorar: "Geri yükle / Bu
  telefonla devam / Sonra". **"Sonra" denirse otomatik yedek süresiz bekler** (açık bulgu Y-05).
- Yedeklenen: yemek günlüğü, kilo, ayarlar/profil, kendi yemekler ve tarifler. Yedeklenmeyen:
  saat/sağlık verisi (Health Connect ve Gadgetbridge'de durur), kadran dosyaları, token.
- Sunucu kodunu (`server/`) değiştirirsen yayındaki servis kendiliğinden güncellenmez: sunucu
  tarafındaki oturum `server/src/*.mjs` dosyalarını `/root/workspace/betterwatch-api/uyg/`
  altına kopyalayıp `docker compose restart api` çalıştırır. Mac'ten sunucuya dokunma; değişikliği
  push'la ve kullanıcıya "sunucu güncellenmeli" de.

## 9. Yalnız kullanıcının yapabileceği adımlar

Bunları tek tek, ne zaman gerektiğini söyleyerek iste:

- Telefonda Geliştirici seçenekleri → USB hata ayıklamayı açmak, kabloyu takıp "bu bilgisayara
  izin ver" demek.
- Health Connect izin ekranında izinleri vermek; klasör seçme ekranında klasörü seçmek.
- F-Droid ve Gadgetbridge'i kurmak, Huawei hesap kimliğini bulmak, saati eşleştirmek.
- Yedekleme token'ını sana vermek.
- Saatte ve telefonda gördüğünü söylemek (ör. saatteki adım sayısı, kadran göründü mü).

## 10. Test sırası

Senaryolar adım adım ve beklenen sonuçlarıyla `docs/sqa/` altında. Önerilen sıra:

1. **Açılış ve yemek günlüğü** — `docs/sqa/elle-test.md` (saat gerekmez). Önce bunlar.
2. **Yedekleme** — `docs/sqa/elle-test-yedek.md` (15 senaryo; saat gerekmez). En önemlisi:
   yedekle → uygulamayı kaldır → yeniden kur → geri yükle → veriyi karşılaştır.
3. **Saat ve sağlık** — `docs/sqa/elle-test-saat.md` ve `docs/saglik-cihaz-testi.md`
   (Gadgetbridge kurulduktan sonra).
4. **Kadran** — aynı dosyada; bu saatte "çalışmaz" sonucu beklenir.

Her senaryo için: geçti / kaldı, kaldıysa ekran görüntüsü + ilgili `adb logcat` satırları.

## 11. Bilinen açık bulgular (yeniden bildirme)

| Kimlik | Önem | Ne |
|---|---|---|
| Y-05 | orta | Eşleşme sorusuna "Sonra" denirse otomatik yedek sessizce bekler; yalnız Ayarlar'da görünür |
| Y-06 | düşük | Geri yükleme son adımda başarısız olursa telefon eşleşmiş sayılır, otomatik yedek sormadan sürer |
| S3-07 | düşük | Kendi yemeğini dokunmadan yeniden kaydetmek değerleri bir ondalığa yuvarlar |

Ayrıntı: `docs/sqa/bulgular-yedek.md`, `bulgular-3.md`. Kabul edilmiş davranışlar README'nin
"Bilinen sınırlar" bölümünde (ör. birimsiz "21 zeytin" 21 g okunur ve "tahmini" işaretlenir).

## 12. Çalışma kuralları (Mac oturumu için)

- `CLAUDE.md` geçerli: KISS, clean code, `any` yok, kod İngilizce / arayüz ve belgeler Türkçe,
  doğrulanmamış API uydurma (`// DOĞRULANMADI:`).
- Kod değiştirdiysen push'tan önce `npm test`, `npm run typecheck`, `npm run lint` yeşil olmalı.
  Davranış değiştiren düzeltmeye test ekle ya da ilgili testi güncelle; geçmeyen testi silme.
- `main` dalına küçük, açıklayıcı commit'lerle push'la. `android/`, `.env*`, token, kişisel
  veri commit edilmez.
- Yemek tablosunu (`veri/islenmis/foods.json`) elle düzenleme; `veri/betikler/uret.mjs` üretir
  (ham veriler depoda yok, `veri/betikler/indir.sh` ile iner; ~450 MB).
- Gadgetbridge'in kaynak kodunu projeye kopyalama (AGPL-3.0); yalnız Android'in uygulamalar arası
  yolları kullanılır (Health Connect, intent, dışa aktarılan dosya).
- Cihazda bulduğun her şeyi `docs/sqa/cihaz-testi.md` adlı yeni bir dosyaya yaz (tarih, telefon
  modeli/Android sürümü, senaryo, sonuç, kanıt, yaptığın düzeltmenin commit'i). Sunucu
  tarafındaki oturum bu dosyadan devam eder.
