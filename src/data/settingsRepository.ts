import {
  DEFAULT_TARGET_SETTING,
  isBodyProfile,
  isTargetSetting,
  type BodyProfile,
  type TargetSetting,
} from '../domain/goals';
import type { SqlDatabase } from './sqlDatabase';

const PROFILE_KEY = 'profile';
const TARGET_KEY = 'target';

export async function getSetting(db: SqlDatabase, key: string): Promise<string | null> {
  const row = await db.getFirst<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setSetting(db: SqlDatabase, key: string, value: string): Promise<void> {
  await db.run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

export async function deleteSetting(db: SqlDatabase, key: string): Promise<void> {
  await db.run('DELETE FROM settings WHERE key = ?', [key]);
}

export async function loadProfile(db: SqlDatabase): Promise<BodyProfile | null> {
  const value = parseJson(await getSetting(db, PROFILE_KEY));
  return isBodyProfile(value) ? value : null;
}

export async function saveProfile(db: SqlDatabase, profile: BodyProfile): Promise<void> {
  await setSetting(db, PROFILE_KEY, JSON.stringify(profile));
}

/** Kayıt yoksa ya da bozuksa varsayılan (hesaplanan, kiloyu koru). */
export async function loadTargetSetting(db: SqlDatabase): Promise<TargetSetting> {
  const value = parseJson(await getSetting(db, TARGET_KEY));
  return isTargetSetting(value) ? value : DEFAULT_TARGET_SETTING;
}

export async function saveTargetSetting(db: SqlDatabase, setting: TargetSetting): Promise<void> {
  await setSetting(db, TARGET_KEY, JSON.stringify(setting));
}

function parseJson(text: string | null): unknown {
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
