# Gadgetbridge + Huawei Watch GT 6 (HarmonyOS 6.1) test listesi

Gadgetbridge'e (Codeberg) rapor ve katkı için. Bizim uygulamanın testleri `cihaz-testi.md`'de; bu dosya yalnız
Gadgetbridge'in saatle davranışı.

**Ortam:** Watch GT 6 (ATM-B19, 46 mm değil/ölçü doğrulanmadı), yazılım **6.1.0.118** · Gadgetbridge **2026.11.1 (257)**,
F-Droid · Honor 200 (ELI-NX9), Android 16 / MagicOS 10.0.0.168 · Eşleşme: Huawei hesap kimliğiyle, sıfırlamadan.
**Log:** "Günlük dosyalarını yaz" + "Trace logging" açık (eşleşmeden önce açıldı).

**Şu anki durum (28.11, 21:38):** saat yeniden Huawei Health'e bağlandı (sıfırlamadan, "Bağlı"). Gadgetbridge kurulu, saat
onda kayıtlı duruyor ama BLUETOOTH_CONNECT/SCAN izinleri alındı ve durduruldu. Geri geçmek için: Huawei Health'in bu iki
iznini al + durdur, Gadgetbridge'e ver + aç (hesap kimliği Gadgetbridge'de kayıtlı).

**Rapor kuralları (Codeberg):** `bug_report.yml` şablonu; yapay zekâ yardımı belirtilir (CONTRIBUTING "AI-assisted
Contributions"); loglardan MAC, seri no, hesap kimliği ve `peerAuthId` silinir.

Durum: ✅ çalışıyor · ⚠️ kısmen / farklı · ❌ çalışmıyor · ⏳ denenmedi

## Bağlantı

| Özellik | Durum | Not |
|---|---|---|
| Keşif | ✅ | "Huawei Watch GT 6 (Pro)" olarak tanındı |
| Sıfırlamadan eşleşme (hesap kimliği, 17 hane) | ✅ | Android'de zaten eşleşmiş saat: "Zaten bağlı" uyarısı → Tamam → companion onayı → Bağlandı |
| Konum izni olmadan yeniden bağlanma | ✅ | Konum yalnız keşif taraması için gerekti |
| Pil seviyesi | ✅ | %60 (Huawei Health ile aynı) |

## Veri

| Özellik | Durum | Not |
|---|---|---|
| Etkinlik verisi çekme | ✅ | İlk senkron 80 sn |
| Uyku | ✅ | 8 sa 21 dk, Huawei Health ile aynı; skor 95 |
| Adım | ⚠️ inceleniyor | 28.11: Huawei Health 20:31'de 4.979, 21:38'de 5.014. Gadgetbridge ekranı 21:06'da 3.466. **Ama saatin kendisi 21:08'de `GetFitnessTotalsRequest` ile 3.406 adım / 2.903 m / 370 kcal bildirdi** — Gadgetbridge ekranı saatin toplamıyla uyumlu. #7311'den farklı (orada saatin toplamı doğru, ekran yarısıydı). Olası açıklama: Huawei Health telefonun adım sayarını da ekliyor. **Saatin ekranındaki sayıyla karşılaştırılmadan #7311'e yazılmayacak.** Logda #7311'deki "A new download is started while a previous is in progress." uyarısı da var |
| Nabız (sürekli / dinlenme) | ⏳ | |
| SpO2 | ⏳ | Huawei Health %96 |
| Stres | ⏳ | |
| HRV | ⏳ | |
| Deri sıcaklığı | ⏳ | Huawei Health'te son ölçüm 29.11.2025 (saat ölçmüyor olabilir) |
| Antrenman + GPS rotası | ⏳ | #5722; kısa bir yürüyüş kaydı gerekiyor |
| Health Connect'e yazma | ⏳ | |
| Veri tabanı dışa aktarımı | ⏳ | |

## Saat işlevleri

| Özellik | Durum | Not |
|---|---|---|
| Uygulama listesi | ✅ | 4 uygulama, sürümleriyle |
| Kadran listesi | ⚠️ | Listeleniyor; iki kadran ad yerine kimlikle görünüyor (`21797549-37ff-…`, `21819213-49ff-…`) |
| Kadran / uygulama yükleme | ⏳ | Bilinen engel: 6.0.0.328+ imzasız paketi reddediyor (#6005) |
| Kayıp aygıtı bul | ✅ | Saat çaldı; saat ekranından kapatılabiliyor. Telefonda durdurma ekranı çıkmıyor |
| Bildirim iletme | ⏳ | Bildirim erişimi izni gerekiyor (verilmedi) |
| Alarmlar | ⏳ | Saatteki mevcut alarmların üzerine yazabilir; önce mevcut alarmlar not edilecek |
| Hava durumu | ⏳ | Hava sağlayıcısı uygulaması ve konum gerekiyor |
| Müzik kontrolü | ⏳ | |
| Saat dili / zaman senkronu | ⏳ | |
