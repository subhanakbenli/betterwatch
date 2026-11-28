# Sağlık sekmesi: cihazda doğrulanacaklar

Tarih: 2026-11-28 · Yazan: `gelistirici` · Dayanak: `docs/arastirma/saat-verisi.md`

Kod cihazda hiç çalıştırılmadı (APK build alınmadı). Aşağıdakiler kaynaktan okunarak yazıldı; SQA elle
test senaryosuna alsın. Her maddede "beklenen" ve "uyuşmazsa ne yapılır" var. Ekranda hiçbir değer
düzeltilmiyor ya da tahmin edilmiyor; uyuşmazlık olursa önce burada not edilsin.

## 1. Bilinen açık hatalar (uydurma düzeltme yok)

| Konu | Beklenen sorun | Nasıl sınanır |
|---|---|---|
| Günlük adım/mesafe (#7311, açık) | GT 6'da 2026.11.x sonrası Gadgetbridge'in günlük toplamı saatin gösterdiğinin yaklaşık yarısı. Bizim adım kartı Health Connect'teki aynı veriyi topladığı için o da yarı çıkabilir. | Aynı gün için saat ekranı, Gadgetbridge ve Sağlık sekmesindeki adımı yan yana yaz. Fark varsa hangi ikisinin uyuştuğunu not et. |
| HRV (#6461 GT 5, #7248 Band 10, açık) | HRV Health Connect'e hiç gelmeyebilir; kart "veri yok" der. | Gadgetbridge'de HRV grafiği dolu mu, Sağlık sekmesinde HRV kartı dolu mu? |
| GPS rotası (#5722, açık) | v1'de rota okunmuyor. Not: yerel modül `exerciseRoute.type`'ı sayı değil `"DATA"` / `"NO_DATA"` / `"CONSENT_REQUIRED"` dizesi olarak döndürüyor (`ReactExerciseSessionRecord.kt` 113-122), tip tanımı sayı diyor. Rota eklenirse buna dikkat. | Kapsam dışı; yalnız antrenman listesinin geldiğini doğrula. |
| Uyku (kısmi gece, #7311'de bildirildi) | Bir gece birden çok kısa oturum gelebilir. Kart oturum sayısını gösterir (`N oturum`). | Uyku kartındaki başlangıç–bitiş saatlerini saatle karşılaştır. |
| SpO2, stres, cilt sıcaklığı | Saatin desteğine bağlı; GT 6 için doğrulanmadı. | Kart "veri yok" ise Gadgetbridge'de aynı veri var mı bak. |

## 2. Health Connect

1. **İzin ekranı açılıyor mu.** "İzin ver" → Health Connect izin ekranı açılmalı, 10 tür + "geçmiş veri"
   izni listelenmeli. Dönüşte "İzinler: N / 10" güncellenmeli. Açılmıyorsa: manifest'te
   `android.permission.health.READ_*` izinleri var mı (`app.json` → `android.permissions`), config plugin
   `react-native-health-connect` uygulanmış mı (prebuild çıktısında `ACTION_SHOW_PERMISSIONS_RATIONALE`
   intent-filter'ı ve `ViewPermissionUsageActivity` alias'ı).
2. **Kaynak süzme.** Okumalar `dataOriginFilter: [Gadgetbridge paketi]` ile yapılıyor. Telefonun kendi adım
   sayımı (READ_STEPS izni Android 14+'ta açar) karta karışmamalı: telefonu saat olmadan cebinde gezdir,
   adım kartı artmamalı. Nightly kullanılıyorsa Sağlık → Kurulum'da doğru sürüm seçili olmalı; yanlış seçilirse
   tüm Health Connect kartları "veri yok" der.
3. **"Veri yok" ile 0 ayrımı.** Toplama sonucunda yerel modül veri yokken 0 döndürüyor; biz `dataOrigins`
   boşsa "veri yok" diyoruz (`aggregateOrNull`). Doğrulanacak: Health Connect, `dataOriginFilter` verilince
   veri olan günde `dataOrigins`'i dolu döndürüyor mu? (DOĞRULANMADI) Dolu dönmüyorsa adım/mesafe/aktif kalori
   kartları veri olduğu hâlde "veri yok" der.
4. **Aktif kalori birimi.** Gadgetbridge `Energy.calories` (küçük kalori) yazıyor; biz `inKilocalories`
   okuyoruz. Kart değeri saatin "aktif kalori"siyle aynı büyüklükte mi (ör. 300 kcal, 300.000 değil)?
5. **Cilt sıcaklığı.** Değer `baseline + delta`. Baseline gelmezse okuma atılıyor (kart "veri yok").
   Gadgetbridge baseline yazıyor mu? Değer 30-37 °C aralığında mı?
6. **Uyku günü.** Kural: uyku bittiği güne yazılır (28→29 gecesi 29'unda). 29'u seç: gece uykusu görünmeli;
   28'i seç: o gece görünmemeli.
7. **30 gün.** "Geçmiş veri" izni verilmeden 30 günden eski bir gün seçilince kartlar "veri yok" demeli, hata
   vermemeli.
8. **Health Connect yok / güncelleme gerekli** (Android 13 ve altı): durum satırı doğru yazmalı, "Health
   Connect'i kur" Play Store'u açmalı.

## 3. Gadgetbridge veri tabanı dosyası

1. **Klasör seçimi.** Android 11+ İndirilenler klasörünün kendisi seçilemez (platform kısıtı;
   DOĞRULANMADI cihazda). Rehber `Documents/Gadgetbridge` gibi bir alt klasör öneriyor.
2. **Sağlayıcı.** `expo-file-system/legacy` yalnız `com.android.externalstorage.documents` sağlayıcısının
   URI'lerini SAF sayıyor (`FileSystemLegacyModule.kt` `isSAFUri`). Klasör "İndirilenler" kısayolundan
   (`com.android.providers.downloads.documents`) seçilirse `readDirectoryAsync` "not a Storage Access Framework
   URI" hatası verir. Sınama: klasörü bir kez yan menüdeki telefon depolamasından, bir kez İndirilenler'den seç.
3. **Dosya adı.** Yalnız adı tam `Gadgetbridge.db` olan dosya aranıyor. Gadgetbridge aynı ada ikinci kez dosya
   oluşturursa Android `Gadgetbridge (1).db` yapabilir; o durumda "Seçili klasörde Gadgetbridge.db yok" uyarısı
   çıkar.
4. **Kopya sıklığı.** Kopya 15 dakikadan yeniyse sekme açılışında yeniden kopyalanmaz; aşağı çekince her zaman
   kopyalanır. Durum satırındaki "Kopya:" saati buna göre değişmeli. Büyük dosyada (100 MB+) kopyalama süresini
   not et.
5. **Şema sürümü.** Durum satırında `şema sürümü 160` (2026.11.1) beklenir. Eksik tablo/sütun çökme değil
   "veri yok" vermeli.
6. **Cihaz kaydı.** `DEVICE.TYPE_NAME = 'HUAWEIWATCHGT6'` aranıyor. GT 6 Pro'nun aynı adı kullandığı
   DOĞRULANMADI; bulunamazsa "Veri tabanında Huawei Watch GT 6 kaydı bulunamadı" uyarısı çıkar.
7. **Stres.** `HUAWEI_STRESS_SAMPLE.STRESS` 1-99; ms. Kart ortalama, en düşük/yüksek ve son ölçüm saatini
   gösterir. Son ölçüm saati Gadgetbridge'in stres grafiğiyle uyuşmalı.
8. **Dinlenme nabzı.** `HUAWEI_ACTIVITY_SAMPLE.RESTING_HEART_RATE & 255`, günün en son geçerli değeri.
   Değer 40-90 bpm gibi makul bir aralıkta mı? 150+ gibi bir değer görülürse işaretli bayt çevrimini kontrol et.
9. **Uyku skoru.** `HUAWEI_SLEEP_STATS_SAMPLE.SLEEP_SCORE`, uyanılan günün en uzun kaydı. Saatteki skorla aynı mı?

## 4. Bugün ekranı

- "Saatle yakılan aktif kalori" satırı yalnız Health Connect izni varsa ve o gün veri varsa görünür. Hedef/kalan
  hesabı değişmedi (aktif kalori hedefe eklenmiyor).

## 5. Okuma tetikleri

- Sekme açılınca, uygulama ön plana gelince (Health Connect izin ekranından ya da klasör seçiciden dönünce de)
  ve aşağı çekince okunur. Arka planda okuma yok. Gün değiştirilirken eski günün verisi gösterilmemeli
  ("Okunuyor…").
