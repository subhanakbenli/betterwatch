# Cihaz testi kayıtları

Mac oturumunun cihazda/emülatörde bulduğu her şey. En yeni kayıt üstte.

## 2026-11-28 — Gadgetbridge'e geçiş (Honor 200 + Watch GT 6)

**Saat:** HUAWEI WATCH GT 6 (ATM-B19), yazılım **HarmonyOS 6.1.0.118**. **Gadgetbridge:** 2026.11.1 (257), F-Droid
APK'sı; PGP imzası F-Droid anahtarıyla doğrulandı (37D2…2E89).

- **Eşleşme (yol B, sıfırlamadan):** Huawei hesap kimliği (17 hane) "Kimlik doğrulama ayarları → Huawei Hesabı"na
  girildi. Huawei Health'in BLUETOOTH_CONNECT/SCAN izinleri kaldırıldı ve durduruldu (saat Huawei Health'ten
  silinmedi). Android'de zaten eşleşmiş saat için "Zaten bağlı" uyarısı → Tamam → companion onayı → **BAĞLANDI**.
  6.1.0.118'de sıfırlamadan eşleşme çalışıyor (araştırmada bu sürüm için kayıt yoktu).
- **İlk senkron:** 80 sn. Uyku 8 sa 21 dk (Huawei Health ile aynı), skor 95.
- **Adım farkı (#7311 ile tutarlı):** Huawei Health 20:31'de **4.979**; Gadgetbridge 21:06'da **3.466** (%70).
- **İzinler:** Gadgetbridge'e yalnız BLUETOOTH_SCAN/CONNECT, POST_NOTIFICATIONS, pil optimizasyonu muafiyeti verildi.
  Konum yalnız eşleşmedeki tarama için geçici verildi, sonra geri alındı; saat konumsuz yeniden bağlanıyor.
  Kişiler/SMS/arama/takvim/kamera/arka plan konumu verilmedi; bildirim iletme kapalı.
- **Uygulamamız:** gereksiz izinler `app.json` → `blockedPermissions` ile kaldırıldı (depolama, SYSTEM_ALERT_WINDOW,
  biyometri). Kalan: INTERNET, VIBRATE, Health Connect okuma. Token (secure-store) biyometri izni olmadan okunuyor,
  yedek bağlantısı tamam.
- **Henüz yapılmadı:** Gadgetbridge → Health Connect dışa aktarımı, otomatik veri çekme ve veri tabanı dışa aktarımı
  (MAC-KURULUM §7 adım 4), uygulamamızın Sağlık sekmesinde gerçek veri.

## 2026-11-28 — Honor 200 (gerçek telefon), 1. tur

**Telefon:** Honor 200 (ELI-NX9), Android 16 / API 36, MagicOS 10.0.0.168, dil tr-TR, saat dilimi Europe/Istanbul.
Google servisleri ve Health Connect var (`com.google.android.healthdata`). Huawei Health kurulu ve saat ona bağlı
(Gadgetbridge'e henüz geçilmedi).
**Kurulum:** `adb install -r` ilk seferde telefonda USB yükleme onayı bekledi (kullanıcı onayladı).

| Senaryo | Sonuç | Not |
|---|---|---|
| İlk açılış (1.1) | GEÇTİ | Soğuk açılış 330 ms, karanlık tema doğru, logcat temiz. |
| Yedekleme: token + bağlantı | GEÇTİ | Token kaydı bağlantıyı da sınadı: "Bağlantı tamam. Sunucuda 0 yedek var." Sunucu günlüğünde 200. Uygulama üstüne kurulunca (`install -r`) token korunuyor. |
| **Hata C-01: düğmeli satırda alan taşması** | DÜZELTİLDİ | Ayarlar → Yedekleme: Sunucu adresi ve Token satırında alan değer uzunluğu kadar büyüyüp "Kaydet"i (ve düzenlemede "Vazgeç"i) ekranın sağından dışarı itiyordu (emülatörde de, 1080 px). Neden: `TextField` sarmalayıcısında `flexGrow: 1` var, `flexShrink` yok. Düzeltme: `src/ui/components/TextField.tsx` → `flexShrink: 1`. Cihazda doğrulandı: Kaydet tamamen görünür. |
| Yedekle → kaldır → geri yükle | DENENMEDİ | Telefonda henüz kullanıcı verisi yok; kullanıcı gerçek verisini girince denenecek. |

Not (test aracı): klavye açıkken alt kısımdaki düğmelere `adb input tap` klavyeye düşer; ilk token denemesinde bu yüzden
token'a fazladan bir rakam eklendi ve sunucu 401 döndü ("Token yanlış."). Uygulama hatası değil.

## 2026-11-28 — Emülatör, 1. tur

**Ortam:** Android emülatörü (AVD `betterwatch`, Pixel 7 profili, Android 15 / API 35, Google Play imajı,
arm64). Mac: Node 24.22, JDK 17, SDK 36, NDK 27.1.12297006.
**Derleme:** `npx expo prebuild --platform android` + `./gradlew assembleRelease` → BAŞARILI (ilk build 2 dk 12 sn,
APK 72,7 MB, tüm ABI'ler). `react-native-health-connect` 4.1.3 Expo SDK 54 ile sorunsuz derlendi.
**Not:** `adb input text` Türkçe karakter yazamıyor; serbest metin aksansız yazıldı (`yarim`, `yogurt`) ve ayrıştırıcı
doğru tanıdı.

| Senaryo | Sonuç | Not |
|---|---|---|
| İlk açılış (1.1) | GEÇTİ | Soğuk açılış ~420-460 ms. Tarih Türkçe, dört öğün boş, hedef yok uyarısı var, çökme yok. |
| Serbest metinle ekleme (1.2) | GEÇTİ | 5 kalem beklenen yemeklerle eşleşti. Fasulye 250 g/308, pilav 50 g/85, ekmek 50→60 g: 132→158 kcal anında, yoğurt 200 g/154. Rozetler beklenen gibi. **Fark:** ayran 78 kcal (belgede ~76); gün toplamı 782 (belgede ~780). Katalog değeri farkı, hata değil; belgedeki beklenen değer güncellenebilir. |
| Ayarlar: profil, kilo, hedef (1.10 adım 1-3) | GEÇTİ | Kadın/1996/165/Hareketsiz; 60 → 59,5 kg aynı gün tek satır. Bazal 1315, harcama 1578, hedef 1578 (belgeyle birebir). |
| Yeniden açılışta kalıcılık (1.10.7) | GEÇTİ | force-stop + açılış: kalemler, hedef 1578, kalan 797 korunuyor. |
| Geçmiş sekmesi | GEÇTİ | Bugün 782 kcal, "Hedefin 797 kcal altında". |
| Kadran sekmesi | GEÇTİ | Açılıyor, uyarı metni görünüyor. |
| Sağlık → Health Connect izinleri | GEÇTİ | "İzin ver" → Health Connect tanıtım + izin ekranı açıldı (`lateinit requestPermission` çökmesi YOK; otomatik kayıt çalışıyor). "Allow all" + geçmiş veri izni → uygulamaya döndü, 10 kart "veri yok" (emülatörde veri yok, beklenen). |
| Yedekleme | DENENMEDİ | Sunucuda yedek yok; emülatöre token girilirse otomatik yedek test verisini gerçek sunucuya ilk yedek olarak yükler. Sunucuda silme ucu yok. Gerçek telefonda denenecek. |

Logcat'te (ReactNativeJS, AndroidRuntime:E) hata yok.
