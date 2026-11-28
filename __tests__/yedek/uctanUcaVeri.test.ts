import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { migrate, MIGRATIONS } from '../../src/data/migrations';
import { checkDownloadedBackup, forceRollbackJournal, readSchemaVersion } from '../../src/domain/backup';
import { downloadBackup, uploadBackup, type BackupClientConfig } from '../../src/integrations/backup/backupClient';
import { fromNodeDatabase } from '../yardimci/testVeriTabani';
import { startBackupServer, type RunningBackupServer } from '../yardimci/yedekSunucusu';
import { applyMigrations, createRealisticDbFile, dumpAllTables, readBytes, schemaSql, tempDir } from '../yardimci/yedekVeri';

/**
 * UÇTAN UCA VERİ BÜTÜNLÜĞÜ (cihazsız kısım): gerçek migration'larla kurulmuş, gerçekçi veriyle dolu WAL veri
 * tabanı → baytlar → forceRollbackJournal → gerçek sunucuya yükle → indir → doğrula → dosyaya yaz → aç → her
 * tablonun her satırı kaynakla aynı mı. Cihazdaki serializeAsync/deserialize/backupDatabaseAsync burada yok
 * (kopya, kapanışta WAL'i aktarılmış dosyadan okunur); o kısım `geriYuklemeAkisi.test.ts`'te taklitle sınanır.
 */
jest.setTimeout(30_000);

let server: RunningBackupServer;
let tmp: ReturnType<typeof tempDir>;
let config: BackupClientConfig;

beforeAll(async () => {
  tmp = tempDir();
  server = await startBackupServer();
  config = { baseUrl: server.baseUrl, token: server.token, fetch: (url, request) => fetch(url, request) };
});
afterAll(async () => {
  await server?.stop();
  tmp?.remove();
});

async function roundTrip(sourcePath: string, schemaVersion: number): Promise<string> {
  const bytes = readBytes(sourcePath);
  forceRollbackJournal(bytes);
  expect(readSchemaVersion(bytes)).toBe(schemaVersion);
  const uploaded = await uploadBackup(config, bytes, { schemaVersion, appVersion: '0.1.0' });
  const downloaded = await downloadBackup(config, uploaded.id);
  expect(checkDownloadedBackup(downloaded.bytes, downloaded.sha256, MIGRATIONS.length)).toBeNull();
  const restoredPath = `${sourcePath}.geri.db`;
  writeFileSync(restoredPath, downloaded.bytes);
  return restoredPath;
}

test('güncel şema: her tablonun her satırı (Türkçe metin, ondalık, NULL, AUTOINCREMENT sayaçları) aynı', async () => {
  const source = join(tmp.dir, 'kaynak.db');
  createRealisticDbFile(source, { wal: true, seed: 11 });
  const original = new DatabaseSync(source, { readOnly: true });
  const expected = dumpAllTables(original);
  const expectedSchema = schemaSql(original);
  original.close();

  const restored = new DatabaseSync(await roundTrip(source, MIGRATIONS.length), { readOnly: true });
  expect(restored.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
  expect(restored.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'delete' });
  expect(schemaSql(restored)).toEqual(expectedSchema);
  const actual = dumpAllTables(restored);
  restored.close();

  expect(Object.keys(actual)).toEqual(Object.keys(expected));
  for (const table of Object.keys(expected)) {
    expect([table, actual[table]!.length]).toEqual([table, expected[table]!.length]);
    expect([table, actual[table]]).toEqual([table, expected[table]]);
  }
  // Ön koşul: karşılaştırılan veri gerçekten dolu (boş tabloları karşılaştırmak hiçbir şey kanıtlamaz).
  expect(expected.log_entries).toHaveLength(40);
  expect(expected.weight_entries).toHaveLength(12);
  expect(expected.custom_foods).toHaveLength(4);
  expect(expected.recipe_ingredients).toHaveLength(4);
  expect(expected.watchfaces).toHaveLength(2);
  expect(expected.settings!.length).toBeGreaterThan(10);
  expect(expected.log_entries!.some((row) => String(row.food_name).includes('Çılbır'))).toBe(true);
});

test('eski şema (yalnız 1. migration) yedeği: indirip migration koşulunca veri korunur, şema yeni kurulumla aynı', async () => {
  const source = join(tmp.dir, 'eski.db');
  createRealisticDbFile(source, { wal: true, migrations: 1, seed: 12 });
  const original = new DatabaseSync(source, { readOnly: true });
  const before = dumpAllTables(original);
  original.close();

  const restoredPath = await roundTrip(source, 1);
  const restored = new DatabaseSync(restoredPath);
  await migrate(fromNodeDatabase(restored));
  expect((restored.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(MIGRATIONS.length);

  const fresh = new DatabaseSync(':memory:');
  applyMigrations(fresh);
  expect(schemaSql(restored)).toEqual(schemaSql(fresh));
  fresh.close();

  const after = dumpAllTables(restored);
  restored.close();
  expect(after.log_entries).toEqual(before.log_entries);
  expect(after.weight_entries).toEqual(before.weight_entries);
  expect(after.settings).toEqual(before.settings);
  expect(after.custom_foods).toEqual(
    before.custom_foods!.map((row) => ({
      ...row,
      kind: 'manual',
      estimated: 0,
      cooked_grams: null,
      servings: null,
      updated_at: null,
    })),
  );
  expect(after.recipe_ingredients).toEqual([]);
  expect(after.watchfaces).toEqual([]);
  expect(before.log_entries).toHaveLength(40);
});
