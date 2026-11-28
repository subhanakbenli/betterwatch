# Kalori verisi: kaynaklar, lisanslar, üretilen tablo

Tarih: 2026-11-28 · Hazırlayan: araştırmacı (Claude)

Durum etiketleri:
- **DOĞRULANDI**: birincil kaynağı okudum, bağlantısı verildi.
- **KISMEN**: dolaylı kanıt var.
- **DOĞRULANMADI**: tahmin ya da bulunamadı.

## 1. Kısa sonuç

- **Gömülü tablo üretildi:** `veri/islenmis/foods.json`, 6.534 kayıt, 2,94 MB (gzip ile 0,31 MB). Tüm kayıtlarda 100 g başına kcal, protein, karbonhidrat ve yağ var; lif çoğunda var. 4.689 kayıtta porsiyon listesi var.
- **Temel veri USDA FoodData Central (CC0).** Yalnız genel/ham gıdalar alındı, markalı ürünler atıldı. En çok kullanılacak 354 USDA gıdasına **elle Türkçe ad** verildi; geri kalan ~6.000 kayıt İngilizce adla duruyor.
- **Hazır Türk yemekleri** açık lisanslı üç kaynaktan seçildi:
  - Almanya BLS 4.0 (CC BY 4.0): 34 kayıt, ör. ayran, lahmacun, döner, kırmızı mercimek çorbası, beyaz peynir.
  - İngiltere CoFID 2021 (OGL v3): 18 kayıt, ör. döner eti, şiş, baklava, lokum, cacık.
  - USDA FNDDS: 38 kayıt, ör. dolmalar, mercimek çorbası, Türk kahvesi.
  - Bunlar yabancı tariflerdir: Türk ev yemeğinden farklı olabilir.
- **Lisansı temiz, hazır bir Türk ev yemekleri tablosu yok.** TürKomp yazılı izin istiyor. GitHub'daki küçük listeler ya lisanssız ya da kaynaksız.
  - Bu boşluk için **52 Türk yemeği tarif üzerinden hesaplandı**. Malzeme gramları **varsayım**; her sayı kaynaklı malzeme kayıtlarından hesaplandı. Ezberden kalori yazılmadı.
- **Türkçe porsiyonlar:**
  - "su bardağı / çay bardağı / yemek kaşığı / tatlı kaşığı / çay kaşığı" gramları, USDA'nın cup/tbsp/tsp gramlarından hacim oranıyla hesaplandı.
  - Resmi bir "1 su bardağı = X mL" tanımı **bulunamadı**. 200 mL varsayıldı ve ayar dosyasından değiştirilebilir.
  - Yemek porsiyonları (kepçe, kase, standart porsiyon) TÜBER 2022'den kaynak gösterilerek alındı. "1 tabak" ve "1 adet" gramları varsayım.

## 2. Kaynak karşılaştırması

| Kaynak | Lisans (durum) | Kapsam / biçim | Türk yemeği var mı | Karar |
|---|---|---|---|---|
| **USDA FoodData Central**: Foundation (2026-10-29), SR Legacy (2018-04), FNDDS 2021-2023 (sürüm 2024-10-31) | **CC0 1.0, kamu malı** (DOĞRULANDI: [api-guide "Licensing"](https://fdc.nal.usda.gov/api-guide/): "in the public domain and they are not copyrighted. They are published under CC0 1.0"). Atıf zorunlu değil, istenir. | 424 + 7.793 + 5.432 gıda; JSON/CSV toplu indirme; cup/tbsp/adet porsiyon gramları var | Az: baklava, dolmalar, biber dolması, mercimek çorbası, şiş, humus, falafel, tabule, Türk kahvesi | **KULLANILDI** (temel malzeme tablosu + 38 yemek) |
| **BLS 4.0**, Almanya, Max Rubner-Institut (2025-12) | **CC BY 4.0** (DOĞRULANDI: [blsdb.de/download](https://www.blsdb.de/download): "Die Nutzung ist unter der Lizenz CC BY 4.0 … gestattet. Bei Verwendung ist das Max Rubner-Institut als Herausgeber zu nennen."). Atıf zorunlu. | 7.140 gıda, 138 besin öğesi, Almanca + İngilizce ad, xlsx. Porsiyon yok. | **Var** (Almanya'daki Türk mutfağı): ayran, lahmacun (3 çeşit), döner (dana, tavuk, vejetaryen), tavuk döner eti, kırmızı mercimek çorbası, baklava, falafel, humus, bulgur pilavı, pilav, sütlaç, Türk kahvesi, beyaz peynir (inek, salamura), hellim, pide ekmeği | **KULLANILDI** (34 seçilmiş kayıt) |
| **CoFID 2021**, İngiltere (McCance & Widdowson) | **Open Government Licence v3.0** (DOĞRULANDI: [gov.uk yayın sayfası](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) "All content is available under the Open Government Licence v3.0, except where otherwise stated". Kullanım kılavuzu PDF'inde de OGL v3 bağlantısı ve "© Crown copyright 2021" var). Atıf zorunlu. FN-BRI'nin arama aracı/API'si ayrı ve CC BY-NC-SA lisanslı (KISMEN, onu kullanmadık). | 2.887 gıda, xlsx | **Var**: döner eti (kuzu), döner ve şiş pide arası, şiş kebap, baklava, yaprak sarma, biber dolması, lokum, cacık/tzatziki, köfte, irmik helvası, musakka, bamya | **KULLANILDI** (18 seçilmiş kayıt) |
| **TürKomp**, Tarım ve Orman Bak. / TÜBİTAK | **Tüm hakları saklı** (DOĞRULANDI: [useofdata](https://turkomp.tarimorman.gov.tr/useofdata): "Gıda ve Yem Kontrol Merkez Araştırma Enstitüsü'nün yazılı izni olmaksızın … kopyalanamaz, yeniden üretilemez, çoğaltılamaz"; ticari olmayan paylaşıma şartlı izin var ama "hiç bir yerinde … değişiklik yapılamaz"; ticari kullanım ücretli, 2026 tarifesi yıllık 3.052 TL'den başlıyor). Ana sayfa: "izinsiz kopyalanması ve dağıtılması yasaktır". | ~645 gıda, laboratuvar ölçümü. Yalnız web arayüzü; toplu indirme/API bulunamadı. | Var (en iyi Türk verisi) | **KULLANILMADI.** Uygulamaya gömmek için Enstitü'den yazılı izin gerekir. Kullanıcı elle bakıp değer girebilir. |
| **Open Food Facts** | **ODbL 1.0** (veritabanı) + DbCL (içerik) + CC BY-SA (görseller) (DOĞRULANDI: [terms-of-use](https://world.openfoodfacts.org/terms-of-use); atıf + "Share Alike: Derivative works must be shared under the same conditions") | Barkodlu paketli ürünler; Türkiye ≥10.000 ürün (KISMEN, sayım kesin değil). Tam döküm CSV.gz 1,54 GB. | Paketli ürünler (ayran, yoğurt, bisküvi…) | **İNDİRİLMEDİ** (1 GB sınırı aşılıyor, gereksiz). Çalışma anında barkod API'si önerilir (bkz. §8). |
| **TÜBER 2022**, Sağlık Bak. HSGM | **Tüm hakları saklı**; "Kaynak gösterilmeksizin alıntı yapılamaz. Kısmen dahi olsa alınamaz, çoğaltılamaz" (DOĞRULANDI, PDF s.4). Tablolarının kaynağı TürKomp/BEBİS (s.258). | Porsiyon/ölçü rehberi (PDF, 71 MB) | Standart porsiyon gramları | **Yalnız birkaç porsiyon gramı, kaynak gösterilerek alıntılandı** (~15 sayı, s.253-256, 286, 296). TÜBER'in besin tabloları (Ek 2.3) alınmadı. |
| Hacettepe / SB "Yemek ve Besin Fotoğraf Kataloğu" | DOĞRULANMADI. Resmi ücretsiz çevrimiçi kopya bulunamadı; basılı kitap. | Porsiyon gramları | — | **KULLANILMADI** |
| FAO/INFOODS | Global veritabanları yalnız ham baklagil/balık içeriyor, Türk yemeği yok. FAO 1982 Near East tablosu "All rights reserved". FAO genel şartları ticari olmayan kullanıma atıfla izin veriyor (DOĞRULANDI: [fao.org terms](https://www.fao.org/contact-us/terms/en/)). | — | Hayır | **KULLANILMADI** |
| GitHub `behlulakdag/liftlog` PR #12 | **Lisans dosyası yok** = tüm hakları saklı (DOĞRULANDI, API `license: null`) | 105 kayıt; yalnız kcal + protein (karbonhidrat/yağ yok). Kaynak beyanı: "rounded approximations from common nutrition tables". PR "Generated with Claude Code". | Var | **KULLANILMADI** (lisanssız, kaynaksız) |
| GitHub `turhanGoksu/astra-nutrition` | Kod **Apache-2.0**; veri USDA kökenli (CC0) (DOĞRULANDI: LICENSE + README) | 158 gıda, 23 tarif tabanlı Türk yemeği, porsiyonlar; lif yok | Var (tarif tabanlı) | Kullanılmadı ama **tek temiz alternatif**. Bizim yöntemimizle aynı (USDA malzemeden hesap). |
| GitHub `Jamil226/PC2FoodNet-Paper` | README'de "MIT" rozeti var ama **LICENSE dosyası yok** (DOĞRULANDI) | 40 yemek; değerler yuvarlak ve kaynaksız, 4/4/9 ile neredeyse birebir tutuyor (üretilmiş olabilir, çıkarım) | Var | **KULLANILMADI** |
| GitHub `mtaiea/kaloriokut` | Lisans yok; README: "The source code is private" | Veri yok | — | **KULLANILMADI** |
| Hugging Face | `mmkocak/turkish-recipes-175K`: kartta Apache-2.0, ama kazınmış içerik; besin porsiyon başına ve çoğu boş. Diğerleri görsel/QA verisi. (DOĞRULANDI: kartlar) | — | Tarif metni | **KULLANILMADI** (lisans kökeni şüpheli, 100 g değeri yok) |

Not: GitHub/HF/FAO/TÜBER/OFF kontrollerini bir alt ajan birincil kaynaklardan yaptı. Ham çıktısı `/tmp/kaynak-arastirma/` altında (geçici).

## 3. İndirilen dosyalar (`veri/ham/`, git dışı)

| Yol | Boyut | Kayıt | Not |
|---|---|---|---|
| `veri/ham/usda-fdc/FoodData_Central_foundation_food_json_2026-10-29.json` | 9,3 MB (zip 0,7 MB) | 424 | Analitik, en güncel |
| `veri/ham/usda-fdc/FoodData_Central_sr_legacy_food_json_2018-04.json` | 211 MB (zip 13 MB) | 7.793 | Dondurulmuş (2018), en geniş |
| `veri/ham/usda-fdc/surveyDownload.json` (FNDDS) | 66 MB (zip 3,8 MB) | 5.432 | ABD yemekleri + ev ölçüleri |
| `veri/ham/bls/BLS_4_0_2025_DE.zip` → `BLS_4_0_2025_DE/BLS_4_0_Daten_2025_DE.xlsx` | 14 MB | 7.140 | + `BLS_4_0_Components_DE_EN.xlsx`, `BLS_4_0_Dokumentation_DE.pdf` |
| `veri/ham/cofid/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx` | 4,6 MB | 2.887 | + kullanım kılavuzu PDF (0,8 MB) |

- xlsx dosyaları yanlarındaki `xlsx/`, `daten-xlsx/` ve `comp-xlsx/` klasörlerine açıldı; betik XML'i doğrudan okur.
- Toplam disk kullanımı ~450 MB.
- Hiçbir dosyadan kod çalıştırılmadı.
- Yeniden indirmek için: `bash veri/betikler/indir.sh`. BLS indirme bağlantısı oturum jetonu istediği için betik önce indirme sayfasını açıyor.

## 4. Üretilen tablo: `veri/islenmis/foods.json`

**Biçim:** tek JSON dosyası, `{ meta, foods[] }`, sıkıştırılmamış (minified). Şunun için JSON seçildi:
- Expo tarafında ilk açılışta sqlite'a toplu yüklemek basit.
- Boyut küçük (2,94 MB; APK içinde sıkıştırılınca ~0,3 MB).
- Geliştirici isterse derleme anında `.db` dosyasına çevirebilir.

### Şema (her kayıt)

| Alan | Tip | Açıklama |
|---|---|---|
| `id` | string | Kalıcı kimlik. Biçimleri: `usda-<fdcId>`, `bls-<BLS kodu>`, `cofid-<food code>`, `tarif-<ad>` |
| `name` | string | Gösterilecek ad (Türkçe varsa Türkçe) |
| `nameLang` | `"tr"`\|`"en"` | `name`'in dili. `en` = çevrilmemiş USDA kaydı. |
| `nameEn` | string\|null | Kaynaktaki İngilizce ad (aramada kullanılmalı) |
| `aliases` | string[] | Türkçe eş adlar; BLS için Almanca ad da burada |
| `group` | string\|null | USDA kategori adı (İngilizce) |
| `kind` | `"ingredient"`\|`"dish"` | Malzeme ya da hazır yemek |
| `per100g` | object | `kcal`, `protein`, `carbs`, `fat`, `fiber` (null = bilinmiyor), `alcohol` (yalnız > 0 ise). Birimler kcal ve g. |
| `source` | object | `db` (`usda-foundation`, `usda-sr-legacy`, `usda-fndds-2021-2023`, `bls-4.0`, `cofid-2021`, `tarif-hesabi`) ve kaynaktaki `id`. USDA'da ayrıca `ndb`, BLS'de `nameDe`. |
| `portions` | `{name, grams, src}[]` | Türkçe porsiyon adı + gram + kaynak kodu (bkz. §5.4) |
| `estimate` | object (yalnız tarif) | `type:"recipe"`, `recipe[{id,g}]`, `evaporationG`, `cookedWeightG`, `basis` (varsayım metni). **Arayüzde "tarif tabanlı tahmin" diye işaretlenmeli.** |
| `notes` | string[] (isteğe bağlı) | Kayda özgü uyarılar (ör. lif SR'den alındı, kaynakta "<LOD") |

`meta` içinde şunlar var:
- `measuresMl`: kullanılan bardak ve kaşık mL değerleri.
- `sources`: lisans + atıf metinleri. "Hakkında" ekranında gösterilmeli.
- `counts`: kayıt sayıları.

### Sayılar

| | Kayıt |
|---|---|
| Toplam | **6.534** |
| USDA malzeme (Foundation 370 + SR Legacy 6.022) | 6.392 (354'ü Türkçe adlı) |
| USDA FNDDS yemek (seçilmiş) | 38 |
| BLS 4.0 (seçilmiş) | 34 |
| CoFID 2021 (seçilmiş) | 18 |
| Tarif tabanlı Türk yemeği | 52 |
| Türkçe adlı toplam | 496 |
| Porsiyonu olan | 4.689 (9.414 porsiyon satırı) |
| Elenen USDA kaydı (markalı + bebek maması + fast food + restoran + Amerikan yerli yemekleri) | 1.582 |
| Enerjisi olmayan Foundation kaydı (atıldı; varsa aynı NDB'li SR kaydı kaldı) | 50 |

### 5 örnek kayıt (porsiyonlar ve tarif kısaltıldı)

```json
{"id":"tarif-mercimek-corbasi","name":"Mercimek çorbası (kırmızı mercimek, ev usulü)","nameLang":"tr","nameEn":null,"aliases":["mercimek çorbası","çorba"],"group":null,"kind":"dish","per100g":{"kcal":58,"protein":2.8,"carbs":7.5,"fat":1.4,"fiber":1.5},"source":{"db":"tarif-hesabi","id":"mercimek-corbasi"},"portions":[{"name":"1 standart porsiyon (¾ kupa, 180 mL)","grams":180,"src":"tuber-2022-s253"},{"name":"1 küçük kase (240 mL)","grams":240,"src":"tuber-2022-s253"}],"estimate":{"type":"recipe","recipe":[{"id":"usda-ndb:16144","g":190},{"id":"usda-ndb:11282","g":100},"…"],"evaporationG":300,"cookedWeightG":1813,"basis":"VARSAYIM: tipik Türk ev tarifi …"}}
{"id":"bls-Y9A1070","name":"Lahmacun, sade (Almanya tarifi)","nameLang":"tr","nameEn":"Lahmacun unfilled","aliases":["lahmacun","Türkische Pizza (Lahmacun) ungefüllt"],"group":null,"kind":"dish","per100g":{"kcal":218,"protein":9.7,"carbs":22,"fat":9.4,"fiber":2.6},"source":{"db":"bls-4.0","id":"Y9A1070","nameDe":"Türkische Pizza (Lahmacun) ungefüllt"},"portions":[{"name":"1 adet","grams":120,"src":"varsayim"}]}
{"id":"cofid-19-539","name":"Döner eti, kuzu (yalnız et, İngiltere)","nameLang":"tr","nameEn":"Doner kebabs, meat only","aliases":["döner","et döner"],"group":null,"kind":"dish","per100g":{"kcal":377,"protein":23.5,"carbs":0,"fat":31.4,"fiber":0},"source":{"db":"cofid-2021","id":"19-539"},"portions":[{"name":"1 porsiyon (yalnız et)","grams":150,"src":"varsayim"}],"notes":["carbs: CoFID monosakkarit eşdeğeri (kullanılabilir karbonhidrat)"]}
{"id":"usda-2708044","name":"Baklava (ABD)","nameLang":"tr","nameEn":"Baklava","aliases":["baklava"],"group":"Cakes and pies","kind":"dish","per100g":{"kcal":440,"protein":6.6,"carbs":35.1,"fat":29.3,"fiber":2.5},"source":{"db":"usda-fndds-2021-2023","id":"2708044","foodCode":"53441110"},"portions":[{"name":"1 dilim (orta)","grams":33,"src":"tuber-2022-s296 türetilmiş (3 adet = 75-120 g, ortası ~100 g)"},{"name":"1 parça","grams":80,"src":"usda-fndds"}]}
{"id":"usda-173746","name":"Kuru fasulye (beyaz), haşlanmış","nameLang":"tr","nameEn":"Beans, navy, mature seeds, cooked, boiled, without salt","aliases":["haşlanmış kuru fasulye"],"group":"Legumes and Legume Products","kind":"ingredient","per100g":{"kcal":140,"protein":8.2,"carbs":15.5,"fat":0.6,"fiber":10.5},"source":{"db":"usda-sr-legacy","id":"173746","ndb":16038},"portions":[{"name":"1 su bardağı","grams":153.9,"src":"usda-cup→tr"},{"name":"1 çay bardağı","grams":76.9,"src":"usda-cup→tr"}]}
```

## 5. İşleme kuralları (betik `veri/betikler/uret.mjs`)

### 5.1 USDA seçimi ve birleştirme

- **Elenen kategoriler:** SR Legacy ve Foundation'da Baby Foods, Fast Foods, Restaurant Foods ve American Indian/Alaska Native Foods.
- **Markalı ürünler** üç kuralla elenir:
  - açıklamada 3+ harfli büyük harfli sözcük (USDA, NFS hariç; ör. "CHOBANI", "KRAFT"),
  - ®/™ işareti,
  - bilinen marka önekleri (Pillsbury, Kraft…).
  - Kontrol: kalan kayıtlarda büyük harfli tek sözcük "NFS" (marka değil).
- **Foundation ile SR Legacy aynı NDB numarasını taşıyorsa** (212 çift) güncel olan Foundation kullanılır ve iki porsiyon listesi birleştirilir.
- **Foundation'da lif yoksa** aynı NDB'li SR Legacy kaydının lifi alınır; kayda not düşülür.
- **FNDDS'ten yalnız seçilmiş 38 yemek alınır.** Liste: `veri/betikler/secilen-kayitlar.json`.

### 5.2 Enerji ve makrolar

- **kcal:** her kaynağın kendi değeri, yeniden hesaplanmadı.
  - USDA'da sıra: 1008 "Energy", yoksa 2048 (Atwater Specific), yoksa 2047 (General).
  - BLS'de `ENERCC`, CoFID'de `KCALS`.
- **Karbonhidrat, Türkiye/AB etiketindeki gibi "kullanılabilir karbonhidrat" (lif hariç) olarak verildi:**
  - USDA "Carbohydrate, by difference" lifi içerir. Bu yüzden `carbs = fark yöntemi − lif` alındı.
  - Lif bilinmiyorsa fark yöntemi değeri kaldı ve kayda `notes` düşüldü.
  - Etlerde kaynaktaki küçük negatif fark değerleri (−0,1 ile −0,7 g arası, ölçüm gürültüsü) 0'a çekildi.
  - BLS `CHO` zaten kullanılabilir karbonhidrat.
  - CoFID `CHO` monosakkarit eşdeğeri olarak verilir (kullanılabilir karbonhidrat; nişastada ~%10 yüksek görünür).
- **Lif:**
  - USDA'da 1079 alındı. 2033 (AOAC 2011.25) **kullanılmadı**: dirençli nişastayı da sayıyor (çiğ patateste 14,9 g).
  - BLS'de `FIBT`; CoFID'de AOAC, yoksa NSP.
  - BLS'deki "<LOD" (ölçüm sınırı altı) 0 alındı ve not düşüldü.
- **Alkol** yalnız 0'dan büyükse yazıldı (rakı, şarap ve biranın kalorisini açıklar).

### 5.3 Türkçe adlar

- **Elle çeviri:** 354 USDA gıdası (Claude, 2026-11-28). Liste `veri/betikler/turkce-adlar.json`, NDB numarasıyla eşleşir.
  - Seçim ölçütü: Türk mutfağında en sık kullanılan temel gıdalar (süt ürünleri, yumurta, tahıl, baklagil, sebze, meyve, kuruyemiş, et, balık, yağ, şeker, içecek, baharat).
  - Her birinde arama için eş adlar var (ör. "Süt, tam yağlı" ↔ "inek sütü", "süt").
- **BLS, CoFID ve FNDDS'ten seçilen 90 kaydın** adları da elle verildi. Yabancı tarifler adda belirtildi: "(Almanya tarifi)", "(İngiltere)", "(ABD)".
- **Kalan ~6.000 USDA kaydı İngilizce kaldı** (`nameLang: "en"`). Arama hem `name`, `aliases` hem de `nameEn` üzerinde yapılmalı.
- **Çeviri eşleşmeleri:**
  - "Beyaz peynir" için en yakın kayıt **BLS M052000** (inek sütü salamura peynir). USDA "Cheese, feta" ABD feta'sıdır.
  - "Pekmez" için Türk pekmezi verisi yok. USDA "Molasses" (melas) "Pekmez benzeri (melas)" adıyla eşlendi.
  - Sucuk, kaşar, tulum, tarhana için açık lisanslı veri **bulunamadı**.

### 5.4 Porsiyonlar

Türk ev ölçüleri (`veri/betikler/porsiyon-olculeri.json` → `olcuMl`):

| Ölçü | mL | Dayanak |
|---|---|---|
| su bardağı | 200 | **VARSAYIM.** Resmi tanım bulunamadı. TÜBER 2022 s.252: su bardakları 200-560 mL arasında değişiyor. |
| çay bardağı | 100 | KISMEN. TÜBER s.71'de geçerken "1 çay bardağı (100 mL)". |
| yemek kaşığı | 15 | VARSAYIM (metrik). TÜBER s.252'ye göre gerçek kaşıklar 10-12 mL'ye inmiş. |
| tatlı kaşığı | 10 | VARSAYIM |
| çay kaşığı | 5 | VARSAYIM (metrik) |

**Gram hesabı:**
- USDA'da "1 cup = X g" olan kayıtta: `su bardağı gramı = X × 200 / 236,588` (ABD cup'ı 236,588 mL). tbsp (14,787 mL) ve tsp (4,929 mL) için de aynı oran kullanıldı.
- USDA "medium/large/slice/piece" porsiyonları "1 adet, orta boy", "1 dilim" gibi çevrildi.
- Ons, pound, kutu, paket gibi ABD ambalaj ölçüleri atıldı.
- `src` değerleri:
  - `usda`: gram USDA'dan aynen.
  - `usda-cup→tr`: hacim dönüşümü.
  - `usda-fndds`: FNDDS'ten aynen.
  - `tuber-2022-sNNN`: TÜBER sayfası.
  - `varsayim`: kaynaksız tahmin.

**Yemek porsiyonları (TÜBER 2022, kaynak gösterilerek):**

| Yemek | Ölçü | Gram / hacim |
|---|---|---|
| Kuru baklagil yemeği | 1 standart porsiyon = 2 küçük kepçe | 130 g |
| Pilav | 1 silme orta kepçe | 90-110 g (100 alındı) |
| Makarna | 1 silme orta kepçe | 75 g |
| Sebze yemeği | 2 silme orta kepçe | 150 g |
| Çorba | standart porsiyon / küçük kase / büyük kase | 180 / 240 / 480 mL |
| Köfte | 4 adet, pişmiş | 80 g |
| Ekmek | 2 ince dilim | 50 g |
| Ayran | 1 büyük bardak | 350 mL |
| Beyaz peynir | 2 kibrit kutusu | 60 g |
| Baklava | 3 adet | 75-120 g |

- **Dikkat:** TÜBER'in "standart porsiyonu" diyet değişim birimidir; gerçek bir tabaktan küçüktür.
- Bu yüzden ayrıca "1 tabak" eklendi: baklagil ve sebze 250 g, pilav ve makarna 200 g. Bu değerler **varsayım**.
- Adet ağırlıkları da **varsayım**: dolma 25 g, biber dolması 110 g, lahmacun 120 g, döner dürüm 350 g, simit 100 g.

## 6. Türk yemekleri: durum ve çözüm

**Hazır yemek olarak bulunanlar (yabancı tarif):**

| Yemek | Kaynak |
|---|---|
| Döner | BLS dana, BLS tavuk, CoFID kuzu et, CoFID pide arası, FNDDS gyro |
| Lahmacun | BLS (3 çeşit) |
| Baklava | BLS, CoFID, FNDDS |
| Mercimek çorbası | BLS (2), CoFID, FNDDS |
| Yaprak sarma | CoFID, FNDDS (2) |
| Biber dolması | CoFID, FNDDS (2), BLS bulgurlu |
| Patlıcan dolması | BLS |
| Musakka | BLS, CoFID |
| Ayran | BLS |
| Cacık | CoFID, FNDDS |
| Köfte | CoFID |
| İrmik helvası | CoFID |
| Lokum | CoFID |
| Şiş | CoFID, FNDDS |
| Pilav / bulgur pilavı | BLS, FNDDS |
| Sütlaç | BLS, FNDDS |
| Ispanaklı börek | BLS, FNDDS |
| Falafel, humus | birkaç kaynak |
| Türk kahvesi | BLS, FNDDS |

**Bulunmayanlar** (hiçbir açık kaynakta yok): kuru fasulye (Türk usulü), karnıyarık, menemen, simit, Türk usulü börekler, mantı, ezogelin, yayla çorbası, kısır, mercimek köftesi, imam bayıldı, aşure, tarhana, iskender, Adana kebap.

**Çözüm: tarif tabanlı hesap** (`veri/betikler/tarifler.json`, 52 yemek):

1. Her tarif malzeme listesi + gram + pişirmede kaybolan su (`buharlasmaG`) olarak yazıldı.
2. Malzemeler USDA kayıtlarına NDB numarasıyla bağlı (`usda-ndb:16038` gibi). Su ve tuz 0 kcal sayılır.
3. Hesap şöyle: `100 g değeri = Σ(malzeme 100 g değeri × gram/100) × 100 / (toplam gram − buharlaşma)`.
4. **Malzeme gramları ve su kaybı VARSAYIMDIR.** Tipik ev tarifi olarak Claude yazdı; bir yemek kitabından alınmadı. Her kaydın `estimate.basis` alanında bu yazıyor. Kızartmada emilen yağ gibi kritik varsayımlar ayrıca not edildi.
5. **Ezberden yazılmış kalori yok.** Her sayı malzeme tablosundan hesaplandı.

Tarif listesi (kcal/100 g, hesaplanan):

| Grup | Yemekler |
|---|---|
| Baklagil yemekleri | kuru fasulye 123, etli kuru fasulye 131, nohut 144, yeşil mercimek 113, barbunya 129 |
| Çorbalar | mercimek 58, ezogelin 58, yayla 51, domates 39 |
| Pilav ve makarna | pirinç pilavı 169, şehriyeli 173, bulgur pilavı 119, salçalı makarna 189, kısır 165, mercimek köftesi 171 |
| Patlıcan yemekleri | karnıyarık 110, imam bayıldı 110, musakka 106 |
| Dolma ve sarma | biber dolması 99, zeytinyağlı yaprak sarma 166, etli yaprak sarma 142, lahana sarması 96 |
| Sebze yemekleri | taze fasulye 98, ıspanak 87, pırasa 133, türlü 75, kabak 78, bamya 73, patates yemeği 106 |
| Yumurta ve et | menemen 104, ızgara köfte 280, tavuk sote 123, tas kebabı 153 |
| Hamur işleri | lahmacun 196, kıymalı pide 234, su böreği 286, kol böreği 323, sigara böreği 407, simit 322, poğaça 358 |
| Tatlılar | baklava 389, sütlaç 130, muhallebi 132, irmik helvası 286, aşure 129 |
| Meze, salata, içecek | cacık 56, ayran 38, çoban salata 54, piyaz 133, haydari 158 |
| Diğer | mantı 170, patates kızartması 216 |

- **Belirsizlik büyük; tarifler arası fark gerçek bir farktır.** Ör. mercimek çorbası: bizim tarif 58, BLS 91, CoFID 121 kcal/100 g. Fark su ve yağ oranından geliyor.
- Uygulama kullanıcının kendi tarifini (malzeme + gram) girip aynı formülle hesaplatabilmeli. En doğru sonuç bu yolla alınır.

## 7. Denetim (`node veri/betikler/denetle.mjs --liste`)

| Kontrol | Sonuç |
|---|---|
| kcal/protein/karbonhidrat/yağdan biri boş | 0 (1. turda 1 idi: `bls-N630000` çay; kaynakta "TR" = eser, artık 0 okunuyor, bkz. §10) |
| Lif boş (bilinmiyor) | 456 (çoğu et, balık, yağ: USDA lifi boş bırakmış) |
| Negatif değer | 0 (9 Foundation et/balık kaydında karbonhidrat −0,1 ile −0,7 arasıydı, 0'a çekildi) |
| P+K+Y+lif+alkol > 105 g/100 g | 0 |
| Makrolardan hesaplanan kcal (4P + 4K + 9Y + 2·lif + 7·alkol) ile yazan kcal arasında > %20 **ve** > 20 kcal sapma | **24**, hepsi USDA SR Legacy. Hepsi özel ürünler: stevia tozu (0 kcal yazılı), kakao tozu, yulaf/buğday/pirinç kepeği, sakız, düşük kalorili toz içecekler, kabartma tozu, guar gam, bazı kuru baharatlar. Neden: USDA'nın besine özgü Atwater faktörleri ve lif/şeker alkolü içeriği. Temel gıdalarda sapma yok. |
| Yinelenen id | 0 |
| Aynı ad | 1 ("Peanut butter, creamy": iki ayrı Foundation kaydı) |
| Aynı ad + aynı değerler | 0 |
| Gramı ≤ 0 olan porsiyon | 0 |
| Markalı ürün sızıntısı | 0 |

- Aynı yemeğin farklı kaynaklardan birden çok kaydı (ör. 4 baklava, 5 mercimek çorbası) **bilerek** duruyor. Adlarında kaynak ülke yazıyor.

## 8. Bilinen eksikler ve riskler

1. **Türk ev yemekleri ölçülmüş veri değil.** Kayıtlar ya yabancı tarif (BLS/CoFID/FNDDS) ya da varsayımlı tarif hesabı. Gerçek ölçülmüş Türk verisi (TürKomp) için Enstitü'den yazılı izin gerekir.
2. **Eksik Türk gıdaları:** sucuk, pastırma, kaşar, tulum, lor (yalnız ricotta/cottage), tarhana, Türk pekmezi, Türk yufkası (USDA "phyllo" kullanıldı), simit (yalnız tarif), künefe, kadayıf, tulumba, kumpir, iskender, Adana kebap, hünkâr beğendi.
3. **Su bardağı = 200 mL varsayımı.** Bardağa göre ±%20'den fazla sapabilir. Ayar dosyasından değiştirip betik yeniden çalıştırılabilir. Uygulamada kullanıcıya gram düzeltme imkânı verilmeli.
4. **Kızartma ve pişirme kayıpları** (emilen yağ, damlayan yağ, su kaybı) varsayım. Izgara köftede damlayan yağ su sayıldığı için kalori biraz yüksek çıkabilir.
5. **USDA SR Legacy 2018'de donduruldu.** Değerler eski ama hâlâ standart referans.
6. **CoFID karbonhidratı** monosakkarit eşdeğeri; diğer kaynaklarla birkaç gram fark doğabilir.
7. **TÜBER alıntısı** "kaynak gösterilerek alıntı" kapsamında tutuldu (yaklaşık 15 sayı). Rehberin tabloları kopyalanmadı. Yine de TÜBER "kısmen dahi olsa alınamaz" diyor; kullanıcı istemezse bu satırlar `porsiyon-olculeri.json`'dan silinebilir.
8. **Atıf yükümlülüğü:** BLS (CC BY 4.0) ve CoFID (OGL) için uygulamada atıf zorunlu. Metinler `meta.sources`'ta. USDA atıf istiyor ama zorunlu tutmuyor.

## 9. Open Food Facts (çalışma anı, barkod)

DOĞRULANDI: [API dokümanı](https://openfoodfacts.github.io/openfoodfacts-server/api/), [kullanım şartları](https://world.openfoodfacts.org/terms-of-use). Alt ajan canlı istekle denedi (HTTP 200).

- **Uç nokta:** `GET https://world.openfoodfacts.org/api/v2/product/{barkod}.json?fields=code,product_name,nutriments,serving_size`. Yanıtta `status: 1` = bulundu.
- **Alanlar:**
  - `nutriments["energy-kcal_100g"]`, `proteins_100g`, `carbohydrates_100g`, `fat_100g`, `fiber_100g`.
  - **Dikkat:** `energy_100g` kJ cinsindendir, kcal değil.
- **User-Agent:** özel bir User-Agent zorunlu: `AppName/Version (ContactEmail)`. Okuma için kimlik doğrulama yok.
- **Hız sınırı:** ürün okumada 15 istek/dk/IP, aramada 10 istek/dk/IP. "Yazdıkça ara" için kullanılmamalı. Mobil uygulamada sınır kullanıcı başına uygulanır.
- **Lisans (ODbL):** uygulamada OFF'a atıf ve bağlantı verilmeli. Cihazda önbelleğe alınan OFF verisi yeniden dağıtılırsa aynı lisansla paylaşılmalı. Kişisel tek kullanıcılı uygulamada pratik etki küçük; bu hukuki görüş değil.

## 10. SQA 1. tur sonrası düzeltmeler (2026-11-28)

Kaynak: `docs/sqa/bulgular.md` (V-01, V-02, V-03, B-01'in veri tarafı). Sayılar önceki `foods.json` ile yeni dosyanın
kayıt kayıt karşılaştırmasından (id ile) ve `uret.mjs` çıktısından. **Kayıt kimlikleri, alan adları ve biçim değişmedi.**

### 10.1 Önce / sonra

| | Önce | Sonra |
|---|---|---|
| Kayıt | 6.534 | 6.534 (silinen 0, eklenen 0) |
| Yükleyicide atlanan (`parseCatalog` rejected) | 1 (`bls-N630000`) | **0**; dizin 6.534 kayıt |
| Porsiyonu olan kayıt / porsiyon satırı | 4.689 / 9.414 | 4.577 / 9.239 |
| Porsiyonu değişen kayıt | | 216 (silinen satır 198, eklenen 23) |
| Eş adı değişen kayıt | | 164 (kaldırılan 164 eş ad, eklenen 54) |
| Adı değişen kayıt | | 7 |
| Değeri değişen kayıt | | 1 (`bls-N630000` protein null → 0) |
| Türkçe adlı kayıt | 496 | 498 |
| Hacim porsiyonu > 1,5 g/mL | 9 satır, 5 kayıt | 0 |
| Aynı tam arama adı birden çok kayıtta (Türkçe ad/eş ad içeren) | 72 grup | 0 |

### 10.2 V-01: "1 cup, dry, yields" bardak sayılmış (DOĞRULANDI, kaynak dosyada)

- **Kök neden:** `uret.mjs` USDA porsiyonunun birim + niteleyici metnini (`measureUnit.name` + `modifier`, FNDDS'te
  `portionDescription`) `lib/porsiyon.mjs` `turkishPortions`'a veriyordu; o da metin "cup" ile başlıyorsa gramı
  236,6 mL'lik bardak sayıp 200 mL'ye ölçekliyordu. Niteleyicideki "dry, yields" (1 bardak KURU üründen çıkan pişmiş
  miktar), "with pits, yields", "in shell, edible yield" bakılmadan atılıyordu. Örnek SR Legacy 169700 Couscous,
  cooked: `cup, dry, yields` 528 g → "1 su bardağı" 446,3 g (doğrusu `cup, cooked` 157 g → 132,7 g).
- **Düzeltme** (`lib/porsiyon.mjs` `conversionMeasureReason`, `uret.mjs` `convertSourcePortion`):
  1. Bardak/kaşık ölçüsünde parantez DIŞINDA "yield(s)"/"makes" geçiyorsa alınmaz. Parantez içindeki not
     ("1/3 cup (makes 1 cup reconstituted milk)", "cup, fluid (yields 2 cups whipped)") ölçülen hacmin gramıdır, kalır.
  2. Bardak/kaşık ölçüsünde "dry/unprepared/uncooked/powder" var ve kaydın tanımı pişmiş/hazırlanmış
     ("cooked/prepared/boiled/brewed/reconstituted", "unprepared/uncooked/raw" değil) ise alınmaz.
  3. Adet ölçüsünde verim **kalır** ("1 ear yields 102 g" = bir koçanın yenen kısmı; adet porsiyonunun anlamı zaten bu).
     İki istisna: soyut "unit (yield from 1 lb …)" (ör. tavuk göğsünde "1 adet" = 52 g, 1 lb tavuktan çıkan göğüs eti;
     birimsiz "1 tavuk göğsü" bunu seçiyordu) ve meyve suyu kaydında "1 fruit yields" (bir meyvenin suyu, bir adet meyve
     suyu değil).
- **Taranan ham veri:** SR Legacy + Foundation + seçilen 38 FNDDS kaydı, katalogda porsiyon üretecek ölçüler. Elenen
  kaynak ölçüleri (`uret.mjs` çıktısı "bilerek alınmayan kaynak porsiyonları"): **200**; nedenine göre:
  - hacim + verim (yields): **9** ölçü, 9 USDA gıdası (couscous cooked, bulgur fat added [FNDDS], instant oats prepared,
    plums canned with pits, sweet/sour cherries with pits, walnuts in shell, sunflower kernels with hulls, boiled peanuts
    in shell). Katalogdaki etki **6 kayıt**: `usda-169700` Kuskus haşlanmış (446,3 g silindi), `usda-2708439` Bulgur yağlı
    pişmiş (583,3 g silindi), `usda-171662` instant yulaf (423,5 g silindi), `usda-168183` erik konservesi (154,7 g
    silindi); `usda-2346394` **Ceviz içi** "1 su bardağı" 23,7 g → 84,5 g (kabuklu cevizden çıkan iç yerine bardak dolusu
    iç; 1. turda yakalanmamıştı, yoğunluğu düşük olduğu için 1,5 g/mL testine takılmıyordu) ve `usda-174260` haşlanmış
    yer fıstığı 53,3 g → 152,2 g. Kalan 3'ü (vişne, kiraz, ay çekirdeği) Foundation kaydının kendi bardak ölçüsü önde
    olduğu için katalogda zaten görünmüyordu.
  - kuru/hazırlanmamış hacim, hazırlanmış kayıtta: **2** (`usda-171874` çikolatalı malt içeceği "cup dry mix" 98 g yerine
    artık "cup prepared" 251 g; `usda-170450` hazır karışım fırın patates "cup (unprepared)" 245 g silindi: etiket ile
    kayıt durumu çelişiyor, güvenilmez).
  - "unit (yield from …)": **182** ölçü (çoğu SR kümes hayvanı ve et).
  - meyve suyunda "fruit yields": **4** (portakal, limon, 2 greyfurt suyu).
  - Bu iki kural katalogda 185 kaydın yalnız "1 adet" satırını sildi.
  - yoğunluk > 1,5 g/mL: **3** satır (V-02, aşağıda).
- **Ek (birimsiz yazım için):** `COUNT_UNITS`'e almond, cucumber, eggplant (→ adet), wedge (→ dilim) eklendi. Etki:
  badem "1 adet" 1,2 g, salatalık "1 adet" 301 g, patlıcan "1 adet" 548 g (USDA 1¼ lb; Türk patlıcanı daha küçük
  olabilir), karpuz/kavun/domates/limon/feta/camembert "1 dilim".

### 10.3 V-02 ve genel yoğunluk denetimi

- `uret.mjs` artık bardak/kaşık porsiyonunda **yoğunluk > 1,5 g/mL** olanı almıyor (`dropImplausibleVolumes`) ve
  çıktıda listeliyor. Eşik gerekçesi: hacimce en yoğun yaygın gıdalar bal/pekmez (~1,4 g/mL; katalogda bal 1 su
  bardağı 286,6 g = 1,43) ve sofra tuzu (~1,2; USDA 1 çay kaşığı 6 g); 1,5 bunların üstünde kalan her şeyi kaynak
  tutarsızlığı sayar. Yağ ~0,92, un ~0,53, şeker ~0,8.
- Çıkarılan satırlar (gram ile girilebilir kalıyor): `usda-168777` chocolate mousse "1 su bardağı" 341,5 g ve "1 çay
  bardağı" 170,8 g (USDA "0,5 cup = 202 g", 1,71 g/mL); `usda-167681` toz içecek "1 çay kaşığı" 8,1 g (USDA "1 tsp = 8 g",
  1,62 g/mL). V-01 kayıtları zaten 10.2'deki kuralla düştü.
- `denetle.mjs` yeni satırlar: hacim porsiyonu sayısı (6.206), > 1,5 g/mL (0, hata), < 0,05 g/mL (34, incelenecek),
  "1 su bardağı" > 1,4 × "1 su bardağı, pişmiş" (0). **< 0,05 olan 34 satırın hepsini inceledim, hepsi gerçek:** dondurularak
  kurutulmuş frenk soğanı/pırasa/maydanoz/kırmızı biber (0,010-0,030), patlamış mısır (0,033-0,047; USDA 1 cup = 8 g),
  taze dereotu dalı (0,037).

### 10.4 V-03: `bls-N630000` (şekersiz çay)

- **Kaynakta DOĞRULANDI:** BLS 4.0 `BLS_4_0_Daten_2025_DE`, satır `N630000` "Schwarztee (Getränk)": `PROT625 Protein`
  = **"TR"**, `PROT625 Datenherkunft` = **"Spuren"** (eser miktar); `NT Stickstoff, gesamt` de "TR"/"Spuren". Yani değer
  boş değil, "eser". (1. turdaki rapor ve SQA "-" yazmıştı; ham hücre "TR".) Eski `parseLabNumber` yalnız "<LOD"/"<LOQ"'yu
  0 okuyordu, "TR"'yi tanımayıp null yapıyordu.
- **Karar:** "TR" de "<LOD" gibi 0 okunuyor ve kayda not düşülüyor (`notes`: `protein: kaynakta "TR"`). Aynı betik CoFID'in
  "Tr" (trace) değerini de zaten 0 okuyor. Kayıt tabloda kaldı, id değişmedi. Bu değişiklik başka hiçbir BLS kaydını
  etkilemedi (değeri değişen tek kayıt bu).
- Sonuç: zorunlu değeri boş kayıt 0; yükleyicide atlanan 0; dizin **6.534** kayıt.
- "çay" tam eş adı yalnız `usda-173227`'de (porsiyonlu USDA kaydı). `bls-N630000` ve şekerli çay `bls-N630600`'dan
  kaldırıldı ("şekerli çay" eş adı duruyor).

### 10.5 B-01 (veri tarafı): genel kelimelerin varsayılan kaydı

- **Yeni girdi:** `veri/betikler/varsayilan-kelimeler.json` (172 kelime + 8 "yok"). `uret.mjs` `applyDefaultWords` her
  kelimeyi yalnız seçilen kayda tam eş ad olarak verir (zaten adı/eş adıysa eklemez) ve aynı arama anahtarına sahip eş
  adları diğer kayıtlardan kaldırır; başka kaydın **adı** ya da İngilizce adı kelimeyle aynıysa hata verir. Arama
  anahtarı uygulamanınkiyle aynı (`lib/metin.mjs` = `src/domain/text.ts` `searchKey`: Türkçe küçük harf, İ/ı, harf
  indirgeme). Bu çalıştırmada başka kayıtlardan kaldırılan eş ad: 159.
- **Kural:** pişirilerek yenen gıdada varsayılan katkısız pişmiş/yenen hali (çiğ hali "…, çiğ" adıyla); Türkçede kuru
  ürünün ayrı adı olan pirinç/bulgur/mercimek/un/yulaf kuru hali (pişmişi pilav/çorba); bir ev yemeğiyle özdeşleşmiş
  kelimeler (kuru fasulye, taze fasulye, pırasa, kabak, bamya, ıspanak) o yemek.
- **Girdi değişiklikleri:** `turkce-adlar.json`'da 4 çiğ sebzenin adı "…, çiğ" yapıldı (taze fasulye, pırasa, ıspanak,
  bamya; adları kelimeyle aynı olduğu için yemeğe tam eşleşme verilemiyordu), 2 USDA kaydına Türkçe ad verildi
  (`usda-169484` "Dana eti, pişmiş (karışık parçalar, yağıyla)", NDB 13796; `usda-172161` "Dana kıyma, pişmiş (yağ
  oranı belirsiz)", NDB 23220; katalogda Türkçe adlı pişmiş dana eti/kıyma yoktu), `usda-171413` adı "Zeytinyağı
  (zeytin yağı)" (aşağıda "yağ").
- **Zorunlu seçimler:** "baklava", "falafel", "kefir" için başka kayıt seçilemez: `usda-2708044`, `usda-2707408`,
  `usda-2705394`'ün İngilizce adı (FNDDS) tam bu kelime ve İngilizce ad da taranıyor.
- **Bitişik/ayrık yazım** (koordinatör ek maddesi): katalogdaki Türkçe adları "…yağı/suyu/biber/çekirdeği/fıstığı/cevizi"
  için taradım; eklenenler: zeytin yağı, tere yağı, tereyağ, ayçiçekyağı, antepfıstığı, yerfıstığı, ayçekirdeği,
  hindistancevizi, kara biber, meyvesuyu, portakalsuyu, elmasuyu, madensuyu (fındık yağı, mısır yağı, maden suyu zaten
  vardı, varsayılan listesine kilitlendi). Uygulamanın yeni alt dizge düzeyiyle çıplak **"yağ"** araması (gerçek
  `src/domain/foodSearch.ts` ile denendi): 1. ayçiçek yağı (varsayılan), zeytinyağı **5.** (önce ilk 40'ta yoktu; asıl adda
  "yağ" ile başlayan kelime olmadığı için 49 "…yağı/yağlı/yağsız" kaydının arkasında kalıyordu, ad "Zeytinyağı (zeytin
  yağı)" yapıldı). Tereyağı "yağ" aramasında hâlâ ~51. (adı değiştirilmedi; "tereyağ"/"tere yağı" ile 1.).
- **Birimsiz yazım** ("1 X"): uygulama porsiyon/adet/tane/servis/su bardağı sırasıyla arıyor. Varsayılan kelimelerde
  denetim (`denetle.mjs --liste` son bölüm) şunları gösterdi ve `porsiyon-olculeri.json`'a "1 porsiyon (…)" satırı eklendi
  (gramı kaydın kendi ölçüsünden, `olcu` alanıyla; "porsiyon = o ölçü" eşlemesi varsayım, `src` "varsayim" → tahmini):
  tereyağı/zeytinyağı/ayçiçek/fındık/mısır yağı/margarin/bal/salça "1 su bardağı" (184-287 g) → "1 yemek kaşığı";
  sarımsak 115 g → 1 diş 3 g; tuz 247 g → 1 çay kaşığı 6,1 g; çay su bardağı 200 g → "1 porsiyon (1 ince belli çay
  bardağı, 100 mL)".
- **Kalan, düzeltmediğim birimsiz sonuçlar** (kaynaklı gram yok ya da kod tarafı): "1 ekmek" / "yarım ekmek" = TÜBER
  standart porsiyon 50 g / 25 g (Türkçede "yarım ekmek" yarım somundur; somun/adet porsiyonu yok, kaynaklı somun gramı
  bulamadım); "1 hindi" = 1 göğüs 1.413 g (USDA bütün hindi göğsü); "1 somon" = 1 fileto 356 g; "1 ceviz"/"1 kaju"/
  "1 pirinç"/"1 un" su bardağı (adet ölçüsü yok); "1 tavuk" = 1 su bardağı doğranmış 118 g. Uygulamada birimsiz
  miktarda su bardağına düşmek enerji yoğun gıdalarda yanıltıcı; kod tarafında değerlendirilmeli.

**Varsayılan kelime tablosu** (`varsayilan-kelimeler.json`'dan; "EMİN DEĞİLİM" yazanlar kullanıcıya sorulmalı):

| Kelime | Kayıt | Gerekçe |
|---|---|---|
| peynir | `bls-M052000` | Türkiye'de çıplak 'peynir' = inek sütü salamura beyaz peynir (kahvaltı peyniri); BLS ölçümü. |
| beyaz peynir | `bls-M052000` | Türk beyaz peynirinin çoğu inek sütünden salamura; koyun/feta ayrı kayıtta. |
| feta | `bls-M012200` | Feta koyun/keçi sütünden yapılır; BLS koyun feta kaydı. |
| kaşar benzeri | `usda-170850` | Katalogda kaşar YOK; 'kaşar' yazana en yakın tür olarak pasta filata provolone (351 kcal) 'benzeri' etiketiyle gelir, tam eş ad değil. |
| süt | `usda-746782` | Varsayılan süt tam yağlı inek sütü (%3,25); yarım/az yağlı ayrı adla. |
| yoğurt | `usda-2259793` | Ev ve market yoğurdunun çoğu tam yağlı sade yoğurt. |
| ayran | `bls-M2S8300` | Ölçülmüş kaynak kaydı (BLS tuzlu ayran) tarif tahminine tercih edildi; değerler aynı düzeyde (39/38 kcal). |
| kefir | `usda-2705394` | İngilizce adı tam 'Kefir' olduğu için başka kayıt öne geçemez; sade kefir, porsiyonlu. |
| lor | `usda-2346384` | Lor/çökelek tipi taze peynir; ricotta yağlı (157 kcal), lor değil. |
| hellim | `bls-M524500` | Pişirilmemiş hellim; ızgara hali 'hellim peyniri, ızgara' adıyla. |
| tereyağı | `usda-173430` | Kahvaltılık ve mutfak tereyağı çoğunlukla tuzsuz; kalori tuzluyla aynı (717). |
| tereyağ | `usda-173430` | 'tereyağı' ile aynı (kısa yazım). |
| tere yağı | `usda-173430` | Ayrık yazım. |
| yumurta | `usda-173424` | Yenen hali: yağ eklenmemiş pişmiş (haşlanmış) yumurta; çiğ yumurta yenmez, sahanda/omlet yağ katar ve ayrı adla bulunur. 1 adet ~50 g. |
| omlet | `usda-2707200` | Türk evinde omlet yağda yapılır; USDA sade omlet kaydında yağ miktarı belirsiz. |
| menemen | `tarif-menemen` | Türk ev tarifi; ABD 'domatesli yumurta' kayıtları benzeri. |
| ekmek | `usda-2758993` | Çıplak 'ekmek' = beyaz (francala tipi) fabrika ekmeği; TÜBER dilim porsiyonlu. |
| beyaz ekmek | `usda-2758993` | Aynı kayıt. |
| tam buğday ekmeği | `usda-2758994` | Adıyla aynı kayıt. |
| simit | `tarif-simit` | Tek simit kaydı (ev tarifi tahmini). |
| poğaça | `tarif-pogaca` | Tek poğaça kaydı (peynirli). |
| pide | `tarif-kiymali-pide` | Öğün olarak yazılan 'pide' çoğunlukla kıymalı pide; ekmek olan 'pide ekmeği/ramazan pidesi' ayrı adla. EMİN DEĞİLİM. |
| lavaş | `usda-175037` | İnce yassı ekmek, adet porsiyonlu; BLS 'yassı buğday ekmeği' kalın pide türü. |
| börek | `tarif-peynirli-kol-boregi` | En yaygın börek peynirli yufka (tepsi/kol) böreği; su/sigara/ıspanaklı ayrı adla. |
| peynirli börek | `tarif-peynirli-kol-boregi` | Türk ev usulü; ABD puf böreği değil. |
| ıspanaklı börek | `usda-2708729` | Türk ıspanaklı böreği yufkadan yapılır (spanakopita); Alman kaydı milföy. |
| lahmacun | `tarif-lahmacun` | Türk ev tarifi; Almanya kayıtları benzeri/dürüm. |
| pilav | `tarif-pirinc-pilavi` | Türkçede çıplak 'pilav' = tereyağlı pirinç pilavı. |
| pirinç pilavı | `tarif-pirinc-pilavi` | Aynı kayıt (Türk ev tarifi). |
| pirinç | `usda-168879` | Türkçede 'pirinç' kuru tanenin adıdır (pişmişi 'pilav'); Türkiye'de en yaygın osmancık orta tanelidir. |
| osmancık | `usda-168879` | Osmancık orta taneli pirinçtir. |
| bulgur | `usda-2710820` | 'bulgur' kuru ürünün adı (pişmişi 'bulgur pilavı'); çiğ hali. |
| bulgur pilavı | `tarif-bulgur-pilavi` | Türk ev tarifi (domatesli biberli). |
| makarna | `usda-169737` | Makarnanın pişmişine ayrı ad yok; varsayılan yenen hali (haşlanmış, sade). Kuru hali 'makarna, kuru'. |
| kuskus | `usda-169700` | Yenen hali (haşlanmış); 1 su bardağı ~133 g. Kuru hali 'kuskus, çiğ'. |
| mercimek | `usda-174284` | 'mercimek' kuru tanenin adı (pişmişi 'mercimek çorbası/yemeği'); Türkiye'de en çok tüketilen kırmızı mercimek. |
| mercimek çorbası | `tarif-mercimek-corbasi` | Türk ev usulü kırmızı mercimek çorbası. |
| çorba | `tarif-mercimek-corbasi` | Türkiye'de en sık içilen çorba mercimek çorbası. EMİN DEĞİLİM (çorba türü çok). |
| nohut | `usda-173757` | Kuru nohut çiğ yenmez; yenen hali katkısız haşlanmış nohut. Etli yemeği 'nohut yemeği', kuru hali 'nohut, kuru, çiğ'. |
| kuru fasulye | `tarif-kuru-fasulye` | Türkçede 'kuru fasulye' aynı zamanda yemeğin adı; öğün olarak yazılan budur (etsiz ev usulü). Kuru tane 'kuru fasulye (beyaz), çiğ'. |
| barbunya | `tarif-zeytinyagli-barbunya` | Barbunya Türk mutfağında zeytinyağlı yemek olarak yenir. |
| bakla | `usda-170377` | Taze bakla (sebze); kuru bakla 'fava' adıyla. |
| fava | `usda-175205` | Kuru bakla. |
| un | `usda-789890` | Çıplak 'un' = beyaz buğday unu. |
| yulaf | `usda-173904` | Yulaf kuru tartılarak yazılır (yulaf ezmesi, kuru). |
| yulaf ezmesi | `usda-173904` | Aynı kayıt. |
| taze fasulye | `tarif-zeytinyagli-taze-fasulye` | Taze fasulye Türk mutfağında neredeyse yalnız zeytinyağlı yemek olarak yenir; çiğ sebze 'taze fasulye, çiğ'. |
| pırasa | `tarif-zeytinyagli-pirasa` | Pırasa çiğ yenmez; Türk mutfağındaki yenen hali zeytinyağlı pırasa. Çiğ sebze 'pırasa, çiğ'. |
| kabak | `tarif-kabak-yemegi` | Kabak çoğunlukla zeytinyağlı yemek olarak yenir; sebze 'kabak (sakız kabağı)'. EMİN DEĞİLİM (mücver, kızartma da yaygın). |
| bamya | `tarif-etli-bamya` | Bamyanın Türk ev yemeği çoğunlukla etli bamya; çiğ sebze 'bamya, çiğ'. EMİN DEĞİLİM (etsiz de pişer). |
| ıspanak | `tarif-ispanak-yemegi` | Ispanağın Türk ev yemeği kıymalı ıspanak; çiğ sebze 'ıspanak, çiğ'. EMİN DEĞİLİM (salata/haşlama da yenir; katalogda etsiz ıspanak yemeği yok). |
| patates | `usda-170440` | Patates çiğ yenmez; yağ katılmamış yenen hali haşlanmış patates. Çiğ hali 'patates, çiğ'. |
| patates kızartması | `tarif-patates-kizartmasi` | Türk evinde ayçiçek yağında kızartma. |
| domates | `usda-170457` | Çiğ yenir; sebzenin kendisi. |
| salatalık | `usda-2346406` | Kabuğuyla çiğ yenir. |
| biber | `usda-2258588` | Türkiye'de çıplak 'biber' = yeşil (sivri/dolmalık) biber. |
| soğan | `usda-170000` | Kuru soğan; taze soğan ayrı adla. |
| sarımsak | `usda-1104647` | Tek kayıt. |
| havuç | `usda-2258586` | Çiğ havuç; haşlanmış ayrı adla. |
| marul | `usda-746769` | Marul (yeşil yaprak); aysberg/kıvırcık ayrı adla. |
| patlıcan | `usda-2685577` | Pişirme biçimi çok (karnıyarık, musakka, kızartma, közleme); sebzenin kendisi, yemekler kendi adıyla. |
| salata | `tarif-coban-salata` | Türk sofrasında çıplak 'salata' çoğunlukla çoban salata. |
| çoban salata | `tarif-coban-salata` | Türk ev tarifi; ABD 'domates-salatalık salatası' benzeri. |
| elma | `usda-171688` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| muz | `usda-1105314` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| portakal | `usda-169097` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| mandalina | `usda-169105` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| üzüm | `usda-174683` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| karpuz | `usda-167765` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| çilek | `usda-2346409` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| şeftali | `usda-325430` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| armut | `usda-169118` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| kiraz | `usda-2346399` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| kayısı | `usda-2710815` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| incir | `usda-173021` | Taze meyvenin kendisi (kurusu 'kuru …' adıyla). |
| kavun | `usda-2710816` | Türk kavunu sarı/kışlık kavundur; kantalup ayrı. |
| hurma | `usda-171726` | Türkiye'de satılan hurmanın çoğu kuru (deglet tipi) hurma; medjool ayrı. |
| ceviz | `usda-2346394` | Ceviz içi. |
| fındık | `usda-2515375` | Fındık çoğunlukla çiğ (natürel) yenir; kavrulmuş ayrı. |
| badem | `usda-2346393` | Çiğ (natürel) badem; kavrulmuş ayrı. |
| fıstık | `usda-169426` | Çıplak 'fıstık' çoğunlukla Antep fıstığı; çerez olarak kavrulmuş tuzlu yenir. EMİN DEĞİLİM (bazı yörelerde yer fıstığı). |
| antep fıstığı | `usda-169426` | Çerez olarak kavrulmuş tuzlu yenir; çiğ hali 'antep fıstığı, çiğ'. |
| antepfıstığı | `usda-169426` | Bitişik yazım. |
| yer fıstığı | `usda-174262` | Çerez olarak kavrulmuş tuzlu yenir; çiğ hali 'yer fıstığı, çiğ'. |
| yerfıstığı | `usda-174262` | Bitişik yazım. |
| kaju | `usda-169421` | Kaju Türkiye'de kavrulmuş tuzlu satılır. |
| ay çekirdeği | `usda-325524` | Çerez ay çekirdeği kavrulmuş tuzludur. |
| ayçekirdeği | `usda-325524` | Bitişik yazım. |
| çekirdek | `usda-325524` | Türkçede çıplak 'çekirdek' = kavrulmuş tuzlu ay çekirdeği. |
| zeytin | `usda-169094` | Türk kahvaltısında en yaygın siyah zeytin; yeşil ayrı adla. Not: USDA siyah zeytin olgun konserve tiptir (116 kcal), Gemlik tipi salamura siyah zeytinden yağı az olabilir. |
| hindistancevizi | `usda-170170` | Bitişik yazım ('hindistan cevizi'). |
| zeytinyağı | `usda-171413` | Tek kayıt. Adı 'Zeytinyağı (zeytin yağı)' yapıldı: asıl adda 'yağ' ile başlayan kelime olmazsa çıplak 'yağ' aramasında ~50. sıraya düşüyordu. |
| zeytin yağı | `usda-171413` | Ayrık yazım; 'yağ' aramasında da bulunsun diye. |
| ayçiçek yağı | `usda-171017` | Tek kayıt. |
| ayçiçekyağı | `usda-171017` | Bitişik yazım. |
| sıvı yağ | `usda-171017` | Türkiye'de 'sıvı yağ' çoğunlukla ayçiçek yağı. |
| yağ | `usda-171017` | Yemek tarifinde/günlükte çıplak 'yağ' çoğunlukla sıvı yağ = ayçiçek yağı; kalori zeytinyağıyla aynı (884 kcal/100 g), seçim kaloriyi değiştirmez. Tereyağı ayrı adla. |
| fındık yağı | `usda-171427` | Ayrık yazımlı ad (tek kayıt). |
| mısır yağı | `usda-171029` | Mısırözü yağı. |
| margarin | `usda-172346` | Kalıp margarin (mutfak); düşük yağlı sürülebilirler İngilizce adla. |
| bal | `usda-169640` | Tek kayıt. |
| reçel | `usda-169641` | Tek kayıt. |
| şeker | `usda-746784` | Çıplak 'şeker' = toz şeker. |
| tuz | `usda-173468` | Tek kayıt. |
| pekmez | `usda-168820` | Katalogdaki tek pekmez benzeri kayıt (melas; üzüm pekmezi değil, kalorisi yakın). |
| tahin | `usda-170189` | Tek Türkçe adlı tahin kaydı. |
| helva | `usda-167996` | Çıplak 'helva' gündelik dilde tahin helvası; irmik helvası ayrı adla. |
| irmik helvası | `tarif-irmik-helvasi` | Türk ev tarifi. |
| lokum | `cofid-17-122` | Sade lokum; kuruyemişli ayrı adla. |
| salça | `usda-2685580` | Domates salçası (biber salçası kaydı yok). |
| kara biber | `usda-170931` | Ayrık yazım ('karabiber'). |
| çikolata | `usda-167587` | Çıplak 'çikolata' = sütlü çikolata; bitter ayrı adla. |
| bisküvi | `usda-174950` | Tek bisküvi kaydı (tereyağlı). |
| kek | `usda-172704` | Sade kek. |
| dondurma | `usda-167575` | Vanilyalı dondurma (sade). |
| baklava | `usda-2708044` | İngilizce adı tam 'Baklava' olduğu için başka kayıt öne geçemez; değeri (440 kcal) ev tarifi (389) ile BLS (561) arasında. |
| sütlaç | `tarif-sutlac` | Türk ev tarifi. |
| muhallebi | `tarif-muhallebi` | Türk ev tarifi. |
| tavuk | `usda-171477` | Yenen hali: pişmiş (fırın/ızgara) derisiz tavuk göğsü; diyet günlüğünde en sık yazılan tavuk parçası. |
| tavuk göğsü | `usda-171477` | Pişmiş (fırın/ızgara); çiğ ve haşlanmış ayrı adla. |
| tavuk but | `usda-172388` | Pişmiş (fırında) derisiz but; çiğ ayrı adla. |
| et | `usda-169484` | Türkçede çıplak 'et' kırmızı et (çoğunlukla dana); yenen hali pişmiş, karışık parçalar yağıyla (USDA bileşik kayıt). |
| dana eti | `usda-169484` | Pişmiş; çiğ parçalar (kol, but, bonfile) kendi adıyla. |
| kıyma | `usda-172161` | Yenen hali pişmiş dana kıyma (yağ oranı belirsiz); çiğ kıymalar yağ oranıyla ayrı adlı. |
| dana kıyma | `usda-172161` | Pişmiş; çiğ hali 'dana kıyma (%xx yağlı), çiğ'. |
| köfte | `tarif-izgara-kofte` | Türk ev usulü ızgara köfte; İngiltere tarifi benzeri. |
| ciğer | `usda-168627` | Türk usulü ciğer tava (dana ciğeri, tavada); çiğ ve ABD pişmiş kayıtları ayrı. |
| pirzola | `usda-172489` | Türkiye'de pirzola kuzu pirzolasıdır (ızgara). |
| şiş kebap | `cofid-19-150` | Kuzu şiş, yalnız et (pişmiş); pide arası ve ABD sebzeli şiş ayrı adla. |
| kuzu şiş | `cofid-19-150` | Aynı kayıt. |
| döner | `bls-Y921062` | En sık tüketim biçimi ekmek arası (dana); yalnız et 'döner eti' adıyla. EMİN DEĞİLİM (porsiyon/dürüm da yaygın). |
| et döner | `bls-Y921062` | 'Et döner' tavuk dönere karşılık dana dönerdir; ekmek arası. |
| ekmek arası döner | `bls-Y921062` | Adıyla aynı. |
| tavuk döner | `bls-Y921162` | 'döner' ile tutarlı: ekmek arası; yalnız et 'tavuk döner eti'. |
| balık | `usda-2706225` | Tür belirsiz pişmiş (fırın/ızgara) balık; kızartma ayrı adla. |
| somon | `usda-175168` | Yenen hali ızgara/fırın; çiğ ayrı adla. |
| hamsi | `usda-174182` | Katalogda yalnız çiğ hamsi var (pişmiş/tava kaydı YOK); çiğ değeri yağ katılmamış pişmişten ~%20-30 düşük olabilir. |
| ton balığı | `usda-173708` | Türkiye'de ton balığı çoğunlukla yağlı konserve. |
| levrek | `usda-173694` | Yenen hali ızgara/fırın. |
| uskumru | `usda-175120` | Yenen hali ızgara. |
| karides | `usda-175180` | Yenen hali pişmiş. |
| midye | `usda-174217` | Pişmiş (haşlanmış) midye; midye dolma kaydı yok. |
| hindi | `usda-171496` | Pişmiş (fırında) hindi göğsü. |
| sosis | `usda-323121` | Dana sosis. |
| salam | `usda-172935` | Dana salam. |
| cacık | `tarif-cacik` | Türk ev tarifi. |
| haydari | `tarif-haydari` | Türk ev tarifi. |
| kısır | `tarif-kisir` | Türk ev tarifi; ABD tabule benzeri. |
| karnıyarık | `tarif-karniyarik` | Türk ev tarifi. |
| musakka | `tarif-musakka` | Türk usulü kıymalı patlıcan musakka. |
| dolma | `tarif-zeytinyagli-yaprak-sarma` | Çıplak 'dolma' çoğunlukla zeytinyağlı yaprak dolması. EMİN DEĞİLİM (biber dolması da yaygın). |
| yaprak sarma | `tarif-zeytinyagli-yaprak-sarma` | Zeytinyağlı (etsiz) Türk ev usulü; etlisi 'etli yaprak sarma'. |
| sarma | `tarif-zeytinyagli-yaprak-sarma` | 'yaprak sarma' ile aynı; lahana sarması ayrı adla. |
| etli dolma | `tarif-etli-yaprak-sarma` | Etli yaprak dolması (Türk ev usulü). |
| biber dolması | `tarif-etli-biber-dolmasi` | Türk ev usulü etli biber dolması; zeytinyağlısı ayrı adla. |
| humus | `usda-172454` | Ev yapımı humus (177 kcal); BLS/CoFID hazır humus çok yağlı (307-324), USDA hazır 229. |
| falafel | `usda-2707408` | İngilizce adı tam 'Falafel' olduğu için başka kayıt öne geçemez (514 kcal, FNDDS kızartma). Not: ev yapımı 333 kcal. |
| çay | `usda-173227` | Varsayılan şekersiz demlenmiş siyah çay; şekerli 'şekerli çay' adıyla. Porsiyonlu kayıt (1 porsiyon = 1 çay bardağı 100 mL). |
| kahve | `usda-171890` | Şekersiz kahve (filtre); Türk kahvesi ayrı adla. Kalori farkı yok (~1 kcal). |
| türk kahvesi | `bls-N419000` | Şekersiz Türk kahvesi (BLS ölçümü); ABD kaydı şekerli (27 kcal). |
| kola | `usda-174852` | Tek kayıt. |
| meyve suyu | `usda-173933` | Katalogda karışık meyve suyu/nektar kaydı YOK; en yakın %100 elma suyu (46 kcal; nektarlar ~50-60). |
| meyvesuyu | `usda-173933` | Bitişik yazım. |
| portakalsuyu | `usda-2003597` | Bitişik yazım. |
| elmasuyu | `usda-173933` | Bitişik yazım. |
| maden suyu | `usda-174842` | Sade soda (0 kcal); maden suyu da 0 kcal. |
| madensuyu | `usda-174842` | Bitişik yazım. |
| soda | `usda-174842` | Sade soda. |
| su | `usda-174158` | Tek kayıt. |
| bira | `usda-168746` | Normal bira. |
| şarap | `usda-173190` | Kırmızı şarap; beyaz ayrı adla. |
| rakı | `usda-174815` | 40 derece damıtılmış içki (rakı benzeri; anason şekeri yok). |

**Katalogda karşılığı olmayan kelimeler** (uydurulmadı):

| Kelime | Neden |
|---|---|
| kaşar | Katalogda kaşar peyniri kaydı yok (USDA/BLS/CoFID'de karşılığı bulunamadı). 'kaşar' yazınca 'kaşar benzeri' eş adlı provolone gelir (önek eşleşmesi, tam değil). |
| sucuk | Katalogda sucuk yok; ABD sausage kayıtları sucuk değil. |
| pastırma | Katalogda pastırma yok; ABD pastrami (pişmiş, 147 kcal) kurutulmuş Türk pastırması değil. |
| mısır gevreği | Markasız mısır gevreği (corn flakes) kaydı yok; USDA'da yalnız markalı (elendi). |
| çiğ köfte | Katalogda yok. |
| gözleme | Katalogda yok. |
| biber salçası | Katalogda yok (yalnız domates salçası). |
| vişne suyu / nektar | Türk tipi meyve nektarı kaydı yok; 'meyve suyu' elma suyuna gider. |

### 10.6 Testler (bilgi; testlere dokunulmadı)

`nice -n 15 npx jest --maxWorkers=2 __tests__/veri __tests__/data/catalog`: 113 test, 110 geçti.
- Yeşile dönen veri etiketli testler: `[VERİ V-01, V-02]` yoğunluk ≤ 1,5; `[VERİ V-01]` bardak/pişmiş çelişkisi;
  `[VERİ V-01]` "Kuskus, haşlanmış" 1 su bardağı; `[HATA B-01]` "tavuk", "çay", "peynir" aramaları (ilk sonuç ve
  aralık), "çay"/"peynir" sıra testleri, "1 çay", "1 su bardağı kuskus".
- Kırmızı kalan 3 test V-03 kararının beklenen sonucu (veri, kod değil): `katalogTutarlilik` "zorunlu değeri boş: yalnız
  bls-N630000" (artık boş kayıt yok) ve `data/catalog.test.ts` "atlanan tek kayıt bls-N630000" + "dizin 6533"
  (artık atlanan 0, dizin 6.534). SQA beklentiyi güncellemeli.

## Geliştirici için özet

- **Dosya:** `veri/islenmis/foods.json` (`{meta, foods[]}`, 6.534 kayıt, 2,93 MB; yükleyicide atlanan 0). İlk açılışta sqlite'a yükle. Şema §4'te.
  - Önerilen tablo sütunları: `foods(id TEXT PK, name, name_lang, name_en, aliases_json, kind, kcal, protein, carbs, fat, fiber NULL, alcohol NULL, source_db, source_id, estimate_json NULL)` ve `food_portions(food_id, name, grams, src)`.
- **Hesap:** `kalori = per100g.kcal × gram / 100`; makrolar için aynısı.
  - `carbs` = kullanılabilir karbonhidrat (lif hariç).
  - `fiber` ve `protein` null olabilir; null'u 0 gibi gösterme.
- **"Tahmini" işareti:** `estimate.type === "recipe"` olan 52 kayıt (`id` `tarif-` ile başlar) arayüzde **"tarif tabanlı tahmin"** diye işaretlenmeli. Malzeme listesi `estimate.recipe`'te; kullanıcı düzenlemesi için kullanılabilir.
- **Arama:** `name` + `aliases` + `nameEn` üzerinde, Türkçe küçük harf (`toLocaleLowerCase('tr')`) ve aksan duyarlı olmalı (ı/i, ş/s).
  - Türkçe adlı 498 kayıt öne alınmalı. Genel kelimelerin ("peynir", "çay", "tavuk") hangi kayda gideceğini katalog belirler: kelime yalnız varsayılan kaydın tam eş adıdır (§10.4). Önerilen sıra: `kind:"dish"` → `nameLang:"tr"` → diğerleri.
- **Porsiyon:** `portions[].name` hazır Türkçe metin, `grams` doğrudan çarpılır.
  - Kaynak etiketi `src`: `varsayim` olanlar tahmindir.
  - Bardak/kaşık mL'leri `meta.measuresMl`'de. Kullanıcı ayarı yapılacaksa gram, `grams × yeniMl / meta.measuresMl[ölçü]` ile yeniden ölçeklenebilir (yalnız `src` `→tr` ile bitenler için).
- **Hakkında ekranı:** `meta.sources` içindeki atıf metinleri gösterilmeli. BLS (CC BY 4.0) ve CoFID (OGL v3) için zorunlu, USDA için rica.
- **Yeniden üretme:**
  ```
  bash veri/betikler/indir.sh
  nice -n 15 node --max-old-space-size=3000 veri/betikler/uret.mjs
  node veri/betikler/denetle.mjs --liste
  ```
  - Bağımlılık yok (Node 24 + curl + unzip). En yüksek bellek ~0,9 GB (SR Legacy JSON 211 MB); süre ~15 sn.
- **Elle düzenlenen girdiler** (`veri/betikler/`):
  - `turkce-adlar.json`: USDA NDB → Türkçe ad.
  - `secilen-kayitlar.json`: FNDDS/BLS/CoFID'den alınanlar.
  - `tarifler.json`: tarifler.
  - `porsiyon-olculeri.json`: mL, yemek porsiyonları, kaynak/atıf metinleri.
  - `varsayilan-kelimeler.json`: genel kelime → varsayılan kayıt (tam eş ad) ve yaygın bitişik/ayrık yazımlar (§10.4).
- **Barkod:** Open Food Facts v2 API'si, §9'daki alan adları ve User-Agent şartıyla.
- **Kullanılamayanlar:** TürKomp (yazılı izin gerekir), TÜBER tabloları, liftlog/PC2FoodNet listeleri (lisanssız). Bunlardan veri kopyalanmamalı.
