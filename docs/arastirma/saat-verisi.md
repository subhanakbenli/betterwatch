# Huawei Watch GT 6 verisini uygulamaya almak (Gadgetbridge → Health Connect / SQLite dışa aktarımı)

Tarih: 2026-11-28 · Araştırmacı: `arastirmaci` · Kadran yükleme bu raporun kapsamında değil.

## Kaynaklar ve yöntem

- **Gadgetbridge kaynak kodu:** `git clone --depth 1 https://codeberg.org/Freeyourgadget/Gadgetbridge.git`
  → `/tmp/gb-arastirma/gb`, master `c4d33721` (2026-11-27). Ayrıca `0.88.0`, `2026.11.0` ve `2026.11.1`
  etiketleri tek tek çekilip karşılaştırıldı. Yalnız okundu; hiçbir şey derlenmedi ya da çalıştırılmadı.
  Lisans AGPL-3.0. **Gadgetbridge kodundan hiçbir şey kopyalanmadı.** Burada yalnız arayüzler belgelendi:
  ayar anahtarları, intent adları, tablo ve sütun adları.
- **react-native-health-connect:** npm paketleri `npm pack` ile indirilip açıldı
  (`/tmp/gb-arastirma/npm/rnhc-4.1.3`, `rnhc-3.6.0`), depo da klonlandı (`/tmp/gb-arastirma/rnhc-repo`). Lisans MIT.
- **Expo SDK 54 paketleri:** `npm pack` ile `expo@54.0.38` (`bundledNativeModules.json`),
  `expo-file-system@19.0.24`, `expo-sqlite@16.0.10`, `expo-intent-launcher@13.0.8` indirildi. Hem `.d.ts`
  dosyaları hem Android Kotlin kaynakları okundu.
- **androidx `connect-client-1.1.0.aar`:** Google Maven'den indirildi; sınıf listesi ve aar-metadata okundu.
- **Web sayfaları:** F-Droid paket sayfası, gadgetbridge.org (eşleştirme, Huawei konu sayfası, cihaz listesi),
  developer.android.com (Health Connect okuma), Codeberg issue API'si.

Aşağıda depo içi yollar `gb/` köküne göredir. `J/` = `app/src/main/java/nodomain/freeyourgadget/gadgetbridge/`.

---

## 1. Güncel durum

| Bulgu | Durum | Kaynak |
|---|---|---|
| GT 6 desteği ilk kez **0.88.0** kararlı sürümünde çıktı ("Initial support for Huawei Watch GT 6 (Pro)"). `0.88.0` etiketinin tarihi **2025-12-09**. Kasım 2025'te yalnız nightly'deydi; Aralık 2025'ten beri kararlı sürümde. | DOĞRULANDI | `CHANGELOG.md` (0.88.0 bölümü); `git ls-remote --tags` + `git log 0.88.0` |
| Sürüm numaralandırması değişti: 0.95.1 (2026-10-09) → **2026.11.0** (2026-11-03) → **2026.11.1** (etiket 2026-11-07). Son kararlı sürüm 2026.11.1, versionCode 257. | DOĞRULANDI | `app/build.gradle.kts` satır 81-82; etiket tarihleri |
| F-Droid ana deposunda: **2026.11.1 (257), 11 Kasım 2026'da eklendi.** Hem geliştirici imzalı hem F-Droid imzalı APK var. | DOĞRULANDI | https://f-droid.org/packages/nodomain.freeyourgadget.gadgetbridge/ |
| Paket adları: kararlı `nodomain.freeyourgadget.gadgetbridge`, nightly `nodomain.freeyourgadget.gadgetbridge.nightly` (sona `.nightly` eki). | DOĞRULANDI | `app/build.gradle.kts` (`applicationId`, `applicationIdSuffix = ".nightly"`) |
| Sonraki sürümde (WIP) Huawei için ECG grafikleri ve "Health Connect: Sync basal metabolic rate" gelecek. | DOĞRULANDI | `CHANGELOG.md` "Next release (WIP)" |
| gadgetbridge.org durumu: GT 6 "Mostly supported"; GT 6 Pro "Mostly supported, It is not tested". | DOĞRULANDI | https://gadgetbridge.org/gadgets/wearables/huawei-honor/ |

**Koordinatör sınıfı:** `J/devices/huawei/huaweiwatchgt6/HuaweiWatchGT6Coordinator.java`

- Satır 29: `extends HuaweiBRCoordinator`. Bağlantı Bluetooth Classic (`HuaweiBRCoordinator.java` satır 27-29).
- Satır 32: cihaz adı deseni `"huawei watch gt 6-"` veya `"huawei watch gt 6 pro-"` (`HuaweiConstants.java` 104-105).
- Satır 47-48: tür `DeviceKind.WATCH`.
- DB'deki `DEVICE.TYPE_NAME` değeri `HUAWEIWATCHGT6` (`J/model/DeviceType.java` satır 1221).

GT 6 sınıfı yetenekleri kendisi bildirmiyor; hepsini üst sınıf `J/devices/huawei/HuaweiCoordinator.java`'dan
alıyor. Bir kısmı sabit, bir kısmı saatin bağlanınca bildirdiği yeteneklere (`HuaweiDeviceStateManager`) bağlı:

| Yetenek | Değer | Satır |
|---|---|---|
| Adım/etkinlik, mesafe, aktif kalori, kayıtlı antrenman, VO2max | sabit `true` | 262-284 |
| Nabız, SpO2, sıcaklık, stres (otomatik), HRV, EKG | saatin yeteneğine bağlı | 288-314, 338, 378 |
| REM, uyanık evre, uyku skoru (TruSleep) | saatin `getSupportsNewTrueSleep()` değerine bağlı | 323-335 |
| Sağlayıcılar: SpO2, sıcaklık (`HuaweiCompatTemperatureSampleProvider`), stres, uyku skoru, HRV, uyku oturumu | var | 363-415 |
| Dinlenme nabzı, ağırlık, solunum hızı sağlayıcısı | **yok** (geçersiz kılınmamış, üst sınıf `null` döner) | `J/devices/AbstractDeviceCoordinator.java` 535-537, 553-561 |

Saatin bu yeteneklerden hangilerini gerçekten bildirdiği **DOĞRULANMADI** (cihazda denenmedi). Kaynak kod,
gadgetbridge.org konu sayfası ve issue'lardan GT 6 için çıkan dolaylı kanıt için bkz. bölüm 7.

---

## 2. Health Connect dışa aktarımı (kaynaktan)

### 2.1 Yazılan kayıt türleri

Gadgetbridge `androidx.health.connect:connect-client:1.1.0` kullanıyor (`gradle/libs.versions.toml` satır 17, 90).
Syncer'lar `J/util/healthconnect/syncers/` altında, tür dağıtımı `J/util/healthconnect/HealthConnectUtils.kt`
satır 699-786'da. **Huawei için akışı** sağlayıcı sınıflarına göre belirledim:

| GB veri türü | Yazılan HC sınıfı (`androidx.health.connect.client.records.*`) | Huawei'de geliyor mu? | Kanıt |
|---|---|---|---|
| ACTIVITY (dakikalık) | `StepsRecord` (dakika başına bir kayıt) | **Evet** | `StepsSyncer.kt`; HuaweiSampleProvider |
| ACTIVITY | `HeartRateRecord` (örnek dizisi) | **Evet** (saat nabız ölçüyorsa) | `HeartRateSync.kt` 83-142 |
| ACTIVITY | `ActiveCaloriesBurnedRecord` (dakikalık; `Energy.calories`, yani küçük kalori) | **Evet** | `ActiveCaloriesSyncer.kt`; Huawei `supportsActiveCalories=true` |
| ACTIVITY | `DistanceRecord` (dakikalık) | **Evet** | `HealthConnectUtils.kt` 717-722; `DistanceSyncer.kt` |
| SLEEP | `SleepSessionRecord` + `Stage` | **Evet**, evreler dahil (aşağıda) | `SleepSyncer.kt` 225-271 |
| HRV | `HeartRateVariabilityRmssdRecord` | Saat HRV veriyorsa | `HrvSyncer.kt` 54-58; `HuaweiCoordinator.java` 409-411 |
| SPO2 | `OxygenSaturationRecord` | Saat SpO2 ölçüyorsa | `Spo2Syncer.kt` 64; `HuaweiSpo2SampleProvider.java` |
| TEMPERATURE | `SkinTemperatureRecord` (Huawei = TYPE_SKIN); `BodyTemperatureRecord` yalnız vücut sıcaklığı için | Saat cilt sıcaklığı veriyorsa | `TemperatureSyncer.kt` 87-160 |
| VO2MAX | `Vo2MaxRecord` | Evet (antrenman özetinden) | `AbstractDeviceCoordinator.java` 465-466 (`WorkoutVo2MaxSampleProvider`); `HuaweiCoordinator.java` 282-284 |
| WORKOUTS | `ExerciseSessionRecord` (+ `ExerciseSegment`, isteğe bağlı `ExerciseRoute`), ayrıca `HeartRateRecord`, `SpeedRecord`, `PowerRecord`, `StepsCadenceRecord`/`CyclingPedalingCadenceRecord`, `ElevationGainedRecord`, `DistanceRecord`, `TotalCaloriesBurnedRecord` (yalnız toplam bildirilirse) | Evet | `RecordedWorkoutSyncer.kt` 95-240, 401-440, 1018-1035 |
| RESTING_HEART_RATE | `RestingHeartRateRecord` | **Hayır**: Huawei sağlayıcısı `null` | `RestingHeartRateSyncer.kt` 39; `AbstractDeviceCoordinator.java` 535-537 |
| RESPIRATORY_RATE | `RespiratoryRateRecord` | **Hayır**: sağlayıcı `null` | `AbstractDeviceCoordinator.java` 553-555 |
| WEIGHT | `WeightRecord` | **Hayır**: saatte ağırlık yok, sağlayıcı `null` (yalnız tartı cihazlarında dolu) | `AbstractDeviceCoordinator.java` 559-561 |
| Stres | — | **Health Connect'te stres türü yok** | aşağıda |

- **Stres:** `connect-client-1.1.0.aar` içindeki tüm `*Record` sınıflarını listeledim; `Stress*` sınıfı yok.
  Gadgetbridge de stres için syncer yazmıyor. **DOĞRULANDI.**
- **Uyku evreleri:** DOĞRULANDI.
  - Huawei TruSleep evre kodları ActivityKind'e şöyle eşleniyor (`J/devices/huawei/HuaweiSleepSessionProvider.kt` 67-75):
    1 = hafif, 2 = REM, 3 = derin, 4 = uyanık, 5 = şekerleme (hafif sayılıyor).
  - HC'ye yazılan sabitler (`SleepSyncer.kt` 264-271): `STAGE_TYPE_DEEP`, `STAGE_TYPE_LIGHT`, `STAGE_TYPE_REM`,
    `STAGE_TYPE_AWAKE` (ve `STAGE_TYPE_SLEEPING`).
  - TruSleep oturumu yoksa `DefaultSleepSessionProvider`'a düşülüyor; bu yalnız derin/hafif verir
    (`HuaweiCoordinator.java` 369-375). gadgetbridge.org'a göre TruSleep evreleri HarmonyOS 5 ve sonrasında var;
    GT 6 HarmonyOS 6.x.
- **Antrenman rotası (ExerciseRoute):** kod yazıyor, ama GT 6'da şüpheli (KISMEN).
  - Yalnız "Detailed workout sync" (`health_connect_detailed_workout_sync`, varsayılan açık) açıksa ve
    antrenmanın iz dosyasında konum noktası varsa yazılıyor (`RecordedWorkoutSyncer.kt` 95, 143-150, 401-410, 444-511).
  - **Açık hata #5722:** "GPS not syncing to health connect, huawei watch gt 6". Ocak 2026, 0.88.0-nightly.
    Bakımcı Mart 2026'da "#5727 ile düzelmiş olabilir" dedi ama kapanmadı.
  - Sonraki sürümlerde ilgili düzeltmeler var: 0.93.0 "Fix sync of GPS route for some devices", 0.95.0
    "Huawei: Fix missing altitude value on exported GPX track and Health Connect".
  - Bugün çalışıp çalışmadığını doğrulayamadım. Yedek yol GPX otomatik dışa aktarımı (§3.4).
- **Saat dilimi / kayıt kimliği:** kayıtlar deterministik `clientRecordId` ile yazılıyor
  (`gb-<tür>-<üretici>-<model>-<anahtar>`, `HealthConnectSyncer.kt` 48-49). Aynı dakika yeniden gönderilirse
  üstüne yazılıyor, çift kayıt oluşmuyor. **DOĞRULANDI.**

### 2.2 Ne zaman, hangi koşulda yazıyor

- **Gerekli ayar:** `health_connect_enabled` açık, en az bir HC yazma izni verilmiş, cihaz
  `health_connect_devices_multiselect` içinde seçili. Bunlardan biri eksikse senkron yapılmıyor
  (`HealthConnectSyncWorker.kt` 59-62; `HealthConnectUtils.kt` 150-180). **DOĞRULANDI.**
- **Otomatik tetik:** "Sync after device sync" (`health_connect_sync_on_event`, **varsayılan kapalı**).
  Açıksa saatten her veri çekişinden sonra, son yayından **10 sn** sonra bir `WorkManager` işi koşuyor
  (`J/externalevents/NewDataReceiver.java` 53, 86-123). Huawei senkronu bittiğinde
  `GB.signalActivityDataFinish` çağrılıyor (`J/service/devices/huawei/HuaweiSyncState.java` 179), yani tetik
  Huawei'de de çalışıyor. **DOĞRULANDI.**
- **Elle:** HC ayar ekranından tek seferlik senkron (`HealthConnectPreferencesActivity.java` 239). Ayrı bir
  zamanlanmış/periyodik HC senkronu **bulamadım**.
- **Kapsam:** veri 1 günlük dilimlerle, tür başına son başarılı zamandan itibaren yazılıyor (`HealthConnectUtils.kt` 248-250).
  İlk kurulumda başlangıç tarihi bir diyalogla seçiliyor (`J/activities/HealthConnectInitialSyncDialog.java` 177).
- **Saatten veri çekme sıklığı:**
  - "Auto fetch activity data" (`auto_fetch_enabled`): ekran kilidi açılınca çeker, "Minimum time between
    fetches" ile sınırlanır. Yer: Ayarlar → Automations. Ayar metni: "Only works if a lock mechanism is set!"
    (`res/xml/automations_settings.xml`; `res/values/strings.xml`). **DOĞRULANDI.**
  - Ya da Gadgetbridge'de elle senkron (aşağı çekme).

### 2.3 Kullanıcının açacağı ayarlar (Gadgetbridge 2026.11.1)

1. **Ayarlar → External Integrations → Health Connect** (`res/xml/preferences.xml` 336-339 ve 435-438):
   - "Enable Health Connect Export" açılır; istenen HC izinleri verilir.
   - "Select devices" listesinden GT 6 seçilir.
   - "Sync after device sync" açılır.
   - "Detailed workout sync" açık kalır.
2. **Ayarlar → Automations → "Auto fetch activity data"** açılır (telefonda ekran kilidi olmalı).

Etiketler İngilizce kaynaktan alındı (`res/xml/health_connect_preferences.xml`); Türkçe arayüzde çevrilmiş
olabilir. **DOĞRULANDI.**

---

## 3. Health Connect'te olmayanlar için yol: SQLite dışa aktarımı

### 3.1 Otomatik veri tabanı dışa aktarımı nasıl çalışıyor (DOĞRULANDI)

- **Ayar yeri:** Ayarlar → Automations → **"Auto export database"** (`res/xml/automations_settings.xml` 7-13,
  `AutoExportDbSettingsActivity`). Ekrandaki ayarlar (`res/xml/auto_export_settings.xml`):
  - `auto_export_enabled` ("Auto export enabled")
  - `auto_export_location` ("Export location")
  - `auto_export_interval` ("Export interval", saat cinsinden, varsayılan 3)
  - `auto_export_start_time` (varsayılan 00:00)
  - "run now" (hemen dışa aktar)
- **Hedef bir klasör değil, tek bir dosya:** seçim ekranı `Intent.ACTION_CREATE_DOCUMENT`, MIME
  `application/x-sqlite3`, önerilen ad **`Gadgetbridge.db`**. Gadgetbridge bu dosya URI'si için kalıcı yazma
  izni alıyor (`J/activities/automations/AbstractAutoExportSettingsFragment.kt` 76, 95-98;
  `J/database/PeriodicDbExporter.kt`). Kullanıcı dosyayı örneğin İndirilenler'e kaydeder.
- **Sıklık:** `PeriodicWorkRequest`, `interval` saatte bir, başlangıç saatine göre hizalı
  (`J/util/PeriodicExporter.kt`). Interval 0 ise zamanlanmıyor.
- **İçerik:** canlı DB kapatılıp `Gadgetbridge` SQLite dosyası bayt bayt hedefe kopyalanıyor. Yani tutarlı
  bir anlık görüntü (`J/GBDatabase.java` 111-119; `J/database/DatabaseExportWorker.kt` 41-46).
- **Bitiş yayını (isteğe bağlı):** Ayarlar → Developer options → Intent API → "Broadcast on database export"
  (`intent_api_broadcast_export`) açıksa şu yayınlardan biri gönderiliyor:
  - başarı: `nodomain.freeyourgadget.gadgetbridge.action.DATABASE_EXPORT_SUCCESS`
  - hata: `nodomain.freeyourgadget.gadgetbridge.action.DATABASE_EXPORT_FAIL`

  Bunlar örtük yayın (`DatabaseExportWorker.kt` 65-83).

### 3.2 Bizim uygulama dosyayı nasıl okur

En basit ve kaynakla doğrulanmış yol, **klasör izni + kopyalama + sqlite ile açma**:

1. Kullanıcı, Gadgetbridge'de seçtiği dosyanın bulunduğu klasörü bizim uygulamada bir kez seçer:
   `StorageAccessFramework.requestDirectoryPermissionsAsync()` (`expo-file-system/legacy`, v19.0.24).
   Bu çağrı `ACTION_OPEN_DOCUMENT_TREE` açıp kalıcı izin alıyor (`FileSystemLegacyModule.kt` 477, 728). **DOĞRULANDI (kaynak).**
2. `StorageAccessFramework.readDirectoryAsync(dirUri)` ile adı `Gadgetbridge.db` olan URI bulunur.
3. `copyAsync({ from: safUri, to: <cacheDirectory>/gb-export/Gadgetbridge.db })` ile kopyalanır. Legacy
   `copyAsync` SAF ve `content://` kaynağını akış olarak kopyalıyor (`FileSystemLegacyModule.kt` ~300-335,
   `isSAFUri` dalı). **DOĞRULANDI (kaynak).**
4. `openDatabaseAsync('Gadgetbridge.db', { useNewConnection: true }, <cache dizini>)` (`expo-sqlite` 16.0.10).
   Üçüncü parametre dizin; `file://…` de düz yol da kabul ediliyor, çünkü Kotlin tarafı `toUri().path`
   kullanıyor (`build/pathUtils.js` 22-33; `SQLiteModule.kt` 327-337). **DOĞRULANDI (kaynak).**
5. Okuma bitince bağlantı kapatılır. Kopya bir sonraki dışa aktarımda üstüne yazılır.

Notlar:

- Yeni `File`/`Directory` API'si (`expo-file-system` 19) de `pickDirectoryAsync()` / `pickFileAsync()` ile
  kalıcı izin alıyor (`FilePickerContract.kt` 22-44). Ama `File.copy()` `javaFile.copyRecursively` kullanıyor
  (`FileSystemPath.kt` 141-148); **content URI ile çalışmayabilir**. Bu yüzden kopyalama için legacy
  `copyAsync` öneriyorum (KISMEN: yeni API'de `bytes()` + yazma da olabilir, denenmedi).
- `ACTION_OPEN_DOCUMENT` ile tek dosya seçmek de mümkün (`File.pickFileAsync`). Ama Gadgetbridge her
  dışa aktarımda aynı URI'ye yazdığı için klasör yolu daha sağlam: dosya yeniden oluşturulursa da bulunur.
  Bu davranış DOĞRULANMADI.

### 3.3 Dışa aktarılan DB'de Huawei tabloları

**Tablo/sütun adlandırma kuralı (DOĞRULANDI):** greenDAO sınıf ve alan adını BÜYÜK_HARF_ALT_ÇİZGİ'ye
çeviriyor (`GBDaoGenerator/src/de/greenrobot/daogenerator/DaoUtil.java` 30-41; `Entity.java` 543-544;
`Property.java` 385). Huawei varlıklarında özel tablo adı (`setTableName`) yok.

Örnekler: `HuaweiStressSample` → `HUAWEI_STRESS_SAMPLE`, `startTime` → `START_TIME`,
`HuaweiWorkoutSpO2Sample` → `HUAWEI_WORKOUT_SP_O2_SAMPLE`.

Şema tanımı: `GBDaoGenerator/src/nodomain/freeyourgadget/gadgetbridge/daogen/GBDaoGenerator.java` 2363-2830.
Ortak alanlar 1600-1627 arasında:

- "activity sample" türleri: `TIMESTAMP` int (**saniye**), `DEVICE_ID`, `USER_ID`
- "time sample" türleri: `TIMESTAMP` long (**milisaniye**), `DEVICE_ID`, `USER_ID`

**Cihaz filtresi:** `DEVICE` tablosu (`_id`, `NAME`, `MANUFACTURER`, `IDENTIFIER` = MAC, `TYPE_NAME`, `ALIAS`,
satır 489-507). GT 6 için `TYPE_NAME = 'HUAWEIWATCHGT6'`; tüm sorgularda `DEVICE_ID = DEVICE._id` ile süzülmeli.

| Tablo | Sütunlar | Birim / anlam | Durum, kaynak |
|---|---|---|---|
| `HUAWEI_STRESS_SAMPLE` | `TIMESTAMP`, `DEVICE_ID`, `USER_ID`, `STRESS`, `LEVEL`, `START_TIME` | `TIMESTAMP` = ölçüm aralığının **bitişi (ms)**, `START_TIME` = başlangıç (ms). `STRESS` = skor 1-99. `LEVEL` = saatin seviye kodu. Gadgetbridge'in sınırları: 1-29 rahat, 30-59 hafif, 60-79 orta, 80+ yüksek. Ölçüm yaklaşık 30 dakikada bir. | DOĞRULANDI: şema 2393-2400; yazma `J/service/devices/huawei/HuaweiSupportProvider.java` 2055-2073; ms çevrimi `J/devices/huawei/HuaweiStressParser.java` 173, 179; sınırlar `HuaweiCoordinator.java` 418-435 |
| `HUAWEI_ACTIVITY_SAMPLE` | `TIMESTAMP`, `DEVICE_ID`, `USER_ID`, `OTHER_TIMESTAMP`, `SOURCE`, `RAW_KIND`, `RAW_INTENSITY`, `STEPS`, `CALORIES`, `DISTANCE`, `SPO`, `HEART_RATE`, `RESTING_HEART_RATE` | `TIMESTAMP` **saniye**. Her kayıt başlangıç + bitiş işaretçisi çifti; **gerçek kayıt `TIMESTAMP <= OTHER_TIMESTAMP` olan satır**. Adım kayıtları `SOURCE = 11` (0x0b), uyku 13 (0x0d) / 10 (0x0a). `-1` = ölçülmedi. `DISTANCE` **metre**. `CALORIES` **cal (küçük kalori)**. `HEART_RATE` ve `RESTING_HEART_RATE` **işaretli byte olarak saklanıyor**: okurken `& 255` gerekir (`-1` hariç). `SPO` %. | DOĞRULANDI: şema 2363-2391; anlam `J/devices/huawei/HuaweiSampleProvider.java` 45-55, 158-193, 258-279; yazma `J/service/devices/huawei/requests/GetStepDataRequest.java` 70-120. Kalori birimi KISMEN (arayüz belgesi "in calories" diyor, `J/model/ActivitySample.java` 80-83; Huawei hedefi kcal×1000 gönderiliyor, `HuaweiDataSyncGoals.java` 83) |
| `HUAWEI_SLEEP_STATS_SAMPLE` | `TIMESTAMP` (uyku başlangıcı, ms), `WAKEUP_TIME` (ms), `BED_TIME`, `RISING_TIME`, `SLEEP_SCORE`, `DEEP_PART`, `SLEEP_LATENCY`, `SLEEP_EFFICIENCY`, `MIN_HEART_RATE`, `MAX_HEART_RATE`, `MIN_/MAX_OXYGEN_SATURATION`, `MIN_/MAX_BREATH_RATE`, `AVG_HRV`, `AVG_BREATH_RATE`, `AVG_OXYGEN_SATURATION`, `AVG_HEART_RATE`, `WAKE_COUNT`, `TURN_OVER_COUNT`, `SNORE_FREQ`, `RDI`, `SLEEP_VERSION` ve `*_BASELINE` alanları | Gece başına bir satır. İç içe kısmi kayıtlar olabiliyor; Gadgetbridge en uzun kaydı alıp içtekileri atıyor. | DOĞRULANDI: şema 2417-2464; kullanım `HuaweiSleepSessionProvider.kt` 20-47. `AVG_*` birimleri DOĞRULANMADI |
| `HUAWEI_SLEEP_STAGE_SAMPLE` | `TIMESTAMP` (ms), `DEVICE_ID`, `USER_ID`, `STAGE` | Evre başlangıcı. Evre bir sonraki satıra kadar sürüyor. 1 hafif, 2 REM, 3 derin, 4 uyanık, 5 şekerleme. | DOĞRULANDI: şema 2402-2407; eşleme `HuaweiSleepSessionProvider.kt` 67-75 |
| `HUAWEI_HRV_VALUE_SAMPLE` | `TIMESTAMP` (ms), `LAST_TIMESTAMP`, `VALUE` | RMSSD, ms (0-200 aralığında süzülmüş) | DOĞRULANDI: şema 2476-2482; `J/service/devices/huawei/p2p/dictionarysync/HuaweiDictionarySyncHRV.java` 48-80 |
| `HUAWEI_TEMPERATURE_SAMPLE` | `TIMESTAMP` (ms), `LAST_TIMESTAMP`, `TEMPERATURE` (°C, float), `TEMPERATURE_TYPE` (2 = cilt), `TEMPERATURE_LOCATION` (9 = bilek) | Mutlak °C (HC'deki gibi baseline+delta değil) | DOĞRULANDI: şema 2466-2474; `J/model/TemperatureSample.java` 20-34; `HuaweiCompatTemperatureSampleProvider.java` 255-266 |
| `HUAWEI_EMOTIONS_SAMPLE` | `TIMESTAMP`, `LAST_TIMESTAMP`, `STATUS`, `VALENCE_CHARACTER`, `ORIGIN_STATUS`, `AROUSAL_CHARACTER` | "Duygu" ölçümü; anlam kodları DOĞRULANMADI | şema 2484-2494 |
| SpO2 | ayrı tablo **yok** | `HUAWEI_ACTIVITY_SAMPLE.SPO` (`-1` ise ölçülmedi), zaman = `TIMESTAMP` × 1000 | DOĞRULANDI: `J/devices/huawei/HuaweiSpo2SampleProvider.java` 57-80 |
| `HUAWEI_WORKOUT_SUMMARY_SAMPLE` | `WORKOUT_ID`, `DEVICE_ID`, `START_TIMESTAMP`, `END_TIMESTAMP` (int, saniye), `CALORIES`, `DISTANCE`, `STEP_COUNT`, `TOTAL_TIME`, `DURATION`, `TYPE`, `MAX_/MIN_ALTITUDE`, `ELEVATION_GAIN`, `GPX_FILE_LOCATION` … | `GPX_FILE_LOCATION` Gadgetbridge'in özel klasöründe bir yol; **bizim okuyamayacağımız** bir yer. `TYPE` kodları Huawei'ye özgü. | KISMEN: şema 2504-2581; birimler DOĞRULANMADI |
| `HUAWEI_WORKOUT_DATA_SAMPLE` | `WORKOUT_ID`, `TIMESTAMP` (saniye), `HEART_RATE` (byte, `& 255`), `SPEED`, `CADENCE`, `ALTITUDE`, `SPO2` … | Antrenman içi örnekler | KISMEN: şema 2598-2643 |
| `BASE_ACTIVITY_SUMMARY` | `NAME`, `START_TIME`, `END_TIME`, `ACTIVITY_KIND`, `SUMMARY_DATA` (JSON), `GPX_TRACK` (yol), `DEVICE_ID` | Tüm cihazlar için ortak antrenman özeti | KISMEN: şema 1919-1944; tarih saklama biçimi (greenDAO Date = ms) DOĞRULANMADI |

**Şema sürümü:**

- `PRAGMA user_version` = greenDAO `SCHEMA_VERSION`: 2026.11.1'de **160**, master'da 163.
  Kaynak: `GBDaoGenerator.java` 115; `GBDaoGenerator/src-template/dao-master.ftl` 39, 62; `DBOpenHelper.java` 25-30.
- Yükseltmelerde yeni tablolar `createAllTables(db, true)` ile (IF NOT EXISTS) ekleniyor, sütunlar sürüm
  başına `GadgetbridgeUpdate_N` betikleriyle ekleniyor (`J/database/DBOpenHelper.java` 36-38;
  `schema/SchemaMigration.java`). Geçmişte değişiklikler eklemeli; silme/yeniden adlandırma görmedim.
- 2026.11.1 ile master arasında Huawei tablolarında tek fark yeni `HUAWEI_ALTITUDE_SAMPLE` tablosu (diff ile doğrulandı).
- Öneri: okumadan önce `user_version` kaydedilsin. Beklenen sütunlar `PRAGMA table_info(<tablo>)` ile
  kontrol edilsin; eksikse o metrik "yok" sayılsın, uygulama çökmesin.

### 3.4 GPS rotası için yedek yol: GPX otomatik dışa aktarımı (DOĞRULANDI)

- Ayarlar → Automations → "Auto export GPX". Klasör SAF ağacıyla seçiliyor (`DocumentFile.fromTreeUri`).
  Dosya adı `<ISO8601 başlangıç>-<etkinlik türü>.gpx`; dosya zaten varsa üzerine yazılmıyor
  (`J/export/AutoGpxExporter.java` 60-128).
- Huawei antrenmanları da bu yoldan çıkıyor (`HuaweiSupportProvider.java` 3185-3204).
- Bizim taraf: aynı SAF klasör iznini alıp `.gpx` dosyalarını okuruz (XML ayrıştırma gerekir).

---

## 4. Intent API (kaynaktan)

Alıcı: `J/externalevents/IntentApiReceiver.java`. Kaydı **çalışma anında**
`ContextCompat.registerReceiver(..., RECEIVER_EXPORTED)` ile yapılıyor (`J/service/DeviceReceiversManager.java`
212-214). Yani yalnız Gadgetbridge servisi çalışırken dinliyor; manifest'te tanımlı değil. **DOĞRULANDI.**

| Amaç | Action | Extra | Gereken GB ayarı (Ayarlar → Developer options → Intent API) | Kaynak |
|---|---|---|---|---|
| Saatten veri çek | `nodomain.freeyourgadget.gadgetbridge.command.ACTIVITY_SYNC` | isteğe bağlı `dataTypesHex` (String, örn. `"0x00000001"`; yoksa `TYPE_SYNC`), isteğe bağlı `device` (MAC) | "Allow activity sync trigger" (`intent_api_allow_activity_sync`) | satır 72, 107-135; `J/model/RecordedDataTypes.java` 21-40 |
| DB dışa aktar | `nodomain.freeyourgadget.gadgetbridge.command.TRIGGER_DATABASE_EXPORT` (eski ad `...command.TRIGGER_EXPORT`, kullanımdan kalkmış) | yok | "Allow database export" (`intent_api_allow_trigger_export`). **Ayrıca otomatik dışa aktarım açık ve konum seçili olmalı**, yoksa iş başarısız olur (`DatabaseExportWorker.kt` 22-39) | satır 75-76, 142-152 |
| Sonuç: senkron bitti | `nodomain.freeyourgadget.gadgetbridge.action.ACTIVITY_SYNC_FINISH` | yok | "Broadcast on activity sync finish" (`intent_api_broadcast_activity_sync`) | `J/util/GB.java` 73, 743-757 |
| Sonuç: dışa aktarım | `...action.DATABASE_EXPORT_SUCCESS` / `...action.DATABASE_EXPORT_FAIL` | yok | "Broadcast on database export" (`intent_api_broadcast_export`) | `DatabaseExportWorker.kt` 65-83 |

Ayar yeri: `res/xml/preferences.xml` 473-610 (Developer options → Intent API). Action adları paket ekinden
bağımsız, nightly'de de aynı. **DOĞRULANDI.**

**Android 14+ ve başka uygulamadan gönderme:**

- Gadgetbridge'in alıcısı çalışma anında kayıtlı ve `RECEIVER_EXPORTED`. Android 8'den beri gelen örtük yayın
  kısıtı yalnız manifest'teki alıcılar için geçerli; bu yüzden düz `sendBroadcast(Intent(action))` teslim edilir.
  Hedefi netleştirmek için `intent.setPackage("nodomain.freeyourgadget.gadgetbridge")` önerilir.
  **KISMEN** (Android platform kuralı; cihazda denenmedi).
- `<queries><package android:name="nodomain.freeyourgadget.gadgetbridge"/></queries>`: yayın göndermek için
  gerekip gerekmediği **DOĞRULANMADI**. Zararsızdır, eklenmesi önerilir.
  `expo-intent-launcher.openApplication()` için ise **gerekir**: `getLaunchIntentForPackage` kullanıyor
  (`IntentLauncherModule.kt` 81-85), Android 11+ paket görünürlüğü olmadan `null` döner (KISMEN).
- Gadgetbridge'in sonuç yayınları örtük. Bizim uygulama bunları ancak **çalışma anında** kaydedilen bir alıcıyla
  (Android 13+'ta `RECEIVER_EXPORTED` bayrağıyla) alabilir; manifest alıcısı almaz.

---

## 5. Bizim taraf (Expo SDK 54 / RN 0.81)

### 5.1 Health Connect paketi: `react-native-health-connect@4.1.3`

- **Sürüm geçmişi:** son sürüm 4.1.3 (2026-08-06), MIT. 4.0.0 (2026-08-01) ile Expo modülü pakete gömüldü,
  **`expo-health-connect` kullanımdan kalktı**. İkisi birlikte kurulursa Android build çift sınıf hatası verir
  (README "Migrating from expo-health-connect"). `SkinTemperature` 3.6.0'da geldi (`git log`). **DOĞRULANDI.**
- **Uyumluluk (KISMEN: build alınmadı):**
  - 4.1.3 `androidx.health.connect:connect-client:1.1.0` kullanıyor (`android/build.gradle`).
  - AAR metadata'sı `minCompileSdk=36`, `minAndroidGradlePluginVersion=8.9.1`, `minSdkVersion=26` istiyor.
  - RN 0.81: `compileSdk 36`, `targetSdk 36`, `agp 8.11.0`, `kotlin 2.1.20`, `minSdk 24`
    (`react-native/gradle/libs.versions.toml`, örnek projede okundu).
  - Sonuç: tek uyumsuzluk minSdk; **`minSdkVersion: 26` yapılmalı**.
  - Expo modülü (`android-expo/`) yalnız `Package` + `ReactActivityLifecycleListener` kullanıyor. Bunlar SDK 54'te var.
  - Peer bağımlılıklar: `expo: *`, `react-native: *`, `@expo/config-plugins >=6.0.2` (opsiyonel).
  - Kütüphanenin kendi örneği Expo 57 / RN 0.86 ile; SDK 54 ile denenmiş bir örnek **bulamadım**.
- **Neden 3.x değil:** 3.5.3 `SkinTemperature` içermiyor. 3.6.0 + `expo-health-connect@0.1.1` de olur, ama o
  ikili `connect-client:1.1.0-alpha11` kullanıyor ve eklenti paketi artık bakımda değil.
- **Config plugin** (`app.plugin.js`) manifest'e şunları ekliyor:
  - ana aktiviteye `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` intent-filter'ı
  - Android 14+ için `ViewPermissionUsageActivity` activity-alias'ı
    (`android.intent.action.VIEW_PERMISSION_USAGE` + `android.intent.category.HEALTH_PERMISSIONS`,
    `android.permission.START_VIEW_PERMISSION_USAGE` korumalı)

  **İzinleri eklemiyor**; izinler `app.json` → `android.permissions` içine yazılmalı. **DOĞRULANDI.**

**API imzaları** (`lib/typescript/index.d.ts`, DOĞRULANDI):

```ts
getSdkStatus(providerPackageName?: string): Promise<number>      // SdkAvailabilityStatus.SDK_AVAILABLE = 3
initialize(providerPackageName?: string): Promise<boolean>
requestPermission(permissions: (Permission | BackgroundAccessPermission | ReadHealthDataHistoryPermission | WriteExerciseRoutePermission)[]): Promise<...>
getGrantedPermissions(): Promise<...>
readRecords<T extends RecordType>(recordType: T, options: ReadRecordsOptions): Promise<{ records: RecordResult<T>[]; pageToken?: string }>
readRecord<T extends RecordType>(recordType: T, recordId: string): Promise<RecordResult<T>>
aggregateRecord<T>(request: { recordType: T; timeRangeFilter: TimeRangeFilter; dataOriginFilter?: string[] }): Promise<AggregateResult<T>>
aggregateGroupByPeriod<T>(request: { ...; timeRangeSlicer: { period: 'DAYS'|'WEEKS'|'MONTHS'|'YEARS'; length: number } }): Promise<{ result; startTime; endTime }[]>
aggregateGroupByDuration<T>(...)
getChanges(request: GetChangesRequest): Promise<GetChangesResults>
requestExerciseRoute(recordId: string): Promise<Location[]>
openHealthConnectSettings(): void
```

- `ReadRecordsOptions`: `{ timeRangeFilter, dataOriginFilter?, ascendingOrder?, pageSize?, pageToken? }`.
- `TimeRangeFilter`: `{ operator: 'between', startTime, endTime }` (ISO dize).
- `Permission`: `{ accessType: 'read'|'write', recordType }`.
- Özel izinler:
  - `{ accessType: 'read', recordType: 'ReadHealthDataHistory' }`
  - `{ accessType: 'read', recordType: 'BackgroundAccessPermission' }`
- Toplama anahtarları:
  - `Steps.COUNT_TOTAL`
  - `Distance.DISTANCE.inMeters`
  - `ActiveCaloriesBurned.ACTIVE_CALORIES_TOTAL.inKilocalories`
  - `HeartRate.BPM_AVG/MIN/MAX`
  - `SleepSession.SLEEP_DURATION_TOTAL`
  - `ExerciseSession.EXERCISE_DURATION_TOTAL.inSeconds`

  Kaynak: `types/aggregate.types.d.ts`.
- Sabitler: `SleepStageType`: UNKNOWN 0, AWAKE 1, SLEEPING 2, OUT_OF_BED 3, LIGHT 4, DEEP 5, REM 6
  (`constants.d.ts` 180-188).
- `SkinTemperatureRecord`: `{ baseline?: Temperature, deltas: { time, delta: { inCelsius } }[] }`.
  Gerçek değer = `baseline.inCelsius + delta.inCelsius`. Gadgetbridge de böyle yazıyor (`TemperatureSyncer.kt` 207-228).
- `ExerciseSessionRecord.exerciseRoute?: { type?: ExerciseRouteResultType (DATA 0 / NO_DATA 1 / CONSENT_REQUIRED 2), route }`.
  Başka uygulamanın rotası için genelde `CONSENT_REQUIRED` gelir; bu durumda kayıt başına
  `requestExerciseRoute(id)` kullanıcıya onay ekranı açar. Kütüphane belgesi
  `android.permission.health.READ_EXERCISE_ROUTES` iznini de bildirmeyi söylüyor
  (`docs/docs/api/methods/16-requestExerciseRoute.md`). Bu izin dizesi `connect-client-1.1.0` sınıflarında
  yok; platform izni olduğu **KISMEN**.

**30 gün kuralı (DOĞRULANDI, Android belgesi):** "By default, all applications can read data from Health Connect
for up to 30 days prior to when any permission was first granted". Daha eskisi için
`PERMISSION_READ_HEALTH_DATA_HISTORY` gerekiyor. Manifest'te `android.permission.health.READ_HEALTH_DATA_HISTORY`
olmalı ve istenmeli. Uygulama silinip kurulursa sayaç sıfırlanıyor.
(https://developer.android.com/health-and-fitness/guides/health-connect/develop/read-data)

**Arka planda okuma (DOĞRULANDI, Android belgesi):** `android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND`
izni ve özellik kontrolü (`FEATURE_READ_HEALTH_DATA_IN_BACKGROUND`) gerekiyor. Ön planda okuma izinsiz serbest.
**Öneri: v1'de yalnız uygulama açılınca/ön planda oku.** Arka plan görevi (`expo-background-task`) ek bağımlılık
ve karmaşıklık getiriyor.

**Çift sayım tuzağı (DOĞRULANDI, Android belgesi):**

- Android 14+'ta herhangi bir uygulama `READ_STEPS` izni alınca Health Connect telefonun kendi adımlarını da
  kaydetmeye başlıyor. Yani **bizim izin istememiz bunu tetikler**.
- Bu adımlar 2026 Haziran'dan beri cihaza özgü sentetik bir paket adıyla geliyor.
- Saat adımlarını Huawei Health'teki gibi göstermek için `aggregateRecord` / `readRecords` çağrılarına
  `dataOriginFilter: ['nodomain.freeyourgadget.gadgetbridge']` verilmeli (nightly ise `.nightly` ekli ad).

### 5.2 SAF + SQLite (Expo SDK 54 sürümleri, `expo/bundledNativeModules.json`'dan)

- `expo-file-system@~19.0.24`: `import { StorageAccessFramework, copyAsync, cacheDirectory } from 'expo-file-system/legacy'`.
  Ayrıntı §3.2'de. **DOĞRULANDI (kaynak).**
- `expo-sqlite@~16.0.10`: `openDatabaseAsync(name, options?, directory?)`, `SQLiteOpenOptions.useNewConnection`.
  **DOĞRULANDI (kaynak).** Projede zaten var.

### 5.3 Gadgetbridge'e yayın göndermek

- `expo-intent-launcher@~13.0.8` **yayın gönderemiyor**: yalnız `startActivityAsync`, `openApplication`,
  `getApplicationIconAsync` var (`build/IntentLauncher.d.ts` 297-310; Kotlin'de yalnız `startActivity`).
  **DOĞRULANDI.**
- Yayın göndermek ya da Gadgetbridge'in sonuç yayınlarını dinlemek için **küçük bir yerel Expo modülü**
  gerekir (Kotlin, `sendBroadcast` + çalışma anında `registerReceiver(..., RECEIVER_EXPORTED)`).
  Böyle hazır bir npm paketi aramadım; KISS gereği gerekirse yerel modül yazılır.
- **v1 için gerekmiyor:** Gadgetbridge'in kendi otomatik çekme + "sync after device sync" + periyodik DB dışa
  aktarımı yeterli. "Şimdi senkronla" düğmesi istenirse sonra eklenir.

---

## 6. Kullanıcı kurulum adımları (saat Huawei Health'ten Gadgetbridge'e)

Kaynak: https://gadgetbridge.org/basics/pairing/huawei-honor-pairing/ ve https://gadgetbridge.org/basics/topics/huawei-honor/.
DOĞRULANDI (belge). Cihazda denenmedi.

1. **Önce yedek / kabul:** Huawei Health'teki geçmiş Gadgetbridge'e taşınmaz. Gadgetbridge yalnız saatten
   çektiğini görür (ilk çekişte saatin içinde kalan kadarını). Geçmiş Huawei Health / Huawei bulutunda kalır
   (KISMEN: belge geçmiş aktarımından söz etmiyor).
2. **Gadgetbridge'i kur:** F-Droid, sürüm ≥ 2026.11.1.
3. **İki yoldan biri:**
   - **A. Fabrika ayarı (en basit):** saati fabrika ayarlarına döndür, Gadgetbridge'de "+ / Connect new device"
     ile eşleştir. Saatin eşitlenmemiş verisi gider. Hesap kimliği gerekmez; bakımcıya göre GT 6 Pro hiç
     Huawei Health'e bağlanmadan çalışıyor (issue #7311 yorumu).
   - **B. Sıfırlamadan geçiş (hesap kimliğiyle):**
     1. Hesap kimliğini bul: bilgisayarda cloud.huawei.com'a giriş yap → F12 → Firefox'ta Storage, Chrome'da
        Application → Cookies → `https://cloud.huawei.com/` → **`userId`** değeri. Rootlu telefonda
        `old_user_id`, rootsuz `adb logcat` içinde `huid=` de olur.
     2. Belge 17 hane diyor; **iki GT 6 kullanıcısı 18 hane bildirdi** (issue #6010, #7311). Gördüğün değeri
        olduğu gibi gir.
     3. Huawei Health'in **tüm izinlerini kaldır veya uygulamayı kaldır**. Belgedeki uyarı: "**Do not unpair
        the watch from the vendor app**, as that will invalidate the auth key." Saati Huawei Health'ten eşleşmesini
        kaldırma.
     4. Gadgetbridge "Device discovery" ekranında cihaza uzun bas → **Auth key** → kimliği gir → eşleştir.
4. **Gadgetbridge ayarları** (bkz. §2.3, §3.1):
   - Health Connect'i aç, GT 6'yı seç, "Sync after device sync"i aç.
   - Automations → "Auto fetch activity data" ve "Auto export database" açılır (konum: İndirilenler/`Gadgetbridge.db`,
     aralık örn. 1-3 saat). İstenirse "Auto export GPX" de açılır.
   - Telefonda ekran kilidi olmalı.
5. **Bizim uygulama:**
   - Health Connect izinlerini iste (geçmiş için "ReadHealthDataHistory" dahil).
   - "Gadgetbridge klasörünü seç" ile `Gadgetbridge.db`'nin bulunduğu klasörü seç.

**Riskler:**

- **İki uygulama aynı anda kullanılamaz.** Huawei Health açıldığında anahtar değişir, Gadgetbridge
  "Authentication key negotiation failed" verir. Bakımcılar: "You can't use both vendor app and Gadgetbridge at
  the same time" (#6010, #7311).
- **Kurtarma:** Gadgetbridge'de cihazı **SİLMEDEN** "+ ile yeniden ekle". Belge uyarısı: "Deleting the device will
  also delete the associated data!" (#6978, #7127).
- **Huawei Health'e geri dönüş:** Huawei Health'i yeniden kurup saati ona bağlamak. Belge ayrıntı vermiyor; önce
  Gadgetbridge'i tamamen kapatmak gerekiyor (#6010: Gadgetbridge kaldırılınca saat Huawei Health'e kendiliğinden
  bağlandı). KISMEN.
- **HarmonyOS güncellemesi** anahtarı bozabiliyor; çözüm yine "silmeden yeniden ekle" (#6978, GT 7 / HarmonyOS 7).
- GPS ilk kilitlenmesi yaklaşık 10 dk sürebilir (aGPS güncellemesi yok; Huawei konu sayfası "Known issues").

---

## 7. Bilinen sınırlar

**Belgeye göre desteklenmeyenler** (Huawei konu sayfası): "Real time data" (canlı nabız vb. yok),
"Starting a workout from GB", HarmonyOS 5 öncesi TruSleep evreleri. HarmonyOS 6.1+ kadran yükleyemiyor (kadran
araştırmasını ilgilendirir; #7127'de bakımcı: imzasız kurulum yolu 6.1 firmware'den kaldırıldı).

**Gelmeyen ya da şüpheli veriler:**

| Veri | Durum |
|---|---|
| EKG | Ham EKG DB'de (`HUAWEI_ECG_SUMMARY_SAMPLE`, `HUAWEI_ECG_DATA_SAMPLE`); grafik bir sonraki sürümde. Health Connect'te EKG türü yok. Kapsam dışı bırakılmalı. |
| Dinlenme nabzı | HC'ye **gitmiyor**. DB'de `HUAWEI_ACTIVITY_SAMPLE.RESTING_HEART_RATE` var. Bunun yerine `HUAWEI_SLEEP_STATS_SAMPLE.MIN_HEART_RATE` de kullanılabilir (KISMEN). |
| Solunum hızı | HC'ye gitmiyor; DB'de `HUAWEI_SLEEP_STATS_SAMPLE.MIN_/MAX_BREATH_RATE` var. |
| Kilo | Saatten gelmez. Elle girilir ya da tartı uygulamasının HC'ye yazdığı `WeightRecord` okunur. |
| HRV | Kod var, ama GT 5 için "no HRV sync" (#6461, açık) ve Band 10 için "VO2 max and HRV not synced" (#7248, açık) bildirildi. GT 6 için DOĞRULANMADI. |
| Antrenman rotası HC'de | #5722 açık (GT 6). Yedek: GPX otomatik dışa aktarımı. |
| Günlük adım toplamı | **#7311 (açık, 2026-11-12):** GT 6'da 2026.11.x sonrası Gadgetbridge'in gösterdiği günlük adım/mesafe saatteki değerin yaklaşık yarısı. Bakımcı nedenini bulamadı. Bizim toplam da aynı veriden geleceği için **şüpheli**. |
| Uyku (kısmi gece) | Bildirildi, ama aynı kullanıcı aynı anda Huawei Health de kullanıyordu (#7311). Neden belirsiz. |
| SpO2, stres, cilt sıcaklığı | Belge "not supported by all devices" diyor. GT 6 için cihazda DOĞRULANMADI. |

**GT 6 ile ilgili diğer issue'lar:**

- #6267 bildirim yanıtı (açık)
- #7181 yan yükleme uygulaması (açık, kapsam dışı)
- #7347 EKG görünümü çökmesi (kapandı)
- #5784 otomatik kayıt antrenman hatası (kapandı)
- #6356 takvim 7 gün (kapandı)

Liste: Codeberg API `issues?q=GT 6`, 2026-11-28.

---

## Geliştirici için özet

### Kurulacak paketler (Expo SDK 54)

| Paket | Gerekçe |
|---|---|
| `react-native-health-connect@4.1.3` | Health Connect okuma; Expo modülü içinde. `expo-health-connect` **kurulmayacak**. |
| `expo-build-properties@~1.0.10` | `minSdkVersion` 26'ya çıkmalı. |
| `expo-file-system@~19.0.24` | SAF klasör izni + `Gadgetbridge.db` kopyalama (`expo-file-system/legacy`). |
| `expo-sqlite@~16.0.10` | Projede zaten var; kopyalanan DB'yi açmak için. |

Gerekmeyenler: `expo-intent-launcher` (yayın gönderemiyor) ve arka plan görev paketleri (v1'de gerek yok).

### `app.json` parçaları

```json
{
  "expo": {
    "android": {
      "permissions": [
        "android.permission.health.READ_STEPS",
        "android.permission.health.READ_DISTANCE",
        "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
        "android.permission.health.READ_TOTAL_CALORIES_BURNED",
        "android.permission.health.READ_HEART_RATE",
        "android.permission.health.READ_RESTING_HEART_RATE",
        "android.permission.health.READ_HEART_RATE_VARIABILITY",
        "android.permission.health.READ_OXYGEN_SATURATION",
        "android.permission.health.READ_SKIN_TEMPERATURE",
        "android.permission.health.READ_SLEEP",
        "android.permission.health.READ_EXERCISE",
        "android.permission.health.READ_EXERCISE_ROUTES",
        "android.permission.health.READ_VO2_MAX",
        "android.permission.health.READ_WEIGHT",
        "android.permission.health.READ_HEALTH_DATA_HISTORY"
      ]
    },
    "plugins": [
      "react-native-health-connect",
      ["expo-build-properties", { "android": { "minSdkVersion": 26, "compileSdkVersion": 36, "targetSdkVersion": 36 } }]
    ]
  }
}
```

- `READ_EXERCISE_ROUTES` KISMEN (kütüphane belgesi istiyor, `connect-client` sabitlerinde yok).
- `READ_RESTING_HEART_RATE` Gadgetbridge Huawei'den yazmadığı için şimdilik boşa; başka kaynaklar için zararsız.
- Gadgetbridge uygulamasını açmak gerekirse manifest'e
  `<queries><package android:name="nodomain.freeyourgadget.gadgetbridge"/></queries>` eklemek için küçük bir
  config plugin gerekir (`app.json`'da doğrudan alanı yok). v1'de gerek yok.

### Okunacak veriler

`dataOriginFilter: ['nodomain.freeyourgadget.gadgetbridge']` (nightly'de `.nightly` ekli ad).

| Bizim alan | Health Connect (`recordType`, alan) | Yoksa / yedek: `Gadgetbridge.db` tablo.sütun | Durum |
|---|---|---|---|
| Adım (gün) | `aggregateGroupByPeriod('Steps', DAYS)` → `COUNT_TOTAL` | `HUAWEI_ACTIVITY_SAMPLE.STEPS` (`TIMESTAMP` sn, `TIMESTAMP<=OTHER_TIMESTAMP`, `STEPS>0` toplamı) | Gelir (toplamda #7311 şüphesi) |
| Mesafe | `Distance` → `DISTANCE.inMeters` | `HUAWEI_ACTIVITY_SAMPLE.DISTANCE` (m) | Gelir |
| Aktif kalori | `ActiveCaloriesBurned` → `ACTIVE_CALORIES_TOTAL.inKilocalories` | `HUAWEI_ACTIVITY_SAMPLE.CALORIES` (cal; /1000 = kcal, KISMEN) | Gelir |
| Nabız | `readRecords('HeartRate')` → `samples[].beatsPerMinute`; özet `BPM_AVG/MIN/MAX` | `HUAWEI_ACTIVITY_SAMPLE.HEART_RATE & 255` (`-1` hariç) | Gelir |
| Dinlenme nabzı | (Huawei için **yazılmıyor**) | `HUAWEI_ACTIVITY_SAMPLE.RESTING_HEART_RATE & 255` (>0) veya `HUAWEI_SLEEP_STATS_SAMPLE.MIN_HEART_RATE` | Yalnız DB, KISMEN |
| Uyku süresi + evreler | `readRecords('SleepSession')` → `startTime`, `endTime`, `stages[].stage` (4 hafif, 5 derin, 6 REM, 1 uyanık) | `HUAWEI_SLEEP_STATS_SAMPLE` (`TIMESTAMP`..`WAKEUP_TIME`, ms) + `HUAWEI_SLEEP_STAGE_SAMPLE.STAGE` (1 hafif, 2 REM, 3 derin, 4 uyanık, 5 şekerleme) | Gelir |
| Uyku skoru | — | `HUAWEI_SLEEP_STATS_SAMPLE.SLEEP_SCORE` | Yalnız DB |
| SpO2 | `OxygenSaturation` → `percentage` | `HUAWEI_ACTIVITY_SAMPLE.SPO` (`-1` hariç) | Saat ölçüyorsa |
| Stres | **HC'de yok** | `HUAWEI_STRESS_SAMPLE.STRESS` (1-99), `START_TIME`..`TIMESTAMP` (ms), `LEVEL` | Yalnız DB |
| HRV | `HeartRateVariabilityRmssd` → `heartRateVariabilityMillis` | `HUAWEI_HRV_VALUE_SAMPLE.VALUE` (ms), `TIMESTAMP` (ms) | Şüpheli (#6461) |
| Cilt sıcaklığı | `SkinTemperature` → `baseline.inCelsius + deltas[].delta.inCelsius` | `HUAWEI_TEMPERATURE_SAMPLE.TEMPERATURE` (°C), `TEMPERATURE_TYPE=2` | Saat ölçüyorsa |
| Antrenman | `readRecords('ExerciseSession')` → `exerciseType`, `title`, süre; ilgili aralıkta `Distance` / `ActiveCaloriesBurned` / `HeartRate` toplamları | `HUAWEI_WORKOUT_SUMMARY_SAMPLE` (`START_TIMESTAMP`/`END_TIMESTAMP` sn, `CALORIES`, `DISTANCE`, `STEP_COUNT`) | Gelir |
| GPS rotası | `exerciseRoute` (`CONSENT_REQUIRED` ise `requestExerciseRoute(id)`) | GPX otomatik dışa aktarım klasörü (`<ISO tarih>-<tür>.gpx`) | HC'de şüpheli (#5722) |
| VO2max | `Vo2Max` → `vo2MillilitersPerMinuteKilogram` | — | Gelir |
| Kilo | `Weight` (başka uygulama yazarsa) | — (elle giriş) | Saatten gelmez |

Tüm DB sorgularında `DEVICE_ID = (SELECT _id FROM DEVICE WHERE TYPE_NAME = 'HUAWEIWATCHGT6')` ile süzün.
Zaman birimine dikkat: activity/workout tablolarında **saniye**, diğer Huawei tablolarında **ms**.

### Önerilen en basit veri akışı

1. **Gadgetbridge (kullanıcı bir kez ayarlar):** otomatik veri çekme (ekran kilidi açılınca) + Health Connect
   dışa aktarımı ("Sync after device sync") + "Auto export database" (`Gadgetbridge.db`, 1-3 saatte bir).
2. **Bizim uygulama, açılışta / ekrana gelince (ön planda):**
   1. `getSdkStatus()`, ardından `initialize()`. Eksik izin varsa `requestPermission([...read izinleri,
      ReadHealthDataHistory])`.
   2. Son okuma zamanından bugüne kadar Health Connect'ten oku: günlük toplamlar için `aggregateGroupByPeriod`,
      uyku/nabız/antrenman için `readRecords` (`pageToken` ile sayfalanır). Sonuç kendi `expo-sqlite`
      tablomuza yazılır.
   3. Kayıtlı SAF klasöründe `Gadgetbridge.db` değiştiyse (`getInfoAsync` / `modificationTime`): cache'e
      `copyAsync` ile kopyala, `openDatabaseAsync` ile aç. `user_version` ve `PRAGMA table_info` kontrolünden
      sonra **yalnız HC'de olmayanları** oku: stres, uyku skoru, dinlenme nabzı. Kendi tablomuza yaz, kopyayı kapat.
3. Intent/yayın, arka plan görevi ve GPX okuma **v1'de yok**. Gerekirse sonra küçük yerel modülle
   `ACTIVITY_SYNC` + `TRIGGER_DATABASE_EXPORT` eklenir.

### Tuzaklar (kısa)

- Huawei Health ile aynı anda çalışmaz. Gadgetbridge'de cihazı asla silmeyin; sorun olursa "+ ile yeniden ekle".
- Health Connect'te stres türü yok. Huawei'de dinlenme nabzı, solunum hızı ve kilo HC'ye yazılmıyor.
- `READ_STEPS` izni telefonun kendi adım sayımını açar. `dataOriginFilter` verilmezse toplam karışır.
- 30 günden eski veri için `READ_HEALTH_DATA_HISTORY` gerekli. Uygulama yeniden kurulursa süre sıfırlanır.
- HC'de cilt sıcaklığı `baseline + delta` olarak gelir, mutlak değer değildir.
- DB'de `HEART_RATE` işaretli byte: `& 255`. Activity tabloları saniye, time-sample tabloları ms.
  `-1` = ölçülmedi. Activity tablosunda başlangıç/bitiş işaretçisi çiftleri var: yalnız `TIMESTAMP <= OTHER_TIMESTAMP`.
- `Gadgetbridge.db` tek dosyaya yazılıyor (`ACTION_CREATE_DOCUMENT`). Bizim uygulama klasör izniyle bulup
  **kopyasını** açmalı; orijinali açılmamalı.
- `expo-file-system` 19'un yeni `File.copy()` metodu content URI'de güvenilir değil; legacy `copyAsync` kullanın.
- Nightly kullanılırsa paket adı `nodomain.freeyourgadget.gadgetbridge.nightly` olur (`dataOriginFilter` buna göre).
- GT 6'da günlük adım toplamında açık bir hata var (#7311). Ekranda saatle uyuşmazlık görülürse önce buna bakılmalı.
