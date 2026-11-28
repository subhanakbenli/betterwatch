# Elle test senaryoları

Cihazda (geliştirme derlemesi) koşulur. Otomatik testlerin kapsamadığı ekran davranışları burada.
Her senaryo: ön koşul, adımlar, beklenen sonuç. Sonucu yanına tarihle yaz (GEÇTİ / KALDI + not).

Genel ön koşul: Uygulama temiz kurulmuş (ya da uygulama verisi silinmiş). Cihaz dili Türkçe, saat dilimi
Europe/Istanbul. Kimlikleri `B-xx` / `U-xx` olanlar `docs/sqa/bulgular.md`'de (3. turda hepsi düzeldi olarak doğrulandı),
`S3-xx` olanlar `docs/sqa/bulgular-3.md`'de (açık).

Son güncelleme: 2026-11-28, SQA 3. tur (düzeltmelerden sonra değişen beklentiler; şüpheli miktar uyarısı, varsayılan
kelimeler, gram kutularında binlik, tarif pişmiş ağırlık uyarısı).

---

## 1. Yemek günlüğü

### 1.1 İlk açılış ve boş gün
1. Uygulamayı ilk kez aç.
2. **Beklenen:** "Bugün" sekmesi bugünün tarihini Türkçe gösterir (ör. "28 Kasım Cumartesi"). Dört öğün kartı boş
   (Kahvaltı, Öğle, Akşam, Ara öğün). Toplam 0 kcal. Hedef yoksa çökme olmaz; hedefin henüz belirlenmediği anlaşılır.

### 1.2 Serbest metinle ekleme
1. Bugün → Öğle → Ekle → "Yazarak".
2. Şunu yaz: `1 tabak kuru fasulye, yarım porsiyon pilav, 1 ayran, 2 dilim ekmek, 200 g yoğurt` → "Ayrıştır".
3. **Beklenen:** 5 kalem, yaklaşık şu değerlerle (otomatik testteki elle hesap):

   | Kalem | Yemek | Gram | Kalori | "tahmini" rozeti |
   |---|---|---|---|---|
   | kuru fasulye | Kuru fasulye (etsiz, ev usulü) | 250 | ~308 | VAR (tarif + tabak varsayımı) |
   | pilav | Pirinç pilavı | 50 | ~85 | VAR (tarif) |
   | ayran | Ayran | 200 | ~76 | VAR |
   | ekmek | Ekmek, beyaz | 50 | ~132 | YOK |
   | yoğurt | Yoğurt, tam yağlı, sade | 200 | 154 | YOK |

4. Ekmeğin gramını `60` yap. **Beklenen:** kalori anında ~158'e değişir.
5. "Kaydet". **Beklenen:**
   - Öğle kartında 5 kalem görünür ve gün toplamı ~780 kcal olur (307,5 + 84,5 + 76 + 157,8 + 154 = 779,8).
   - Ekmek kaleminde "tahmini" rozeti yoktur. Gramı elle düzeltilen başka bir kalem olsaydı onda da rozet
     kalkmış olurdu.
   - Yuvarlama: kalem kalorilerinin toplamı ile gün toplamı arasında en çok ±2 kcal fark olur. Gün toplamı
     yuvarlanmamış değerlerden hesaplanır.

### 1.3 Bulunamayan kalem
1. Yazarak ekle: `2 dilim ekmek, xyzqw, 1 ayran` → Ayrıştır.
2. **Beklenen:** 3 kart. Ortadaki "bulunamadı" rozetli ve atılmamış.
3. "Kaydet". **Beklenen:** "1 kalem kaydedilmeyecek" uyarısı çıkar. "Kaydet" seçilince yalnız 2 kalem eklenir.
4. Tekrar dene. Bu kez bulunamayan kartta "Yemek seç" ile `ekmek` ara ve seç. **Beklenen:** gram, yazılan miktar ve
   birimle yeniden hesaplanır.

### 1.4 Boş ve bozuk girdi
1. Metin kutusu boşken "Ayrıştır". **Beklenen:** düğme pasif.
2. Sırayla şunları dene: `,,,`, `ve`, `😀`, `0 ekmek`, 2000 karakterlik yapıştırılmış metin.
   **Beklenen:** çökme yok. `0 ekmek` için gram 0 görünür ve kaydedilmez ("gram geçersiz" uyarısı).
3. 1. turun hatalarının düzeldiğini doğrula (otomatik testlerde geçiyor; burada ekranda görünüşü):

   | Yaz | Beklenen |
   |---|---|
   | `yoğurt 200` / `200 yoğurt` | 200 g, ~154 kcal, "tahmini" rozeti (B-07; birimsiz ve 20'den büyük sayı gram sayılır) |
   | `12 zeytin` / `21 zeytin` | 12 adet ≈ 53 g; 21 → 21 g "tahmini" (eşik 20) |
   | `1.000 g karpuz` | 1000 g (B-02) |
   | `1.250 kg kıyma` / `1,000 g su` | 1,25 kg = 1250 g / 1 g (kg/l'de nokta ondalık; virgül hep ondalık) |
   | `yarım yağlı süt` / `yarım bardak yarım yağlı süt` | bir bardak (~200 g) / yarım bardak (~100 g) (B-03) |
   | `1 tabak mercimek çorbası` | 180 g, "tahmini" rozeti VAR (B-04) |
   | `peynir`, `çay`, `tavuk` | Beyaz peynir; Çay (demlenmiş, şekersiz) 100 g ~1 kcal; Tavuk göğsü (B-01) |

4. **Şüpheli miktar uyarısı** (tek kalem 2000 g'ı ya da 3000 kcal'yi aşarsa):
   - `20 köfte` → 1600 g, ~4480 kcal. **Beklenen:** kartta "Miktar çok yüksek görünüyor; gramı kontrol et." (turuncu).
   - Gramı `200` yap. **Beklenen:** uyarı kaybolur. Uyarı kaydı engellemez: yüksek gramla da "Kaydet" çalışır.
   - `2 kg kıyma` (2000 g, 4800 kcal) → uyarı VAR (kalori sınırı). `1,5 kg karpuz` (1500 g, ~450 kcal) → uyarı YOK.
   - `1.000,5 g su` → 1000,5 g; `.5 kg et` → 0,5 kg; satır başında `,5 kg et` → 0,5 kg; `ekmek,2 yumurta` → iki kalem
     (ekmek, 2 yumurta) (S3-01 düzeldi).
5. **Varsayılan kelimeler:** sırayla `1 peynir`, `1 çay`, `1 tavuk`, `1 pilav`, `1 çorba`, `1 kuru fasulye`, `1 yağ`,
   `1 zeytinyağı` yaz. **Beklenen:** sırasıyla Beyaz peynir (60 g), şekersiz çay (100 g), Tavuk göğsü, Pirinç pilavı,
   Mercimek çorbası, Kuru fasulye (yemek; çiğ kuru fasulye DEĞİL), Ayçiçek yağı ve Zeytinyağı (1 yemek kaşığı ~14 g,
   "tahmini").
   - **Birimsiz adet (S3-02 düzeldi):** `1 kaju` → 115,8 g (1 su bardağı), `1 hindi` → 1.413 g, `1 somon` → 356 g: üçünde de
     "tahmini" rozeti VAR (yemeğin adet/porsiyon ölçüsü yok, başka ölçüye düşüldü). Karşılaştır: `1 yumurta` → 50 g, rozet YOK
     (adet ölçüsü var). Yan etki (beklenen): `1 süt`, `1 su`, `1 meyve suyu`, `1 tavuk` (1 su bardağı) da "tahmini" gösterir. Kaju
     kalemini `25` g yap → rozet kalkar.

### 1.5 Arama ile ekleme
1. Ekle → "Arayarak". Sırayla şunları yaz: `corba`, `İÇLİ`, `ekmek`, `süt`, `elma`.
2. **Beklenen:**
   - Aksansız ya da büyük harfle yazmak sonucu değiştirmez: `corba` çorbaları getirir.
   - Her harf girişinde liste takılmadan güncellenir (6.500+ kayıt).
3. Bir yemek seç, bir porsiyon düğmesine bas (ör. "1 dilim · 29 g") → "Ekle".
   - **Beklenen:** kalem ilgili öğüne eklenir. Varsayım porsiyon "(tahmini)" etiketini taşır ve kalemde
     "tahmini" rozeti görünür.
4. Tek harf yaz (`a`). **Beklenen:** en çok 20 sonuç, gecikme yok.

### 1.6 Kalemi düzenleme ve silme
1. Bugün → "tahmini" rozetli bir kaleme dokun (ör. 250 g kuru fasulye).
2. Gramı `180` yap → Kaydet. **Beklenen:** kalori 180 g'a göre güncellenir. Gram kaynaklı "tahmini" rozeti kalkar.
   Yemeğin kendisi tarif tabanlıysa rozet kalır.
3. `0`, `-5`, `abc`, boş değerleri dene. **Beklenen:** "Geçerli bir gram gir"; Kaydet pasif.
4. **U-02 (3. turda düzeldi, cihazda doğrula):** Gram tahmini bir kalemi aç (ör. 207,14 g), hiçbir şeyi değiştirmeden
   "Kaydet"e bas. **Beklenen:** rozet kalır, gram değişmez (kayıtta 207,14 g kalır; kutuda 207,1 görünür).
   - **Gram kutusunda binlik (S3-04 düzeldi):** gramı `1.200` yaz → kcal satırı 1200 g'a göre (ör. yoğurt ~924 kcal);
     Kaydet → kalem 1200 g. Aynısını üç yerde dene: "Arayarak ekle" porsiyon seçicisi, "Yazarak ekle" onay listesindeki Gram
     kutusu, "Kendi yemeğini ekle"nin porsiyon gramı (`1.200` → 1200 g). `1,5` ve `1.5` → 1,5 g. `1.200,5` → "Geçerli bir
     gram gir" (geçersiz sayılır, Kaydet pasif). Kendi yemeğinin besin değerlerinde `1.200` → 1,2 (100 g başına; binlik
     değil).
   - **Kendi yemeğini düzenle (S3-07, açık):** protein `12,34` ile kaydedilmiş yemeği düzenle → dokunmadan Kaydet.
     **Beklenen:** 12,34 kalır. **Şu an:** 12,3 olur. Gerçekleşeni yaz.
5. Sil → onayla. **Beklenen:** kalem gider, toplam düşer. Vazgeç seçilirse hiçbir şey değişmez.

### 1.7 Kendi yemeğini ekleme
1. Arayarak → "Kendi yemeğini ekle".
2. Şunları gir: ad `Annemin keki`, 390 kcal, P 6, K 50, Y 18, lif boş, porsiyon `1 dilim` 70 g → Kaydet.
3. Yazarak: `2 dilim annemin keki`. **Beklenen:** 140 g, ~546 kcal, "tahmini" rozeti yok.
4. Negatif değer, harf ya da boş zorunlu alan dene. **Beklenen:** kayıt reddedilir, açıklayıcı uyarı çıkar.
5. Porsiyon adına `1,5 dilim`, gramına 105 yaz. `1 dilim annemin keki` yaz.
   - **Beklenen:** 70 g (B-06, 3. turda düzeldi).

### 1.8 Geçmiş
1. Geçmiş sekmesi. **Beklenen:** kaydı olan günler en yeni üstte. Her günün toplamı, o gün açıldığında görünen
   toplamla aynı. Kaydı olmayan gün listede yok.
2. Bir güne dokun. **Beklenen:** o günün kalemleri. Gün gezgininde ileri/geri ile gün değişir.
3. Katalog güncellemesinden sonra (yeni sürüm kurulunca) eski günün toplamının değişmediğini doğrula.
   Kalem, kayıt anındaki 100 g değerini saklar.

### 1.9 Gece yarısı ve gün sınırı
1. Saat 23:58'de bir kalem ekle. 00:02'de bir kalem daha ekle.
   **Beklenen:** ilk kalem önceki günde, ikinci kalem yeni günde.
2. Uygulama "Bugün" sekmesinde açıkken 00:00'ı geçir.
   - **Beklenen:** ekran öne gelince (başka sekmeye gidip dön ya da uygulamayı arka plana alıp aç) yeni güne geçer.
   - Not: ekran açık kalırsa gün kendiliğinden değişmez (bilinen tasarım).
3. 23:59'da Ekle ekranını aç, 00:01'de Kaydet.
   - **Gözlem:** kalem hangi güne düştü? Ekle ekranı açıldığında hangi gün seçiliyse o güne düşmesi beklenir.
     Ekranın başlığındaki tarifle aynı olmalı.
   - Belirsiz gereksinim; sonucu geliştiriciye bildir.
4. Cihaz saat dilimini (Ayarlar → Tarih ve saat) Europe/Berlin yap, uygulamayı aç.
   **Beklenen:** "Bugün" cihazın yeni yerel gününü gösterir, eski kalemler kaydedildikleri günde kalır.
   Geri Europe/Istanbul yap.
5. Yaz saati geçiş günü (ör. Berlin dilimindeyken 29 Mart ya da 25 Ekim) için gün gezgininde ileri/geri git.
   **Beklenen:** gün atlanmaz, çiftlenmez.

### 1.10 Ayarlar: profil, kilo, hedef
1. Profil: Kadın, doğum yılı 1996, boy 165, aktivite "Hareketsiz" → Profili kaydet.
2. Kilo: 60 → Kaydet. Aynı gün 59,5 → Kaydet. **Beklenen:** listede bugün için tek satır, 59,5 kg.
3. Hedef: "Hesapla", "Kilonu koru". Hesap şöyle olmalı:
   - Bazal metabolizma: 10·59,5 + 6,25·165 − 5·30 − 161 = 1315,25 → **1315**
   - Günlük harcama: 1315,25 × 1,2 = 1578,3 → **1578**
   - Hedef: **1578**
4. "Kilo ver", haftada 1 kg seç. 1578,3 − 1100 = 478,3 olur.
   **Beklenen:** hedef 1200; "güvenli alt sınıra çekildi" uyarısı görünür.
5. "Elle gir" 1000 → kaydet. **Beklenen:** Bugün ekranında hedef 1000 (elle hedef kırpılmaz). 400 ve 7000 değerleri
   aralık uyarısı verir.
6. **U-01 (3. turda düzeldi, cihazda doğrula):**
   - Hedef bölümünde "Kilo ver / 0,5 kg" seç ama kaydetme. Kilo bölümüne 59 yazıp Kaydet'e bas.
     **Beklenen:** hedef seçimi yerinde durur.
   - Profil bölümünde boyu değiştirip kaydetmeden hedefi kaydet. **Beklenen:** boy değişikliği silinmez.
   - Not: başka sekmeye gidip dönünce bütün bölümler kayıtlı değerle yeniden okunur; kaydedilmemiş değişiklik o zaman
     gider (tasarım).
7. Uygulamayı kapatıp aç. **Beklenen:** profil, kilo ve hedef korunur.

### 1.11 Güncelleme / veri tabanı
1. Önceki sürüm kuruluyken birkaç kalem gir, yeni sürümü üstüne kur.
   **Beklenen:** açılış hatasız, kalemler duruyor (migration yalnız eksik sürümleri uygular).
2. (Yalnız geliştirici) Yeni sürümden eski sürüme dönüş.
   **Beklenen:** "Veri tabanı sürümü … yeni" hatası. Veri silinmez.

---

## 2. Sağlık sekmesi ve kadran

Ayrı dosyada: `docs/sqa/elle-test-saat.md`.

## 3. Kendi tarifin

### 3.1 Tarif ekleme ve 100 g değerleri
1. Ayarlar → "Kendi yemeklerim ve tariflerim" → tarif ekle. Ad `Pilav`; malzemeler: pirinç (çiğ) 200 g, tereyağı 20 g,
   su 400 g; pişmiş ağırlık `550`; porsiyon "Tarif kaç porsiyon" 4 → Kaydet.
2. **Beklenen:** uyarısız kaydedilir. Arayarak `Pilav` ara, seç: 100 g ≈ 159 kcal (toplam 730 + 143,4 = 873,4 kcal / 5,5),
   porsiyon 137,5 g. Rozet "tahmini" YOK (katalog malzemeleri tahmini değil).

### 3.2 Gram alanlarında binlik ve pişmiş ağırlık uyarısı
1. Yeni tarif: su `1.200` g, pirinç `300` g; pişmiş ağırlık boş → önizleme. **Beklenen:** su 1200 g okunur (toplam 1500 g).
2. Pişmiş ağırlığa `1,2` yaz → Kaydet. **Beklenen:** "Pişmiş ağırlığı kontrol et" onayı: "Pişmiş ağırlık 1,2 g, malzemelerin
   toplamı 1500 g…". "Vazgeç" → kaydedilmez, form durur. "Yine de kaydet" → kaydedilir.
3. Pişmiş ağırlık `450` (toplamın tam %30'u) → uyarı YOK; `449` → uyarı VAR. `4.500` (tam 3 kat) → uyarı YOK; `4.501` →
   uyarı VAR.
4. Porsiyon sayısına `1.500` yaz. **Beklenen:** 1,5 porsiyon (porsiyon SAYISINDA nokta ondalıktır).

### 3.3 Tarif düzenleme
1. Malzeme gramı `12,34`, porsiyon `2,25` olan bir tarif kaydet. Düzenle → hiçbir şeye dokunmadan Kaydet.
   **Beklenen:** kutuda 12,3 / 2,3 görünür ama kayıt 12,34 / 2,25 kalır (100 g değeri değişmez; S2-06 düzeldi).
2. Aynı ekranda gramı `15` yap → Kaydet. **Beklenen:** 15 g kaydedilir.
