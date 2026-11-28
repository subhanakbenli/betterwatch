// Saklama kuralı (saf): hangi yedeklerin silineceğini seçer.
import { compareNewestFirst } from './backupFormat.mjs';

export const KEEP_LATEST_COUNT = 3;
export const DAILY_WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * En yeni KEEP_LATEST_COUNT yedek her zaman kalır; son DAILY_WINDOW_DAYS günde her UTC gününün,
 * daha eskilerde her UTC takvim ayının en son yedeği kalır. Silinecek kimlikleri döner.
 */
export function selectBackupsToDelete(backups, nowMs) {
  const newestFirst = [...backups].sort(compareNewestFirst);
  const kept = new Set(newestFirst.slice(0, KEEP_LATEST_COUNT).map((backup) => backup.id));
  const coveredPeriods = new Set();
  for (const backup of newestFirst) {
    const period = periodKey(Date.parse(backup.createdAt), nowMs);
    if (coveredPeriods.has(period)) continue;
    coveredPeriods.add(period);
    kept.add(backup.id);
  }
  return newestFirst.filter((backup) => !kept.has(backup.id)).map((backup) => backup.id);
}

function periodKey(createdAtMs, nowMs) {
  const isoDate = new Date(createdAtMs).toISOString();
  const isRecent = nowMs - createdAtMs <= DAILY_WINDOW_DAYS * DAY_MS;
  return isRecent ? `day:${isoDate.slice(0, 10)}` : `month:${isoDate.slice(0, 7)}`;
}
