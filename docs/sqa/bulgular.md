# SQA bulguları

## Durum (3. tur doğrulaması, 2026-11-28; ayrıntı `bulgular-3.md`)

Testlerdeki `[HATA B-xx]` / `[VERİ V-xx]` ön ekleri `[B-xx düzeldi]` / `[V-xx düzeldi]` yapıldı (gerileme testi olarak duruyor).

| Bulgu | Durum | Doğrulayan |
|---|---|---|
| B-01 genel sorguda yanlış kayıt (peynir, çay, tavuk, kuskus) | düzeldi (veri: varsayılan kelimeler; kod: arama düzeyleri) | `katalogGerceklik.test.ts` "peynir"/"çay"/"tavuk", `uctanUca.test.ts` "1 çay"/"1 su bardağı kuskus", `varsayilanKelimeler.test.ts` (172 kelime) |
| B-02 "1.000 g" → 1 g | düzeldi (metin ayrıştırıcısı). Artıklar: "1.000,5 g" → 10005 g (S3-01), gram kutularında "1.200" = 1,2 g (S3-04) | `mealText.test.ts` nokta/virgül tablosu, `uctanUca.test.ts` "1.000 g karpuz" |
| B-03 "yarım yağlı süt" | düzeldi | `mealText.test.ts`, `uctanUca.test.ts` (+ "yarım bardak yarım yağlı süt") |
| B-04 "1 tabak" tahmini değil | düzeldi | `units.test.ts`, `uctanUca.test.ts` "1 tabak mercimek çorbası" |
| B-05 parantez içindeki "orta" | düzeldi | `units.test.ts` |
| B-06 "1,5 su bardağı" porsiyon adı | düzeldi | `quantity.test.ts`, `units.test.ts` |
| B-07 birimsiz büyük sayı → porsiyon adedi | düzeldi (karar: > 20 → gram, tahmini; şüpheli miktar uyarısı) | `uctanUca.test.ts`, `units.test.ts` eşik 20, `mealTextParser.test.ts` `isSuspiciousItem` |
| V-01 "cup, dry, yields" bardak sayılmış | düzeldi | `katalogTutarlilik.test.ts` yoğunluk ve "pişmiş bardak", `uctanUca.test.ts` kuskus |
| V-02 kaynakta şüpheli hacim porsiyonları | düzeldi (satırlar çıkarıldı) | `katalogTutarlilik.test.ts` yoğunluk ≤ 1,5 g/mL |
| V-03 `bls-N630000` yüklenmiyor | düzeldi (karar: protein "TR" → 0; kayıt yükleniyor, dizin 6.534) | `catalog.test.ts`, `katalogTutarlilik.test.ts` |
| U-01 Ayarlar'da bir bölümü kaydetmek diğerlerini siliyor | düzeldi (kod okuması: `app/(tabs)/settings.tsx:36` yalnız kaydedilen bölümü yeniden okuyor); cihazda doğrulanmadı | `elle-test.md` 1.10.6 |
| U-02 değişmeden "Kaydet" tahmini işaretini kaldırıyor | düzeldi (kod okuması: `app/edit-entry.tsx:50-57` gram değişmediyse yazmıyor); cihazda doğrulanmadı | `elle-test.md` 1.6.4 |


Tarih: 2026-11-28 · Tur: SQA 1 (yemek günlüğü: `src/domain`, `src/data`, katalog verisi) · Hazırlayan: SQA (Claude)

## Nasıl okunur

- Testler `__tests__/` altında. Koşu: `nice -n 15 npx jest --maxWorkers=2`.
- Bilinen hatayı gösteren testler **kırmızı bırakıldı** (`test.failing` kullanılmadı). Adları
  `[HATA B-xx]` (uygulama kodu) ya da `[VERİ V-xx]` (katalog verisi) ile başlar. Hata düzelince test kendiliğinden
  yeşile döner, ad ön ekini silmek yeter. Etiketsiz kırmızı test = yeni hata.
- 1. tur sonucu: 22 dosya, 602 test; 578 geçti, 24 kırmızı. Kırmızıların hepsi aşağıdaki kimliklere bağlı
  (B-01: 10, B-02: 3, B-03: 2, B-04: 2, B-05: 1, B-06: 2, B-07: 1, V-01: 3).
- Önem: **kritik** (veri kaybı/çökme) · **yüksek** (kaloriyi sessizce kat kat yanlış gösterir) ·
  **orta** (sık girdide belirgin yanlış ya da yanlış "tahmini" bilgisi) · **düşük** (nadir ya da etkisi küçük).

Kritik hata bulunmadı. Çökme, veri kaybı, migration veya repository hatası bulunmadı.

---

## Uygulama kodu

### B-07 · yüksek: birimsiz büyük sayı porsiyon adedi sayılıyor ("yoğurt 200" → 41 kg)

- **Dosya:** `src/domain/mealText.ts:42-46` (sondaki miktar) ve `:38-41` (baştaki miktar). Ardından
  `src/domain/units.ts:118-120` (birimsiz → porsiyon × adet). Akla yatkınlık sınırı da yok.
- **Girdi:** `yoğurt 200` ya da `200 yoğurt`.
- **Beklenen:** Gramı akla yatkın bir kalem. Ya 200 g, ya da "miktar şüpheli" uyarısı.
- **Gerçekleşen:** 200 × "1 su bardağı" (207,1 g) = **41.420 g, ≈ 31.893 kcal**. Taslakta gram kutusunda
  görünüyor, ama uyarı yok ve "Kaydet" ile günlüğe giriyor.
- **Kanıt:** `uctanUca.test.ts` › `[HATA B-07] birimsiz büyük sayı akıl dışı porsiyon adedine dönmez`.
- **Not:** Gereksinim "birimsiz miktar = porsiyon adedi" kuralını büyük sayılar için tanımlamıyor
  (bkz. "Geliştiriciye sorular" 1). Kullanıcıyı yanılttığı için hata sayıldı.

### B-01 · orta: genel sorguda arama sırası temel/Türkçe kaydı değil, kısa adlı ya da katalogda önce gelen kaydı getiriyor

- **Dosya:** `src/domain/foodSearch.ts:93-100`. `compareScored` eşitliği önce "eşleşen adın uzunluğu", sonra
  katalog sırasıyla bozuyor. `:80-85`'te en kısa eş ad seçiliyor. "Temel gıda", "Türkçe adlı kayıt",
  "hazır/çiğ ayrımı" gibi bir öncelik yok. Ayrıştırıcı (`bestMatch`) ilk sonucu kullandığı için hata kaloriye de
  yansıyor.
- **Girdi → gerçekleşen (beklenen):**
  - `peynir` → **Krem peynir** 337 kcal/100 g. Beklenen: beyaz peynir (259-284 kcal). Ayrıca `1 porsiyon peynir`
    → krem peynir için varsayılan 200 g → **674 kcal**.
  - `çay` / `1 çay` / `1 bardak çay` → **Çay, şekerli** (7 kcal/100 g, 200 g). Beklenen: şekersiz çay (~1 kcal).
    Neden: iki kayıtta da "çay" eş adı tam eşleşiyor, aday sayılabilecek her ölçü eşit, BLS kaydı katalogda önce.
    Kalori farkı küçük (bardak başına +6-12 kcal). Ama kullanıcı yazmadığı şekeri görüyor.
  - `tavuk` → **Tavuk şiş, sebzeli (ABD tarifi)** 104 kcal. Beklenen: tavuk eti (göğüs/but, 120-215 kcal).
    Neden: "tavuk şiş" eş adı kısa olduğu için öne geçiyor.
  - `1 su bardağı kuskus` → **Kuskus, çiğ** 146 g = **550 kcal**. Yenen pişmiş kuskus için ~150 kcal beklenir.
    Benzeri: `pirinç` → çiğ pirinç (365 kcal) önce.
- **Geliştiricinin bildirdikleri doğrulandı:** "çay" şekerliyi, "peynir" krem peyniri öne getiriyor. İkisi de
  kullanıcı açısından hata. En çok etkileyen "peynir" (kalori %30 fazla).
- **Kanıt:** `katalogGerceklik.test.ts`'te `[HATA B-01] "peynir"`, `"çay"`, `"tavuk"` ve
  `[HATA B-01] "çay"/"peynir" aramasında …`. `uctanUca.test.ts`'te `[HATA B-01] "1 çay"` ve
  `[HATA B-01] "1 su bardağı kuskus"`.

### B-02 · orta: Türkçe binlik ayırıcı ondalık okunuyor ("1.000 g" → 1 g)

- **Dosya:** `src/domain/quantity.ts:47` → `src/domain/numberFormat.ts:22-26` (`parseDecimal` noktayı her zaman
  ondalık sayıyor). `src/domain/mealText.ts:29` yalnız virgülü ele alıyor.
- **Girdi:** `1.000 g su`, `2.500 g karpuz`, `1.000 g karpuz`.
- **Beklenen:** 1000 g, 2500 g (Türkçede nokta binlik ayırıcıdır).
- **Gerçekleşen:** 1 g, 2,5 g. Kalori 1000 kat az ve uyarı yok.
- **Kanıt:** `mealText.test.ts`'te `[HATA B-02] "1.000 g su"` ve `"2.500 g karpuz"`. `uctanUca.test.ts`'te
  `[HATA B-02] "1.000 g karpuz"`.
- **Not:** "1.5" ondalık kabul edildiği için kural belirsiz (bkz. soru 2). Öneri: noktadan sonra tam 3 hane varsa
  binlik say.

### B-03 · orta: yemek adındaki sayı kelimesi miktar sayılıyor ("yarım yağlı süt" → yarım bardak "yağlı süt")

- **Dosya:** `src/domain/mealText.ts:38-41`. Baştaki "yarım/bir/iki…" her durumda miktar okunuyor.
  `src/domain/quantity.ts:5` (`NUMBER_WORDS`).
- **Girdi:** `yarım yağlı süt`.
- **Beklenen:** miktar 1, ad "yarım yağlı süt".
- **Gerçekleşen:** miktar 0,5, ad "yağlı süt". Sonuç 104 g, bir bardağın yarısı.
- **Kanıt:** `mealText.test.ts` ve `uctanUca.test.ts`'te `[HATA B-03] "yarım yağlı süt"`.
- **Doğru çalışanlar:** `1 bardak yarım yağlı süt` ve `süt yarım yağlı`.

### B-04 · orta: "1 tabak" için TÜBER "standart porsiyon"u kullanılıyor ve kalem "tahmini" işaretlenmiyor

- **Dosya:** `src/domain/units.ts:77` (`plate: ['taba', 'porsiyon']`) ve `:119` (tahmin bayrağı yalnız porsiyonun
  kendi bayrağından).
- **Girdi:** `1 tabak mercimek çorbası`. Katalogda tabak ölçüsü yok, "1 standart porsiyon (¾ kupa, 180 mL)" var.
- **Beklenen:** Gereksinime göre birim yemeğin porsiyonlarında yoksa varsayılan tablo kullanılır ve kalem
  **tahmini** işaretlenir. Araştırma raporu (§5.4) da uyarıyor: TÜBER standart porsiyonu bir diyet değişim
  birimidir, gerçek tabaktan küçüktür.
- **Gerçekleşen:** 180 g, tahmini değil. Tabak çorba gerçekte ~250-300 mL. Kalori düşük çıkıyor ve uygulama bunu
  kesin değer gibi gösteriyor.
- **Kanıt:** `units.test.ts`'te `[HATA B-04] "tabak" porsiyonu olmayan yemekte …`. `uctanUca.test.ts`'te
  `[HATA B-04] "1 tabak mercimek çorbası"`.

### B-05 · düşük: boy bilgisi parantez içindeyse "orta" tercihi kayboluyor

- **Dosya:** `src/domain/units.ts:143` (parantez sonrası kesiliyor) ve `:136` ("orta" bu kesilmiş etikette aranıyor).
- **Girdi:** porsiyonlar `1 dilim, büyük boy` (40 g) ve `1 dilim (orta)` (30 g). Kullanıcı `1 dilim` yazıyor.
- **Beklenen:** 30 g (orta). **Gerçekleşen:** 40 g.
- **Etki:** Bugünkü katalogda yok ("(orta)" geçen tek kayıt baklava; orada tek dilim porsiyonu var). Veri değişirse
  ortaya çıkar.
- **Kanıt:** `units.test.ts` › `[HATA B-05] …`.

### B-06 · düşük: porsiyon adındaki virgüllü ondalık okunmuyor ("1,5 su bardağı" → 1)

- **Dosya:** `src/domain/quantity.ts:11-18` (`tokenize` virgülü boşluğa çeviriyor). Etkisi
  `src/domain/units.ts:124-127` (`gramsPerOne`) üzerinden.
- **Girdi:** kendi yemeğinde porsiyon adı `1,5 su bardağı` = 300 g. Porsiyon adını kullanıcı serbest yazıyor
  (`app/custom-food.tsx`).
- **Beklenen:** 1 su bardağı = 200 g. **Gerçekleşen:** 300 g.
- **Kanıt:** `quantity.test.ts` ve `units.test.ts` › `[HATA B-06] …`.

---

## Katalog verisi (`veri/islenmis/foods.json`)

### V-01 · yüksek (veri): "1 cup, dry, yields" porsiyonu "1 su bardağı" diye çevrilmiş

- **Kayıtlar:**
  - `usda-169700` **Kuskus, haşlanmış**: "1 su bardağı" 446,3 g. "1 su bardağı, pişmiş" ise 132,7 g.
  - `usda-2708439` **Bulgur, yağlı pişmiş (ABD)**: 583,3 g (pişmiş 118,3 g).
  - `usda-171662` Cereals, oats, instant: 423,5 g (pişmiş 197,8 g).
  - Her birinde aynı oranda bir "1 çay bardağı" satırı da var.
- **Kaynakta doğrulandı:** USDA SR Legacy `169700` porsiyonları: `cup, dry, yields` 528 g ve `cup, cooked` 157 g.
  528 × 200 / 236,6 = 446,3. Yani 1 bardak KURU kuskustan çıkan pişmiş miktar, 1 bardak pişmiş kuskus olarak
  yazılmış.
- **Etki:** Kullanıcı "Kuskus, haşlanmış"ı seçip "1 su bardağı" derse 446 g gelir. Doğrusu ~133 g; sonuç 3,4 kat
  fazla (500 kcal, olması gereken 150).
- **Yer:** `veri/betikler/uret.mjs:75-83` (`usdaPortions`). "dry, yields" niteleyicisi atılmıyor ya da
  ayırt edilmiyor (araştırmacının alanı).
- **Kanıt:** `katalogTutarlilik.test.ts`'te `[VERİ V-01] "1 su bardağı" ile "1 su bardağı, pişmiş" çelişmez` ve
  `[VERİ V-01, V-02] yoğunluk ≤ 1,5 g/mL`. `uctanUca.test.ts`'te `[VERİ V-01] "Kuskus, haşlanmış" seçilince …`.

### V-02 · düşük (veri): kaynakta zaten şüpheli olan iki hacim porsiyonu

- `usda-168777` Chocolate mousse: "1 su bardağı" 341,5 g (1,71 g/mL). USDA'da "0,5 cup = 202 g" yazıyor; kaynak
  tutarsız.
- `usda-167681` toz içecek karışımı: "1 çay kaşığı" 8,1 g (1,62 g/mL). USDA'da "1 tsp = 8 g".
- İkisi de İngilizce adlı, nadir kayıtlar. Yoğunluk testinde V-01 ile birlikte listeleniyor.

### V-03 · bilgi: `bls-N630000` (şekersiz çay) yüklenmiyor

- Kaynakta proteini "-" (null). `src/data/catalog.ts:64-69` zorunlu değeri eksik kaydı atıyor. Atılan tek kayıt bu
  (`catalog.test.ts`).
- **Kullanıcı etkisi yok sayılır:** aynı gıda `usda-173227` "Çay (demlenmiş, şekersiz)" olarak var. Ancak
  "çay" aramasında şekerli kaydın öne geçmesi (B-01) yüzünden şekersiz çay zaten ikinci sırada.
- Öneri: veride çay için protein 0 yazılsın ya da kayıt üretimde atılsın. Rapor (§Geliştirici için özet)
  "null'u 0 gibi gösterme" diyor; kod bunu kaydı atarak sağlıyor. Sessiz atma yerine üretimde karar vermek daha
  açık olur.

### Katalog sayıları (testlerle doğrulandı)

| Kontrol | Sonuç |
|---|---|
| Kayıt / yüklenen | 6.534 / 6.533 (atılan: `bls-N630000`) |
| Yinelenen id · boş ad · boş eş ad | 0 · 0 · 0 |
| Aynı ad + aynı değer | 0 |
| Negatif değer · sonsuz/NaN | 0 · 0 |
| kcal > 905 | 0 (en yüksek 902: USDA saf hayvansal yağ/balık yağı, 9,02 kcal/g; meşru) |
| Tek makro > 100 g · makro+lif+alkol > 105 g | 0 · 0 |
| kJ/kcal karışıklığı (yazan/hesaplanan 3,6-4,8) | 0 |
| Porsiyon gramı ≤ 0 · > 3000 g | 0 · 0 (en büyük: kuzu but 2.674 g) |
| Hacim porsiyonu > 1,5 g/mL | 9 satır, 5 kayıt (V-01, V-02) |
| Su bardağı = 2 × çay bardağı, yemek kaşığı = 1,5 × tatlı kaşığı | tutarlı (0 sapma) |
| Yüklemede kaybolan porsiyon | 0; "varsayım" porsiyonlarının tamamı tahmini işaretli |
| Tarif kaydı (`tarif-`) | 52, hepsi "tahmini" |
| Lifi bilinmeyen | 456 |

### Makro-kalori sapması: eşik ve liste

- **Hesap:** 4·P + 4·K + 9·Y + 2·lif + 7·alkol. Katalogda K kullanılabilir karbonhidrattır (lif hariç).
- **Eşik:** |yazan − hesaplanan| > 20 kcal **ve** > büyük olanın %20'si.
- **Gerekçe:** Kaynaklar besine özgü Atwater çarpanları kullanır. Bu çarpanlar protein için 2,4-4,3, yağ için
  8,4-9,0, karbonhidrat için 3,6-4,2 kcal/g arasında değişir. Sıradan gıdada genel 4/4/9 ile ±%10-15 fark
  doğaldır. 20 kcal'lık taban, düşük enerjili gıdalardaki yuvarlama gürültüsünü eler.
- Bu eşik raporun kendi eşiğiyle aynı çıktı: **24 kayıt, hepsi USDA SR Legacy malzemesi**. Testler bunu
  sınıyor. Hazır yemek, tarif, BLS ya da CoFID kaydında sapma yok. Tarif kayıtlarında sapma %10 içinde.
- **Türkçe adlı kayıtlardaki tek istisna `usda-169593` Kakao tozu.** Bu, gerekçeli bir istisna: USDA kakao için
  özel çarpanlar kullanır, yazan 228 kcal USDA'nın kendi değeridir. Testte adıyla ve gerekçesiyle duruyor. Diğer
  23 kayıt beyaz listeye alınmadı; test yalnız "hepsi SR Legacy malzemesi ve en çok 24 kayıt" diyor.

| id | ad (USDA) | yazan | hesaplanan |
|---|---|---|---|
| usda-170679 | Stevia özütü tozu | 0 | 400 |
| usda-169597 | Jelatin tatlı tozu, kalorisi azaltılmış | 198 | 383 |
| usda-169045 | Tohum zamkları (keçiboynuzu, guar) | 332 | 178 |
| usda-169594 | Kakao tozu, alkalize | 220 | 364 |
| usda-167707 | Meyve aromalı toz içecek, yüksek C vitaminli | 227 | 363 |
| usda-167681 | Meyve aromalı toz içecek, düşük kalorili | 218 | 351 |
| usda-173237 | Portakal aromalı toz içecek, düşük kalorili | 217 | 350 |
| usda-169593 | Kakao tozu (Türkçe adlı) | 228 | 359 |
| usda-168872 | Yulaf kepeği, çiğ | 246 | 366 |
| usda-169882 | Şekersiz sakız | 268 | 378 |
| usda-172243 | Taco baharat karışımı | 322 | 223 |
| usda-170495 | Spirulina, kurutulmuş | 290 | 388 |
| usda-172805 | Kabartma tozu, düşük sodyumlu | 97 | 187 |
| usda-168581 | Bulut kulağı mantarı, kuru | 284 | 195 |
| usda-173858 | Tavuk ezmesi (Chicken spread) | 158 | 246 |
| usda-171315 | Yenibahar, öğütülmüş | 263 | 348 |
| usda-169713 | Pirinç kepeği | 316 | 398 |
| usda-169058 | Şekersiz reçel (sakarinli) | 132 | 212 |
| usda-173755 | Keçiboynuzu unu | 222 | 301 |
| usda-171318 | Frenk maydanozu, kuru | 237 | 302 |
| usda-169722 | Buğday kepeği | 216 | 274 |
| usda-172803 | Kabartma tozu (sodyum alüminyum) | 53 | 110 |
| usda-172804 | Kabartma tozu (fosfatlı) | 51 | 96 |
| usda-168873 | Yulaf kepeği, pişmiş | 40 | 61 |

Notlar:
- **Stevia** 0 kcal, ama 100 g karbonhidrat görünüyor. Kalori doğru sayılır, karbonhidrat yanıltıcı (düşük).
- **"Chicken spread"** listedeki tek sıradan gıda (88 kcal fark). Kaynak değeri bu; kullanıcıya pek çıkmaz.

### Gerçeklik kontrolü (Türkçe adla ilk sonuç + USDA tipik değer aralığı)

- 26 sorgu denendi. 23'ünde ilk sonuç doğru gıda ve değerleri aralıkta: ekmek, beyaz ekmek, yumurta, haşlanmış
  yumurta, zeytinyağı, haşlanmış pirinç, pilav, tavuk göğsü, süt, elma, muz, şeker, tereyağı, yoğurt, bal, domates,
  patates, fındık, ceviz, portakal, su, haşlanmış kuru fasulye, mercimek.
- Yanlış kayıt gelen 3 sorgu: **peynir**, **çay**, **tavuk** (B-01).
- Aralıklar ve kaynakları (NDB numaralı) `__tests__/veri/katalogGerceklik.test.ts`'te. Katalog değerlerinin
  kendisinde, temel gıdalarda aralık dışı değer bulunmadı.

---

## Kod okumayla bulunan, otomatik testi yazılamayan UI hataları

Senaryoları `docs/sqa/elle-test.md`'de.

- **U-01 · orta: Ayarlar'da bir bölümü kaydetmek diğer bölümlerin kaydedilmemiş değişikliklerini siliyor.**
  - `app/(tabs)/settings.tsx:36` her kayıttan sonra `reload` ile profil, kilo ve hedefi yeniden okuyor. Okunan
    nesneler yeni olduğu için `src/ui/settings/TargetSection.tsx:52-60` ve
    `src/ui/settings/ProfileSection.tsx:28-34` içindeki `useEffect` formu saklanmış değere geri döndürüyor.
  - Örnek: hedef bölümünde "Kilo ver / 0,5 kg" seçip kaydetmeden kilo girersen hedef seçimi geri döner.
  - Kilo kutusu yalnız kendi kaydında temizleniyor; başka bölümün kaydında korunuyor.
  - Geliştirici bunu zaten bildirmişti; kodda doğrulandı.
- **U-02 · düşük: kalem düzenleme ekranında gram değişmeden "Kaydet"e basmak "tahmini" işaretini kaldırıyor.**
  - `app/edit-entry.tsx:48-52` her kayıtta `updateLogEntryGrams`'ı çağırıyor. O da `grams_estimated = 0` yazıyor
    (`src/data/logRepository.ts:66-68`).
  - Ayrıca gram, kutudaki bir ondalığa yuvarlanmış değerle yazılıyor (`toInputText`): 207,14 g → 207,1 g.
  - Gereksinim "gram düzeltilince bayrak kalkar" diyor; düzeltme olmadan da kalkıyor.
