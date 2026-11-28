# SQA: yedekleme / geri yükleme (uygulama tarafı)

Tarih: 2026-11-28 · Yazan: `sqa` · Dayanak: görev metnindeki sözleşme ve ürün kararları, `README.md` "Yedekleme",
`server/README.md` (API). Uygulama kodu, `server/` ve `veri/` değiştirilmedi; yalnız `__tests__/yedek/`,
`__tests__/yardimci/` (yeni yardımcılar) ve `docs/sqa/`. Sunucunun kendi testleri başka bir SQA'da
(`server/test/`, `docs/sqa/bulgular-sunucu.md`); bu belge onlara dokunmaz.

## Durum (2. tur, 2026-11-28: düzeltmelerin doğrulanması)

Koşu: kök `nice -n 15 npm test` çıkış kodu **0**: 56 dosya, 1.722 test, hepsi geçti; yedek testleri 9 dosya, 310 test,
**`test.failing` yok**. Sunucu `cd server && nice -n 15 node --test` çıkış kodu **0**: 97 test, 0 düşen, 0 `todo`.
`typecheck` ve `lint` temiz. Alt süreçler kapanıyor (`pgrep -f server/src/server.mjs` boş; canlı container'ın `/app/server.mjs`
süreci bizim değil, ona dokunulmadı).

| Bulgu | Durum | Nasıl düzeldi (kodda okundu) / doğrulayan test |
|---|---|---|
| Y-01 "aynı içerik → unchanged" hiç olmuyordu | **düzeldi** | Durum veri tabanından çıktı: `backupStatusStore.ts` (`expo-secure-store`, `backup_status` tek JSON); `settings`'te yalnız `backup_server_url`; eski `backup_last_*` satırlarını `deleteLegacyBackupStatus` her açılışta siler (`initExpoDatabase`). Genel çözüm: yedeği değiştiren tek kaynak kalkmış. `geriYuklemeAkisi.test.ts` (art arda 3 yedek → 2. ve 3. `unchanged`, sunucuda yedek sayısı artmıyor; veritabanında durum satırı/yedek id'si yok), `backupStatus.test.ts`, `backupRepository.test.ts` |
| Y-02 düz `http://` kabul | **düzeldi** | `normalizeServerUrl` yalnız `^https://`; UI metni "Adres https:// ile başlamalı." `backupDomain.test.ts` (http, HTTP, localhost, 127.0.0.1, `[::1]`, şemasız, `https:ornek`, `//ornek` → null; `HTTPS://`, port, IPv6 → kabul) |
| Y-03 yanlış taban yol → "Yedek sunucuda bulunamadı" | **düzeldi** | `checkHealth` ve `listBackups` her 404'ü `wrong_address` yapar; indirmede 404 hâlâ `not_found` (doğru). `backupClient.test.ts`, `sozlesme.test.ts` (gerçek sunucuda 3 yanlış taban yol, sağlık + bağlantı sınama) |
| Y-04 yeniden kurulumdan sonra eski yedeklerin erimesi | **düzeldi (asıl risk kapandı)**; yan etkisi Y-05, kenar yolu Y-06 | Eşleşme (`pairedServerUrl`): eşleşmemiş telefon + sunucuda yedek → otomatik yedek yüklemez, "Şimdi yedekle" ve token kaydı sorar. Kullanıcı onayı olmadan eski tam yedeğin üstüne yükleme yapan yol yalnız Y-06'da kaldı. `geriYuklemeAkisi.test.ts` "sahiplenme senaryoları" (a)-(d), "otomatik yedek: eşleşmemiş telefon" (7 gün boyunca 0 yükleme, tam yedek duruyor) |
| Token'da görünmez karakter (not) | **düzeldi** | `normalizeToken`: `\s` + U+200B–U+200D + U+2060. `backupDomain.test.ts` |
| **Y-05** (yeni) eşleşmemiş telefonda otomatik yedek sessizce durur | **açık** · orta | aşağıda |
| **Y-06** (yeni) geri yükleme yarıda kalırsa telefon eşleşmiş kalır | **açık** · düşük | aşağıda |

Yeni test dosyası `__tests__/yedek/backupStatus.test.ts`: `decideBackupStart` 4 birleşim, `parseBackupStatus` (bozuk/boş/nesne olmayan
JSON, eksik alan, alan başına yanlış tip, `1e400`, fazladan alan, 2048 bayta yakın değer), `backupStatusStore` (taklit secure store:
başarı/başarısızlık/eşleşme/eşleşmeyi kaldırma, tek anahtar, bozuk kaydın düzelmesi, gerçekçi en kötü değerin < 2048 bayt olması).
Güncellenen: `backupRepository.test.ts` (yalnız adres, telefona özgü 3 anahtar, `deleteLegacyBackupStatus`), `geriYuklemeAkisi.test.ts`
(durum güvenli depodan; eşleşmiş/eşleşmemiş otomatik yedek ayrı; sahiplenme (a) tam yedek durur + "Geri yükle" + "Bu telefonla devam"
[veriyle ve boşken], (b) yedekli başka sunucuya adres değişimi, (c) token silip yeniden girme, (d) boş sunucu; eski biçimli yedeğin
`backup_last_*` satırları; `findUnpairedServerBackup` eşleşmişken ağa çıkmaz).

### Y-05 · orta · Eşleşmemiş telefonda otomatik yedek yalnız Ayarlar'da "bekliyor" diyerek süresiz durur
- **Dosya:** `src/ui/backup/backupRunner.ts:117-140` (`needs_choice` yalnız `recordBackupFailure`), `src/ui/backup/AutoBackup.tsx`
  (pencere/uyarı yok), `src/data/backupRepository.ts` `deleteLegacyBackupStatus` (eski durum silinir, eşleşmeye çevrilmez).
- **Durumlar:** (1) **Bu güncellemeden önce yedek almış her telefon:** eski durum satırları siliniyor, `pairedServerUrl` boş; sunucudaki
  yedekler (zaten bu telefonun) yüzünden otomatik yedek güncellemenin ilk gününden itibaren durur. (2) Token kaydındaki soruda "Sonra"
  ya da pencerenin dışına dokunma (`cancelable: true`). (3) Yedekleri olan başka bir sunucu adresine geçme (adres kaydı soru sormaz).
- **Beklenen (kullanıcı açısından):** veri kaybına karşı tek güvence otomatik yedek; durduğunda kullanıcı Ayarlar'a girmeden haberdar olmalı.
- **Gerçekleşen:** pencere yok; yalnız Ayarlar → Yedekleme'de turuncu "Son deneme başarısız (…): Otomatik yedek bekliyor: …". Ayarlar'a
  bakmayan kullanıcı süresiz yedeksiz kalır. (1)'de soru da yersiz: sunucudaki son yedek bu telefonun kendisi; yanlışlıkla
  "Geri yükle" seçilirse son yedekten bu yana girilenler geri alınır (önce güvenlik yedeği alındığı için kurtarılabilir).
- **Kanıt:** `geriYuklemeAkisi.test.ts` "otomatik yedek: eşleşmemiş telefon" (7 gün boyunca 0 yükleme; davranış karara uygun, risk
  kullanıcıya ulaşmamasında). Arayüz kısmı kod okumasıyla.
- **Öneri:** (a) tek seferlik geçiş: `deleteLegacyBackupStatus` öncesi `backup_last_id` varsa ve adres aynıysa telefonu eşleşmiş say
  (sunucudaki son yedeğin id'si eski durumdaki id ile aynıysa kesin); (b) "bekliyor" 1 günden uzun sürerse Bugün ekranında kalıcı bant
  ya da açılışta bir kez pencere. Karar kullanıcının.

### Y-06 · düşük (karar gerektirir) · "Geri yükle" güvenlik yedeğinden sonra başarısız olursa telefon eşleşmiş kalır
- **Dosya:** `src/ui/backup/backupRunner.ts:187-195`: güvenlik yedeği `uploadRecorded` → `recordBackupSuccess(…, config.baseUrl)` telefonu
  eşleştirir; ardından `replaceDatabase` hata verirse eşleşme geri alınmaz.
- **Senaryo:** yeniden kurulmuş, tek kalemli, eşleşmemiş telefonda soruya "Geri yükle"; güvenlik yedeği alınır; son adım (bellek içi açma,
  `quick_check`, migration ya da `backupDatabaseAsync`) başarısız → telefon değişmez ama artık eşleşmiş. Otomatik yedek bir daha sormadan
  boşa yakın veriyi her gün yükler; kullanıcı yeniden geri yüklemeyi denemezse eski tam yedek saklama kuralıyla erir (Y-04'ün asıl riski,
  dar bir yoldan).
- **Kararla ilişkisi:** kararda "eşleşme başarılı yedekle konur" yazıyor; güvenlik yedeği de başarılı yedek. Kullanıcının niyeti ise
  "geri yükle"ydi, "bu telefonla devam" değil.
- **Kanıt:** `geriYuklemeAkisi.test.ts` → "Y-06 belgeleme: …" (geçiyor; davranışı belgeler).
- **Öneri:** güvenlik yedeği eşleşme koymasın, eşleşmeyi yalnız geri yüklemenin sonu koysun (ya da hata yolunda önceki eşleşme durumu geri yazılsın).

### 2. tur notları (bulgu değil)
- Eşleşme adres metninin birebir eşitliğiyle: aynı sunucu büyük/küçük harf farkıyla yeniden yazılırsa (`HTTPS://…`) bir kez daha sorulur. Zararsız.
- `https://kullanici:parola@…` adresi kabul ediliyor (gereksinimde yok). Node fetch böyle adresle istek kurmuyor ("Sunucuya ulaşılamadı");
  cihazda denenmedi. Belgeleme testi var.
- `needs_choice` "Son deneme başarısız" başlığıyla gösteriliyor; bekleme durumu için "Otomatik yedek bekliyor" başlığı daha doğru olur (Y-05 ile birlikte).
- Token silinince otomatik yedek hiç istek atmıyor (testli). Token yeniden girilince sunucudaki son yedek bu telefonun olsa bile sorulur (karar).
- Durum değeri güvenli depoda; yeni hata metinleri dahil gerçekçi en kötü değer 2048 baytın altında. Adres uzunluğu sınırsız; 1.800 karakterden
  uzun adres değeri sınırı aşar (expo-secure-store şimdilik yalnız uyarı basıyor). Pratikte yok.

## 1. tur durumu (tarihçe)

Koşu: `nice -n 15 npm test` çıkış kodu **0**; 55 test dosyası, 1.641 test, hepsi geçti (yeni: 8 dosya, 229 test; bunların
**4'ü `test.failing`**, aşağıdaki bulguları kanıtlıyor). Testlerden önce: 47 dosya, 1.412 test. typecheck ve lint temiz.
Alt süreç olarak açılan sunucuların hepsi kapatılıyor (`pgrep -f server/src/server.mjs` boş).

| Dosya | Ne sınar |
|---|---|
| `__tests__/yedek/sha256.test.ts` | NIST vektörleri ("", "abc", 448/896 bit, 1 milyon 'a'); 0-300 baytın her uzunluğu ve 3 MB'a kadar büyük girdiler Node `crypto` ile |
| `__tests__/yedek/backupDomain.test.ts` | `isAutoBackupDue` sınırları, adres/token normalleştirme, yanıt ayrıştırıcıları, `errorCodeForResponse` (Cloudflare/nginx HTML gövdeleri), `checkDownloadedBackup`, `readSchemaVersion` ve `forceRollbackJournal` gerçek WAL/rollback dosyalarıyla |
| `__tests__/yedek/formatDateTime.istanbul.test.ts` | yerel saat gösterimi, gece yarısı / yıl sonu |
| `__tests__/yedek/backupRepository.test.ts` | `hasUserData` her veri türü için ayrı, yedek durumu kayıtları, telefona özgü anahtarların listesi ve yazılması |
| `__tests__/yedek/backupClient.test.ts` | taklit fetch: her ucun yöntemi/yolu/başlıkları/gövdesi, hata kodları, ağ hatası, zaman aşımı (sahte zamanlayıcı), token'ın hiçbir hata metninde/nesnesinde geçmemesi |
| `__tests__/yedek/sozlesme.test.ts` | **gerçek sunucu** (`node server/src/server.mjs`, alt süreç, geçici dizin) + **gerçek istemci**, Node fetch |
| `__tests__/yedek/uctanUcaVeri.test.ts` | gerçek migration'lar + gerçekçi veri, WAL → yükle → indir → doğrula → aç → her tablonun her satırı; eski şemalı yedeğin yükseltilmesi |
| `__tests__/yedek/geriYuklemeAkisi.test.ts` | `backupRunner` + `expoDatabaseBackup` akışı; expo-sqlite'ın yerel parçaları `node:sqlite` ile taklit (`__tests__/yardimci/sahteExpoSqlite.ts`), gerçek sunucuya karşı |

**Sözleşme testi sonucu:** iki taraf uyuşuyor. Sağlık, bağlantı sınama (doğru/yanlış token), yükle → listele → indir
(baytlar ve sha birebir), aynı içerik → `unchanged`, `latest`, olmayan/biçimsiz id → `not_found`, sqlite olmayan → `not_sqlite`,
boş → `empty`, `X-App-Version` 64/65 karakter, sonunda `/` olan adres, `MAX_BYTES` aşımı → `too_large` (sunucu bağlantıyı
kapatsa da Node fetch 413'ü okuyabiliyor), 10 yanlış denemeden sonra `rate_limited`, kapalı port → `unreachable`; ~2 MB dosya
baytı baytına geri geliyor. Tek uyumsuzluk mesaj düzeyinde: Y-03.

**Veri bütünlüğü sonucu:** gerçekçi veri tabanı (40 günlük kalemi, 12 kilo, 4 kendi yemeği/tarif + 4 malzeme, 2 kadran kaydı,
14 ayar; Türkçe/emoji metin, ondalık, NULL, AUTOINCREMENT sayaçları) WAL modunda üretilip `forceRollbackJournal` → sunucu →
indirme → doğrulama sonrası açıldığında **her tablonun her satırı ve şema aynı**; `integrity_check` ok; `forceRollbackJournal`
yalnız 18-19. baytları değiştiriyor. Yalnız 1. migration'lı yedek indirilip migration koşulunca veri korunuyor, şema yeni kurulumla
birebir aynı. Geri yükleme akışının taklitli testinde: boş telefona geri yüklemede veri yedekle aynı, telefona özgü 8 ayar
telefonun değeriyle (yoksa silinmiş), profil/hedef yedekten; telefonda veri varken güvenlik yedeği **değiştirmeden önce** alınıyor
ve içeriği telefonun eski verisi; 12 hata yolunun (yeni şema [listede ve dosyada], özet uyuşmazlığı, yarım indirme, sha başlığı yok,
sqlite olmayan gövde, 404, ağ kopması, sunucuda bozuk dosya, sunucuda yarım dosya, son kopyalama adımı hatası, güvenlik yedeği
alınamayıp vazgeçme) hiçbirinde telefondaki kullanıcı verisi değişmiyor, bellek içi kopya kapanıyor, kilit bırakılıyor.
Aynı anda iki otomatik tetikleme tek yükleme yapıyor; yedek sürerken geri yükleme/ikinci yedek `busy`, otomatik yedek sessizce atlıyor.

**Sınır (abartmamak için):** Node'da `serializeAsync`, `deserializeDatabaseAsync` ve `backupDatabaseAsync` yok. Taklit,
WAL'i aktarıp dosyayı okuyor; geri yükleme kopyası geçici dosya; son kopyalama Node'un `backup()`'ı (sqlite3_backup) ile hedef
dosyaya ikinci bir bağlantıdan. Yani akışın sırası ve hata yolları kanıtlı; expo-sqlite'ın Android'deki yerel davranışı
(WAL'deki aktarılmamış değişikliklerin kopyaya girmesi, açık bağlantıya backup, `expo/fetch`'in ikili gövdesi) kanıtlı değil:
`elle-test-yedek.md`.

| Bulgu | Önem | Kanıt |
|---|---|---|
| Y-01 "içerik aynıysa yeni yedek oluşmaz" hiç gerçekleşmiyor | düşük | `geriYuklemeAkisi.test.ts` `test.failing` |
| Y-02 düz `http://` adres kabul ediliyor | orta (gizlilik, koşullu) | `backupDomain.test.ts` `test.failing` |
| Y-03 yedek sunucusunda yanlış taban yol → "Yedek sunucuda bulunamadı" | düşük | `backupClient.test.ts`, `sozlesme.test.ts` `test.failing` |
| Y-04 yeniden kurulumdan sonra eski yedeklerin saklama kuralıyla silinmesi | düşük (tasarım riski) | test yok, akıl yürütme aşağıda |

## 1. tur bulguları (Y-01…Y-04 düzeldi; tarihçe)

### Y-02 · orta (gizlilik, koşullu) · Düz `http://` adres kabul ediliyor
- **Dosya:** `src/domain/backup.ts:110-112` (`/^https?:\/\//`), `src/ui/settings/BackupSection.tsx:77` ("Adres http:// ya da https://
  ile başlamalı.").
- **Yeniden üretme:** Ayarlar → Yedekleme → adres `http://www.subhanakbenli.com/betterwatch-api` → Kaydet.
- **Beklenen:** reddedilir. Token (`Authorization` başlığı) ve kişisel veri tabanının tamamı şifresiz gitmemeli.
- **Gerçekleşen:** kabul edilir ve kaydedilir.
- **Neden "koşullu":** `targetSdkVersion` 36'da Android, release derlemede düz HTTP'yi varsayılan olarak engeller (uygulamada
  `usesCleartextTraffic` ayarı yok). Öyleyse istek gitmez, kullanıcı yanıltıcı "Sunucuya ulaşılamadı" görür. Derlenmiş APK'nın
  manifesti görülmedi (APK burada alınmıyor), DOĞRULANMADI. Bir gün düz HTTP açılırsa (ör. yerel deneme için) token ve veri açıkta
  gider; Cloudflare'in http → https yönlendirmesi de ilk isteği (token'la birlikte) kurtarmaz.
- **Öneri:** yalnız `https://` kabul et.
- **Kanıt:** `__tests__/yedek/backupDomain.test.ts` → `test.failing` "düz http:// adres reddedilmeli".

### Y-01 · düşük · "İçerik son yedekle aynıysa sunucu yeni yedek oluşturmaz" hiçbir zaman gerçekleşmiyor
- **Dosya:** `src/ui/backup/backupRunner.ts:100-105` + `src/data/backupRepository.ts:56-65`. Her başarılı yüklemeden sonra
  `backup_last_success_at`, `backup_last_attempt_at`, `backup_last_id`, `backup_last_bytes` **yedeklenen veri tabanının kendisine**
  yazılıyor; bir sonraki anlık kopya bu yüzden her zaman farklı.
- **Yeniden üretme:** "Şimdi yedekle" → hiçbir şeyi değiştirmeden yeniden "Şimdi yedekle".
- **Beklenen (README "Otomatik yedek"):** ikincisinde sunucu `unchanged` döner, "Veriler son yedekten beri değişmemiş" yazar, yeni
  yedek oluşmaz.
- **Gerçekleşen:** her seferinde yeni yedek ve "Yedeklendi (…)". Otomatik yedek de veri değişmese günde bir yeni yedek oluşturur.
- **Etki:** veri kaybı yok. Sunucunun "en yeni 3" kuralı aynı gün art arda basılan "Şimdi yedekle"lerle o günün daha eski
  yedeklerini siler (önceki günlerin günlük yedeği etkilenmez). `unchanged` mesajı ölü kod gibi.
- **Kanıt:** `__tests__/yedek/geriYuklemeAkisi.test.ts` → `test.failing` "veri değişmeden arka arkaya iki yedek → ikincisi unchanged".

### Y-03 · düşük · Yedek sunucusunun kendisinde yanlış taban yol "Adres yanlış" yerine "Yedek sunucuda bulunamadı" diyor
- **Dosya:** `src/integrations/backup/backupClient.ts:52-57` → `src/domain/backup.ts:162`. Sunucu tanımadığı her yola
  `404 {"error":"not_found"}` döner (`server/src/app.mjs` `routeRequest`); `checkHealth` bunu `not_found` yapar.
- **Yeniden üretme:** adres `https://www.subhanakbenli.com/betterwatch-api/v1` (ya da `.../betterwatch-api/api`) → "Bağlantıyı sına".
- **Beklenen:** "Adres yanlış: bu adreste yedek sunucusu yanıt vermiyor." (sağlık ucu yoksa adres yanlıştır).
- **Gerçekleşen:** "Yedek sunucuda bulunamadı." Kullanıcı sorunun adres olduğunu anlamaz. Tamamen başka bir adreste (nginx/Cloudflare
  HTML 404) doğru mesaj çıkıyor; yalnız yedek sunucusunun alt yolları yanlış.
- **Kanıt:** `__tests__/yedek/backupClient.test.ts` ve `__tests__/yedek/sozlesme.test.ts` (gerçek sunucu) → `test.failing`
  "yanlış taban yol … wrong_address".

### Y-04 · düşük (tasarım riski) · Yeniden kurulumdan sonra eski yedekler saklama kuralıyla eriyebilir
- **Dosyalar:** `src/ui/settings/BackupSection.tsx:132` (geri yükleme önerisi yalnız `hasUserData` yanlışken),
  `src/ui/backup/backupRunner.ts:81-97`, sunucu `server/src/retention.mjs`.
- **Senaryo:** uygulama silinip yeniden kurulur; kullanıcı token'ı girmeden önce bir kalem/kilo ekler. Token girilince öneri çıkmaz
  (telefonda "veri var"), otomatik yedek hemen (son yedek bilgisi yok) neredeyse boş veri tabanını yükler ve sonra her gün yükler.
  Saklama kuralı "en yeni 3 + son 30 günde günün en sonuncusu + daha eskide ayın en sonuncusu" olduğundan: yeniden kurulum eski
  telefonun son yedeğiyle aynı UTC gününde olduysa o günün sonuncusu artık boşa yakın yedektir ve tam yedek 3 yükleme sonra
  (≈2 gün) silinir; önceki günlerin tam yedekleri 30 gün sonra ayın son (boş) yedeğine ezilir.
- **Etki:** kullanıcı listeden elle geri yükleyebilir (güvenlik yedeği de alınır), yani veri ancak durum günlerce fark edilmezse
  kaybolur. Birleştirme olmaması bilinçli karar; yine de tek güvence bu olduğu için yazıldı.
- **Öneri (karar kullanıcının):** token ilk kez girildiğinde sunucuda yedek varsa telefon boş olmasa da sor; ya da otomatik
  yedekten önce "sunucudaki son yedek bu telefondan değil" uyarısı.
- **Kanıt:** test yok (sunucu saati alt süreçte ileri alınamıyor); akıl yürütme `retention.mjs` ve yukarıdaki satırlardan.

## Kod denetimi (cihazda koşturulamayan kısım)

`src/data/expoDatabaseBackup.ts`, `src/ui/backup/backupRunner.ts`, `AutoBackup.tsx`, `BackupSection.tsx` okundu:

- **Adım sırası (doğru):** listedeki sürüm yeniyse indirme yok → indir → `checkDownloadedBackup` (sha, başlık, dosyanın kendi
  `user_version`'ı) → telefonda veri varsa güvenlik yedeği (başarısızsa kullanıcıya sorulur) → telefona özgü ayarlar okunur
  (güvenlik yedeğinin kaydı dahil) → `deserializeDatabaseAsync` → `quick_check` → `migrate` → telefona özgü ayarlar kopyaya
  yazılır → `backupDatabaseAsync` (tek adım). Telefondaki veri tabanına yalnız son adım dokunuyor.
- **Son adım:** expo-sqlite yerel kodu (`node_modules/expo-sqlite/android/src/main/cpp/NativeDatabaseBinding.cpp`)
  `sqlite3_backup_step(-1)` + `sqlite3_backup_finish`; finish hata dönerse istisna atar. step(-1) tüm kopyayı tek yazma işleminde
  yapar; yarıda hata olursa SQLite işlemi geri alır (SQLite belgesi). Hedef WAL modundaysa SQLite sonunda başlığı yeniden WAL
  yapar: Node taklidinde hedef `journal_mode = wal` kaldı.
- **Kilit:** `exclusive` her yolda `finally` ile bırakıyor; onay penceresi hata fırlatsa bile (testli). `autoBackupIfDue`
  hiçbir zaman fırlatmıyor; `AutoBackup.tsx`'te `Alert` yok (sessiz başarısızlık, hata Ayarlar'da).
- **Yarış:** otomatik yedek ile elle geri yükleme aynı kilidi paylaşıyor; geri yükleme sürerken otomatik yedek hiçbir şey
  yapmıyor, yedek sürerken geri yükleme "Başka bir yedekleme işi sürüyor" uyarısı veriyor (testli). Kilit dışı kalan tek şey
  diğer ekranların veri tabanı yazmaları: geri yükleme Ayarlar'dan yapıldığı için pratikte yok; güvenlik yedeği ile değiştirme
  arasında yapılan yazma kaybolur (saniyeler).
- **Token:** yalnız `expo-secure-store` ve `Authorization` başlığında. İstemci tüm yerel hataları `unreachable`/`timeout`'a
  çevirdiği için ham fetch mesajı (Node'da geçersiz başlık hatası token'ı içerir) kullanıcıya ve `backup_last_error`'a gitmiyor
  (testli). Sunucuya giden yedek dosyasında ve telefonun tüm tablolarında token yok (testli). Token alanı `secureTextEntry`,
  kaydedilince alan temizlenir ve yalnız "Token: kayıtlı" görünür.
- **İlk kurulum önerisi:** yalnız bağlantı başarılı, sunucuda en az bir yedek var ve `hasUserData` yanlışken; onay metni
  "Sunucuda <tarih> tarihli yedek var. Geri yüklensin mi?". Seçilen yedek için onay metni "Telefondaki veriler bu yedekle
  DEĞİŞTİRİLECEK … Telefonda veri varsa önce sunucuya yedeklenir." Uygun.

## Notlar (bulgu değil)
- `hasUserData` profil/hedef ayarını ve kadran kayıtlarını veri saymıyor (gereksinimle uyumlu): yalnız profil girilmiş ya da
  yalnız kadran kaydı olan telefonda geri yükleme öncesi güvenlik yedeği alınmaz; onay penceresi yine çıkar.
- `parseBackupInfo` negatif `schemaVersion`'lı kaydı listeden sessizce atar (sunucu 32 bit işaretli kabul ediyor). Uygulama negatif
  göndermediği için pratikte yok.
- `normalizeToken` sıfır genişlikli boşluğu (U+200B) atmaz; böyle bir token'la istek yerel olarak başarısız olur ve "Sunucuya
  ulaşılamadı" görünür. Sunucu token'ı onaltılık olduğu için yapıştırırken ancak nadiren olur.
- `checkDownloadedBackup` başlığı geçerli ama yarım/bozuk dosyayı (sha'sı tutarlıysa) geçirir; bunu sonraki `quick_check` yakalıyor
  ve telefon değişmiyor (testli: "sunucudaki dosya bozuk / yarım").
- Listede şema sürümü yeni olan yedek işaretsiz gösteriliyor; seçilince "Önce uygulamayı güncelle" uyarısı çıkıyor.
