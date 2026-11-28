# Elle test: saat verisi (Sağlık) ve kadran — cihazda

Tarih: 2026-11-28 · Yazan: `sqa` (2. tur) · Dayanak: `docs/arastirma/saat-verisi.md`, `docs/arastirma/kadran.md`,
`docs/saglik-cihaz-testi.md` (geliştiricinin listesi; burası onu adım adım senaryoya çevirir ve eksiklerini tamamlar).
İlgili bulgular: `docs/sqa/bulgular-2.md`, `docs/sqa/bulgular-3.md`. Son güncelleme: 2026-11-28, SQA 3. tur (S2-01, S2-04,
S2-K2, S2-K3, S2-K6 düzeldi; Sağlık hata metinleri, sürüm rozeti kuralı ve 50 MB sınırı buna göre).

**Sağlık ekranındaki hata metinleri** (kod: `src/ui/health/loadHealth.ts`, `SetupSection.tsx`, `HealthCards.tsx`):
- Health Connect okunamadı: Kurulum bölümünde kırmızı "Health Connect'ten okunamadı. Aşağı çekip yeniden dene; sürerse Health
  Connect ayarlarını aç."; Health Connect kartları "okunamadı" (turuncu).
- Tek tür okunamadı: yalnız o kart "okunamadı" (mesafe için Adım kartının altında "Mesafe okunamadı.").
- İndirilenler kısayolu: "Veri tabanı dosyası: Okunamadı" + "Bu klasör okunamıyor; Belgeler altında bir klasör seçin
  (İndirilenler kısayolu çalışmaz)."
- Dosya okunamadı (izin, silinmiş klasör, bozuk kopya): "Gadgetbridge.db okunamadı. Klasör izni kaldırılmış, klasör silinmiş
  ya da dosya bozuk/yarım olabilir. Klasörü yeniden seç ya da Gadgetbridge'de dışa aktarımı yenile." + "Ayrıntı: <ham hata>";
  stres, dinlenme nabzı, uyku skoru "okunamadı".
- Uygulamanın kendi veri tabanı okunamazsa: "Sağlık verisi okunamadı: …" (kurulum bölümünün üstünde). Hiçbir durumda
  pencere (Alert) açılmaz; kurulum bölümü ve "Klasörü değiştir" her durumda görünür.

Bu senaryolar birim testle kanıtlanamayan şeyler içindir: yerel modüller (Health Connect, SAF, intent), Gadgetbridge'in
gerçek davranışı ve saatin kendisi. Kod cihazda hiç çalıştırılmadı; APK bu sunucuda alınmıyor, telefon için geliştirme
derlemesini kullanıcı alır.

## Nasıl kaydedilir
Her senaryo için: tarih/saat, telefon modeli + Android sürümü, Gadgetbridge sürümü (kararlı/nightly ve numarası), saat
yazılım sürümü, **beklenen**, **gerçekleşen**, ekran görüntüsü. "Gerçekleşen" beklenenden farklıysa `docs/sqa/bulgular-2.md`'ye
yeni kimlikle (S2-…) yazılır. Ekranda değer düzeltilmez ya da tahmin edilmez: uyuşmazlık olduğu gibi kaydedilir.

## Uyarılar (önce oku)
- Gadgetbridge'de cihazı **SİLME**: o cihazın tüm verisi silinir. Sorun olursa "+" ile silmeden yeniden ekle.
- Huawei Health ile Gadgetbridge aynı anda kullanılamaz; Huawei Health açılırsa Gadgetbridge "Authentication key
  negotiation failed" verir.
- Saatin yazılımını eski sürüme düşürmeyi **deneme** (resmi yol yok, saati bozabilir; kadran.md §7).
- Saatin yazılımı 6.0.0.188 ya da eskiyse ve kadran denemesi yapılacaksa, test bitene kadar saati güncelleme.

---

## 0. Ön koşullar
| # | Adım | Beklenen |
|---|---|---|
| 0.1 | Saatte Ayarlar → Hakkında → yazılım sürümünü tam haliyle yaz (ör. `6.0.0.188(C00E185R1P2)`). Varsa HarmonyOS sürümünü ayrıca yaz. | Not alındı (kadran senaryoları buna göre yorumlanır). |
| 0.2 | Telefonda Android sürümünü ve Health Connect'in yerleşik mi (Android 14+) uygulama mı (13 ve altı) olduğunu yaz. | Not alındı. |
| 0.3 | Telefonda ekran kilidi (PIN/desen) açık mı? | Açık ("Auto fetch activity data" ekran kilidi olmadan çalışmaz). |
| 0.4 | Uygulamanın geliştirme derlemesi kurulu, Bugün sekmesi açılıyor. | Açılıyor. |

## 1. Gadgetbridge kurulumu ve eşleştirme
| # | Adım | Beklenen |
|---|---|---|
| 1.1 | F-Droid'den Gadgetbridge 2026.11.1 ya da yenisini kur. Hangi paket kuruldu, not et (kararlı `nodomain.freeyourgadget.gadgetbridge` / nightly). | Kurulu. |
| 1.2 | Yol A (fabrika ayarı) ya da Yol B (cloud.huawei.com `userId` ile auth key) ile eşleştir; hangi yol ve `userId` hane sayısı (17/18) not et. Huawei Health'te saatin eşleşmesini kaldırma. | Gadgetbridge'de GT 6 "bağlı". |
| 1.3 | Gadgetbridge'de aşağı çekip senkron yap. | Adım/nabız/uyku grafikleri dolmaya başlar. |
| 1.4 | Bizim uygulamada Sağlık → "Kurulum ve durum" → Gadgetbridge satırı. | "Kurulu"; "Gadgetbridge'i aç" düğmesi Gadgetbridge'i açar. |
| 1.5 | Gadgetbridge sürüm seçimini (Kararlı / Nightly / Nightly Pebble'sız) kurulu pakete göre ayarla. | Seçim kalıcı (sekmeden çıkıp girince aynı). |

## 2. Gadgetbridge ayarları
| # | Adım | Beklenen |
|---|---|---|
| 2.1 | Ayarlar → External Integrations → Health Connect: "Enable Health Connect Export" aç, izinleri ver, "Select devices"ta GT 6'yı seç, "Sync after device sync" aç, "Detailed workout sync" açık kalsın. İlk senkron tarihini seç. | Ayarlar kayıtlı. |
| 2.2 | Ayarlar → Automations → "Auto fetch activity data" aç. | Ekran kilidi açılınca saatten veri çekilir (Gadgetbridge bildiriminden izle). |
| 2.3 | Telefonda `Dahili depolama/Documents/Gadgetbridge` klasörünü oluştur. Ayarlar → Automations → "Auto export database": aç, "Export location" ile bu klasörde `Gadgetbridge.db` oluştur, aralık 1 saat, "run now". | Dosya klasörde görünür (dosya yöneticisiyle kontrol et, boyutunu yaz). |

## 3. Health Connect izinleri
| # | Adım | Beklenen |
|---|---|---|
| 3.1 | Sağlık → "İzin ver". | Health Connect izin ekranı açılır; 10 tür (adım, mesafe, aktif kalori, nabız, uyku, egzersiz, SpO2, HRV, cilt sıcaklığı, VO2 max) ve "geçmiş veri" izni listelenir. Yazma izni istenmez. |
| 3.2 | Hepsine izin ver, geri dön. | "İzinler: 10 / 10 veri türü". Kartlar dolar ya da "veri yok" der; "Okunuyor…"da kalmaz. |
| 3.3 | "Health Connect ayarları" düğmesi. | Health Connect ayarları açılır. Orada uygulamamızın "izin kullanım" / gerekçe sayfası açılabiliyor mu (Android 14 activity-alias) not et. |
| 3.4 | Health Connect'ten yalnız "Nabız" iznini kaldır, uygulamaya dön, aşağı çek. | "İzinler: 9 / 10"; nabız kartı "veri yok" ("okunamadı" değil: izin yoksa tür okunmaz); diğer kartlar ve kurulum bölümü görünür. Ekran "Okunuyor…"da kalırsa ya da "Hata" penceresi çıkarsa S2-01 geri gelmiş demektir (bulguya yaz). |
| 3.5 | İzni geri ver. | 10 / 10, nabız kartı yeniden dolu. |

## 4. Kaynak süzgeci ve sürüm seçimi
| # | Adım | Beklenen |
|---|---|---|
| 4.1 | Saati çıkar, telefon cebinde ~500 adım yürü. Gadgetbridge senkronu sonrası Sağlık → aşağı çek. | Adım kartı artmaz (telefonun kendi adımları `dataOriginFilter` ile dışarıda). |
| 4.2 | Gadgetbridge sürüm seçimini bilerek yanlış olana çevir (kurulu kararlıysa "Nightly"). | Health Connect kartlarının hepsi "veri yok"; hata uyarısı yok. Geri al → kartlar dolar. |

## 5. Adım, mesafe, aktif kalori
| # | Adım | Beklenen |
|---|---|---|
| 5.1 | Gün sonunda (ör. 22:00) aynı anda üç yeri yaz: saat ekranındaki adım, Gadgetbridge günlük adım, Sağlık adım kartı. Gadgetbridge senkronunun saatini de yaz. 3 gün tekrarla. | Uygulama = Gadgetbridge. Saatle fark varsa oranını yaz: ~yarısı ise bilinen hata #7311 (açık, düzeltilmez). |
| 5.2 | Mesafe satırını saatle karşılaştır. | 1 km altı metre ("850 m"), üstü bir ondalık km ("5,2 km"); büyüklük saatle aynı ölçekte (#7311 yarı sayım burada da olabilir). |
| 5.3 | Aktif kalori kartını saatin aktif kalorisiyle karşılaştır. | Aynı büyüklük (ör. 300 kcal). 300.000 ya da 0,3 görülürse birim hatası (Gadgetbridge küçük kalori yazıyor; bulguya yaz). |
| 5.4 | Bugün sekmesi. | "Saatle yakılan aktif kalori" satırı Sağlık'taki değerle aynı; günlük hedef/kalan değişmez. |
| 5.5 | Gadgetbridge kurulmadan önceki bir günü seç (gün oklarıyla geri git). | Adım/mesafe/aktif kalori "veri yok" (0 DEĞİL). **"0" görülürse:** `dataOrigins` boş dönmüyor demektir; `aggregateOrNull` varsayımı çöker (bulguya yaz). |
| 5.6 | 5.5'teki boş günü ve 5.1'deki dolu günü yan yana koy. | Dolu günde sayı, boş günde "veri yok" (dolu günde değer görünüyorsa `dataOrigins` dolu dönüyor demektir). |

## 6. Nabız, SpO2, HRV, cilt sıcaklığı, VO2 max
| # | Adım | Beklenen |
|---|---|---|
| 6.1 | Nabız kartındaki en düşük / ortalama / en yüksek ve ölçüm sayısını Gadgetbridge'in günlük nabız grafiğiyle karşılaştır. | Aynı aralık; 0 ya da 255 gibi değer yok. |
| 6.2 | SpO2 kartı. | Saat ölçüyorsa %90-100 aralığı; ölçmüyorsa "veri yok". |
| 6.3 | HRV kartı. | Büyük olasılıkla "veri yok" (#6461/#7248 benzeri). Gadgetbridge'de HRV grafiği dolu mu, not et. |
| 6.4 | Cilt sıcaklığı kartı. | 30-37 °C aralığında. "veri yok" ise Gadgetbridge'de sıcaklık grafiği dolu mu bak: doluysa Health Connect kaydında baseline gelmiyor olabilir (bulguya yaz). |
| 6.5 | VO2 max kartı. | Değer + "Ölçüm: <tarih>"; tarih son 90 gün içinde. |

## 7. Uyku
| # | Adım | Beklenen |
|---|---|---|
| 7.1 | 28→29 gibi bir gece uyu (gece yarısını aş). Sabah senkron. Sağlık'ta 29'u seç. | Uyku kartında gece uykusu: başlangıç–bitiş saatleri saatle aynı; süre "7 sa 5 dk" biçiminde. |
| 7.2 | 28'ini seç. | O gece görünmez (uyanılan gün kuralı). |
| 7.3 | Evre dökümü (derin/hafif/REM/uyanık) Gadgetbridge'in uyku grafiğiyle. | Süreler yakın; "Uyku (evresiz)" ya da "Evre bilinmiyor" satırı çıkarsa not et. "Evre bilinmiyor" süresi uyku süresine DAHİL (karar 3. tur): kartın üstündeki süre = derin + hafif + REM + evresiz + evre bilinmiyor; "Uyanık" hariç. Kart "Evre bilgisi yok" diyorsa TruSleep evreleri gelmiyor demektir. |
| 7.4 | Gündüz 20+ dk şekerleme yap, senkron. | Aynı günün kartına eklenir, "2 oturum" yazar; toplam = gece + şekerleme. |
| 7.5 | Gece birden çok kısa oturum geldiyse: Health Connect → Veriler → Uyku'da oturumların saatlerini yaz. Birbirinin içinde ya da üst üste binen oturum var mı? | Varsa kart süresi aralıkların birleşimi olmalı (aynı dakika bir kez; S2-04 düzeldi) ve iç içe/üst üste binenler tek oturum sayılır ("N oturum" yalnız ayrı dönemleri sayar). İki kez sayılmışsa bulguya yaz. |

## 8. Antrenman
| # | Adım | Beklenen |
|---|---|---|
| 8.1 | Saatte 10 dk yürüyüş antrenmanı başlat/bitir, senkron. | "Son antrenmanlar (7 gün)" kartında "Yürüyüş", tarih, saat, süre. |
| 8.2 | Listede olmayan bir tür (ör. ip atlama) dene. | "Antrenman" diye görünür (uydurma tür adı yok). |

## 9. Gadgetbridge veri tabanı dosyası (stres, dinlenme nabzı, uyku skoru)
| # | Adım | Beklenen |
|---|---|---|
| 9.1 | Sağlık → "Klasör seç" → yan menüden telefonun kendi depolaması → `Documents/Gadgetbridge` → "Bu klasörü kullan". | "Veri tabanı dosyası: Okundu"; "Kopya: <gün saat> · şema sürümü 160" (2026.11.1; daha yeni Gadgetbridge'de 163 vb.). |
| 9.2 | **İndirilenler tuzağı:** Gadgetbridge'in dışa aktarımını İndirilenler altındaki bir alt klasöre yaptır; bizim uygulamada klasörü yan menüdeki **"İndirilenler"** kısayolundan seç. | "Veri tabanı dosyası: Okunamadı" + "Bu klasör okunamıyor; Belgeler altında bir klasör seçin (İndirilenler kısayolu çalışmaz)."; Health Connect kartları dolu; "Klasörü değiştir" çalışır; pencere açılmaz (S2-01 düzeldi). Seçicinin döndürdüğü URI'yi (Ayrıntı satırı yoksa geliştirici günlüğünden) yaz: `com.android.providers.downloads.documents` olmalı. |
| 9.3 | Aynı klasörü bu kez yan menüdeki telefon depolamasından (`Download/<alt klasör>`) seç. | Okunur (Android 11+ İndirilenler'in kökü seçilemez, alt klasörü seçilebilir; not et). |
| 9.4 | Dosya yöneticisiyle `Gadgetbridge.db`'yi `Gadgetbridge (1).db` olarak yeniden adlandır, aşağı çek. | "Bulunamadı" + "Seçili klasörde Gadgetbridge.db yok…" uyarısı; Health Connect kartları görünür. Adı geri ver. |
| 9.5 | Sekmeden çık-gir (15 dk içinde). Sonra aşağı çek. | Çık-girde "Kopya:" saati değişmez; aşağı çekince o anın saati olur. Dosya büyükse (100 MB+) kopyalama süresini yaz. |
| 9.6 | Gadgetbridge'de "run now", 1 dk bekle, aşağı çek. | Yeni stres ölçümleri görünür. |
| 9.7 | Klasörü dosya yöneticisiyle sil (ya da Android ayarlarından uygulamanın klasör iznini kaldır), aşağı çek. | "Okunamadı" + "Gadgetbridge.db okunamadı…" + "Ayrıntı: <yerel modülün hata metni>" (metni yaz); Health Connect kartları görünür. Not: son kopya 15 dk'dan yeniyse sekmeye girip çıkmak eski kopyayı okur ve hata göstermez; aşağı çekmek kopyayı zorlar. Klasörü geri oluştur ve yeniden seç. |
| 9.8 | Durum satırında "Veri tabanında Huawei Watch GT 6 kaydı bulunamadı" uyarısı var mı? | Yok. GT 6 **Pro** kullanılıyorsa ve uyarı çıkıyorsa: Pro'nun `TYPE_NAME`'i farklı demektir (DOĞRULANMADI). |

## 10. Stres, dinlenme nabzı, uyku skoru
| # | Adım | Beklenen |
|---|---|---|
| 10.1 | Stres kartı: ortalama, seviye, en düşük/yüksek, son ölçüm saati. Gadgetbridge'in stres grafiğiyle karşılaştır. | Skorlar 1-99; seviye sınırları 1-29 rahat, 30-59 hafif, 60-79 orta, 80+ yüksek; son ölçüm saati grafikteki son noktayla aynı. |
| 10.2 | Dinlenme nabzı kartı. | 40-90 bpm gibi makul bir değer. 150+ ya da 255 görülürse işaretli bayt çevrimi bozuk (bulguya yaz). |
| 10.3 | Uyku kartındaki "Uyku skoru (Gadgetbridge)". | Saatteki uyku skoruyla aynı; uyanılan güne yazılı (7.1/7.2 ile aynı gün). |
| 10.4 | Dosya en son dışa aktarımdan eski olabilir: stres kartındaki son ölçüm saati Gadgetbridge'in son dışa aktarım saatinden sonra olmamalı. | Tutarlı. |

## 11. Okuma tetikleri ve günler
| # | Adım | Beklenen |
|---|---|---|
| 11.1 | Sekmeyi aç, başka uygulamaya geç, geri dön. | Her açılış ve ön plana gelişte okunur ("Son okuma" saati değişir). Arka planda okuma yok. |
| 11.2 | Gün oklarıyla hızlıca ileri-geri git. | Okuma bitene kadar "Okunuyor…"; eski günün verisi yeni günün başlığı altında görünmez. |
| 11.3 | "Geçmiş veri" izni verilmeden (izni kaldırıp) ilk izinden 30 günden eski bir günü seç. | Kartlar "veri yok"; hata uyarısı yok. |
| 11.4 | Bugün sekmesinde, Health Connect izinleri yokken birkaç kez sekmeler arası geç. | "Saatle yakılan aktif kalori" satırı görünmez; "Hata" uyarısı çıkmaz (çıkarsa S2-K2). |
| 11.5 | (Android 13 ve altı, Health Connect uygulaması yoksa) Sağlık sekmesi. | "Health Connect: Bu telefonda yok", "Health Connect'i kur" Play Store'u açar; ekran kilitlenmez. |
| 11.6 | Health Connect okuma hatası (bulunabilirse: Health Connect uygulamasını devre dışı bırak ya da önbelleğini temizle, sekmeye dön). | Kırmızı "Health Connect'ten okunamadı…" + altında "Ayrıntı: <ham hata>" (metni yaz); kartlarda "okunamadı"; dosya kartları (stres vb.) etkilenmez. Durum sorulamadıysa durum satırı "Durum okunamadı" der, "Bu telefonda yok"/"Health Connect'i kur" DEĞİL (S3-06 düzeldi). |

## 12. Kadran: yazılım sürümü uyarısı
| # | Adım | Beklenen |
|---|---|---|
| 12.1 | Kadran sekmesi. | Üstte kalıcı "Önce bunu oku" kartı: 6.0.0.328 / HarmonyOS 6.1 sonrası imzasız kadran görünmez; düşürme desteklenmez; 466 × 466 (HWHD09) uyarısı. |
| 12.2 | Sürüm alanına 0.1'deki tam sürümü yaz, Kaydet, sekmeden çık-gir. | Değer kalıcı. Rozet: ≤ 6.0.0.188 → "Çalışması beklenir"; 6.0.0.189–6.0.0.327 → "Bilinmiyor"; ≥ 6.0.0.328 ya da 6.1.x → "Çalışmaz". |
| 12.3 | Alana HarmonyOS sürümünü (ör. "HarmonyOS 6.0" / "5.1") yaz. | "6.0" → Bilinmiyor; "5.1" → **Bilinmiyor** (karar 3. tur: ana sürüm 6'dan küçükse; GT 6'da 5.x yazılım yok). Alanın altındaki ipucu "6.0.0.xxx biçimli yazılım sürümünü yaz; HarmonyOS sürümünü (ör. 5.1, 6.0) değil" görünür. |
| 12.4 | Alana iki sayı birlikte yaz: "HarmonyOS 6.1 · 6.0.0.188", "6.0.0.188 → 6.0.0.328", "2026.11.01 6.1.0.50". | Dört parçalı sürüm tercih edilir: "Çalışması beklenir"; çelişen iki dört parçalı sürüm: "Bilinmiyor"; tarihli metin: "Çalışmaz". "6.0.0.188.330" (beş parça) ve "188" / "2026.11.01" (ana sürüm > 20) → Bilinmiyor (S3-03 düzeldi). |

## 13. Kadran: dosya ekleme
Hazırlık: GT 6'ya uygun (466 × 466, HWHD09) ve dağıtım izni olan bir `.hwt` (ör. kendi Theme Studio çıktın ya da
yazarın izin verdiği bir dosya), yanlış çözünürlüklü bir kadran (ör. 454 × 454) ve kadran olmayan bir dosya (ör. PDF).

| # | Adım | Beklenen |
|---|---|---|
| 13.1 | "Kadran ekle" → uygun `.hwt`. | Uyarısız eklenir; kartta başlık, boyut ("1,4 MB"), eklenme günü ve "Denetimden geçti: … 466 × 466 (HWHD09)". `description.xml` sıkıştırılmışsa "Çözünürlük doğrulanamadı" yazar ve onay sorulmaz. |
| 13.2 | Yanlış çözünürlüklü kadran. | "Dosyada sorun olabilir: Kadran 466 × 466 (HWHD09) için yapılmamış…" onayı; "Vazgeç" → eklenmez. "Yine de ekle" → kartta uyarıyla eklenir. |
| 13.3 | PDF ya da fotoğraf. | "Dosya adı .hwt ile bitmiyor" + "Dosya zip değil…" uyarısı. |
| 13.4 | 50 MB'tan büyük bir dosya (ör. video) seç. | "Dosya çok büyük: <ad> <boyut>. Kadran dosyaları birkaç MB olur; en çok 50 MB kabul edilir…" penceresi; kitaplığa eklenmez, çökme yok (S2-K6 düzeldi). Seçimden sonra pencerenin çıkması ne kadar sürdü, yaz (dosya önce önbelleğe kopyalanıyor). 50 MB'tan biraz küçük bir dosya: denetime girer ("zip değil" uyarısı). |
| 13.5 | Kitaplıktaki kadranı "Sil". | Onaydan sonra kart kaybolur; "Saatteki kadranlar etkilenmez." |

## 14. Kadran: saate yükleme
| # | Adım | Beklenen |
|---|---|---|
| 14.1 | Saat Gadgetbridge'e bağlıyken uygun kadranda "Saate yükle". (Yazılım "Çalışmaz" ise önce "Büyük olasılıkla çalışmaz… Yine de gönderilsin mi?" sorusu çıkar.) | Gadgetbridge'in onay ekranı açılır: kadran adı/önizleme, çözünürlük uyumlu, "Install" düğmesi açık. Açılmazsa ("No compatible device found" ya da hiçbir şey) bulguya yaz: `<queries>`, content URI izni ya da paket seçimi. |
| 14.2 | "Install"a bas, ilerlemeyi izle, bizim uygulamaya dön. | Kartta "Gadgetbridge'e gönderildi. Kadran saatte göründü mü?" + Evet/Hayır. |
| 14.3 | Saatte kadran listesine bak. Yazılım ≤ 6.0.0.188: kadran görünmeli. ≥ 6.0.0.328 / 6.1.x: aktarım %100 olur ama kadran görünmez (beklenen, bilinen engel). | Gerçekleşeni yaz. Uygulamada Evet/Hayır'a bas → rozet "saatte çalıştı" / "saatte görünmedi"; soru kalkar. |
| 14.4 | Aynı kadranı yeniden gönder. | Soru yeniden çıkar (önceki rozet durur). |
| 14.5 | Gönder, Gadgetbridge onay ekranında "Install"a bastıktan hemen sonra (ilerleme bitmeden) geri tuşuyla onay ekranını kapat. | DOĞRULANMADI: content URI okuma izni sürüyor mu? Yükleme hatayla mı bitiyor, sürüyor mu? Yaz. |
| 14.6 | Saat bağlı değilken (Bluetooth kapalı) gönder. | Gadgetbridge onay ekranı bağlanmayı dener; sonucu yaz. |
| 14.7 | Gadgetbridge'i kaldır (ya da devre dışı bırak), "Saate yükle" ve "Gadgetbridge'i aç". | "Gadgetbridge bulunamadı" açıklaması; çökme yok. |
| 14.8 | Kararlı ve nightly ikisi kuruluyken, saat yalnız nightly'ye eşliyse Sağlık → Kurulum'da "Nightly" seç, gönder. Sonra seçimi "Kararlı" yap, yeniden gönder. | "Nightly" seçiliyken onay ekranı nightly'de açılır ve yükler (S2-K3 düzeldi). "Kararlı" seçiliyken kararlıya gider ("No compatible device found" beklenir). Seçili sürüm kurulu değilse kurulu olana düşer. Sonucu yaz. |
| 14.9 | "Gadgetbridge'i aç". | Gadgetbridge açılır; saatteki kadranları seçmek/silmek orada yapılır. |
| 14.10 | Kitaplıktaki dosyayı (uygulama klasöründen) bir yolla silmek mümkün değilse atla; mümkünse sil ve "Saate yükle". | "Dosya bulunamadı… Kaydı silip dosyayı yeniden ekle." |

## 15. Sonuç tablosu (doldurulacak)
| Senaryo | Tarih | Cihaz / sürümler | Beklenen | Gerçekleşen | Bulgu |
|---|---|---|---|---|---|
| | | | | | |

## `docs/saglik-cihaz-testi.md`'ye göre eklenenler
Geliştiricinin listesindeki her madde yukarıda bir senaryoya karşılık geliyor. Ek olarak: Gadgetbridge kurulum ve ayar
adımları (1-2), tek tür izni geri alınınca ekranın davranışı (3.4, S2-01), yanlış Gadgetbridge sürümü seçimi (4.2),
"veri yok" ile 0'ın nasıl sınanacağı (5.5-5.6), İndirilenler tuzağında beklenen ve bilinen hatalı davranış (9.2, S2-01),
klasör silinince / izin kaldırılınca (9.7), GT 6 Pro cihaz adı (9.8), üst üste binen uyku oturumları (7.5, S2-04),
Bugün ekranında hata uyarısı (11.4, S2-K2) ve kadran senaryolarının tamamı (12-14). 3. turda: hata metinleri (üstte),
Health Connect hata nedeni (11.6, S3-06), iki sayılı sürüm metni (12.4), 50 MB sınırı (13.4).
