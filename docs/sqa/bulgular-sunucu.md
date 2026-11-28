# SQA: yedek sunucusu (`server/`) testleri ve güvenlik/dayanıklılık denetimi

Tarih: 2026-11-28 · Yazan: `sqa` · Dayanak: görev metnindeki sözleşme, `server/README.md`. `server/src/` ve uygulamanın geri
kalanı değiştirilmedi; yalnız `server/test/` ve bu dosya. Canlı adrese istek atılmadı, Docker çalıştırılmadı; her test
kendi geçici dizininde kendi yerel sunucu örneğini açtı.

## Durum (2. tur, 2026-11-28: düzeltmelerin doğrulanması)

Koşu: `cd server && nice -n 15 node --test` → çıkış kodu **0**; **97 test, 97 geçti, 0 `todo`**. Kök `npm run lint` temiz. Bu turda
eklenen testler: `api.test.mjs` (SV-04 `todo` kaldırıldı; ham soketle 431, dört çeşit bozuk istek → 400, bozuk istek token/yol
yankılamıyor, 408 yanıt kurucusu), `auth.test.mjs` (401'de `WWW-Authenticate: Bearer`, 429'da `Retry-After` değeri ve zamanla azalması,
her zaman pozitif tam sayı), `robustness.test.mjs` (SV-03: 7 günden eski sahipsiz veri ve verisiz meta silinir, tam 7 gün ve daha yeniler
kalır, hepsi günlüğe yalnız dosya adıyla; eşli 400 günlük yedek, yabancı dosyalar, dizin ve veri dizini dışını gösteren sembolik bağ
dokunulmaz), `logging.test.mjs` (günlükte yol ≤ 200 karakter, sorgu dizgesi yok).

| Bulgu | Durum | Doğrulama |
|---|---|---|
| SV-01 `Cf-Connecting-Ip`'ye koşulsuz güven | kabul edilen varsayım (değişmedi) | belgeleme testleri geçiyor |
| SV-02 5 dk istek sınırı | **belgelendi** (README "İsteğin tamamı … 5 dk içinde … `408`") | 408 yanıtı artık JSON + ortak başlıklı (`api.test.mjs`) |
| SV-03 sahipsiz dosyalar hiç temizlenmiyor | **düzeldi** | açılışta `orphan_found`; mtime > 7 gün → `orphan_removed`; yalnız geçerli kimlik adlı normal dosyalar (`lstat`), eşliler ve yabancılar dokunulmaz (`robustness.test.mjs`, 2 test) |
| SV-04 Node'un 400/431/408 yanıtları başlıksız/gövdesiz | **düzeldi** | `clientError` işleyicisi + `rawErrorResponse`; `todo` kaldırıldı (`api.test.mjs`, 4 test) |
| SV-05 günlük uzun yolla şişirilebilir | **düzeldi** | yol ≤ 200 karakter (`logging.test.mjs`) |
| SV-06 RFC ayrıntıları | **kısmen**: `WWW-Authenticate` ve `Retry-After` eklendi; `bearer`/çift boşluk hâlâ red (güvenli taraf, istemci etkilenmiyor) | `auth.test.mjs` |
| SV-07 compose | **kısmen**: `pids_limit: 64` eklendi; `user: "1000:1000"` ve sabitlenmemiş imaj etiketi duruyor (bilgi) | kod okuması |

Not (SV-03 kararı): meta'sız veri dosyası tam bir yedek olabilir; 7 gün sonra kendiliğinden siliniyor. Bu süre içinde günlükte
`orphan_found` görülürse elle kurtarılabilir. Sunucu yalnız açılışta tarıyor; uzun süre yeniden başlatılmayan süreçte kalıntı
bir sonraki açılışa kadar durur. Yeni bulgu yok.

## 1. tur durumu (tarihçe)

Koşu: `cd server && nice -n 15 node --test` → çıkış kodu **0**. 7 test dosyası (+ `helpers.mjs`), **88 test: 87 geçti,
1 `todo` (SV-04)**. İki ardışık koşuda aynı sonuç çıktı (kararsız test yok), süre ~12 sn. Kök `npm run lint` temiz (`server/test/` dahil 8 dosya, 0 sorun).

| Dosya | Test | Kapsam |
|---|---|---|
| `retention.test.mjs` | 17 | `selectBackupsToDelete`: boş, tek, en yeni 3, gün/ay/yıl sınırları (UTC), tam 30. gün, aynı saniye/ms, sırasız girdi, gelecek tarih, 5 yıl (7305 kayıt → 93, elle sayıldı) |
| `api.test.mjs` | 26 | sağlık, yükleme (201/200 unchanged/400/413), liste, indirme (bayt bayt, başlıklar), 404/405, ortak başlıklar, 500'de sızıntı yok, **SV-04 (todo)** |
| `auth.test.mjs` | 13 | token biçim varyantları, birden çok başlık, uzun başlık, hız sınırı (10 başarısızlık, 10 dk, sınırda ±1 ms, başka IP, engel uzamaz), harita sınırı, SV-01 |
| `paths.test.mjs` | 6 | yol geçişi (28 id varyantı + ham `..`/`//`), tuzak dosyalarla "veri dizini dışı okunmuyor" kanıtı, yol normalleştirmeyle atlatma (22 varyant), yöntem × yol matrisi |
| `robustness.test.mjs` | 14 | bozuk/eksik meta, yabancı dosyalar, tmp temizliği, yarım yükleme (Content-Length ve chunked), eşzamanlı yükleme, `close()` bekleme/süre aşımı, kimliksiz büyük gövde, disk tüketimi, zaman aşımı ayarları, SV-03 |
| `logging.test.mjs` | 3 | günlükte token / yanlış token / gövde / IP yok, özet anahtarlı ve süreç başına, sağlık denetimi sessiz |
| `startup.test.mjs` | 8 | `server.mjs` alt süreç: token dosyası yok/boş/31 karakter/dizin, eksik ayar, 32 karakterle açılış; SIGTERM sürmekte olan yüklemeyi bekliyor; üretim ayarlarıyla bellek |

**"Bilinen hata" işareti:** sözleşmeye aykırı davranışı gösteren test Node test koşucusunun `{ todo: 'SV-xx …' }` seçeneğiyle
yazıldı. Todo test başarısız olsa da koşu 0 döner. Çıktıda `# TODO` ve `ℹ todo 1` olarak görünür. Düzeltilince test
geçer, `todo` kaldırılır. Sözleşmeye aykırı olmayan ama dikkat isteyen davranışlar (SV-01, SV-03) düz, **geçen** testlerle
belgelendi. Test adında bulgu kimliği var; davranış değişirse o test düşer.

**Ölçüm** (üretim ayarı: `--max-old-space-size=64`, `MAX_BYTES` 64 MB, sıkıştırılamaz veri): RSS tepe değeri açılışta
61,6 MB, 16 MB yükleme + indirme sonrası 84,2 MB, 70 MB chunked yükleme (413) sonrası 91,6 MB. Container sınırı 128 MB'ın altında. Büyük dosya denemesi bir kez yapıldı.

## Bulgular (önem sırasıyla)

Kritik ya da yüksek önemde bulgu yok.

### SV-01 · düşük · Hız sınırı istemcinin gönderdiği `Cf-Connecting-Ip`'ye koşulsuz güveniyor
- **Dosya:** `server/src/http.mjs:40` (`clientIp`), `server/src/app.mjs:97`, `:152-162`.
- **Yeniden üretme:** Sunucuya Cloudflare'siz erişip her başarısız denemede farklı bir `Cf-Connecting-Ip` gönder.
- **Beklenen:** Sözleşme bu başlığı kullanmayı istiyor. Bu yüzden davranış sözleşmeye uygun, risk dağıtım varsayımında.
- **Gerçekleşen:** (a) 50 farklı başlıkla 50 başarısız deneme yapıldı, hiçbiri engellenmedi; sınır tamamen atlatılıyor. (b) Kullanıcının IP'si başlığa yazılıp
  10 yanlış deneme yapılınca kullanıcı doğru token'la da 10 dk 429 alıyor. (c) Harita anahtarı başlığın ham değeri:
  sahte başlıklar en çok 1000 × ~16 KB ≈ 16 MB yığın tutabilir. Yığın sınırı 64 MB olduğu için bu kayda değer, ama çökme yok.
- **Önem gerekçesi:** Yayında container'ın host portu yok. İnternetten gelen trafik yalnız Cloudflare → tünel → Traefik yolundan
  geçer ve Cloudflare `Cf-Connecting-Ip`'yi kendisi yazar (// DOĞRULANMADI: Cloudflare'in istemcinin gönderdiği değeri
  ezdiği bu çalışmada belgeden doğrulanmadı; yaygın bilinen davranış bu yönde). Doğrudan erişebilenler: sunucudaki
  süreçler ve `proxy` ağındaki diğer uygulama container'ları. Atlatılsa bile token 256 bit (`openssl rand -hex 32`):
  kaba kuvvet hız sınırı olmadan da imkânsız. Gerçekçi tek etki (b), o da kullanıcının IP'sini bilmeyi ya da onunla aynı IP'yi (mobil CGNAT) paylaşmayı gerektiriyor: en kötü durumda 10 dk yedek alınamaz, veri kaybı yok.
- **Kanıt:** `auth.test.mjs` → `SV-01 (kabul edilen varsayım): …` (2 test, geçiyor: davranışı belgeler).
- **Öneri:** Kabul edilebilir. İstenirse Cloudflare'de `/betterwatch-api/*` için WAF hız kuralı eklenebilir.

### SV-02 · düşük · 5 dakikalık istek süresi sınırı yavaş bağlantıda büyük yedeği keser
- **Dosya:** `server/src/app.mjs:24` (`REQUEST_TIMEOUT_MS = 5 dk`), `:63`.
- **Beklenen:** Sözleşme `maxBytes`'a (64 MB) kadar yedeği kabul ediyor.
- **Gerçekleşen (koddan):** Gövdenin tamamı 5 dk içinde gelmezse Node 408 döner. 64 MB için en az ~1,8 Mbit/s gerekir.
  408 yanıtı da SV-04'teki gibi JSON gövdesiz gider. README'de bu sınır yok.
- **Önem gerekçesi:** Tipik yedek birkaç MB, sınıra yalnız çok yavaş bağlantı ve büyük veri tabanı birlikte gelirse
  takılır. // DOĞRULANMADI: Cloudflare yükleme gövdesini tamponlayıp sunucuya hızlı aktarıyorsa sorun hiç oluşmaz.
- **Kanıt:** Test yok (5 dk sürer). `robustness.test.mjs` yalnız ayarların sonlu olduğunu denetliyor.
- **Öneri:** Sınırı README'ye yaz ya da `MAX_BYTES` ile orantılı yap.

### SV-03 · düşük · Kayıt (commit) ya da saklama sırasında çökmede kalan meta'sız veri dosyası hiç temizlenmiyor
- **Dosya:** `server/src/store.mjs:118-122` (`commitBackup`: önce veri `rename`, sonra meta), `:129-132` (`deleteBackup`:
  önce meta, sonra veri), `:35-39` (`prepareDataDir` yalnız `tmp/`'yi temizler).
- **Yeniden üretme:** Bu iki adımın arasında süreç ölürse (ör. 128 MB sınırında OOM, SIGKILL) `backups/`'ta meta'sız
  `<id>.sqlite.gz` kalır. Test bu durumu dosyayı elle koyarak canlandırıyor.
- **Beklenen:** "Yarım kalan yükleme iz bırakmaz; listede görünmez." Listede görünmeme sağlanıyor. "İz bırakmaz"
  sözleşmede bağlantı kopması için yazılmış, çökme için değil.
- **Gerçekleşen:** Dosya listede görünmüyor, hiçbir şeyi bozmuyor, ama açılışta da saklama kuralında da silinmiyor ve
  günlüğe de yazılmıyor. Her çökme en çok 64 MB disk sızdırır.
- **Önem gerekçesi:** Veri kaybı yok; kalan dosya tam bir yedek olabilir, elle kurtarılabilir. Bu yüzden kendiliğinden
  silmek de doğru olmayabilir.
- **Kanıt:** `robustness.test.mjs` → `SV-03 (belgeleme): …` (geçiyor: davranışı belgeler).
- **Öneri:** Açılışta meta'sız veri dosyalarını sayıp `orphan_files` uyarısını günlüğe yaz.

### SV-04 · düşük · Node'un kendi ürettiği hata yanıtlarında `Cache-Control: no-store` ve JSON gövde yok
- **Dosya:** `server/src/app.mjs:61-64`: `clientError` işleyicisi yok, Node'un varsayılanı kullanılıyor.
- **Yeniden üretme:** 20 KB'lık başlık gönder (431) ya da adında boşluk olan bir başlık gönder (400).
- **Beklenen:** "Tüm yanıtlarda `Cache-Control: no-store`; hata gövdesi JSON `{"error","message"}`."
- **Gerçekleşen:** `HTTP/1.1 431 Request Header Fields Too Large` / `400 Bad Request` dönüyor. Yalnız `Connection: close` var,
  gövde boş, `no-store` ve `nosniff` yok. 408 (SV-02) de aynı yoldan gidiyor.
- **Önem gerekçesi:** Yanıtta veri yok, bu yüzden gizlilik etkisi yok. Sözleşme sapması ve istemcinin hata ayrıştırmasıyla ilgili.
- **Kanıt:** `api.test.mjs` → `{ todo: 'SV-04 …' }`.
- **Öneri:** `server.on('clientError', (err, socket) => …)` ile ortak başlıklı JSON yanıt yaz.

### SV-05 · düşük · Kimliksiz isteklerle günlük şişirilebilir
- **Dosya:** `server/src/app.mjs:98-105`: her istekte ham `path` (Node sınırı ~16 KB) günlüğe yazılıyor, 401 ve 404 de dahil.
- **Gerçekleşen (koddan):** Sunucu dağıtım notlarına göre Docker günlük rotasyonu 3 × 20 MB. Kimlik doğrulamasız ~4000 uzun yollu istek
  eski günlükleri döndürüp siler. Sunucuda bu yol için hız sınırı yok.
- **Önem gerekçesi:** Yalnız iz sürme kaybı; veri ya da hizmet etkilenmiyor. Ayrıca günlük satırı JSON olduğu için
  günlük enjeksiyonu yok (testte doğrulandı).
- **Kanıt:** Test yok (yük testi canlı sunucuda yapılmadı). Davranış koddan okundu.
- **Öneri:** Günlükteki `path`'i ör. 200 karakterle kes.

### SV-06 · bilgi · RFC uyum ayrıntıları (hepsi güvenli tarafta)
- 401'de `WWW-Authenticate: Bearer` yok (RFC 7235 §3.1 "MUST"). 429'da `Retry-After` yok.
- `bearer` (küçük harf) ve `Bearer␠␠token` (çift boşluk) reddediliyor. RFC 7235'e göre şema büyük/küçük harf duyarsız,
  RFC 6750'ye göre birden çok boşluk geçerli. Uygulama istemcisi tam `Bearer ${token}` gönderiyor
  (`src/integrations/backup/backupClient.ts:101`), bu yüzden etkisi yok. Atlatma değil: yalnız daha katı.
- Sondaki boşluk (`Bearer <token>␠␠`) kabul ediliyor. Bu doğru: HTTP başlık değerinin sonundaki boşluk değere ait değil, Node kırpıyor.
- Kanıt: `auth.test.mjs` (varyant testleri).

### SV-07 · bilgi · `server/docker-compose.yml`
- **Olumlu:** `read_only`, `cap_drop: [ALL]`, `no-new-privileges`, root olmayan kullanıcı, `mem_limit: 128m` + heap 64 MB, kod ve
  token salt okunur, host portu yok, `stop_grace_period` 25 sn > uygulamanın 20 sn beklemesi, `cpu_shares` düşük.
  Traefik router `Host + PathPrefix`; `/betterwatch-apiX` gibi yollar container'a gelse de uygulama 404 veriyor.
- **`user: "1000:1000"` host'ta `claude` kullanıcısı** (uid 1000; Claude oturumları bu kullanıcıyla çalışıyor). README
  token dosyasını ve `veri/`'yi 1000'e veriyor, yani token ve sağlık verisi bu kullanıcıya sudo'suz açık. `claude` zaten parolasız sudo + docker
  grubunda olduğundan yeni yetki açılmıyor. Ama "secret okunmaz" kuralı teknik olarak değil yalnız yönergeyle korunuyor.
  Öneri: başka hiçbir kullanıcıya ait olmayan bir UID (ör. `10001:10001`).
- İmaj etiketi sabit değil (`node:24-alpine`). `pids_limit` yok.
- `veri/` gece yedeğine girmiyor (sunucu yedeği yalnız Postgres). Sunucu diski giderse yedekler de gider. Asıl veri telefonda olduğu için bilgi düzeyinde.
- Traefik'in giriş noktasındaki `retry` ara katmanı bir yüklemeyi tekrar gönderse bile zararsız: aynı içerik `unchanged` döner (testte
  doğrulandı: eşzamanlı aynı içerik → 201 + 200).

## Güvenlik değerlendirmesi

**İnternete açmaya engel var mı: Hayır.** Bulunanların hepsi düşük ya da bilgi düzeyinde. Testle doğrulanan korumalar:

- **Kimlik doğrulama:** `/health` dışındaki tüm uçlar token istiyor (yöntem × yol matrisi). Sabit zamanlı karşılaştırma
  (`sha256` + `timingSafeEqual`, `auth.mjs:8-15`). Önek/sonek/büyük harf/çift başlık/`Basic`/boş token reddediliyor.
- **Yol normalleştirme ile atlatma yok:** 22 varyant denendi (`//`, büyük harf, `..`, `%2f`, `;`, sorgu, mutlak URI). Hiçbiri kimliksiz liste ya da yedek döndürmüyor. Sunucu yolu çözmüyor, ham dizgeyi birebir eşliyor.
- **Yol geçişi yok:** id dosya sistemine gitmeden önce `^\d{8}T\d{6}Z-[0-9a-f]{8}$` ile doğrulanıyor (`store.mjs:53-58`).
  Veri dizini dışına ve `backups/` dışına konan geçerli biçimli tuzak yedekler 34 varyantın hiçbiriyle okunamadı.
- **Kimlik doğrulamadan önce gövde okunmuyor:** 60 MB bildiren kimliksiz istek 401'i hemen alıyor (< 2 sn). Bağlantı
  kapatılıyor, sunucu okumayı sürdürmüyor, `tmp/`'ye hiçbir şey yazılmıyor. Başlık ve Content-Length denetimleri de gövdeden önce yapılıyor.
- **Bellek:** gövde akışla gzip'leniyor. 70 MB chunked gövde 413 alıyor, RSS 128 MB'ın altında kalıyor.
- **Disk:** saklama kuralı geçerli token'la sınırsız yüklemeyi de sınırlıyor: 25 saatte 50 farklı yüklemeden 3 yedek kalıyor.
  En kötü durumda ~3 + 31 gün + ay sayısı kadar yedek. Eşzamanlı yükleme sayısında sınır yok, yani `tmp/` geçici olarak N × 64 MB büyüyebilir; bu da token gerektiriyor.
- **Sızıntı:** 500 yanıtında yol ya da yığın izi yok. Günlükte token, yanlış token, gövde ve IP yok. IP özeti anahtarlı
  HMAC ve süreç başına değişiyor. Her yanıtta `nosniff` var (SV-04 hariç).
- **Yavaş gönderim:** başlık 30 sn, istek 5 dk, boşta soket 60 sn ile sınırlı. Kimliksiz bir bağlantı en çok başlık süresi kadar
  tutulabilir. Ayrıca önde Cloudflare var.

Yayından önce yapılması iyi olur (engel değil): SV-04'ün düzeltilmesi ve compose'da ayrı bir UID (SV-07).

## Test edilemeyenler

- **Gerçek Cloudflare/Traefik davranışı:** `Cf-Connecting-Ip`'nin ezilmesi (SV-01'in varsayımı), gövdenin tamponlanması
  (SV-02), Cloudflare'in 100 MB yükleme sınırı, `www.subhanakbenli.com` zone'undaki önbellek kurallarının `no-store`'a uyup
  uymadığı. Canlıya istek atılmadı.
- **Traefik erişim günlüğü:** `Authorization` başlığının yazılıp yazılmadığı (`accessLog.fields.headers` ayarı). `/root/workspace`'e
  dokunulmadığı için bakılmadı. **Koordinatörün kontrol etmesi önerilir:** başlıklar `keep` ise token `traefik/logs/access.json`'a düşer.
- **Gerçek yavaş gönderim:** zamanlamayı ölçmek 30-60 sn, 5 dk sınırı (SV-02) 5 dk sürer. Bunlar yerine yalnız ayarlar denetlendi.
- **Disk dolması (ENOSPC), elektrik kesintisinde kalıcılık:** `rename` sonrası dizine fsync yapılmıyor; ne olacağı denenmedi.
  Gerçek OOM/SIGKILL çökmesi de denenmedi (SV-03 dosya elle konarak canlandırıldı).
- **Sınıra yakın (60+ MB) geçerli yüklemede bellek:** büyük deneme bire sınırlı olduğu için 70 MB'lık red seçildi. Geçerli
  yükleme 16 MB ile ölçüldü. Geliştiricinin compose'daki notunda 62 MB'ta ~100 MB RSS yazıyor.
- **Docker içindeki çalışma:** salt okunur kök, 1000 kullanıcısı, healthcheck (`wget --spider` → HEAD) container'da
  denenmedi. HEAD `/health`'in 200 döndüğü yerelde doğrulandı.
