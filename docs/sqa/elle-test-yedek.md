# Elle test: yedekleme ve geri yükleme (cihazda)

Tarih: 2026-11-28 · Yazan: `sqa` · Dayanak: `README.md` "Yedekleme", `server/README.md`, `docs/sqa/bulgular-yedek.md`.
Son güncelleme: 2026-11-28, 2. tur (yalnız https; yedekleme durumu güvenli depoda, art arda yedek `unchanged`; "sahiplenme" sorusu ve
"Otomatik yedek bekliyor" durumu; senaryo 13-15 yeni).

Birim/sözleşme testleri Node'da koşuyor; şunları KANITLAMAZ, burada denenir: `serializeAsync` (WAL'deki aktarılmamış
değişikliklerin kopyaya girmesi), `deserializeDatabaseAsync` + `backupDatabaseAsync` (açık bağlantıya geri yükleme),
`expo/fetch`'in ikili gövdeyi ve `arrayBuffer()`'ı Android'de doğru taşıması (kodda `DOĞRULANMADI`), `expo-secure-store`,
Cloudflare + Traefik üzerinden gerçek ağ, Hermes'te SHA-256 süresi, yaşam döngüsü (öne gelme, uygulamayı kapatma).

## Nasıl kaydedilir
Her senaryo için: tarih/saat, telefon modeli + Android sürümü, uygulama derlemesi, **beklenen**, **gerçekleşen**, ekran
görüntüsü. Uyuşmazlık `docs/sqa/bulgular-yedek.md`'ye yeni kimlikle (Y-…) yazılır.

## Uyarılar (önce oku)
- Bu senaryolar **canlı sunucuyu** (`https://www.subhanakbenli.com/betterwatch-api`) kullanır; sunucuda en yeni 3 yedek her
  zaman kalır, aynı gün art arda çok yedek alınırsa o günün eski yedekleri silinir (saklama kuralı). Gerçek veriyle denemeden önce
  "Şimdi yedekle" ile güncel yedek alın ve aynı gün 3'ten fazla deneme yedeği yığmayın; ya da önce deneme verisiyle çalışın.
- Token'ı ekran görüntüsüne, nota, sohbete koymayın.
- "Yanlış token" senaryosunu 10 dakikada en çok birkaç kez deneyin: 10 hatalı denemede IP'niz 10 dakika engellenir (doğru
  token'la da 429 "Çok fazla deneme").

## Karşılaştırma yöntemi (veri aynı mı?)
Ekrandan: aşağıdaki "kontrol listesi"ni yedekten önce not edin, geri yüklemeden sonra aynısını kontrol edin.
1. Bugün ve 2 geçmiş gün: her öğündeki kalem adları, gramları, "tahmini" rozetleri, gün toplamı (kcal, P/K/Y, lif).
2. Kilo listesi (son 5 kayıt, ondalıklarıyla).
3. Kendi yemeklerim: adlar, 100 g değerleri, porsiyon; bir tarifin malzemeleri ve pişmiş ağırlığı/porsiyon sayısı.
4. Ayarlar: profil (cinsiyet, yaş, boy, aktivite), hedef.
5. Kadran: kayıt adları, "saatte çalıştı/görünmedi" rozetleri.

Tam karşılaştırma (sunucuya erişimi olan için, isteğe bağlı): silmeden hemen önce "Şimdi yedekle" (A), geri yükledikten sonra
yine "Şimdi yedekle" (B). Sunucuda iki dosyayı `server/README.md` "Yedeği elle geri alma"daki gibi açıp
`sqlite3 a.db .dump` ile `sqlite3 b.db .dump` çıktılarını karşılaştırın. Beklenen fark yalnız `settings` tablosunda
`backup_*`, `gadgetbridge_export_dir_uri`, `health_last_read_at` satırları.

## Senaryolar

### 1. İlk kurulum + token girme (telefon boş, sunucuda yedek yok)
1. Ayarlar → Yedekleme. Adres alanı varsayılanı göstermeli: `https://www.subhanakbenli.com/betterwatch-api`.
2. Token alanına token'ı yapıştırın (başına/sonuna boşluk ya da satır sonu ekleyerek de deneyin) → Kaydet.
- **Beklenen:** yazarken karakterler gizli (nokta); kaydedince alan kaybolur, "Token: kayıtlı" ve "Değiştir / Sil"
  görünür; "Bağlantı tamam. Sunucuda 0 yedek var." Geri yükleme sorusu ÇIKMAZ. Telefon boşken otomatik yedek alınmaz
  ("Henüz yedek alınmadı." kalır; uygulamayı arka plana alıp öne getirin, değişmemeli).

### 2. Bağlantı sınama
1. "Bağlantıyı sına".
- **Beklenen:** "Bağlantı tamam. Sunucuda N yedek var." Düğmeler iş sürerken soluk, altında "Bağlantı sınanıyor…".
2. Adresi `https://www.subhanakbenli.com` yapıp Kaydet → "Bağlantıyı sına". **Beklenen:** "Adres yanlış: …".
3. Adresi `https://www.subhanakbenli.com/betterwatch-api/v1` yapıp sınayın. **Beklenen:** "Adres yanlış: …" (Y-03 düzeldi).
4. Adresi `www.subhanakbenli.com/betterwatch-api` (şemasız) → Kaydet. **Beklenen:** "Adres https:// ile başlamalı." penceresi; adres kaydedilmez.
5. Adresi `http://www.subhanakbenli.com/betterwatch-api` → Kaydet. **Beklenen:** aynı pencere, adres kaydedilmez, hiçbir istek gitmez
   (Y-02 düzeldi: yalnız https). `HTTPS://WWW.SUBHANAKBENLI.COM/betterwatch-api` kabul edilir (büyük harf şema).
6. Adresi sonunda `/` ve boşlukla doğru adrese geri getirip Kaydet. **Beklenen:** alan `/` olmadan kaydedilir, sınama başarılı.

### 3. Yanlış token
1. "Değiştir" → bilerek yanlış token → Kaydet.
- **Beklenen:** "Token yanlış." Uyarı/hata metninde token geçmez. "Bağlantıyı sına" da "Token yanlış." der.
2. Doğru token'ı yeniden girin. **Beklenen:** "Bağlantı tamam."

### 4. Elle yedek
1. Birkaç kalem, bir kilo, bir kendi yemeği ekleyin → Ayarlar → "Şimdi yedekle".
- **Beklenen:** "Yedeklendi (… KB)." penceresi; durum satırı "Son yedek: <bugün, saat> · <boyut>".
2. Hiçbir şeyi değiştirmeden yeniden "Şimdi yedekle". **Beklenen:** "Veriler son yedekten beri değişmemiş; son yedek güncel." (Y-01 düzeldi);
   "Yedekten geri yükle" listesinde yeni satır eklenmez. Not: Sağlık ekranı açıldıysa "son sağlık okuma zamanı" veri tabanına yazıldığı
   için içerik değişmiş sayılır ve "Yedeklendi" çıkar; bu beklenen.
3. İlk kez "Şimdi yedekle" (bu sunucuya henüz yedek alınmamış, sunucuda başka yedek var): önce senaryo 13'teki soru çıkar.
4. **WAL denetimi (önemli):** bir kalem ekleyin ve HEMEN (5 sn içinde) "Şimdi yedekle"; sonra senaryo 7 ile bu yedeği başka bir
   kuruluma/temiz kuruluma geri yükleyin. **Beklenen:** son eklenen kalem yedekte var (kopya WAL'deki değişiklikleri içermeli).

### 5. Otomatik yedek (20 saat beklemeden)
Otomatik yedek uygulama açılınca ve öne gelince, son başarılı yedekten 20 saat geçmişse çalışır.
1. "Şimdi yedekle" ile yedek alın; saati not edin.
2. Telefonun Ayarlar → Tarih ve saat → otomatik saati kapatın, tarihi **1 gün ileri** alın.
3. Uygulamayı arka plana alıp öne getirin (ya da kapatıp açın), 10 sn bekleyin, Ayarlar → Yedekleme.
- **Beklenen:** pencere AÇILMADAN "Son yedek" yeni (ileri alınmış) saati gösterir.
4. Tarihi gerçek saate geri alın (otomatik saat açık), uygulamayı öne getirin.
- **Beklenen:** son yedek artık "gelecekte" göründüğü için bir yedek daha alınır (saat geri alınınca sonsuza dek beklememe
  kuralı); hemen tekrar öne getirince yeni yedek alınmaz (1 saat deneme aralığı / 20 saat).
5. Telefon boşken (senaryo 1 durumu) aynı adımlar: **Beklenen:** otomatik yedek alınmaz.

### 6. Uçak modu
1. Uçak modunu açın → "Şimdi yedekle". **Beklenen:** "Sunucuya ulaşılamadı. …" penceresi; durumda turuncu
   "Son deneme başarısız (<saat>): Sunucuya ulaşılamadı…". Uygulama donmaz (en çok 3 dk içinde sonuç).
2. Uçak modu açıkken, 5. senaryodaki gibi saati ileri alıp uygulamayı öne getirin. **Beklenen:** pencere açılmaz; hata yalnız
   Ayarlar'da görünür. 1 saat dolmadan öne getirmeler yeniden denemez (son deneme saati değişmez).
3. Uçak modunu kapatın. **Beklenen:** "Şimdi yedekle" başarılı, turuncu hata satırı kaybolur.
4. Uçak modunda "Yedekten geri yükle". **Beklenen:** "Sunucuya ulaşılamadı", telefondaki veri aynı.

### 7. Uygulamayı silip yeniden kurma + geri yükleme (asıl senaryo)
1. Gerçekçi veriyle (birkaç gün kalem, kilo, kendi yemeği, tarif, profil, hedef, bir kadran) "Karşılaştırma yöntemi"ndeki listeyi
   not edin; isterseniz Gadgetbridge dışa aktarım klasörünü seçili bırakın. "Şimdi yedekle".
2. Uygulamayı kaldırın, yeniden kurun ve açın. Hiçbir veri girmeden Ayarlar → Yedekleme → token → Kaydet.
- **Beklenen:** "Sunucuda yedek var" penceresi (senaryo 13): "Sunucuda <tarih> tarihli yedek var; bu telefon bu sunucuya henüz yedek
  almadı …", düğmeler "Sonra / Bu telefonla devam / Geri yükle" → "Geri yükle" → kısa süre sonra "Geri yüklendi". Uygulama yeniden başlamaz.
3. Kontrol listesinin tamamını karşılaştırın (Bugün, geçmiş günler, Kilo, Kendi yemeklerim, Ayarlar, Kadran).
- **Beklenen:** hepsi aynı. Adres ve yedek durumu bu telefonun (son yedek bilgisi bu kurulumun), Sağlık'ta Gadgetbridge
  klasörü **yeniden seçilmeli** (klasör izni telefona özgü; yedekten gelmez). Kadran kartları "dosya yok" rozetli (senaryo 11).
4. Uygulamayı arka plana alıp öne getirin. **Beklenen:** otomatik yedek bir yedek alabilir (geri yükleme telefonu eşleştirdi; bu
   kurulumda son yedek bilgisi yok); sunucudaki eski yedek silinmez.
5. **Telefonda veri varken yeniden kurulum (Y-04 kararı):** yeniden kurup token girmeden ÖNCE bir kalem ekleyin, sonra token girin.
   **Beklenen:** yine "Sunucuda yedek var" sorusu çıkar (telefonda veri olsa da). "Geri yükle" → önce tek kalemli veri sunucuya güvenlik
   yedeği olarak yüklenir, sonra eski veri gelir; listede en üstte güvenlik yedeği, altında eski tam yedek.

### 8. Telefonda veri varken geri yükleme (güvenlik yedeği)
1. Veri olan telefonda "Yedekten geri yükle" → listeden ESKİ bir yedek (ikinci ya da üçüncü satır) → onay metnini okuyun → "Geri yükle".
- **Beklenen:** onay "Telefondaki veriler bu yedekle DEĞİŞTİRİLECEK. Yedek: <tarih>, <boyut>. Telefonda veri varsa önce sunucuya
  yedeklenir."; sonunda veriler o eski yedeğin; "Son yedek" geri yüklemeden hemen önceki saati gösterir; liste yeniden açılınca en
  üstte o güvenlik yedeği var.
2. Hemen en üstteki (güvenlik) yedeği geri yükleyin. **Beklenen:** telefon 1. adımdan önceki haline döner.
3. Uçak modunu geri yükleme onayından hemen sonra açmak zordur; yerine: indirme bitince güvenlik yedeği başarısız olursa "Güvenlik
   yedeği alınamadı … Yine de geri yüklensin mi?" çıkmalı. Görülürse "Vazgeç" → veri değişmemeli.

### 9. Geri yükleme sırasında uygulamayı kapatma
1. Veri olan telefonda geri yüklemeyi başlatın, "Geri yükleniyor…" görünür görünmez uygulamayı son uygulamalardan kaydırarak kapatın.
2. Yeniden açın.
- **Beklenen:** veriler ya tamamen eski (geri yükleme olmamış) ya da tamamen yedekteki; karışık/yarım durum yok, uygulama açılıyor,
  Bugün ekranı hata vermiyor. Hangisi olduğunu kaydedin. Farklı anlarda 3 kez deneyin (indirme sırasında, hemen "Geri yüklendi"den önce).

### 10. Eski yedek seçme / şema sürümü
1. Listede birden fazla yedek varken en alttakini seçin. **Beklenen:** tarih/saat yerel saatle ("28 Kasım 2026 Cumartesi 13:14"),
   boyut doğru; geri yüklenince o tarihteki veriler.
2. (Yalnız uygulamanın daha yeni sürümüyle alınmış bir yedek varsa) seçince **Beklenen:** hiçbir şey indirilmeden "Bu yedek uygulamanın
   daha yeni bir sürümüyle alınmış. Önce uygulamayı güncelle." Telefondaki veri aynı.

### 11. Kadran kaydı "dosya yok"
1. Kadran kitaplığında en az bir kadran varken yedek alın, senaryo 7 ile yeniden kurup geri yükleyin → Kadran sekmesi.
- **Beklenen:** her kart turuncu "dosya yok" rozetli, "Kadran dosyası bu telefonda yok (kayıt yedekten gelmiş olabilir). Kaydı sil,
  dosyayı yeniden ekle."; "Saate yükle" düğmesi YOK, yalnız "Sil". Sil → kayıt kaybolur, hata yok. Aynı .hwt'yi yeniden ekleyince
  normal kart.
2. Aynı telefonda (yeniden kurmadan) eski bir yedeği geri yükleyin. **Beklenen:** yedekte olan ve dosyası duran kadranlar normal;
   yedekte olmayan kadranların kayıtları kaybolur (dosyaları kitaplık klasöründe sahipsiz kalır, görünmez).

### 12. Token'ı silme
1. "Sil" → onay "Kayıtlı token silinsin mi? Otomatik yedek durur." → Sil.
- **Beklenen:** "Token: kayıtlı" yerine boş token alanı; "Bağlantıyı sına / Şimdi yedekle / Yedekten geri yükle" soluk; saati ileri
  alıp öne getirince otomatik yedek alınmaz.

### 13. "Sunucuda yedek var" sorusu (sahiplenme)
Soru, telefon bu sunucu adresiyle eşleşmemişken ve sunucuda en az bir yedek varken çıkar: token kaydedilince ve "Şimdi yedekle"de.
Eşleşme başarılı yedek, geri yükleme ya da "Bu telefonla devam" ile konur; token silinince/değişince ve adres değişince kalkar.
1. Senaryo 7'deki gibi yeniden kurun, bir kalem ekleyin, token girin → soru çıkar → **"Sonra"**.
- **Beklenen:** hiçbir şey yüklenmez. Saati 1 gün ileri alıp uygulamayı öne getirin, Ayarlar → Yedekleme: turuncu
  "Son deneme başarısız (…): Otomatik yedek bekliyor: sunucuda bu telefondan alınmamış yedek var. "Şimdi yedekle"ye basıp ne yapılacağını seç."
  **Pencere açılmaz** (Y-05: Ayarlar'a bakılmazsa yedek alınmadığı fark edilmez; bu satırın görünüp görünmediğini kaydedin).
  "Yedekten geri yükle" listesi değişmemiş (eski tam yedek duruyor).
2. Pencerenin dışına dokunun (iptal). **Beklenen:** "Sonra" ile aynı.
3. "Şimdi yedekle" → soru yeniden çıkar → **"Bu telefonla devam"**. **Beklenen:** "Yedeklendi (…)"; turuncu satır kaybolur; sonraki
   "Şimdi yedekle"ler soru sormaz; liste en üstte yeni yedek, altında eski tam yedek.
4. Telefon boşken (hiç veri yok) "Bu telefonla devam": **Beklenen:** "Bu telefonla devam ediliyor; veri girilince yedeklenir.", yükleme yok.

### 14. Eşleşmenin kalkması
1. **Token:** eşleşmiş telefonda "Sil" → token'ı yeniden girin. **Beklenen:** soru yeniden çıkar (sunucudaki son yedek bu telefonun olsa da).
   Token silikken saati ileri alıp öne getirince hiçbir istek/hata olmaz.
2. **Adres:** adresi yedekleri olan başka bir sunucuya çevirin (varsa) → saati ileri alın, öne getirin. **Beklenen:** otomatik yedek
   bekler (turuncu satır); "Şimdi yedekle" soruyu sorar. Eski adrese dönünce soru sorulmaz. Sunucu boşsa hiç sorulmaz, doğrudan yedeklenir.

### 15. Güncellemeden önce yedek almış telefon (Y-05)
1. Bu sürümden önceki uygulamayla yedek almış telefonda güncellemeyi kurun. Ayarlar'a girmeden 1-2 gün kullanın (ya da saati ileri alın).
- **Bilinen (Y-05):** eski yedek durumu silindiği için telefon eşleşmemiş sayılır; otomatik yedek pencere açmadan bekler. Ayarlar →
  Yedekleme'de turuncu "Otomatik yedek bekliyor" satırı ve "Son yedek: Henüz yedek alınmadı." beklenir; listede son yedek bu telefonun.
2. "Şimdi yedekle" → soru → "Bu telefonla devam". **Beklenen:** "Veriler son yedekten beri değişmemiş" ya da "Yedeklendi"; bundan sonra
   otomatik yedek normal. "Geri yükle" SEÇMEYİN (son yedekten sonra girilenler geri alınır; güvenlik yedeğinden kurtarılabilir).

### 16. Süre (Hermes'te SHA-256)
1. Veri tabanı birkaç MB olduğunda (uzun kullanım sonrası) geri yükleme süresini ölçün (onaydan "Geri yüklendi"ye).
- **Beklenen:** birkaç saniye; ekran donmuş görünse bile 1 dakikadan kısa. Süreyi ve "Son yedek" boyutunu kaydedin.
