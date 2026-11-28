import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../../src/data/migrations';

/**
 * Yedek testleri için gerçekçi veri tabanı dosyaları ve tablo karşılaştırması. Veri SQL ile doğrudan yazılır
 * (repository'lerden bağımsız): Türkçe karakterli metinler, ondalıklı değerler, NULL sütunlar.
 */

export function tempDir(prefix = 'bw-yedek-veri-'): { dir: string; remove(): void } {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

/** Uygulamanın migration'larının ilk `count` tanesini uygular (migrate() ile aynı: her biri + user_version). */
export function applyMigrations(raw: DatabaseSync, count: number = MIGRATIONS.length): void {
  for (let i = 0; i < count; i++) {
    raw.exec('BEGIN');
    raw.exec(MIGRATIONS[i]!);
    raw.exec(`PRAGMA user_version = ${i + 1}`);
    raw.exec('COMMIT');
  }
}

export interface RealisticDbOptions {
  /** Uygulanacak migration sayısı (varsayılan hepsi). */
  migrations?: number;
  /** Varsayılan true: uygulamadaki gibi `PRAGMA journal_mode = WAL`. */
  wal?: boolean;
  /** Farklı içerik üretmek için (sunucu aynı içeriği "unchanged" sayar). */
  seed?: number;
}

/** Dosyada veri tabanı üretir, doldurur ve kapatır (kapanışta WAL aktarılır). */
export function createRealisticDbFile(path: string, options: RealisticDbOptions = {}): void {
  const raw = new DatabaseSync(path);
  // Yalnız test hızı için (fsync yok); dosya içeriğini etkilemez.
  raw.exec('PRAGMA synchronous = OFF');
  if (options.wal ?? true) raw.exec('PRAGMA journal_mode = WAL');
  const migrations = options.migrations ?? MIGRATIONS.length;
  applyMigrations(raw, migrations);
  raw.exec('BEGIN');
  fillRealisticData(raw, migrations, options.seed ?? 0);
  raw.exec('COMMIT');
  raw.close();
}

export function fillRealisticData(raw: DatabaseSync, migrations: number, seed = 0): void {
  const log = raw.prepare(
    `INSERT INTO log_entries (day, meal, food_id, food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g,
       fiber_100g, food_estimated, grams_estimated, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );
  const meals = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
  const names = ['Menemen (şeker yok)', 'Çılbır', 'İçli köfte', 'Ayran — ½ bardak', 'Güllaç 🍮', 'Öğle: ışkın salatası'];
  for (let i = 0; i < 40; i++) {
    log.run(
      `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`,
      meals[i % 4]!,
      i % 5 === 0 ? `custom:${1 + (i % 3)}` : `tr-${1000 + i}`,
      `${names[i % names.length]} #${i + seed}`,
      12.345 + i * 7.5,
      97.123456789 + i,
      3.3333333333333335,
      0.1 + 0.2,
      i % 3 === 0 ? 0 : 1e-7 * i,
      i % 4 === 0 ? null : 2.75,
      i % 2,
      (i + 1) % 2,
      1_764_300_000_000 + i * 3_600_000 + seed,
    );
  }
  const weight = raw.prepare('INSERT INTO weight_entries (day, kg, created_at) VALUES (?, ?, ?)');
  for (let i = 0; i < 12; i++) weight.run(`2026-10-${String(10 + i).padStart(2, '0')}`, 82.4 - i * 0.15, 1_760_000_000_000 + i + seed);

  const setting = raw.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
  setting.run('profile', JSON.stringify({ sex: 'male', birthYear: 1990, heightCm: 178.5, activity: 'moderate' }));
  setting.run('target', JSON.stringify({ kind: 'lose', kgPerWeek: 0.25 }));
  setting.run('gadgetbridge_variant', 'nightly');
  setting.run('watchFirmwareVersion', '6.0.0.123(C00E1R1P2)');
  // Telefona özgü anahtarlar (geri yüklemede yedekteki değer atılır) ve eski sürümün durum satırları.
  setting.run('backup_server_url', 'https://eski-telefon.example/betterwatch-api');
  setting.run('backup_last_success_at', '1700000000000');
  setting.run('backup_last_id', '20231114T221320Z-deadbeef');
  setting.run('backup_last_bytes', '12345');
  setting.run('backup_last_attempt_at', '1700000000000');
  setting.run('backup_last_error', 'eski telefondaki hata');
  setting.run('gadgetbridge_export_dir_uri', 'content://eski-telefon/tree/primary%3AGadgetbridge');
  setting.run('health_last_read_at', '1700000000000');

  const food =
    migrations >= 2
      ? raw.prepare(
          `INSERT INTO custom_foods (name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, portion_name,
             portion_grams, created_at, kind, estimated, cooked_grams, servings, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        )
      : raw.prepare(
          `INSERT INTO custom_foods (name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, portion_name,
             portion_grams, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
        );
  const foodRows: [string, number, number, number, number, number | null, string | null, number | null][] = [
    ['Annemin mercimek çorbası', 56.25, 3.4, 8.125, 1.3, 2.2, 'kâse', 250.5],
    ['Şekersiz granola', 412, 11.2, 58.6, 14.9, null, null, null],
    ['Ev yapımı yoğurt %3,5', 61.7, 3.9, 4.6, 3.5, 0, 'kaşık', 15],
  ];
  foodRows.forEach((row, i) => {
    const base = [...row, 1_764_000_000_000 + i + seed];
    if (migrations >= 2) food.run(...base, 'manual', i % 2, null, null, i === 0 ? 1_764_100_000_000 : null);
    else food.run(...base);
  });

  if (migrations >= 2) {
    const recipe = food.run(
      'Fırında sebzeli tavuk (4 kişilik)', 131.0526315789, 14.2, 6.8, 5.1, 1.9, 'porsiyon', 475, 1_764_200_000_000 + seed,
      'recipe', 1, 1900, 4, 1_764_250_000_000,
    );
    const ingredient = raw.prepare(
      `INSERT INTO recipe_ingredients (custom_food_id, position, food_id, food_name, grams, kcal_100g, protein_100g,
         carbs_100g, fat_100g, fiber_100g, food_estimated) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    );
    const ingredients: [string, string, number, number, number, number, number, number | null, number][] = [
      ['tr-1', 'Tavuk göğsü, çiğ', 1000, 120, 22.5, 0, 2.6, null, 0],
      ['tr-2', 'Patlıcan', 400, 25, 1, 5.9, 0.2, 3, 0],
      ['tr-3', 'Zeytinyağı', 40, 884, 0, 0, 100, 0, 0],
      ['custom:2', 'Şekersiz granola', 60.5, 412, 11.2, 58.6, 14.9, null, 1],
    ];
    ingredients.forEach((row, position) => ingredient.run(recipe.lastInsertRowid, position, ...row));
  }

  if (migrations >= 3) {
    const face = raw.prepare(
      `INSERT INTO watchfaces (original_name, file_name, size_bytes, title, screen_code, warnings, added_at, last_sent_at,
         appeared, answered_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    );
    face.run('Gökyüzü_Kadranı.hwt', '1764300000000.hwt', 1_234_567, 'Gökyüzü', '466*466', 'uyarı 1\u001fuyarı 2', 1_764_300_000_000, 1_764_300_100_000, 1, 1_764_300_200_000);
    face.run('düz.hwt', '1764300000001.hwt', 99, null, null, '', 1_764_300_000_001, null, null, null);
  }
}

export type TableDump = Record<string, Record<string, unknown>[]>;

/** Her tablonun (sqlite_sequence dahil) her satırı, rowid sırasıyla. */
export function dumpAllTables(raw: DatabaseSync): TableDump {
  const tables = raw
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => String((row as { name: unknown }).name));
  const dump: TableDump = {};
  for (const table of tables) {
    dump[table] = raw.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all().map((row) => ({ ...row }));
  }
  return dump;
}

/** Şema (tablo/indeks tanımları); yükseltilmiş eski yedeğin şemasının yeni kurulumla aynı olduğunu sınamak için. */
export function schemaSql(raw: DatabaseSync): string[] {
  return raw
    .prepare("SELECT type || ':' || name || ':' || coalesce(sql, '') AS s FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name")
    .all()
    .map((row) => String((row as { s: unknown }).s));
}

export function readBytes(path: string): Uint8Array<ArrayBuffer> {
  const buffer = readFileSync(path);
  const bytes = new Uint8Array(new ArrayBuffer(buffer.length));
  bytes.set(buffer);
  return bytes;
}

/**
 * Cihaza özgü ayar anahtarları (2. tur kararı): veri tabanında yalnız sunucu adresi, Gadgetbridge klasörü ve son
 * sağlık okuma zamanı. Yedekleme durumu artık veri tabanında değil (`backupStatusStore`).
 */
export const DEVICE_KEYS_FROM_REQUIREMENT = ['backup_server_url', 'gadgetbridge_export_dir_uri', 'health_last_read_at'] as const;

/** Eski sürümlerin veri tabanına yazdığı yedekleme durumu satırları; açılışta silinmeli. */
export const LEGACY_BACKUP_STATUS_KEYS = [
  'backup_last_success_at',
  'backup_last_id',
  'backup_last_bytes',
  'backup_last_attempt_at',
  'backup_last_error',
] as const;
