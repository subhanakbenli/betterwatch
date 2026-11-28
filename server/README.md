# BetterWatch yedek sunucusu

Uygulamanın sqlite veri tabanı dosyasını olduğu gibi saklar ve geri verir. Veriyi yorumlamaz,
veri tabanı kullanmaz: yedekler diskte gzip'li dosyalardır. Bağımlılıksız Node 24 (yalnız yerleşik
modüller), tek süreç.

Yayın adresi: `https://www.subhanakbenli.com/betterwatch-api/` (Cloudflare Tunnel → Traefik → container).

## API

Taban yol `BASE_PATH` (yayında `/betterwatch-api`). Tüm yanıtlarda (Node'un kendi ürettiği 400/408/431
dahil) `Cache-Control: no-store` ve `X-Content-Type-Options: nosniff`.
Hata gövdesi: `{"error":"<kod>","message":"<açıklama>"}`.

| Uç | Açıklama |
|---|---|
| `GET {BASE}/health` | `200 {"ok":true}`. Kimlik doğrulama yok. |
| `PUT {BASE}/v1/backups` | Gövde: ham sqlite dosyası. İsteğe bağlı `X-Schema-Version` (32 bit tam sayı, `PRAGMA user_version`), `X-App-Version` (1-64 karakter). Yeni yedek → `201`; en son yedekle aynı içerik → `200` + `"unchanged":true` (yeni dosya yazılmaz). |
| `GET {BASE}/v1/backups` | `200 {"backups":[…]}`, en yeni önce. |
| `GET {BASE}/v1/backups/{id}` | `id` ya da `latest`. `200` ham sqlite baytları; başlıklar `X-Backup-Id`, `X-Backup-Sha256`, `X-Backup-Created-At`, `X-Backup-Schema-Version` (değer yoksa başlık da yok). |

Yedek kaydı: `{"id","createdAt","bytes","sha256","schemaVersion","appVersion"}`.
`id` = `YYYYMMDDTHHMMSSZ-<sha256'nın ilk 8 hanesi>` (UTC), `bytes` = açık (sıkıştırılmamış) boyut,
`schemaVersion`/`appVersion` başlık gönderilmediyse `null`.

Kimlik doğrulama: `Authorization: Bearer <token>` (tam bu biçim). `401` yanıtında `WWW-Authenticate: Bearer`.
Aynı IP'den (`Cf-Connecting-Ip`, yoksa soket adresi) 10 dakikada 10 başarısız deneme → o IP 10 dakika boyunca
`429` alır (doğru token'la da); `Retry-After` engelin bitmesine kalan saniyeyi verir. Hız sınırı
`Cf-Connecting-Ip`'ye güvenir: servise yalnız Cloudflare tüneli → Traefik üzerinden erişilir (host portu yok) ve
bu başlığı Cloudflare yazar.

İsteğin tamamı (başlıklar 30 sn içinde, gövde dahil tümü 5 dk içinde) gelmeli; yoksa `408`. 64 MB'lık yedek için
en az ≈1,8 Mbit/s yükleme hızı gerekir (`REQUEST_TIMEOUT_MS`, `src/app.mjs`).

| Kod | Durum |
|---|---|
| `unauthorized` | 401: token yok/yanlış |
| `rate_limited` | 429: çok fazla başarısız deneme |
| `empty` | 400: boş gövde |
| `not_sqlite` | 400: ilk 16 bayt `SQLite format 3\0` değil |
| `invalid_header` | 400: `X-Schema-Version` tam sayı değil ya da `X-App-Version` boş/64 karakterden uzun |
| `too_large` | 413: gövde `MAX_BYTES`'ı aşıyor (bağlantı kapatılır) |
| `not_found` | 404: yedek ya da yol yok (geçersiz biçimli `id` dahil) |
| `method_not_allowed` | 405: yanlış yöntem (`Allow` başlığıyla) |
| `internal` | 500 |
| `bad_request` | 400: Node istek satırını/başlıklarını ayrıştıramadı (bağlantı kapatılır) |
| `headers_too_large` | 431: başlıklar Node sınırını aşıyor (bağlantı kapatılır) |
| `request_timeout` | 408: istek süresinde tamamlanmadı (bağlantı kapatılır) |

Silme ucu yoktur. Saklama kuralı her yeni yedekten sonra uygulanır: en yeni 3 yedek her zaman
kalır; son 30 günde her UTC gününün, daha eskilerde her UTC takvim ayının en son yedeği kalır;
gerisi silinir (`src/retention.mjs`).

## Ortam değişkenleri

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `DATA_DIR` | (zorunlu) | Yedek dizini |
| `TOKEN_FILE` | (zorunlu) | Token dosyası; baş/son boşluk kırpılır. Yoksa, boşsa ya da 32 karakterden kısaysa süreç başlamaz. |
| `BASE_PATH` | boş | Ör. `/betterwatch-api` (`/` ile başlar, `/` ile bitmez) |
| `PORT` | `8790` | Container içi port |
| `HOST` | tüm arayüzler | Yerel denemede `127.0.0.1` |
| `MAX_BYTES` | `67108864` (64 MB) | En büyük yedek (açık boyut) |

## Disk düzeni

```
DATA_DIR/backups/<id>.sqlite.gz   gzip'li sqlite dosyası
DATA_DIR/backups/<id>.json        meta veri (yedeğin "tamamlandı" işareti)
DATA_DIR/tmp/                     sürmekte olan yüklemeler; açılışta boşaltılır
```

Yükleme önce `tmp/`'ye gzip'lenerek akıtılır (belleğe alınmaz), sonra `rename` ile `backups/`'a
taşınır, ardından meta dosyası yazılıp yerine konur. Meta dosyası olmayan ya da bozuk olan yedek
listede görünmez; liste her istekte dizinden kurulur (ayrı bir dizin dosyası yoktur).

Sahipsiz dosyalar: kayıt ya da silme iki adımının arasında süreç ölürse `backups/`'ta meta'sız veri dosyası
(ya da verisiz meta) kalabilir. Açılışta her biri günlüğe yazılır (`orphan_found`, dosya adı ve boyutu); dosya
değiştirilme zamanı (mtime) 7 günden eskiyse silinir (`orphan_removed`). Yeni olanlar elle kurtarılabilsin diye
bekletilir. Yalnız `<id>.sqlite.gz` / `<id>.json` adlı dosyalara bakılır; yabancı dosyalara dokunulmaz.

Günlük: stdout'a tek satırlık JSON (`docker compose logs`). IP yerine süreç başına değişen kısa
bir özet yazılır; token ve gövde yazılmaz; yol en çok 200 karakter yazılır. Başarılı sağlık denetimleri yazılmaz.

## Yayın (sunucuda, root)

```sh
mkdir -p /root/workspace/betterwatch-api/uyg /root/workspace/betterwatch-api/veri
rsync -a --delete server/src/ /root/workspace/betterwatch-api/uyg/
cp server/docker-compose.yml /root/workspace/betterwatch-api/
chown 1000:1000 /root/workspace/betterwatch-api/veri

# Token: container 1000 kullanıcısıyla okur
openssl rand -hex 32 > /root/workspace/secrets/betterwatch-api.txt
chown 1000:1000 /root/workspace/secrets/betterwatch-api.txt
chmod 400 /root/workspace/secrets/betterwatch-api.txt

cd /root/workspace/betterwatch-api && docker compose up -d
docker compose ps                     # healthy olmalı
curl -s -H 'Host: www.subhanakbenli.com' http://127.0.0.1:8080/betterwatch-api/health
```

Tünelde ek ayar gerekmez (`www.subhanakbenli.com` zaten Traefik'e gider; router `betterwatch-api`,
PathPrefix). Kod güncellemesi: `rsync` + `docker compose restart api` (kısa kesinti; uygulama
günde bir kez yüklediği için kabul edilebilir).

## Yedeği elle geri alma

```sh
cd /root/workspace/betterwatch-api/veri/backups
ls -1 *.json | sort | tail                        # en yeniler sonda (ad = zaman)
gunzip -c 20261128T101404Z-28ab1a40.sqlite.gz > geri.db
sha256sum geri.db                                  # .json'daki sha256 ile aynı olmalı
```

## Token değiştirme

```sh
openssl rand -hex 32 > /root/workspace/secrets/betterwatch-api.txt
cd /root/workspace/betterwatch-api && docker compose restart api
```

Token yalnız açılışta okunur. Yeni token uygulamaya da girilmeli.

## Geliştirme

```sh
cd server
DATA_DIR=/tmp/bw TOKEN_FILE=/tmp/bw-token.txt BASE_PATH=/betterwatch-api HOST=127.0.0.1 node src/server.mjs
npm test        # node --test (test/ altındaki *.test.mjs)
```

Testler için `src/app.mjs` → `startServer({ dataDir, token, basePath, maxBytes, now, log, port: 0 })`
rastgele portta açar, `{ port, close() }` döner. Saf modüller: `retention.mjs`, `backupFormat.mjs`,
`auth.mjs` (`createFailureLimiter` saati parametre alır).
