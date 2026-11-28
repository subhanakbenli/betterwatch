import { StyleSheet, View } from 'react-native';

import { formatDayShort, toLocalDay } from '../../domain/dates';
import { formatFileSize, isAwaitingAnswer, type Watchface } from '../../domain/watchface';
import { payloadEntryForScreenCode } from '../../domain/watchfaceArchive';
import { AppText } from '../components/AppText';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { WATCHFACE_WARNING_LABELS } from '../labels';
import { spacing } from '../theme';

interface Props {
  face: Watchface;
  /** Kayıt var, dosya bu telefonda yok (ör. yedekten geri yüklendi): yalnız silinebilir. */
  fileMissing: boolean;
  onSend: () => void;
  onDelete: () => void;
  onAnswer: (appeared: boolean) => void;
}

export function WatchfaceCard({ face, fileMissing, onSend, onDelete, onAnswer }: Props) {
  return (
    <Card>
      <View style={styles.titleLine}>
        <AppText variant="title">{face.title ?? face.originalName}</AppText>
        {face.appeared === true ? <Badge label="saatte çalıştı" color="success" /> : null}
        {face.appeared === false ? <Badge label="saatte görünmedi" color="danger" /> : null}
        {fileMissing ? <Badge label="dosya yok" color="warning" /> : null}
      </View>
      <AppText variant="small">
        {face.title ? `${face.originalName} · ` : ''}
        {formatFileSize(face.sizeBytes)} · eklendi {formatTimestamp(face.addedAt)}
      </AppText>
      {fileMissing ? (
        <AppText variant="small" color="warning">
          Kadran dosyası bu telefonda yok (kayıt yedekten gelmiş olabilir). Kaydı sil, dosyayı yeniden ekle.
        </AppText>
      ) : (
        <>
          <Checks face={face} />
          <LastAttempt face={face} onAnswer={onAnswer} />
        </>
      )}
      <View style={styles.actions}>
        {fileMissing ? null : <Button title="Saate yükle" compact onPress={onSend} />}
        <Button title="Sil" compact variant="danger" onPress={onDelete} />
      </View>
    </Card>
  );
}

function Checks({ face }: { face: Watchface }) {
  if (face.warnings.length === 0) {
    return (
      <AppText variant="small">
        Denetimden geçti: description.xml, {payloadEntryForScreenCode(face.screenCode)}, 466 × 466 ({face.screenCode}).
      </AppText>
    );
  }
  return (
    <View style={styles.warnings}>
      {face.warnings.map((warning) => (
        <AppText key={warning} variant="small" color="warning">
          {WATCHFACE_WARNING_LABELS[warning]}
        </AppText>
      ))}
    </View>
  );
}

function LastAttempt({ face, onAnswer }: { face: Watchface; onAnswer: (appeared: boolean) => void }) {
  if (isAwaitingAnswer(face)) {
    return (
      <View style={styles.question}>
        <AppText>Gadgetbridge&apos;e gönderildi. Kadran saatte göründü mü?</AppText>
        <View style={styles.actions}>
          <Button title="Evet" compact onPress={() => onAnswer(true)} />
          <Button title="Hayır" compact variant="secondary" onPress={() => onAnswer(false)} />
        </View>
      </View>
    );
  }
  if (face.lastSentAt === null) return null;
  return <AppText variant="small">Son gönderim {formatTimestamp(face.lastSentAt)}.</AppText>;
}

function formatTimestamp(timestamp: number): string {
  return formatDayShort(toLocalDay(new Date(timestamp)));
}

const styles = StyleSheet.create({
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  warnings: { gap: spacing.xs },
  question: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
