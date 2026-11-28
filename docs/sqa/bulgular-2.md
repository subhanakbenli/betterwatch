# SQA 2. tur bulguları: Sağlık (saat verisi), Kadran, Kendi tarifin

## Durum (3. tur doğrulaması, 2026-11-28; ayrıntı `bulgular-3.md`)

Aşağıdaki 15 `test.failing` kaldırıldı (hepsi düzelme nedeniyle "Failing test passed" veriyordu; düzeltmeler kodda okundu,
teste özel durum yok).

| Bulgu | Durum | Doğrulayan |
|---|---|---|
| S2-01 Sağlık "Okunuyor…"da kalıyor | düzeldi (iki kaynak bağımsız; kurulum bölümü her durumda çiziliyor; İndirilenler URI'si yerel modüle verilmeden ayıklanıyor) | `loadHealth.test.ts` (8 test + `isSafTreeUri`), `healthConnectRead.test.ts` (tek tür hatası) |
| S2-02 sürüm metnindeki ilk sayı alınıyor | düzeldi (dört parçalı aday tercih, çelişen adaylar ve ana sürüm < 6 → bilinmiyor). Artık: S3-03 | `watchFirmware.test.ts` |
| S2-03 geçersiz UTF-8 çökertiyor | düzeldi | `zipArchive.test.ts`, `watchfaceArchive.test.ts`, `fuzz.test.ts` |
| S2-04 iç içe uyku oturumları iki kez sayılıyor | düzeldi (aralıkların birleşimi) | `health.test.ts` (S2-04 testleri + `mergeRanges`/`unionMinutes`) |
| S2-05 evre 7 "bilinmiyor" | düzeldi (7 = uyanık) | `healthConnectMappers.test.ts` |
| S2-06 tarif düzenleme iki ondalığı yuvarlıyor | düzeldi (dokunulmayan alan kayıtlı değeri korur) | `recipeForm.test.ts` |
| S2-07 XML varlıkları çözülmüyor | düzeldi | `watchfaceArchive.test.ts` (varlık tablosu) |
| S2-K1 reddedilen okuma ekranı kilitliyor | düzeldi (kod okuması: `HealthView.tsx` kurulum bölümü her durumda; `useHealth` hatayı `loadError` olarak gösteriyor) | `elle-test-saat.md` 3.4, 9.2, 9.7 |
| S2-K2 Bugün ekranında her odakta "Hata" | düzeldi (kod okuması: `useActiveKcal.ts:25` sessiz) | `elle-test-saat.md` 11.4 |
| S2-K3 kadran gönderimi sürüm seçimini kullanmıyor | düzeldi (`watchfaceActions.ts:121-125` → `findInstalledGadgetbridge`) | `installedApps.test.ts`; cihazda `elle-test-saat.md` 14.8 |
| S2-K4 ölü kod (`ComingSoon.tsx`, `GT6_SCREEN_LABEL`) | düzeldi (ikisi de yok) | `grep` |
| S2-K5 paket listesi ve "kurulu mu" iki yerde | kısmen: tek tanım `domain/gadgetbridge.ts`, tek "kurulu mu" `installedApps.ts`; installer'da kullanılmayan dışa aktarım kaldı (S3-05) | `manifestConfig.test.ts` |
| S2-K6 büyük dosya belleğe okunuyor | düzeldi (50 MB sınırı; önbelleğe kopya hâlâ yapılıyor, bkz. bulgular-3 Bilgi) | `watchfaceFiles.test.ts` |
| S2-K7 Honor kadranında "com.huawei.watchface" yazıyor | düzeldi (`payloadEntryForScreenCode`) | `watchfaceArchive.test.ts` |
| S2-K8 (bilgi) | — | — |
| Belirsiz 1: yazılım 5.x | karar: bilinmiyor | `watchFirmware.test.ts` |
| Belirsiz 4: evre 0 uyku sayılır mı | karar: sayılır, dökümde ayrı | `health.test.ts` |
| Belirsiz 5: pişmiş ağırlıkta binlik | karar: `parseGrams` + akıl dışı oran uyarısı (×3 / %30) | `recipeForm.test.ts`, `recipe.test.ts` |
| Belirsiz 2, 3, 6 (`screen` yok, kök öğe, ZIP64) | açık (karar yok; davranış değişmedi) | — |

Tarih: 2026-11-28 · Yazan: `sqa` (2. tur) · Dayanak: `docs/arastirma/saat-verisi.md`, `docs/arastirma/kadran.md`,
görev metnindeki gereksinimler. Beklenen değerler koddan değil bu kaynaklardan ve elle hesaptan çıkarıldı.

Testler: `__tests__/saglik/`, `__tests__/kadran/`, `__tests__/tarif/` (yardımcılar: `__tests__/yardimci/kadranZip.ts`,
`__tests__/yardimci/gadgetbridgeDb.ts`; 1. turun `testVeriTabani.ts`, `yemek.ts`, `katalog.ts`, `saatDilimiOrtami.js`
yardımcıları değiştirilmeden kullanıldı). Koşu: `nice -n 15 npx jest __tests__/saglik __tests__/kadran __tests__/tarif --maxWorkers=2`.

**Sonuç:** 18 test dosyası, 387 test, hepsi geçiyor. Bunların 15'i bilinen hata (`test.failing`, kimlikleri aşağıda):
hata düzeltilince o test "Failing test passed" diye düşer, o zaman `.failing` kaldırılmalı. `npm run typecheck` temiz,
eslint bu dosyalarda temiz.

Uygulama kodu değiştirilmedi.

---

## Hatalar (önem sırasıyla)

### S2-01 · yüksek · Sağlık sekmesi kalıcı olarak "Okunuyor…"da kalıyor, klasörü değiştirme düğmesi de kayboluyor
- **Dosya:** `src/ui/health/loadHealth.ts:43-47` (iki kaynak tek `Promise.all`'da), `src/ui/health/useHealth.ts:34-38`
  (hata yalnız `reportError`; `snapshot` null kalır), `src/ui/health/HealthView.tsx:22, 35` (kurulum bölümü yalnız
  `snapshot` varken çizilir; yoksa "Okunuyor…"), `src/integrations/healthConnect/healthConnect.ts:104` (on tür tek
  `Promise.all`'da).
- **Girdi:** Gadgetbridge DB tarafında herhangi bir hata. En olası olanı rapordaki tuzak: klasör "İndirilenler"
  kısayolundan seçilmiş (`content://com.android.providers.downloads.documents/...`). `expo-file-system` legacy
  `isSAFUri` yalnız `com.android.externalstorage` sağlayıcısını kabul ediyor (`node_modules/expo-file-system/android/
  .../FileSystemLegacyModule.kt:1094-1095`), `readSAFDirectoryAsync` "The URI ... is not a Storage Access Framework
  URI" fırlatıyor (aynı dosya :433), çağrı `exportFile.ts:38`. Aynısı: klasör izni geri alınmış/klasör silinmiş,
  kopya bozuk ya da yarım ("file is not a database"). Health Connect tarafında da tek bir türün okuma hatası
  (ör. istek kotası, okuma sırasında geri alınan izin) bütün okumayı düşürür.
- **Beklenen:** iki kaynak bağımsız: dosya hatası yalnız "Veri tabanı dosyası" durumunu hata yapar; Health Connect
  kartları ve "Klasörü değiştir" düğmesi görünür. (Rapor: "eksikse o metrik 'yok' sayılsın, uygulama çökmesin";
  CLAUDE.md: kaynaklar küçük arayüzlerin arkasında.)
- **Gerçekleşen:** `loadHealth` reddediliyor; ekran "Okunuyor…" yazıyor, her odak / ön plana gelişte "Hata"
  uyarısı çıkıyor, aşağı çekmek aynı hatayı veriyor. Kurulum bölümü çizilmediği için kullanıcı yanlış klasörü
  değiştiremiyor: tek çıkış uygulama verisini silmek (bu da günlüğü siler).
- **Kanıt:** `__tests__/saglik/loadHealth.test.ts` → üç `test.failing` (`[S2-01]`): dosya kopyalanamazsa, kopya
  sqlite olarak açılamazsa, Health Connect okuması hata verirse. Ekranın kilitlenmesi kod okumasıyla
  (useHealth/HealthView), yerel modül hata metni `node_modules` kaynağıyla doğrulandı; cihazda denenmedi.

### S2-02 · yüksek önem, düşük olasılık · Sürüm metnindeki İLK sayı alınıyor: 6.0.0.328 saate "çalışması beklenir" denebiliyor
- **Dosya:** `src/domain/watchFirmware.ts:32` (`/\d+(?:\.\d+)*/.exec(text)`), `:20-28`.
- **Girdi:** `"HarmonyOS 5.1 · 6.0.0.328"`, `"HarmonyOS 5.1 (6.0.0.328)"`, `"Saat 1: 6.1.0.117"`.
- **Beklenen:** "çalışması beklenir" DEĞİL (çalışmaz ya da en azından bilinmiyor).
- **Gerçekleşen:** ilk sayı (5.1 / 1) alınıyor → `expected_to_work` ("Çalışması beklenir · Saati güncelleme",
  yeşil rozet). Görev tanımına göre kullanıcıyı yanlış güvenceye sokan sonuç yüksek önemli. Gerçekte kullanıcının
  iki sayı birden yazması pek olası değil; zararı da sınırlı (kadran görünmez, kullanıcı "Hayır" işaretler).
- **Kanıt:** `__tests__/kadran/watchFirmware.test.ts` → `test.failing.each` (`[S2-02]`, 3 girdi).
- **İlgili not (hata değil, karar bekliyor):** tek başına `"5.1"`, `"5.0.0.100"`, `"HarmonyOS 5.1"` da "çalışması
  beklenir" alıyor. Bu, verilen gereksinimin ("6.0.0.188 ve öncesi") sözüne uygun; test de öyle yazıldı. Ancak
  raporda GT 6 yazılımlarının hepsi 6.x; GT 6'da 5.x diye bir yazılım sürümü yok. Kullanıcı 5.x yazdıysa büyük
  olasılıkla HarmonyOS etiketini ya da başka bir sayıyı yazmıştır ve HarmonyOS etiketiyle yazılım sürümünün eşleşmesi
  raporda yok. Kanıtsız güvence vermemek için öneri: ana sürüm 6'dan küçükse "bilinmiyor". Geliştiricinin
  "HarmonyOS sürümü girilirse yanlış yorumlanabilir" notu kullanıcı açısından doğru: alan etiketi "Saatin yazılım
  sürümü (saatte: Ayarlar → Hakkında)" diyor ama HarmonyOS sürümünü yazmayı engelleyen ya da uyaran bir şey yok.
  Kontrol ettiklerim ve doğru çıkanlar: `"6"`, `"6.0"`, `"6.0.0"`, `"HarmonyOS 6.0"` → bilinmiyor; `"7"`,
  `"10.0.0.1"`, `"6.0.0.1880"`, `"6.1"`, `"HarmonyOS 6.1"`, `"v6.0.0.328"` → çalışmaz;
  `"6.0.0.188(C00E…)"`, baştaki/sondaki boşluk → çalışması beklenir.

### S2-03 · orta · Geçersiz UTF-8 baytı olan zip kadran denetimini çökertiyor (RangeError)
- **Dosya:** `src/domain/zipArchive.ts:81` (0xF0-0xF7 hepsi 4 baytlık başlangıç sayılıyor), `:71`
  (`String.fromCodePoint` U+10FFFF üstünde `RangeError: Invalid code point` fırlatır; üst sınır denetimi yok).
- **Girdi:** zip girdi adında ya da sıkıştırmasız `description.xml` içinde `F5-F7 80-BF 80-BF 80-BF` dizisi
  (ör. `F7 BF BF BF`).
- **Beklenen:** bozuk girdide çökme yok; geçersiz dizi U+FFFD olur (diğer bozuk diziler zaten böyle işleniyor).
- **Gerçekleşen:** `inspectWatchface` hata fırlatıyor. `watchfaceActions.ts:31` → kullanıcı "Hata: Invalid code
  point 2097151" görüyor ve dosyayı "Yine de ekle" ile bile ekleyemiyor.
- **Kanıt:** `__tests__/kadran/zipArchive.test.ts` (`decodeUtf8`), `__tests__/kadran/watchfaceArchive.test.ts`
  (iki test), `__tests__/kadran/fuzz.test.ts` "rastgele baytlı girdi adlarıyla 2000 zip": hepsi `[S2-03]`.
  Not: genel bulanık test (1000 rastgele/bozulmuş girdi, tohum 20261128) bu hatayı tutturmuyor ve geçiyor;
  takılma/sonsuz döngü görülmedi (en kötü girdi < 2 sn sınırının çok altında).

### S2-04 · orta · Health Connect uykusunda iç içe / üst üste binen oturumlar iki kez sayılıyor
- **Dosya:** `src/domain/health.ts:106-125` (`summarizeSleep` süreleri doğrudan topluyor),
  `src/integrations/healthConnect/healthConnect.ts:177-181` (`readSleep` iç içe kayıtları ayıklamıyor; DB yolunda
  `dropNestedSleeps` var).
- **Girdi:** aynı gün 23:00–07:00 ve içinde 01:00–03:00; ya da 23:00–07:00 ve 05:00–08:00.
- **Beklenen:** 8 sa / 9 sa (aynı dakika bir kez). Rapor: "İç içe kısmi kayıtlar olabiliyor; Gadgetbridge en
  uzununu alıp içtekileri atıyor"; geliştiricinin kendi notu: "Bir gece birden çok kısa oturum gelebilir" (#7311).
- **Gerçekleşen:** 10 sa / 11 sa (uyku kartı fazla gösterir, yüzde çubukları da buna göre).
- **Kanıt:** `__tests__/saglik/health.test.ts` → iki `test.failing` (`[S2-04]`). Health Connect'te gerçekten iç içe oturum gelip gelmediği
  cihazda doğrulanmadı (Gadgetbridge yazarken ayıklıyor olabilir).

### S2-05 · düşük · Uyku evresi 7 (STAGE_TYPE_AWAKE_IN_BED, "yatakta uyanık") "bilinmiyor" sayılıyor
- **Dosya:** `src/integrations/healthConnect/mappers.ts:22-30`.
- **Beklenen:** androidx `SleepSessionRecord` sabitlerine göre 7 = yatakta uyanık → "uyanık".
- **Gerçekleşen:** "bilinmiyor". Kütüphanenin tip tanımında (`react-native-health-connect` 4.1.3
  `constants.d.ts`) 7 yok; 0-6 kodları bizim eşlemeyle birebir aynı (test bunu tip tanımı dosyasından okuyup
  denetliyor). Gadgetbridge 7 yazmıyor (rapor: DEEP/LIGHT/REM/AWAKE/SLEEPING), bu yüzden etkisi düşük.
  7'nin androidx'teki varlığı bilgime dayanıyor, bu oturumda androidx kaynağı okunmadı.
- **Kanıt:** `__tests__/saglik/healthConnectMappers.test.ts` → `test.failing` (`[S2-05]`).

### S2-06 · düşük · Tarif düzenleme ekranı kullanıcının iki ondalıklı değerini yuvarlıyor
- **Dosya:** `src/ui/recipe/recipeForm.ts:73, 75, 77` (`toInputText` bir ondalığa yuvarlar).
- **Girdi:** "2,25" porsiyon ya da "12,34" g malzemeyle kaydedilmiş tarif; düzenle → hiçbir şeye dokunmadan Kaydet.
- **Beklenen:** tarif değişmez. **Gerçekleşen:** 2,3 porsiyon / 12,3 g olarak yeniden kaydedilir (100 g değerleri ve
  porsiyon gramı sessizce değişir). Form zaten "2,25"i kabul ettiği için tutarsız.
- **Kanıt:** `__tests__/tarif/recipeForm.test.ts` → `test.failing` (`[S2-06]`).

### S2-07 · düşük · description.xml başlığındaki XML varlıkları çözülmüyor
- **Dosya:** `src/domain/watchfaceArchive.ts:100-104`.
- **Girdi:** `<title>Yıldız &amp; Ay</title>`. **Beklenen:** "Yıldız & Ay" (Gadgetbridge DOM `getTextContent()`
  ile okur). **Gerçekleşen:** kartta "Yıldız &amp; Ay".
- **Kanıt:** `__tests__/kadran/watchfaceArchive.test.ts` → `test.failing` (`[S2-07]`).

---

## Kod denetimi bulguları (test yazılamayan yerler)

Denetlenen: `src/integrations/**`, `src/ui/health/**`, `src/ui/watchface/**`, `app/(tabs)/health.tsx`,
`app/(tabs)/watchface.tsx`, `app.json`. Raporlarla karşılaştırıldı.

**Doğru bulunanlar** (kısaca): Gadgetbridge paket adları (3 sürüm), `FileInstallerActivity` tam sınıf adı,
`ACTION_VIEW` + `application/octet-stream` + `flags: 1` (NEW_TASK yok), `content://` (`File.contentUri`) kullanımı;
Health Connect izinleri okunan 10 türle birebir + `READ_HEALTH_DATA_HISTORY` (yazma/arka plan izni yok; test:
`manifestConfig.test.ts`), `react-native-health-connect` config plugin'i, `expo-health-connect` yok, `minSdkVersion
26`, `<queries>`'de üç Gadgetbridge paketi + `com.google.android.apps.healthdata`; `dataOriginFilter` her okumada var;
`SdkAvailabilityStatus` sabitleri tip tanımıyla aynı; DB kopyası `query_only` ile açılıyor, orijinal açılmıyor;
`any` yok; koda gömülü anahtar/secret yok; `console.log` yok. Veri yokken kartlar "veri yok" diyor, değer uydurulmuyor
(VO2 max eski ölçümü tarihiyle gösteriliyor, uygun).

| Kimlik | Önem | Bulgu |
|---|---|---|
| S2-K1 | yüksek | S2-01'in kod tarafı: `useHealth`'te `.catch(reportError)` hatayı gösteriyor ama ekran durumunu (`snapshot`) hiç kurmuyor; `HealthView` kurulum bölümünü yalnız `snapshot` varken çiziyor. Reddedilen her `loadHealth` ekranı kalıcı kilitler. |
| S2-K2 | düşük | `useActiveKcal.ts:25`: Bugün ekranında Health Connect okuma hatası (ör. `initialize` false → "Health Connect başlatılamadı.", kota) her odakta "Hata" uyarısı açar. Bu satır isteğe bağlı bir bilgi; hata sessizce "yok" sayılmalı ya da bir kez gösterilmeli. Cihazda doğrulanmadı. |
| S2-K3 | düşük | Kadran gönderimi Sağlık → Kurulum'daki Gadgetbridge sürümü seçimini kullanmıyor (`gadgetbridgeInstaller.ts:26`, `watchfaceActions.ts:71`): kurulu ilk paketi (kararlı → nightly) alıyor. İki sürüm kuruluysa ve saat nightly'ye eşliyse dosya kararlıya gider, Gadgetbridge "No compatible device found" der. |
| S2-K4 | düşük | Ölü kod (CLAUDE.md "ölü kod yok"): `src/ui/ComingSoon.tsx` hiçbir yerden içe aktarılmıyor (doğrulandı, `grep`); `GT6_SCREEN_LABEL` (`watchfaceArchive.ts:17`) kullanılmıyor. |
| S2-K5 | düşük | Tekrar: Gadgetbridge paket listesi iki yerde (`domain/gadgetbridge.ts` `GADGETBRIDGE_PACKAGES` kaydı ve `integrations/watchface/gadgetbridgeInstaller.ts` dizisi), "kurulu mu" iki kez yazılmış (`installedApps.ts` `isAppInstalled` ve `gadgetbridgeInstaller.ts` `isInstalled`). Şu an içerikleri aynı (test: `manifestConfig.test.ts`), ama ayrı ayrı değişebilirler. |
| S2-K6 | düşük | `watchfaceFiles.ts:28`: seçilen dosya boyut sınırı olmadan tümüyle belleğe okunuyor (`file.bytes()`); seçici `*/*` olduğundan yanlışlıkla seçilen büyük bir video uygulamayı bellek yetersizliğinden kapatabilir. Kadranlar birkaç MB; seçici sonucundaki `size` ile önceden reddetmek yeter. |
| S2-K7 | düşük | `WatchfaceCard` "Denetimden geçti: description.xml, com.huawei.watchface, 466 × 466" metni Honor kadranında da `com.huawei.watchface` yazıyor (yük `com.honor.watchface`). Yalnız metin. |
| S2-K8 | bilgi | `exportFile.ts` kopyalama: legacy `copyAsync` SAF dalı hedef klasörü kendisi oluşturuyor ve dosyanın üstüne yazıyor (`FileSystemLegacyModule.kt` `transformFilesFromSAF`), yani ilk kopyada `cache/gadgetbridge/` eksikliği sorun değil. |

---

## Test edilemeyenler (cihaz gerektirir)

Hepsi `docs/sqa/elle-test-saat.md`'de adım adım senaryo olarak var: Gadgetbridge kurulumu ve eşleştirme, Health
Connect izin ekranı ve "geçmiş veri" izni, `dataOriginFilter` ile telefonun kendi adımlarının ayrılması, toplama
sonucunda `dataOrigins`'in dolu dönüp dönmediği ("veri yok" ile 0 ayrımı bunun üstüne kurulu), aktif kalori birimi,
cilt sıcaklığı baseline'ı, adım sayısının saatle karşılaştırılması (#7311 yarı sayım), uyku günü ve evreler, stres,
dinlenme nabzı, uyku skoru, klasör seçimi (İndirilenler tuzağı = S2-01), kopya sıklığı, kadran yükleme intent'i,
content URI izninin onay ekranına taşınması, "saatte göründü mü" akışı, yazılım sürümü uyarısı.

## Belirsiz gereksinimler

1. **Yazılım sürümü 5.x** (bkz. S2-02 notu): gereksinimin sözü "çalışması beklenir", GT 6 için kanıt yok. Karar:
   "bilinmiyor" mu olmalı?
2. **`screen` öğesi yok:** test "uymuyor" bekliyor (Gadgetbridge boş kodu tabloda bulamaz). "Doğrulanamadı" da
   savunulabilir; ikisi de "geçti" demediği için kullanıcıyı yanıltmaz.
3. **Kök öğe `HwTheme`/`HnTheme` değilse** rapor kökün bunlardan biri olduğunu söylüyor ama Gadgetbridge'in başka
   kökü reddedip reddetmediğini söylemiyor; kod uyarı vermiyor. Test yazılmadı.
4. **Uyku evresi 0 (bilinmiyor)** uyku süresine katılmıyor. Health Connect bir oturumu baştan sona 0 evresiyle
   yazarsa kart "Uyku 0 dk" gösterir. Gadgetbridge'in 0 yazıp yazmadığı belli değil.
5. **Pişmiş ağırlıkta binlik ayracı:** `parseDecimal("1.200")` = 1,2 (1. turun ortak ayrıştırıcısı). Tarif formunda
   "1.200 g" yazan kullanıcı 1,2 g pişmiş ağırlık girmiş olur; 100 g değerleri 1000 kat çıkar. Önizleme kartı bunu
   gösterdiği için fark edilebilir, ama akıl dışı oran (pişmiş ağırlık < malzemelerin %10'u) için uyarı yok.
   Gereksinim bu durumu tanımlamıyor.
6. **ZIP64 kadran** "zip değil ya da okunamadı" uyarısı alıyor. Etiketteki "ya da okunamadı" doğru; Gadgetbridge
   (Java) ZIP64'ü açabilir. Kadranlar küçük olduğundan pratikte önemsiz.
