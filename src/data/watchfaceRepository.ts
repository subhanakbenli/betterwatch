import type { Watchface } from '../domain/watchface';
import { isWatchfaceWarning } from '../domain/watchfaceArchive';
import { getSetting, setSetting } from './settingsRepository';
import type { SqlDatabase } from './sqlDatabase';

const WATCH_FIRMWARE_KEY = 'watchFirmwareVersion';
const WARNING_SEPARATOR = ',';

export type NewWatchface = Pick<Watchface, 'originalName' | 'fileName' | 'sizeBytes' | 'title' | 'screenCode' | 'warnings'>;

interface WatchfaceRow {
  id: number;
  original_name: string;
  file_name: string;
  size_bytes: number;
  title: string | null;
  screen_code: string | null;
  warnings: string;
  added_at: number;
  last_sent_at: number | null;
  appeared: number | null;
  answered_at: number | null;
}

export async function addWatchface(db: SqlDatabase, face: NewWatchface, now: number = Date.now()): Promise<number> {
  const result = await db.run(
    `INSERT INTO watchfaces (original_name, file_name, size_bytes, title, screen_code, warnings, added_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [face.originalName, face.fileName, face.sizeBytes, face.title, face.screenCode, face.warnings.join(WARNING_SEPARATOR), now],
  );
  return result.lastInsertRowId;
}

/** En son eklenen önce. */
export async function listWatchfaces(db: SqlDatabase): Promise<Watchface[]> {
  const rows = await db.getAll<WatchfaceRow>('SELECT * FROM watchfaces ORDER BY added_at DESC, id DESC');
  return rows.map(toWatchface);
}

export async function deleteWatchface(db: SqlDatabase, id: number): Promise<void> {
  await db.run('DELETE FROM watchfaces WHERE id = ?', [id]);
}

export async function markWatchfaceSent(db: SqlDatabase, id: number, now: number = Date.now()): Promise<void> {
  await db.run('UPDATE watchfaces SET last_sent_at = ? WHERE id = ?', [now, id]);
}

/** "Saatte göründü mü?" yanıtı; her yeni yanıt öncekinin yerine geçer. */
export async function recordWatchfaceAppeared(
  db: SqlDatabase,
  id: number,
  appeared: boolean,
  now: number = Date.now(),
): Promise<void> {
  await db.run('UPDATE watchfaces SET appeared = ?, answered_at = ? WHERE id = ?', [appeared ? 1 : 0, now, id]);
}

/** Kullanıcının saatinden okuyup yazdığı yazılım sürümü (serbest metin); yoksa boş metin. */
export async function loadWatchFirmware(db: SqlDatabase): Promise<string> {
  return (await getSetting(db, WATCH_FIRMWARE_KEY)) ?? '';
}

export async function saveWatchFirmware(db: SqlDatabase, version: string): Promise<void> {
  await setSetting(db, WATCH_FIRMWARE_KEY, version.trim());
}

function toWatchface(row: WatchfaceRow): Watchface {
  return {
    id: row.id,
    originalName: row.original_name,
    fileName: row.file_name,
    sizeBytes: row.size_bytes,
    title: row.title,
    screenCode: row.screen_code,
    warnings: row.warnings.split(WARNING_SEPARATOR).filter(isWatchfaceWarning),
    addedAt: row.added_at,
    lastSentAt: row.last_sent_at,
    appeared: row.appeared === null ? null : row.appeared === 1,
    answeredAt: row.answered_at,
  };
}
