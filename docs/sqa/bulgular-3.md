# SQA 3. tur: düzeltmelerin doğrulanması ve yeni bulgular

Tarih: 2026-11-28 · Yazan: `sqa` (3. tur, doğrulama) · Dayanak: `bulgular.md` (1. tur), `bulgular-2.md` (2. tur), görev
metnindeki ürün kararları, `docs/arastirma/kalori-verisi.md` §10. Uygulama kodu ve `veri/` değiştirilmedi; yalnız
`__tests__/` ve `docs/sqa/`.

## Durum (kapanış turu, 2026-11-28)

Koşu: `nice -n 15 npm test` çıkış kodu **0**; 47 test dosyası, 1.412 test, hepsi geçti; **1 `test.failing`** (S3-07).
typecheck ve lint temiz. 3. turun 9 `test.failing`'i kaldırıldı; her düzeltme kodda okundu (genel çözüm, teste özel durum
yok). Yeni test dosyaları: `__tests__/arayuz/gramsInput.test.ts`, `draftRows.test.ts`, `customFoodForm.test.ts`.

| Bulgu | Durum | Nasıl düzeldi / doğrulayan |
|---|---|---|
| S3-01 "1.000,5 g" → 10005, ".5 kg" → 5 kg | düzeldi | `cleanToken`: baştaki ayırıcı "0." olur, "1.000,5" biçiminde noktalar binlik; baştaki ",5" yalnız satır başında ondalık, satır içinde liste ayırıcısı (karar). `mealText.test.ts` (5 test) |
| S3-02 birimsiz fallback tahmini değil | düzeldi | `units.ts`: `UNITLESS_KEYWORDS` porsiyon/adet/tane/servis; su bardağı ve ilk porsiyon ayrı `UNITLESS_FALLBACK_KEYWORDS` dalında, `estimated: true`. `units.test.ts` (S3-02 bloğu; "1 avuç" testinin beklentisi `estimated: true` yapıldı), `varsayilanKelimeler.test.ts` (kaju, ceviz, ay çekirdeği, hindi, somon) |
| S3-03 beş parçalı sürüm / "188" | düzeldi | `watchFirmware.ts` `isPlausibleGt6Version`: en çok 4 parça, ana sürüm 6-20 (`MAX_PLAUSIBLE_MAJOR_VERSION`). "2026.11.01" tek başına artık bilinmiyor (bunu "çalışmaz" bekleyen test yoktu); "2026.11.01 6.1.0.50" hâlâ çalışmaz. `watchFirmware.test.ts` |
| S3-04 gram kutularında "1.200" = 1,2 g | düzeldi | Ortak `src/ui/gramsInput.ts` `parsePositiveGrams` (= `parseGrams`); TextEntry, SearchEntry, edit-entry, custom-food porsiyon gramı bunu kullanıyor (grep). `gramsInput.test.ts`, `draftRows.test.ts`, `customFoodForm.test.ts` |
| S3-05 installer'da ölü dışa aktarım | düzeldi | `gadgetbridgeInstaller.ts`'te `GADGETBRIDGE_PACKAGES` yok (grep) |
| S3-06 Health Connect hata nedeni / "yok" | düzeldi | `loadHealth.ts`: `healthConnectError: { message, detail }`, durum sorulamazsa `availability: 'unknown'` ("Durum okunamadı"). `loadHealth.test.ts` (S3-06 bloğu, 5 test) |
| **S3-07** (yeni) kendi yemeğini düzenle iki ondalığı yuvarlıyor | **açık** · düşük | aşağıda |

**Gerileme kontrolü:**
- **Gramlar:** 172 varsayılan kelimede birimsiz "1 X" gramları değişmedi. Aşırı kalem listesi yine yalnız "hindi"; "yarım X" her kelimede tam yarısı.
- **"Tahmini" işareti:** 65 kelimeden 115 kelimeye çıktı (testte sabit). Eklenen 50 kelimenin hepsi su bardağına ya da ilk porsiyona düşenler. Akla yatkın olanlar da var (süt, su, kahve, meyve suyu): S3-02 kararının beklenen yan etkisi.
- **Hindi/somon:** "1 hindi" 1.413 g ve "1 somon" 356 g, ikisi de artık "tahmini".
- **Nokta/virgül:** 22 yazımlık tablo aynen geçiyor.
- **Uçtan uca örnek:** "1 tabak kuru fasulye, yarım porsiyon pilav, 1 ayran, 2 dilim ekmek, 200 g yoğurt" gramları, rozetleri ve toplamı (755,5 kcal) değişmedi.

**Kapanış turu notları:**
- **"1.200,5" gram kutusunda geçersiz (geliştirici kararı):** kutu "Geçerli bir gram gir" der; sessiz yanlış değer yok. Metin ayrıştırıcısı aynı yazımı 1200,5 okuduğu için tutarsız, ama 1.000 g üstünde ondalıklı gram nadir. Kullanıcı açısından kabul edilebilir; bulgu yazılmadı. Test: `gramsInput.test.ts`.
- **Besin değerinde "1.200" = 1,2 (karar):** kendi yemeğinde 100 g başına değer. 900 kcal'yi aşamayacağı için binlik okumanın anlamı yok; doğru.

### S3-07 · düşük · Kendi yemeğini düzenle → dokunmadan kaydet iki ondalıklı değerleri yuvarlıyor
- **Dosya:** `src/ui/customFoodForm.ts:30-41` (`toCustomFoodForm` her alanı `toInputText` ile bir ondalığa yuvarlar;
  kayıtlı değer saklanmaz), `:48-60`.
- **Girdi:** protein 12,34 / karbonhidrat 60,25 / porsiyon 45,5 g kayıtlı kendi yemeği; düzenle → hiçbir şeye dokunmadan Kaydet.
- **Beklenen:** değerler değişmez (tarif formunda S2-06, kalem düzenlemede U-02 ile aynı ilke; form "12,34"ü kabul ediyor).
- **Gerçekleşen:** 12,3 / 60,3 olarak yeniden kaydedilir. Fark küçük (kalori 100 g başına < 1 kcal), bu yüzden düşük.
- **Kanıt:** `__tests__/arayuz/customFoodForm.test.ts` → `test.failing` `[S3-07]`.

---

## Sonuç (3. tur, kapanıştan önce)

| | |
|---|---|
| Koşu | `nice -n 15 npm test` (= `jest --maxWorkers=2`), çıkış kodu **0** |
| Test dosyası | 44 (yeni: `veri/varsayilanKelimeler`, `saglik/healthConnectRead`, `saglik/installedApps`, `kadran/watchfaceFiles`) |
| Test | 1.322, hepsi geçti; bunların **9'u `test.failing`** (aşağıdaki açık bulgular: S3-01 ×2, S3-02 ×4, S3-03 ×3) |
| `npm run typecheck` | temiz |
| `npm run lint` | temiz (görevdeki `watchfaceArchive.test.ts:10` `RESOLUTION_WARNINGS` uyarısı bu turun başında zaten yoktu) |

Önceki iki turun 15 `test.failing`'i kaldırıldı; her birinin düzeltmesi kodda okundu: genel çözüm, teste özel durum yok
(ayrıntı: `bulgular.md` ve `bulgular-2.md` başındaki Durum tabloları). Ürün kararı yüzünden değişen beklentiler testin
adında "karar 3. tur" / "V-03 kararı" notuyla duruyor:

- `watchFirmware.test.ts`: "5.1", "5.0.0.100", "HarmonyOS 5.1" → **bilinmiyor** (önce "çalışması beklenir").
- `health.test.ts`: oturum içindeki evre 0 (bilinmiyor) uyku süresine **sayılır**, dökümde "Evre bilinmiyor" olarak ayrı.
- `data/catalog.test.ts` (2), `veri/katalogTutarlilik.test.ts` (1): 6.534 kayıt, atlanan 0, dizin 6.534.
- `manifestConfig.test.ts`: paket listesi artık `src/domain/gadgetbridge.ts`'ten okunuyor (installer'dan değil).

Bu turda eklenen testlerin kapsadığı kararlar: birimsiz miktar eşiği 20 (1, 12, 20, 20,5, 21, 200; birimli sayıda eşik
yok), `isSuspiciousItem` sınırları, nokta/virgül kuralı (22 yazım + "3,5", eksi), "yarım bardak yarım yağlı süt", alt
dizge arama düzeyi ve 3 harf sınırı, 172 varsayılan kelime (veri güdümlü), `parseGrams`, `isCookedWeightImplausible`
sınırları (tam 0,3 ve tam 3 uyarı vermez), `mergeRanges`/`unionMinutes` (iç içe, kısmen binen, bitişik, sırasız, sıfır
uzunluk, ters aralık), evre 7 = uyanık, `isSafTreeUri`, iki sağlık kaynağının bağımsızlığı (dosya hatası, Health Connect
hatası, ikisi birden), Health Connect'te tek türün hatası (`readHealthConnectDay`, yerel modül taklitli),
`findInstalledGadgetbridge` (seçili yoksa diğerine düşme, sıra), 50 MB sınırı (taklitli seçici: sınırın 1 bayt üstü
reddedilir ve okunmaz, tam 50 MB kabul), `decodeUtf8` (F0-FF başlangıçlarının hepsi, vekil, U+10FFFF sınırı), XML
varlıkları (adlı, onluk, onaltılık, CDATA, geçersiz varlık), V-03 "TR → 0".

---

## Yeni bulgular (önem sırasıyla)

Önem ölçeği 1. turdakiyle aynı: kritik (veri kaybı/çökme) · yüksek (kaloriyi sessizce kat kat yanlış) · orta (sık
girdide belirgin yanlış ya da yanlış "tahmini" bilgisi) · düşük.

Kritik ya da yüksek bulgu yok.

### S3-02 · orta · Birimsiz miktarda su bardağına ya da ilk porsiyona düşülünce kalem "tahmini" işaretlenmiyor
- **Dosya:** `src/domain/units.ts:99` (`UNITLESS_KEYWORDS` sonunda `'su barda'`), `:134-136` (`unitlessGrams`: bulunamazsa
  `food.portions[0]`; `portionGrams` bayrağı yalnız porsiyonun kendi `estimated` alanından alır).
- **Girdi → gerçekleşen:** `1 kaju` → "1 su bardağı, bütün" **115,8 g, 665 kcal**; `1 ceviz` → "1 su bardağı, öğütülmüş"
  67,6 g, 459 kcal; `1 ay çekirdeği` → 1 su bardağı 107,4 g, 657 kcal; `1 hindi` → "1 göğüs" **1.413 g, 2.077 kcal**.
  Dördünde de "tahmini" rozeti yok. ("1 hindi" şüpheli miktar uyarısının da altında kalıyor: 2.000 g / 3.000 kcal.)
- **Beklenen:** kullanıcının "1 X" ile ne kastettiği bilinmiyor; yemeğin adet/porsiyon/servis ölçüsü yoksa seçilen gram bir
  tahmindir ve "tahmini" işaretlenmeli (CLAUDE.md: "tahmin olan kalem tahmini diye işaretlenir"; karar: "istenen birim
  yemeğin porsiyonlarında yokken başka porsiyona düşülürse tahmini"). Araştırmacı da §10.5'te "birimsiz miktarda su
  bardağına düşmek enerji yoğun gıdalarda yanıltıcı; kod tarafında değerlendirilmeli" demiş.
- **Kanıt:** `__tests__/veri/varsayilanKelimeler.test.ts` → `test.failing.each` `[S3-02]` (4 girdi).
- **Not:** düzeltme "1 süt" (su bardağı) gibi doğal sonuçlara da "tahmini" koyar; bu kabul edilebilir (gram yine tahmin).

### S3-04 · orta · Gram kutularında binlik kuralı tarif formundan farklı: "1.200" = 1,2 g
- **Dosya:** `src/ui/add/TextEntry.tsx:129, 167` (metinden ekle onay listesindeki Gram kutusu), `src/ui/add/SearchEntry.tsx:74`
  (arayarak ekle, porsiyon seçici), `app/edit-entry.tsx:45` (kalem düzenle), `app/custom-food.tsx:134` (kendi yemeğinin
  porsiyon gramı). Hepsi `parseDecimal` kullanıyor; tarif formu ise `parseGrams` (`src/ui/recipe/recipeForm.ts:38, 46, 69`).
- **Girdi:** bu kutulardan birine `1.200` (Türkçe binlik).
- **Beklenen:** tarif formuyla ve metin ayrıştırıcısının g/ml kuralıyla aynı: 1200 g.
- **Gerçekleşen:** 1,2 g. Kaydedilir; kalori 1000 kat az. Şüpheli miktar uyarısı yalnız büyük değeri yakaladığı için
  burada uyarı yok (kcal satırı kutunun yanında görünüyor, dikkatli kullanıcı fark edebilir).
- **Kanıt:** kod okuması (mantık bileşenin içinde, saf fonksiyon olarak dışarıda değil; birim testi yazılamadı).
  `parseDecimal('1.200') = 1,2` ve `parseGrams('1.200') = 1200` testlerle doğrulu (`recipeForm.test.ts`, `numberFormat`).
  Elle test: `elle-test.md` 1.6.4.
- **Not:** Ayarlar'daki hedef kalori kutusunda `2.000` → 2 kcal okunur ama 500-6000 aralık denetimi uyarı verir; sorun değil.

### S3-01 · düşük · Çok ayırıcılı ya da baştaki ayırıcılı sayı başka bir sayıya dönüşüyor ("1.000,5 g" → 10005 g)
- **Dosya:** `src/domain/quantity.ts:54-57` (`cleanToken`: sayı biçimine uymayan parçadaki `.`, `,`, `/` silinir; baştaki
  ayırıcı da kırpılır).
- **Girdi → gerçekleşen (beklenen):** `1.000,5 g su` → **10005 g** (1000,5 g: Türkçe tam yazım, binlik nokta + ondalık
  virgül); `.5 kg et` → **5 kg** (0,5 kg). Benzeri: `1.2.3` → 123, `.5 porsiyon pilav` → 5 porsiyon.
- **Etki:** gram 2000'i aşan durumlarda şüpheli miktar uyarısı çıkıyor (10005 g, 5 kg), kullanıcı fark eder; `.5 porsiyon`
  gibi küçük sonuçta uyarı yok. Yazım nadir; düşük.
- **Kanıt:** `__tests__/domain/mealText.test.ts` → iki `test.failing` `[S3-01]`.
- **Kontrol ettiğim, doğru çalışanlar** (virgül/nokta değişikliğinde gerileme yok): "1,5 kg", "0,5 l", "0.5 kg",
  "2,5 dilim", "1.5 porsiyon", "1.25 kg", "12,5 g", "3,5" tek başına, "12.345 g" → 12345, "1.00 g" → 1, "1.0000 g" → 1,
  "1,000 g" → 1, "1.000 ml" → 1000, "1.000 kg" → 1 kg, "1.500 l" → 1,5 l, "yoğurt 1.250" → 1250 g (tahmini), "-5 g" → 5 g
  (eksi atılıyor; negatif gram oluşmuyor).

### S3-03 · düşük · Sürüm metninde beşinci parça atılıyor; tek parçalı yapı numarası ana sürüm sayılıyor
- **Dosya:** `src/domain/watchFirmware.ts:39-41` (`slice(0, VERSION_PART_COUNT)`), `:25-29`.
- **Girdi → gerçekleşen (beklenen):**
  - `6.0.0.188.330`, `6.0.0.188.5` → **çalışması beklenir** (bilinmiyor). GT 6 sürümleri dört parçalı; beş parçalı metin
    tanınmayan biçimdir. Yanlış güvence türünden, ama gerçek bir yazımla karşılaşma olasılığı çok düşük.
  - `188` → **çalışmaz** (bilinmiyor). Yanlış güvence değil; gönderimde gereksiz "Büyük olasılıkla çalışmaz" onayı çıkar.
- **Kanıt:** `__tests__/kadran/watchFirmware.test.ts` → `test.failing` `[S3-03]` (3 test).
- **Yeni kuralda yanlış güvence aradım, bulmadım:** "6.0.0.188 → 6.0.0.328 güncellendi", "6.0.0.328 → 6.0.0.188 geri döndüm",
  "6.0.0.188 (eski: 6.0.0.120)", "6.0.0.188 (2026.11.01.2)" → bilinmiyor; "2026.11.01 6.1.0.50" → çalışmaz;
  "06.00.00.188", "6.0.0.188 28.11.2026", "HarmonyOS 6.1 · 6.0.0.188" → çalışması beklenir (dört parçalı aday tek ve tutarlı;
  doğru). "6,0,0,328" → bilinmiyor. Yazım hatası (ör. "6.0.0.32" diye eksik yazılmış 328) doğal olarak "çalışması
  beklenir" alır; bunu hiçbir kural ayırt edemez.

### S3-05 · düşük (temizlik) · Kadran yükleyicisinde artık kullanılmayan paket listesi dışa aktarımı
- **Dosya:** `src/integrations/watchface/gadgetbridgeInstaller.ts:3, 12` (`export const GADGETBRIDGE_PACKAGES: readonly string[]`).
- Tek tüketicisi `manifestConfig.test.ts` idi; test bu turda `src/domain/gadgetbridge.ts`'e taşındı. Artık hiçbir yer
  kullanmıyor (`grep`). Üstelik domain'deki aynı adlı kayıtla (Record) adı çakışıyor, türü farklı (dizi). CLAUDE.md "ölü kod
  yok". Kaldırmak geliştiricinin işi (S2-K5'in artığı).

### S3-06 · düşük · Health Connect hatasında neden kayboluyor; durum çağrısı hata verirse "Bu telefonda yok" deniyor
- **Dosya:** `src/ui/health/loadHealth.ts:83-94` (`readHealthConnect`: `catch {}` hatanın kendisini atıyor; `availability`
  başlangıç değeri `'unavailable'`).
- **Girdi:** `getSdkStatus` ya da `initialize`/`getGrantedPermissions` hata verir.
- **Gerçekleşen:** kullanıcıya genel metin çıkıyor ("Health Connect'ten okunamadı. Aşağı çekip yeniden dene…"); hata
  gizlenmiyor ama nedeni (ham metin) hiçbir yerde yok, dosya tarafındaki gibi "Ayrıntı:" satırı yok. `getSdkStatus` hatasında
  durum satırı "yok" gösterip "Health Connect'i kur" düğmesi sunuyor (kurulu olabilir).
- **Beklenen:** dosya tarafıyla aynı: kullanıcı metni + ham ayrıntı; durum bilinmiyorsa "yok" denmemeli.
- **Kanıt:** kod okuması. Cihazda: `elle-test-saat.md` 11.6.

### Bilgi (hata sayılmadı; karar ya da veri tarafı)
- **20 eşiği küçük taneli yiyeceklerde:** karar gereği "21 zeytin" = 21 g (tahmini), "20 zeytin" = 88 g (adet). 21 zeytinin
  gerçek ağırlığı ~90 g; gram ~4 kat az ama "tahmini" işaretli. "25 fındık" 25 g (gerçekte ~35 g), "25 badem" 25 g (~30 g)
  yakın. "100 çay" → 100 g çay (1 kcal), zararsız. Ürün sahibi bilsin diye yazıldı.
- **Porsiyonu olmayan kayıtta birimsiz "1 X" = 200 g** (`DEFAULT_UNIT_GRAMS.portion`, tahmini işaretli): `1 lokum` 200 g
  590 kcal (bir lokum ~10-15 g), `1 yer fıstığı` 200 g 1.174 kcal, `1 hindistancevizi` 200 g 1.320 kcal, `1 helva` 200 g
  938 kcal, `1 rakı` 200 mL 462 kcal (bir kadeh ~50 mL). Rozet var, ama enerji yoğun gıdalarda büyük sapma. Veri tarafında
  adet/kadeh porsiyonu eklenmesi önerilir (araştırmacı).
- **Veri (araştırmacıya):** `fava` → `usda-175205` "Kuru bakla, çiğ" (126,8 g, 432 kcal). Türkiye'de çıplak "fava" çoğunlukla
  zeytinyağlı bakla ezmesi mezesidir (~150-200 kcal/100 g); `1 çikolata` → "1 adet" 7 g (bir kare; "1 çikolata" daha çok bir
  tablet, ~40-80 g). İkisi de varsayılan kelime seçimi; gerekçe dosyada "Kuru bakla." diye kısa.
- **Kadran 50 MB sınırı:** `expo-document-picker` `copyToCacheDirectory: true` ile seçilen dosya sınır denetiminden önce
  önbelleğe kopyalanıyor (`watchfaceFiles.ts:31-36`). Belleğe okuma riski kapandı (S2-K6); çok büyük bir dosyada kopyalama
  süresi ve geçici disk kullanımı kalıyor. `asset.size` ile önceden reddetmek mümkün.

---

## V-03 kararının değerlendirmesi ("TR" → 0)

- Ham BLS 4.0 dosyasında (`veri/ham/bls/daten-xlsx`, satır `N630000` "Schwarztee (Getränk)") kendim okudum: `ENERCC` 0 kcal,
  `ENERCJ` 0 kJ, `PROT625` **"TR"**, `FAT` 0, `CHO` 0. Raporun §10.4'teki okuması doğru (1. turdaki "-" yazımı yanlıştı).
- "TR" (trace, eser) besin tablolarında ölçülebilir ama nicelenemeyecek kadar az demektir (genellikle < 0,05-0,1 g/100 g).
  0 okumak enerjiye en çok ~0,2-0,4 kcal/100 g fark yapar; kaynağın kendi kcal değeri de 0. USDA demlenmiş siyah çay
  (NDB 14355) 1 kcal, protein 0 g. **Makul.**
- Not düşülmüş (`notes: protein: kaynakta "TR"`), değeri değişen tek kayıt bu; katalogda "TR"/"<LOD" ile 0 okunan zorunlu
  makro başka yok. Test: `katalogTutarlilik.test.ts` (notlu kaydın kcal'ı ≤ 5 olmalı: yüksek enerjili gıdada eser makro
  görülürse elle bakılsın diye).

## 172 varsayılan kelime taraması

- **Arama:** 172 kelimenin 172'sinde `searchFoods(kelime)[0]` dosyadaki kayıt (`varsayilanKelimeler.test.ts`, kelime başına
  bir test). "yok" listesindeki 8 kelimenin hiçbiri katalogda tam ad/eş ad olarak yok (uydurulmamış).
- **Birimsiz "1 <kelime>"** (hepsi eşleşti, hepsi pozitif gram): 1.500 kcal ya da 1.000 g'ı aşan **yalnız `1 hindi`**
  (1.413 g, 2.077 kcal; bilinen). Bu liste testte sabit; değişirse test haber verir. `yarım <kelime>` her kelimede tam yarısı.
- Eşiğin altında kalıp yine de akla yatkın olmayanlar: kaju/ceviz/ay çekirdeği (su bardağı, tahmini değil → S3-02); lokum,
  yer fıstığı, hindistancevizi, helva, rakı (200 g varsayılan, tahmini; Bilgi); fava, çikolata (veri; Bilgi). Bilinenler
  doğrulandı: `1 somon` 356 g (1 fileto), `yarım ekmek` 25 g (TÜBER standart porsiyonun yarısı; Türkçede yarım somun
  kastedilir, ~5 kat az), `kaşar` "yok" listesinde; `kaşar` yazınca önek eşleşmesiyle Provolone (`1 kaşar` 111,6 g, 392 kcal).
- Göze çarpan doğrular: `1 çay` şekersiz çay 100 g (1 kcal), `peynir` beyaz peynir, `tavuk` tavuk göğsü, `çorba` mercimek
  çorbası, `1 kuskus` 132,7 g (V-01 düzeldi).

## Yalnız cihazda doğrulanabilecekler

`elle-test.md` (yemek günlüğü, tarif) ve `elle-test-saat.md` (Sağlık, kadran) güncellendi. Özetle: Sağlık sekmesinin hata
durumlarındaki görünümü (kurulum bölümünün her durumda çizilmesi, "Ayrıntı:" satırı, İndirilenler uyarısı), Health
Connect'in gerçek hata türleri ve `dataOrigins` davranışı, şüpheli miktar ve pişmiş ağırlık uyarılarının ekranda çıkması,
kalem düzenlemede "tahmini" rozetinin korunması (U-02), Ayarlar bölümlerinin birbirini ezmemesi (U-01), kadran sürüm
rozeti, Gadgetbridge sürüm seçiminin kadran gönderiminde kullanılması (S2-K3), 50 MB'tan büyük dosyanın reddi.
