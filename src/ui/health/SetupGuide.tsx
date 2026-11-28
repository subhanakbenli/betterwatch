import { StyleSheet, View } from 'react-native';

import { AppText } from '../components/AppText';
import { spacing } from '../theme';

interface GuideSection {
  title: string;
  steps: readonly string[];
}

/**
 * Kullanıcının saati Huawei Health'ten Gadgetbridge'e geçirip veriyi bu uygulamaya akıtması için adımlar.
 * Kaynak: docs/arastirma/saat-verisi.md §2.3, §3.1, §6, §7. Ayar adları Gadgetbridge'in İngilizce
 * arayüzünden; Türkçe arayüzde çevrilmiş olabilir.
 */
const GUIDE: readonly GuideSection[] = [
  {
    title: 'Başlamadan önce',
    steps: [
      "Huawei Health'teki geçmiş Gadgetbridge'e taşınmaz. Gadgetbridge yalnız saatten çektiği veriyi görür; eski kayıtlar Huawei Health'te kalır.",
      "Huawei Health ile Gadgetbridge aynı anda kullanılamaz. Huawei Health açılırsa saatin anahtarı değişir ve Gadgetbridge \"Authentication key negotiation failed\" hatası verir.",
    ],
  },
  {
    title: "Gadgetbridge'i kur ve saati eşleştir",
    steps: [
      "F-Droid'den Gadgetbridge'i kur (2026.11.1 ya da daha yeni). Nightly sürüm kullanıyorsan yukarıdan \"Nightly\"yi seç.",
      "Yol A (en basit): saati fabrika ayarlarına döndür, Gadgetbridge'de \"+\" (Connect new device) ile eşleştir. Saatte henüz aktarılmamış veri silinir.",
      'Yol B (sıfırlamadan): bilgisayarda cloud.huawei.com\'a giriş yap, F12 ile geliştirici araçlarını aç; Chrome\'da Application, Firefox\'ta Storage → Cookies → https://cloud.huawei.com/ altındaki "userId" değerini kopyala. Belgede 17 hane yazıyor, GT 6 kullanıcıları 18 hane bildirdi: gördüğün değeri olduğu gibi kullan.',
      "Yol B devamı: Huawei Health'in tüm izinlerini kaldır ya da uygulamayı kaldır. Saatin Huawei Health'teki eşleşmesini KALDIRMA (kimlik anahtarı geçersiz olur). Gadgetbridge'de \"Device discovery\" ekranında saate uzun bas → Auth key → kimliği gir → eşleştir.",
    ],
  },
  {
    title: 'Gadgetbridge ayarları',
    steps: [
      'Ayarlar → External Integrations → Health Connect: "Enable Health Connect Export"u aç ve istenen izinleri ver; "Select devices"ta saati seç; "Sync after device sync"i aç; "Detailed workout sync" açık kalsın.',
      'Ayarlar → Automations → "Auto fetch activity data"yı aç. Bunun çalışması için telefonda ekran kilidi olmalı.',
      "Telefonda veri tabanı dosyası için bir klasör aç, örneğin Dahili depolama → Documents → Gadgetbridge. Android 11 ve sonrası İndirilenler klasörünün kendisine klasör izni vermiyor; bir alt klasör gerekir.",
      'Ayarlar → Automations → "Auto export database": "Auto export enabled"ı aç; "Export location" ile bu klasörde Gadgetbridge.db adıyla dosya oluştur; "Export interval"ı 1-3 saat yap; ilk dosya için "run now"a bas.',
    ],
  },
  {
    title: 'Bu uygulamada',
    steps: [
      '"İzin ver" ile Health Connect okuma izinlerini ver. 30 günden eski veriyi okuyabilmek için geçmiş verisi izni de istenir.',
      '"Klasör seç" ile Gadgetbridge.db\'nin bulunduğu klasörü seç. Seçerken yan menüden telefonun kendi depolamasını aç; "İndirilenler" kısayolundan seçilen klasör okunamayabilir.',
      'Veri ekranı açınca, uygulama öne gelince ve aşağı çekince okunur. Stres, dinlenme nabzı ve uyku skoru veri tabanı dosyasından gelir; dosya ancak Gadgetbridge onu dışa aktardıkça (1-3 saatte bir) güncellenir.',
    ],
  },
  {
    title: 'Sorun olursa',
    steps: [
      "Bağlantı koparsa Gadgetbridge'de cihazı SİLME: silmek o cihazın tüm verisini de siler. \"+\" ile silmeden yeniden ekle. HarmonyOS güncellemesinden sonra anahtar bozulursa çözüm de bu.",
      "Huawei Health'e dönmek için önce Gadgetbridge'i tamamen kapat ya da kaldır, sonra saati Huawei Health'e bağla.",
      "Bilinen sorun: GT 6'da Gadgetbridge'in günlük adım ve mesafe toplamı saatin gösterdiğinin yaklaşık yarısı çıkabiliyor (açık hata #7311). Buradaki adım da aynı veriden gelir, düzeltilmez.",
      'HRV ve antrenman GPS rotası Health Connect\'e gelmeyebilir. SpO2, stres ve cilt sıcaklığı saatin desteğine bağlı. Huawei için dinlenme nabzı ve stres Health Connect\'e yazılmıyor; yalnız veri tabanı dosyasından okunur.',
    ],
  },
];

export function SetupGuide() {
  return (
    <View style={styles.guide}>
      {GUIDE.map((section) => (
        <View key={section.title} style={styles.section}>
          <AppText variant="body" style={styles.sectionTitle}>{section.title}</AppText>
          {section.steps.map((step, index) => (
            <AppText key={step} variant="small">
              {index + 1}. {step}
            </AppText>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  guide: { gap: spacing.md },
  section: { gap: spacing.xs },
  sectionTitle: { fontWeight: '600' },
});
