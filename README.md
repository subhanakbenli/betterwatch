# Kalori Takip (çalışma adı)

Tek kullanıcılı, kişisel Android uygulaması: öğün bazlı yemek günlüğü + kalori hedefi. Sağlık sekmesi
Huawei Watch GT 6 verisini (Gadgetbridge üzerinden) gösterir. Kadran sekmesi `.hwt` dosyasını Gadgetbridge'e devreder. Kurallar ve mimari: `CLAUDE.md`.

## Sürümler
Expo SDK 54 (`expo ~54.0.38`), React Native 0.81.5, React 19.1.0, TypeScript ~5.9 (strict),
expo-router ~6.0.24, expo-sqlite ~16.0.10. Uyum `npx expo install --check` ve `npx expo-doctor` ile denetlenir.

## Kurulum ve komutlar
```
nice -n 15 npm install
npm start                          # expo start (cihazda geliştirme derlemesiyle)
nice -n 15 npm run typecheck       # tsc --noEmit
nice -n 15 npm run lint            # eslint (eslint-config-expo)
nice -n 15 npm test                # jest, Node ortamı, --maxWorkers=2
```
APK build bu sunucuda alınmaz; `expo prebuild` çalıştırılmaz. JS paketinin derlendiğini görmek için
`nice -n 15 npx expo export --platform android --output-dir /tmp/kalori-export --max-workers 2`
(çıktıyı sonra sil).

## Klasör düzeni
```
app/                     expo-router ekranları
  _layout.tsx            sqlite (SQLiteProvider + migration) ve yığın gezinme
  (tabs)/                Bugün, Geçmiş, Sağlık, Kadran, Ayarlar
  add.tsx                yemek ekle: serbest metin ya da arama
  edit-entry.tsx         kalem gramı düzenle / sil
  custom-food.tsx        kendi yemeğini ekle / düzenle / sil (100 g değerleri)
  recipe.tsx             kendi tarifin: malzemelerden yemek (ekle / düzenle / sil)
  my-foods.tsx           kendi yemeklerin ve tariflerin listesi
  day/[day].tsx          geçmişten bir günü aç
src/domain/              saf TypeScript (RN/Expo import'u yok)
  nutrition.ts           besin değeri, gram ölçekleme, toplam
  food.ts, meal.ts       yemek ve öğün türleri
  logEntry.ts            günlük kalemi, öğün/gün toplamı, kalan
  goals.ts               Mifflin-St Jeor, aktivite çarpanı, hedef, güvenli alt sınır
  dates.ts               yerel gün ("YYYY-MM-DD") yardımcıları
  numberFormat.ts        gösterim yuvarlaması ve ondalık ayrıştırma (tek yer)
  text.ts                Türkçe küçük harf + arama anahtarı ("Çorba" → "corba")
  quantity.ts            miktar okuma ("1,5", "yarım", "bir buçuk", "1/2")
  units.ts               birimler, birim → gram (porsiyon listesi ya da varsayılan tablo)
  mealText.ts            serbest metni kalemlere bölen kural tabanlı ayrıştırıcı
  foodSearch.ts          yemek arama ve sıralama
  mealTextParser.ts      MealTextParser arayüzü + kural tabanlı uygulaması
  recipe.ts              tarif hesabı (toplam / pişmiş ağırlık × 100, porsiyon, tahmini işareti)
  zipArchive.ts          zip merkezi dizinini okuyan küçük okuyucu (girdi adları, sıkıştırmasız girdi)
  watchfaceArchive.ts    kadran dosyası ön denetimi (Gadgetbridge'in baktığı yapı, HWHD09)
  watchFirmware.ts       saat yazılım sürümü → "çalışması beklenir / çalışmaz / bilinmiyor"
  watchface.ts           kadran kitaplığı kaydı, "saatte göründü mü?" sorusu bekliyor mu
  health.ts              günlük sağlık tipleri, ölçüm özeti, uyku (uyanılan gün kuralı), stres, antrenman
  gadgetbridge.ts        Gadgetbridge DB satırı → domain (saniye/ms, -1, işaretli bayt, satır çifti), paket adları
src/data/
  sqlDatabase.ts         dar sqlite arayüzü (exec/run/getAll/getFirst)
  expoSqlDatabase.ts     expo-sqlite uyarlaması
  migrations.ts          sürümlü şema (PRAGMA user_version)
  *Repository.ts         günlük, kilo, ayarlar/profil, kendi yemekleri + tarifler, kadran kitaplığı
  catalog.ts             gömülü katalog (veri/islenmis/foods.json) yükleyici/dönüştürücü
src/integrations/watchface/  dosya seçme + kitaplık klasörü (expo-file-system), Gadgetbridge intent'i
src/integrations/healthConnect/  Health Connect okuma (react-native-health-connect) + saf kayıt dönüştürücüler
src/integrations/gadgetbridge/   Gadgetbridge.db: SAF klasör + cache kopyası (exportFile), SqlDatabase sorguları (queries)
src/ui/                  ekran parçaları, bileşenler, tema (açık/koyu), hook'lar
veri/                    kalori verisi ve üretim betikleri (araştırmacının alanı)
docs/arastirma/          araştırma raporları
```

## Kadran
GT 6'ya kadran yüklemeyi Gadgetbridge yapar; biz dosyayı onun `FileInstallerActivity`'sine explicit intent ile
veririz (araştırma: `docs/arastirma/kadran.md`).
- **Kadran ekle:** `expo-document-picker` → içerik denetimi (`inspectWatchface`: zip, `description.xml`,
  `com.huawei.watchface`, `screen` = `HWHD09`) → `Paths.document/kadranlar/<zaman>.hwt` kopyası + `watchfaces` kaydı.
  Denetim başarısızsa uyarı gösterilir, kullanıcı yine de ekleyebilir. `description.xml` sıkıştırılmışsa (deflate)
  çözünürlük okunamaz: "doğrulanamadı" yazar (zip kütüphanesi eklenmedi).
- **Saate yükle:** kurulu Gadgetbridge paketi (kararlı → nightly → nightly_nopebble) bulunur, `File.contentUri` +
  `ACTION_VIEW` + `application/octet-stream` + `FLAG_GRANT_READ_URI_PERMISSION` ile gönderilir. Sonuç bize dönmez:
  kartta "saatte göründü mü?" sorusu çıkar, yanıt kayda yazılır.
- Üstteki kalıcı uyarı: 6.0.0.328 / HarmonyOS 6.1 ve sonrasında imzasız kadran görünmez; saat sürümü ayara yazılır
  ve yorumlanır (`firmwareVerdict`). Saatteki kadranları yönetmek için yalnız "Gadgetbridge'i aç" düğmesi var.
- `app.json`: `expo-build-properties` → `android.manifestQueries.package` (Gadgetbridge paketleri). FileProvider
  `expo-file-system`'in kendi provider'ı. Uçtan uca cihazda denenmedi.

## Kendi tarifin
Arama ekranında ya da Ayarlar → "Kendi yemeklerim" altında. Malzemeler katalogdan (ya da kendi yemeklerinden)
aranıp gramla eklenir; su katalogda "Su" (0 kcal). 100 g değerleri = malzemelerin toplam besin değeri / pişmiş
ağırlık × 100 (pişmiş ağırlık boşsa malzeme toplamı). Porsiyon "tarif kaç porsiyon" ya da "1 porsiyon kaç g".
Sonuç `custom_foods`'a kendi yemeği olarak (`kind = 'recipe'`), malzemeler 100 g değerleriyle
`recipe_ingredients`'a yazılır; düzenleme bu kopyadan yapılır. Tarif tahmini işaretlenmez, ancak tahmini bir
malzeme içeriyorsa işaretlenir. Lif yalnız bütün malzemelerde biliniyorsa hesaplanır. Kendi yemeği/tarifi
düzenlenir ya da silinirse geçmiş günlük kalemleri değişmez (kalem değerleri kalemde saklı).

## Sağlık
Saatle Gadgetbridge konuşur; biz iki yoldan okuruz (araştırma: `docs/arastirma/saat-verisi.md`):
- **Health Connect** (yalnız Gadgetbridge kaynağı, `dataOriginFilter`): adım, mesafe, aktif kalori, nabız, uyku
  ve evreleri, SpO2, HRV, cilt sıcaklığı, VO2 max, antrenmanlar. Gadgetbridge sürümü (kararlı / nightly /
  nightly_nopebble) Sağlık → Kurulum'dan seçilir; kaynak paket adı buna göre.
- **Gadgetbridge.db** (Health Connect'te olmayanlar: stres, dinlenme nabzı, uyku skoru): kullanıcı Gadgetbridge'in
  "Auto export database" dosyasının klasörünü bir kez SAF ile seçer. Dosyanın kopyası cache'e alınır
  (legacy `copyAsync`, 15 dakikadan sık değil; aşağı çekince zorla), `expo-sqlite` ile `query_only` açılır.
  Tablo/sütun yoksa o metrik "veri yok".
- Okuma: sekme açılınca, uygulama ön plana gelince, aşağı çekince. Arka plan görevi, intent API'si, GPX yok.
- Uyku, bittiği (uyanılan) güne yazılır. Verisi olmayan kart "veri yok" der; değer uydurulmaz ya da düzeltilmez
  (bilinen hata: GT 6'da günlük adım yarı çıkabiliyor, #7311).
- Bugün ekranında yalnız "saatle yakılan aktif kalori" satırı var; hedef hesabı değişmedi.
- `app.json`: `android.permissions` (10 `READ_*` + `READ_HEALTH_DATA_HISTORY`), `react-native-health-connect`
  config plugin'i (izin gerekçesi intent-filter'ı + Android 14 activity-alias), `expo-build-properties`
  (`minSdkVersion` 26, `compileSdkVersion`/`targetSdkVersion` 36, `manifestQueries`'e Health Connect paketi).
- Kullanıcı kurulum rehberi ekranın içinde (Sağlık → Kurulum ve durum). Cihazda sınanacaklar:
  `docs/saglik-cihaz-testi.md`. Uçtan uca cihazda denenmedi.

## Bilinen sınırlar (v1'de bilerek böyle)
- **Lif toplamı:** yalnız lifi bilinen kalemlerin toplamıdır; lifi bilinmeyen kalem (katalogda yüzlerce kayıt)
  toplama girmez, toplam o kadar eksik görünür.
- **Geçmiş günlerde hedef:** geçmiş bir gün açılınca "kalan" o günün değil, bugünkü hedefle hesaplanır (hedef
  geçmişi saklanmaz).
- **Gece yarısı açık ekran:** Bugün ekranı açık kalırken gece yarısı geçerse yeni güne kendiliğinden geçmez;
  ekrana yeniden gelince (sekme değişimi, geri dönüş) güncellenir.
- **ml yoğunluğu:** ml ve litre 1 ml ≈ 1 g sayılır (yemeğin yoğunluğu bilinmiyor); bu kalemler "tahmini"
  işaretlenir.
- **Birimsiz büyük sayı gramdır:** birimsiz miktar 20'den büyükse gram okunur: "21 zeytin" 21 g (tahmini; gerçekte
  ~90 g), "20 zeytin" 20 adet. Gram kutusundan düzeltilir.
- **Birimsiz "1 X":** yemeğin adet/tane/porsiyon/servis ölçüsü yoksa su bardağı, o da yoksa ilk porsiyonu alınır ve
  kalem "tahmini" işaretlenir ("1 kaju" = 1 su bardağı, "1 hindi" = 1 göğüs; "1 süt" de tahmini). Hiç porsiyonu
  olmayan kayıtta 1 = 200 g (tahmini): "1 lokum" 200 g, "1 rakı" 200 mL. Gram düzeltilmeli.
- **Gram kutuları:** bütün gram kutularında (metinden ekle, arayarak ekle, kalem düzenle, kendi yemeğin, tarif)
  "1.200" = 1200 g; "1,5" ve "1.5" = 1,5 g. "1.200,5" gibi tam yazım gram kutusunda geçersiz sayılır (metin
  ayrıştırıcısında "1.000,5 g" = 1000,5 g). Besin değeri kutularında (100 g başına) nokta ondalıktır.
- **Bozuk sayı yazımı:** metinde "1.2.3" gibi biçimsiz bir sayı ayırıcıları atılarak okunur (123); büyük sonuçta
  şüpheli miktar uyarısı çıkar.
- **Kadran sürümü:** dörtten çok parçalı ya da ana sürümü akıl dışı (6'dan küçük, 20'den büyük) sürüm metni
  "bilinmiyor" sayılır.

## Testlerde sqlite
Veri katmanı yalnız `SqlDatabase` arayüzünü kullanır. Testte Node 24'ün yerleşik `node:sqlite`'ı
(`DatabaseSync`) bu arayüze birkaç satırla uyarlanır (`prepare(sql).run/all/get`, `exec`;
`lastInsertRowid` `Number`'a çevrilir, `get` boşsa `null` döndürülür) ve `migrate()` ile aynı şema kurulur.
