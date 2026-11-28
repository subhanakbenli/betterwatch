import type { SqlDatabase } from './sqlDatabase';

/**
 * Sürümlü şema. `PRAGMA user_version` uygulanmış migration sayısını tutar.
 * Kural: yayına çıkmış bir migration değiştirilmez, yenisi sona eklenir.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE log_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    meal TEXT NOT NULL CHECK (meal IN ('breakfast', 'lunch', 'dinner', 'snack')),
    food_id TEXT NOT NULL,
    food_name TEXT NOT NULL,
    grams REAL NOT NULL CHECK (grams > 0),
    kcal_100g REAL NOT NULL,
    protein_100g REAL NOT NULL,
    carbs_100g REAL NOT NULL,
    fat_100g REAL NOT NULL,
    fiber_100g REAL,
    food_estimated INTEGER NOT NULL DEFAULT 0 CHECK (food_estimated IN (0, 1)),
    grams_estimated INTEGER NOT NULL DEFAULT 0 CHECK (grams_estimated IN (0, 1)),
    created_at INTEGER NOT NULL
  );
  CREATE INDEX idx_log_entries_day ON log_entries (day);
  CREATE INDEX idx_log_entries_created_at ON log_entries (created_at);

  CREATE TABLE weight_entries (
    day TEXT PRIMARY KEY,
    kg REAL NOT NULL CHECK (kg > 0),
    created_at INTEGER NOT NULL
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE custom_foods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    kcal_100g REAL NOT NULL CHECK (kcal_100g >= 0),
    protein_100g REAL NOT NULL CHECK (protein_100g >= 0),
    carbs_100g REAL NOT NULL CHECK (carbs_100g >= 0),
    fat_100g REAL NOT NULL CHECK (fat_100g >= 0),
    fiber_100g REAL CHECK (fiber_100g >= 0),
    portion_name TEXT,
    portion_grams REAL CHECK (portion_grams > 0),
    created_at INTEGER NOT NULL
  );
  `,
  // 2: kendi tarifi. Tarif de bir kendi yemeğidir (100 g değerleri hesaplanıp custom_foods'a yazılır);
  // malzemeler sonradan düzenlenebilsin diye 100 g değerleriyle birlikte ayrıca saklanır.
  `
  ALTER TABLE custom_foods ADD COLUMN kind TEXT NOT NULL DEFAULT 'manual' CHECK (kind IN ('manual', 'recipe'));
  ALTER TABLE custom_foods ADD COLUMN estimated INTEGER NOT NULL DEFAULT 0 CHECK (estimated IN (0, 1));
  ALTER TABLE custom_foods ADD COLUMN cooked_grams REAL CHECK (cooked_grams > 0);
  ALTER TABLE custom_foods ADD COLUMN servings REAL CHECK (servings > 0);
  ALTER TABLE custom_foods ADD COLUMN updated_at INTEGER;

  CREATE TABLE recipe_ingredients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    custom_food_id INTEGER NOT NULL REFERENCES custom_foods (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    food_id TEXT NOT NULL,
    food_name TEXT NOT NULL,
    grams REAL NOT NULL CHECK (grams > 0),
    kcal_100g REAL NOT NULL,
    protein_100g REAL NOT NULL,
    carbs_100g REAL NOT NULL,
    fat_100g REAL NOT NULL,
    fiber_100g REAL,
    food_estimated INTEGER NOT NULL DEFAULT 0 CHECK (food_estimated IN (0, 1))
  );
  CREATE INDEX idx_recipe_ingredients_food ON recipe_ingredients (custom_food_id, position);
  `,
  // 3: kadran kitaplığı. Dosyanın kendisi uygulama klasöründe (`file_name`), burada yalnız kaydı durur.
  `
  CREATE TABLE watchfaces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    original_name TEXT NOT NULL,
    file_name TEXT NOT NULL UNIQUE,
    size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
    title TEXT,
    screen_code TEXT,
    warnings TEXT NOT NULL DEFAULT '',
    added_at INTEGER NOT NULL,
    last_sent_at INTEGER,
    appeared INTEGER CHECK (appeared IN (0, 1)),
    answered_at INTEGER
  );
  `,
];

export async function migrate(db: SqlDatabase): Promise<void> {
  const current = await schemaVersion(db);
  if (current > MIGRATIONS.length) {
    throw new Error(`Veri tabanı sürümü (${current}) uygulamanın bildiğinden (${MIGRATIONS.length}) yeni.`);
  }
  for (const [offset, sql] of MIGRATIONS.slice(current).entries()) {
    await applyMigration(db, sql, current + offset + 1);
  }
}

export async function schemaVersion(db: SqlDatabase): Promise<number> {
  const row = await db.getFirst<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

async function applyMigration(db: SqlDatabase, sql: string, version: number): Promise<void> {
  await db.exec('BEGIN');
  try {
    await db.exec(sql);
    await db.exec(`PRAGMA user_version = ${version}`);
    await db.exec('COMMIT');
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }
}
