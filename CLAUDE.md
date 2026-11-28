# Kalori Takip (çalışma adı) — kişisel diyet + saat uygulaması

Tek kullanıcılı kişisel Android uygulaması. Huawei Health'in yerine geçer:
öğün bazlı yemek günlüğü + tahmini kalori, ve Huawei Watch GT 6 verileri
(adım, uyku, nabız, SpO2, stres, antrenman) tek ekranda. Kadran (saat yüzü) yükleme de var.

## Sabit kararlar
- **Platform:** yalnız Android. Expo SDK 54 / React Native 0.81 / TypeScript (strict). Sunucudaki
  araç zinciri bu sürümle kurulu (`/home/claude/Android/Sdk`, Java 17); sürüm yükseltme yok.
- **Veri cihazda:** `expo-sqlite`. Hesap YOK. Sunucu yalnız yedek için: `server/` (sqlite dosyasını
  olduğu gibi saklar/geri verir, veriyi yorumlamaz; bağımlılıksız Node, ayrıntı `server/README.md`).
- **Saat:** Bluetooth protokolünü biz yazmayız. Saatle Gadgetbridge konuşur (AGPL-3.0; kodu
  KOPYALANMAZ, yalnız Android'in uygulamalar arası yollarıyla kullanılır: Health Connect,
  intent, dosya dışa aktarımı). Biz veriyi Health Connect'ten okuruz; Health Connect'te
  olmayanları (ör. stres) Gadgetbridge'in dışa aktardığı veri tabanından.
- **Kadran:** dosyayı (.hwt) Gadgetbridge'in yükleyicisine devrederiz.
- **Kalori:** hesap veri tabanından yapılır (yemek/malzeme tablosu × gram). Yapay zeka yalnız
  serbest metni kalemlere/grama böler ve tabloda olmayanı tahmin eder; tahmin olan kalem
  arayüzde "tahmini" diye işaretlenir. Yapay zeka isteğe bağlıdır: anahtar yoksa uygulama
  elle arama + porsiyon seçimiyle tam çalışır.

## Kod düzeni
```
app/               expo-router ekranları (ince: yönlendirme, parametre, parçaları birleştirme)
src/domain/        saf TypeScript (RN/Expo import'u YOK): tipler, kalori hesabı, hedefler, metin ayrıştırma
src/data/          sqlite şeması, migration, repository'ler, yemek kataloğu yükleyicisi
src/integrations/  health-connect, gadgetbridge, kadran, yapay zeka (her biri küçük bir arayüzün arkasında; henüz yok)
src/ui/            ekran parçaları, bileşenler, tema, hook'lar
veri/              ham ve işlenmiş kalori verisi + üretim betikleri (ham büyük dosyalar git dışı);
                   uygulama `veri/islenmis/foods.json`'u pakete gömer
docs/arastirma/    araştırma raporları (kaynak + lisans + doğrulama durumu)
server/            yedek sunucusu (bağımlılıksız Node .mjs; kendi package.json'ı, testi `node --test`)
```
Bağımlılık yönü: app/ui → data/integrations → domain. `domain` hiçbir şeye bağlı değildir.
Veri katmanı sqlite'a yalnız `src/data/sqlDatabase.ts`'teki dar arayüzle erişir (uygulamada expo-sqlite,
testte `node:sqlite`).

## Kurallar
- **KISS:** en basit çalışan çözüm. Gereksiz soyutlama, genel amaçlı çatı, "ileride lazım olur"
  kodu yok. Durum yönetimi için ek kütüphane yok (React state + sqlite yeter). Yeni bağımlılık
  eklemeden önce gerekçesini yaz.
- **Clean code:** küçük, tek işli fonksiyonlar; açık adlar; `any` yok; ölü kod/yorum satırı kod yok.
  Yorum yalnız "neden"i anlatır.
- **Dil:** kod (ad, tip, dosya) İngilizce; arayüz metinleri ve dokümanlar Türkçe.
- **Doğrulanmamış şeyi yazma:** paket adı, API, intent, veri tipi uydurulmaz. Kaynağı okunmadan
  yazılan her varsayım kodda `// DOĞRULANMADI:` ile ve raporda açıkça işaretlenir.
- **Geliştirme sunucusunda (subhan-server; canlı yayın barındırır):** test/typecheck `nice -n 15`
  ile ve az worker'la (`jest --maxWorkers=2`); APK build ALINMAZ; `/root/workspace` altına ve
  Docker'a dokunulmaz. **Build ve cihaz testi kullanıcının Mac'inde yapılır:** `docs/MAC-KURULUM.md`
  (orada bu sunucu kısıtları geçerli değildir).
- Secret/anahtar koda, teste, commit'e girmez.

## Ekip (`.claude/agents/`)
- `arastirmaci`: kaynak okur, veri bulur/indirir, rapor yazar. Uygulama kodu yazmaz.
- `gelistirici`: `src/` altını yazar. Test yazmak SQA'nın işi; geliştirici kodu test edilebilir yazar.
- `sqa`: testleri yazar ve koşar, hataları kanıtıyla raporlar. `src/` altındaki uygulama kodunu
  değiştirmez (yalnız test dosyaları ve test ayarı).

## Komutlar
```
npm start             expo start (geliştirme sunucusu)
npm run typecheck     tsc --noEmit
npm test              jest (yalnız domain + data birim testleri; Node ortamı; --maxWorkers=2)
npm run lint          eslint
```
Geliştirme sunucusunda hepsi `nice -n 15` ile çalıştırılır. Test dosyası yokken `npm test` "No tests found" ile 1 döner.
