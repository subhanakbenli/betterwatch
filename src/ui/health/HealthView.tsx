import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { todayLocalDay, type LocalDay } from '../../domain/dates';
import { AppText } from '../components/AppText';
import { Screen } from '../components/Screen';
import { DayNavigator } from '../DayView';
import { HealthCards } from './HealthCards';
import type { HealthSnapshot } from './loadHealth';
import { SetupSection } from './SetupSection';
import { useHealth } from './useHealth';

export function HealthView() {
  const [today, setToday] = useState(todayLocalDay);
  const [pickedDay, setPickedDay] = useState<LocalDay | null>(null);
  const day = pickedDay ?? today;
  const health = useHealth(day);
  const { snapshot, lastSnapshot, loadError } = health;

  useFocusEffect(useCallback(() => setToday(todayLocalDay()), []));

  // Kurulum bölümü her durumda çizilir (okuma hatasında da): yanlış klasörü değiştirmenin tek yolu orası.
  const setup = <SetupSection snapshot={lastSnapshot} loadError={loadError} controller={health} />;
  // Hiçbir kaynak bağlı değilse kurulum üstte, bağlıysa kartların altında.
  const configured = lastSnapshot !== null && isConfigured(lastSnapshot);
  return (
    <Screen onRefresh={health.refresh} refreshing={health.refreshing}>
      <DayNavigator day={day} today={today} onChange={setPickedDay} />
      {configured ? null : setup}
      {snapshot ? (
        <HealthCards
          healthConnect={snapshot.healthConnect}
          healthConnectFailed={snapshot.healthConnectError !== null}
          gadgetbridge={snapshot.exportState.kind === 'ready' ? snapshot.exportState.read.day : null}
          gadgetbridgeFailed={snapshot.exportState.kind === 'error'}
        />
      ) : loadError === null ? (
        <AppText variant="muted">Okunuyor…</AppText>
      ) : null}
      {configured ? setup : null}
    </Screen>
  );
}

function isConfigured(snapshot: HealthSnapshot): boolean {
  return snapshot.grantedTypes.size > 0 || snapshot.settings.exportDirUri !== null;
}
