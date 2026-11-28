import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { formatClock, formatDayShort, toLocalDay } from '../../domain/dates';
import { GADGETBRIDGE_PACKAGES, GADGETBRIDGE_VARIANTS } from '../../domain/gadgetbridge';
import { openApp } from '../../integrations/gadgetbridge/installedApps';
import { READ_RECORD_TYPES, openHealthConnectSettings } from '../../integrations/healthConnect/healthConnect';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { SegmentedControl, optionsFrom } from '../components/SegmentedControl';
import { GADGETBRIDGE_VARIANT_LABELS } from '../labels';
import { reportError } from '../reportError';
import { spacing } from '../theme';
import type { ExportState, HealthSnapshot } from './loadHealth';
import { SetupGuide } from './SetupGuide';
import type { HealthController } from './useHealth';

const HEALTH_CONNECT_STORE_URL = 'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata';

const AVAILABILITY_TEXT: Record<HealthSnapshot['availability'], string> = {
  available: 'Kurulu',
  update_required: 'Güncelleme gerekli',
  unavailable: 'Bu telefonda yok',
  unknown: 'Durum okunamadı',
};

interface Props {
  /** Hiç okunamadıysa null: durumlar gösterilmez, düğmeler yine çizilir. */
  snapshot: HealthSnapshot | null;
  loadError: string | null;
  controller: HealthController;
}

/** Kaynakların durumu, kurulum düğmeleri ve adım adım rehber. */
export function SetupSection({ snapshot, loadError, controller }: Props) {
  const [guideOpen, setGuideOpen] = useState(false);
  return (
    <Card>
      <AppText variant="title">Kurulum ve durum</AppText>
      {loadError !== null ? <AppText color="danger">{loadError}</AppText> : null}

      {snapshot ? (
        <SourceStatus snapshot={snapshot} controller={controller} />
      ) : (
        <View style={styles.buttons}>
          <Button title="İzin ver" compact onPress={controller.requestPermissions} />
          <Button title="Klasör seç" compact variant="secondary" onPress={controller.pickExportFolder} />
        </View>
      )}

      <Button
        title={guideOpen ? 'Kurulum rehberini gizle' : 'Kurulum rehberini göster'}
        compact
        variant="secondary"
        onPress={() => setGuideOpen(!guideOpen)}
      />
      {guideOpen ? <SetupGuide /> : null}
    </Card>
  );
}

function SourceStatus({ snapshot, controller }: { snapshot: HealthSnapshot; controller: HealthController }) {
  const { settings } = snapshot;
  const packageName = GADGETBRIDGE_PACKAGES[settings.variant];
  return (
    <>
      <StatusRow label="Health Connect" value={AVAILABILITY_TEXT[snapshot.availability]} />
      {snapshot.healthConnectError !== null ? (
        <>
          <AppText variant="small" color="danger">{snapshot.healthConnectError.message}</AppText>
          <AppText variant="small">Ayrıntı: {snapshot.healthConnectError.detail}</AppText>
        </>
      ) : null}
      <HealthConnectActions snapshot={snapshot} controller={controller} />

      <AppText variant="small">Gadgetbridge sürümü</AppText>
      <SegmentedControl
        options={optionsFrom(GADGETBRIDGE_VARIANTS, GADGETBRIDGE_VARIANT_LABELS)}
        value={settings.variant}
        onChange={controller.setVariant}
      />
      <StatusRow label="Gadgetbridge" value={snapshot.gadgetbridgeInstalled ? 'Kurulu' : 'Bulunamadı'} />
      {snapshot.gadgetbridgeInstalled ? (
        <Button title="Gadgetbridge'i aç" compact variant="secondary" onPress={() => openGadgetbridge(packageName)} />
      ) : null}

      <StatusRow label="Veri tabanı dosyası" value={exportStateText(snapshot.exportState)} />
      <ExportDetails state={snapshot.exportState} />
      <Button
        title={settings.exportDirUri === null ? 'Klasör seç' : 'Klasörü değiştir'}
        compact
        variant="secondary"
        onPress={controller.pickExportFolder}
      />

      <StatusRow label="Son okuma" value={settings.lastReadAtMs === null ? 'henüz yok' : formatMoment(settings.lastReadAtMs)} />
    </>
  );
}

function HealthConnectActions({ snapshot, controller }: { snapshot: HealthSnapshot; controller: HealthController }) {
  const settingsButton = <Button title="Health Connect ayarları" compact variant="secondary" onPress={openSettings} />;
  if (snapshot.availability === 'available') {
    return (
      <>
        <StatusRow label="İzinler" value={`${snapshot.grantedTypes.size} / ${READ_RECORD_TYPES.length} veri türü`} />
        <View style={styles.buttons}>
          <Button title="İzin ver" compact onPress={controller.requestPermissions} />
          {settingsButton}
        </View>
      </>
    );
  }
  // Durum bilinmiyorsa Health Connect kurulu olabilir; "kur" önerilmez.
  if (snapshot.availability === 'unknown') return settingsButton;
  return <Button title="Health Connect'i kur" compact variant="secondary" onPress={() => openUrl(HEALTH_CONNECT_STORE_URL)} />;
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText variant="muted">{label}</AppText>
      <AppText style={styles.rowValue}>{value}</AppText>
    </View>
  );
}

function ExportDetails({ state }: { state: ExportState }) {
  if (state.kind === 'file_not_found') {
    return (
      <AppText variant="small" color="warning">
        Seçili klasörde Gadgetbridge.db yok. Gadgetbridge&apos;de &quot;Auto export database&quot; konumunu ve dosya adını kontrol et.
      </AppText>
    );
  }
  if (state.kind === 'error') {
    return (
      <>
        <AppText variant="small" color="danger">{state.message}</AppText>
        {state.detail !== null ? <AppText variant="small">Ayrıntı: {state.detail}</AppText> : null}
      </>
    );
  }
  if (state.kind !== 'ready') return null;
  return (
    <>
      <AppText variant="small">
        Kopya: {formatMoment(state.copiedAtMs)} · şema sürümü {state.read.schemaVersion}
      </AppText>
      {!state.read.watchFound ? (
        <AppText variant="small" color="warning">Veri tabanında Huawei Watch GT 6 kaydı bulunamadı.</AppText>
      ) : null}
    </>
  );
}

function exportStateText(state: ExportState): string {
  if (state.kind === 'not_selected') return 'Klasör seçilmedi';
  if (state.kind === 'file_not_found') return 'Bulunamadı';
  if (state.kind === 'error') return 'Okunamadı';
  return 'Okundu';
}

function formatMoment(ms: number): string {
  return `${formatDayShort(toLocalDay(new Date(ms)))} ${formatClock(ms)}`;
}

function openUrl(url: string): void {
  Linking.openURL(url).catch(reportError);
}

function openSettings(): void {
  try {
    openHealthConnectSettings();
  } catch (error) {
    reportError(error);
  }
}

function openGadgetbridge(packageName: string): void {
  try {
    openApp(packageName);
  } catch (error) {
    reportError(error);
  }
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  rowValue: { flexShrink: 1, textAlign: 'right' },
  buttons: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
