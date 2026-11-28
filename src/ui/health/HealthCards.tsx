import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatClock, formatDayShort, toLocalDay } from '../../domain/dates';
import {
  SLEEP_STAGES,
  durationMinutes,
  type GadgetbridgeDay,
  type HealthConnectDay,
  type HealthConnectMetric,
  type NumberStats,
  type SleepSummary,
  type StressSummary,
  type Workout,
} from '../../domain/health';
import { formatCount, formatDistance, formatDuration, formatKcal, formatOneDecimal } from '../../domain/numberFormat';
import { WORKOUT_LOOKBACK_DAYS } from '../../integrations/healthConnect/healthConnect';
import { AppText } from '../components/AppText';
import { Card } from '../components/Card';
import { SLEEP_STAGE_LABELS, STRESS_LEVEL_LABELS } from '../labels';
import { radius, spacing, useTheme } from '../theme';
import { exerciseLabel } from './exerciseLabels';

interface Props {
  /** null: Health Connect okunmadı (yok / izin yok / okunamadı). */
  healthConnect: HealthConnectDay | null;
  /** Health Connect'e hiç erişilemedi: kartları "okunamadı" der. */
  healthConnectFailed: boolean;
  /** null: Gadgetbridge DB okunmadı (klasör seçilmedi / dosya yok / okunamadı). */
  gadgetbridge: GadgetbridgeDay | null;
  /** DB dosyası okunamadı: kartları "okunamadı" der. */
  gadgetbridgeFailed: boolean;
}

/**
 * Seçili günün kartları. Verisi olmayan kart "veri yok", okunurken hata veren kart "okunamadı" der;
 * tahmini ya da örnek değer gösterilmez.
 */
export function HealthCards({ healthConnect: hc, healthConnectFailed, gadgetbridge: gb, gadgetbridgeFailed }: Props) {
  const hcFailed = (metric: HealthConnectMetric) => healthConnectFailed || (hc?.unreadable?.includes(metric) ?? false);
  return (
    <>
      <MetricCard title="Adım" value={hc?.steps == null ? null : formatCount(hc.steps)} unreadable={hcFailed('steps')}>
        {hc?.distanceMeters != null ? <AppText variant="small">Mesafe {formatDistance(hc.distanceMeters)}</AppText> : null}
        {hc?.unreadable?.includes('distanceMeters') ? <AppText variant="small" color="warning">Mesafe okunamadı.</AppText> : null}
      </MetricCard>
      <MetricCard
        title="Aktif kalori"
        value={hc?.activeKcal == null ? null : `${formatKcal(hc.activeKcal)} kcal`}
        unreadable={hcFailed('activeKcal')}
      />
      <StatsCard title="Nabız" stats={hc?.heartRate ?? null} unit="bpm" unreadable={hcFailed('heartRate')} />
      <MetricCard
        title="Dinlenme nabzı"
        value={gb?.restingHeartRate == null ? null : `${gb.restingHeartRate} bpm`}
        unreadable={gadgetbridgeFailed}
      />
      <SleepCard
        sleep={hc?.sleep ?? null}
        sleepUnreadable={hcFailed('sleep')}
        score={gb?.sleepScore ?? null}
        scoreUnreadable={gadgetbridgeFailed}
      />
      <StatsCard title="SpO2" stats={hc?.spo2 ?? null} unit="%" unreadable={hcFailed('spo2')} />
      <StressCard stress={gb?.stress ?? null} unreadable={gadgetbridgeFailed} />
      <StatsCard title="HRV (RMSSD)" stats={hc?.hrvMs ?? null} unit="ms" unreadable={hcFailed('hrvMs')} />
      <StatsCard
        title="Cilt sıcaklığı"
        stats={hc?.skinTemperatureC ?? null}
        unit="°C"
        decimals
        unreadable={hcFailed('skinTemperatureC')}
      />
      <MetricCard
        title="VO2 max"
        value={hc?.vo2Max == null ? null : `${formatOneDecimal(hc.vo2Max.value)} ml/kg/dk`}
        unreadable={hcFailed('vo2Max')}
      >
        {hc?.vo2Max ? <AppText variant="small">Ölçüm: {formatDayShort(toLocalDay(new Date(hc.vo2Max.timeMs)))}</AppText> : null}
      </MetricCard>
      <WorkoutsCard workouts={hc?.workouts ?? []} unreadable={hcFailed('workouts')} />
    </>
  );
}

interface MetricCardProps {
  title: string;
  value: string | null;
  /** Okuma hatası: "veri yok" yerine "okunamadı" yazılır. */
  unreadable?: boolean;
  children?: ReactNode;
}

function MetricCard({ title, value, unreadable = false, children }: MetricCardProps) {
  return (
    <Card>
      <View style={styles.header}>
        <AppText variant="title">{title}</AppText>
        <CardValue value={value} unreadable={unreadable} />
      </View>
      {children}
    </Card>
  );
}

function CardValue({ value, unreadable }: { value: string | null; unreadable: boolean }) {
  if (value !== null) return <AppText variant="title">{value}</AppText>;
  if (unreadable) return <AppText color="warning">okunamadı</AppText>;
  return <AppText variant="muted">veri yok</AppText>;
}

interface StatsCardProps {
  title: string;
  stats: NumberStats | null;
  unit: string;
  decimals?: boolean;
  unreadable: boolean;
}

function StatsCard({ title, stats, unit, decimals = false, unreadable }: StatsCardProps) {
  const format = (value: number) => (decimals ? formatOneDecimal(value) : String(Math.round(value)));
  return (
    <MetricCard title={title} value={stats === null ? null : `ort. ${format(stats.avg)} ${unit}`} unreadable={unreadable}>
      {stats !== null ? (
        <AppText variant="small">
          En düşük {format(stats.min)} · en yüksek {format(stats.max)} · {stats.count} ölçüm
        </AppText>
      ) : null}
    </MetricCard>
  );
}

interface SleepCardProps {
  sleep: SleepSummary | null;
  sleepUnreadable: boolean;
  score: number | null;
  scoreUnreadable: boolean;
}

function SleepCard({ sleep, sleepUnreadable, score, scoreUnreadable }: SleepCardProps) {
  return (
    <MetricCard title="Uyku" value={sleep === null ? null : formatDuration(sleep.asleepMinutes)} unreadable={sleepUnreadable}>
      {sleep !== null ? (
        <>
          <AppText variant="small">
            {formatClock(sleep.startMs)} – {formatClock(sleep.endMs)} · yatakta {formatDuration(sleep.inBedMinutes)}
            {sleep.sessionCount > 1 ? ` · ${sleep.sessionCount} oturum` : ''}
          </AppText>
          {sleep.hasStages ? <SleepStages sleep={sleep} /> : <AppText variant="small">Evre bilgisi yok.</AppText>}
        </>
      ) : null}
      {score !== null ? <AppText variant="small">Uyku skoru (Gadgetbridge): {score}</AppText> : null}
      {scoreUnreadable ? <AppText variant="small" color="warning">Uyku skoru (Gadgetbridge) okunamadı.</AppText> : null}
    </MetricCard>
  );
}

function SleepStages({ sleep }: { sleep: SleepSummary }) {
  const stages = SLEEP_STAGES.filter((stage) => sleep.stageMinutes[stage] > 0);
  return (
    <View style={styles.stages}>
      {stages.map((stage) => (
        <Bar
          key={stage}
          label={SLEEP_STAGE_LABELS[stage]}
          value={formatDuration(sleep.stageMinutes[stage])}
          fraction={sleep.inBedMinutes > 0 ? sleep.stageMinutes[stage] / sleep.inBedMinutes : 0}
        />
      ))}
    </View>
  );
}

/** Grafik kütüphanesi yerine düz View: etiket, oranlı çubuk, değer. */
function Bar({ label, value, fraction }: { label: string; value: string; fraction: number }) {
  const theme = useTheme();
  const percent = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%` as const;
  return (
    <View style={styles.barRow}>
      <AppText variant="small" style={styles.barLabel}>{label}</AppText>
      <View style={[styles.barTrack, { backgroundColor: theme.border }]}>
        <View style={[styles.barFill, { width: percent, backgroundColor: theme.primary }]} />
      </View>
      <AppText variant="small" style={styles.barValue}>{value}</AppText>
    </View>
  );
}

function StressCard({ stress, unreadable }: { stress: StressSummary | null; unreadable: boolean }) {
  return (
    <MetricCard
      title="Stres"
      value={stress === null ? null : `ort. ${Math.round(stress.stats.avg)} · ${STRESS_LEVEL_LABELS[stress.level]}`}
      unreadable={unreadable}
    >
      {stress !== null ? (
        <AppText variant="small">
          Skor 1-99 · en düşük {stress.stats.min} · en yüksek {stress.stats.max} · son ölçüm{' '}
          {formatClock(stress.latest.endMs)}: {stress.latest.score}
        </AppText>
      ) : null}
    </MetricCard>
  );
}

function WorkoutsCard({ workouts, unreadable }: { workouts: readonly Workout[]; unreadable: boolean }) {
  return (
    <MetricCard
      title={`Son antrenmanlar (${WORKOUT_LOOKBACK_DAYS} gün)`}
      value={workouts.length === 0 ? null : `${workouts.length}`}
      unreadable={unreadable}
    >
      {workouts.map((workout) => (
        <View key={`${workout.startMs}-${workout.exerciseType}`} style={styles.workoutRow}>
          <AppText>{workout.title ?? exerciseLabel(workout.exerciseType)}</AppText>
          <AppText variant="small">
            {formatDayShort(toLocalDay(new Date(workout.startMs)))} {formatClock(workout.startMs)} ·{' '}
            {formatDuration(durationMinutes(workout))}
          </AppText>
        </View>
      ))}
    </MetricCard>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  stages: { gap: spacing.xs },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  barLabel: { width: 96 },
  barTrack: { flex: 1, height: 8, borderRadius: radius, overflow: 'hidden' },
  barFill: { height: '100%' },
  barValue: { width: 72, textAlign: 'right' },
  workoutRow: { gap: 2 },
});
