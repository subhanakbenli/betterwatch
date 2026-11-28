import { StyleSheet, View } from 'react-native';

import { firmwareVerdict, type FirmwareVerdict } from '../../domain/watchFirmware';
import { AppText } from '../components/AppText';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { TextField } from '../components/TextField';
import { FIRMWARE_VERDICT_LABELS } from '../labels';
import { spacing, type Palette } from '../theme';

const VERDICT_COLORS: Record<FirmwareVerdict, keyof Palette> = {
  expected_to_work: 'success',
  blocked: 'danger',
  unknown: 'warning',
};

const VERDICT_NOTES: Record<FirmwareVerdict, string> = {
  expected_to_work: 'Bu sürümde imzasız kadranın yüklendiği bildirilmiş. Saati güncelleme.',
  blocked: 'Bu sürümde imzasız kadran saatte görünmüyor. Bizim tarafta bunu düzeltecek bir yol yok.',
  unknown:
    'Sürüm yazılmadı, tanınmadı (ör. HarmonyOS sürümü) ya da iki eşiğin arasında; kanıt yok. Denersen sonucu aşağıya işaretle.',
};

interface Props {
  firmwareText: string;
  onChangeFirmware: (text: string) => void;
  onSaveFirmware: () => void;
}

/** Ekranın üstünde kalıcı dürüst uyarı (docs/arastirma/kadran.md "Kullanıcıya gösterilecek dürüst uyarılar"). */
export function FirmwareCard({ firmwareText, onChangeFirmware, onSaveFirmware }: Props) {
  const verdict = firmwareVerdict(firmwareText);
  return (
    <Card>
      <AppText variant="title">Önce bunu oku</AppText>
      <AppText>
        Saat yazılımı 6.0.0.328 ya da daha yeniyse (HarmonyOS 6.1 dahil) Huawei, kendi sunucusunda imzalanmamış kadranı
        kabul etmiyor: aktarım %100 görünür ama kadran saatte çıkmaz. Bilinen bir çözümü yok.
      </AppText>
      <AppText>6.0.0.188 ve öncesinde çalıştığı bildirilmiş.</AppText>
      <AppText>
        Eski yazılıma dönmek Huawei tarafından desteklenmiyor ve bilinen güvenli bir yolu yok. Yeni yazılımda kadranın tek
        yolu Huawei Health mağazası (Gadgetbridge ile aynı anda kullanılamaz).
      </AppText>
      <AppText color="warning">Saatin hâlâ 6.0.0.188 ya da daha eskiyse ve kadran yüklemek istiyorsan saati güncelleme.</AppText>
      <AppText variant="small">
        Kadran 466 × 466 (HWHD09) için yapılmış olmalı; başka bir cihazın kadranı saati bozabilir (Gadgetbridge uyarısı).
        Yükleme Gadgetbridge ekranında onaylanır ve izlenir, sonucu bu uygulama göremez. Uygulama kadran indirmez ya da
        dağıtmaz; yalnız senin seçtiğin dosyayı aktarır.
      </AppText>
      <View style={styles.inputRow}>
        <TextField
          label="Saatin yazılım sürümü (saatte: Ayarlar → Hakkında)"
          placeholder="ör. 6.0.0.188"
          value={firmwareText}
          onChangeText={onChangeFirmware}
        />
        <Button title="Kaydet" onPress={onSaveFirmware} />
      </View>
      <AppText variant="small">
        Saatte Ayarlar → Hakkında&apos;daki 6.0.0.xxx biçimli yazılım sürümünü yaz; HarmonyOS sürümünü (ör. 5.1, 6.0) değil.
      </AppText>
      <View style={styles.verdictRow}>
        <Badge label={FIRMWARE_VERDICT_LABELS[verdict]} color={VERDICT_COLORS[verdict]} />
        <AppText variant="small" style={styles.verdictNote}>
          {VERDICT_NOTES[verdict]}
        </AppText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  verdictRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  verdictNote: { flexShrink: 1 },
});
