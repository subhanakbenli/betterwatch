import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { backup, DatabaseSync, type SQLInputValue } from 'node:sqlite';

import { readBytes } from './yedekVeri';

/**
 * expo-sqlite'ın yedek akışında kullanılan parçalarının `node:sqlite` ile TAKLİDİ (cihazsız test için):
 * - `serializeAsync`: WAL aktarılır (`wal_checkpoint(TRUNCATE)`), sonra dosya okunur. Gerçek sqlite3_serialize
 *   WAL'deki çerçeveleri aktarmadan okur; sonuç bayt düzeyinde aynı sayfa görüntüsüdür (18-19. baytlar 2).
 * - `deserializeDatabaseAsync`: baytlar geçici dosyaya yazılıp açılır (gerçekte bellek içi veri tabanı).
 * - `backupDatabaseAsync`: Node'un `backup()`'ı (sqlite3_backup) hedef DOSYAYA ikinci bir bağlantıyla yazar;
 *   uygulamadaki hedef bağlantının kendisine değil. Hedef WAL modunda kalır.
 * Bu taklit, akışın sırasını ve hata yollarını sınar; expo-sqlite'ın yerel davranışını kanıtlamaz.
 */
export class FakeSQLiteDatabase {
  readonly raw: DatabaseSync;
  closed = false;

  constructor(readonly path: string) {
    this.raw = new DatabaseSync(path);
  }

  async execAsync(sql: string): Promise<void> {
    this.raw.exec(sql);
  }

  async runAsync(sql: string, params: SQLInputValue[] = []): Promise<{ lastInsertRowId: number; changes: number }> {
    const result = this.raw.prepare(sql).run(...params);
    return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
  }

  async getAllAsync<T>(sql: string, params: SQLInputValue[] = []): Promise<T[]> {
    return this.raw.prepare(sql).all(...params) as unknown as T[];
  }

  async getFirstAsync<T>(sql: string, params: SQLInputValue[] = []): Promise<T | null> {
    return (this.raw.prepare(sql).get(...params) ?? null) as unknown as T | null;
  }

  async serializeAsync(): Promise<Uint8Array> {
    this.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return readBytes(this.path);
  }

  async closeAsync(): Promise<void> {
    if (!this.closed) this.raw.close();
    this.closed = true;
  }
}

export const fakeSqliteState = {
  /** Geçici "bellek içi" kopyaların yazılacağı dizin; test kurar. */
  dir: '',
  /** Sıra denetimi için olaylar: 'deserialize', 'backupDatabase'. */
  events: [] as string[],
  /** Açık kalan geri yükleme kopyaları (her yolda kapatılmalı). */
  openRestored: new Set<FakeSQLiteDatabase>(),
  failBackupDatabase: false,
  counter: 0,
};

export const expoSqliteModule = {
  deserializeDatabaseAsync: async (bytes: Uint8Array): Promise<FakeSQLiteDatabase> => {
    fakeSqliteState.events.push('deserialize');
    const path = join(fakeSqliteState.dir, `geri-yukleme-${++fakeSqliteState.counter}.db`);
    writeFileSync(path, bytes);
    const db = new FakeSQLiteDatabase(path);
    fakeSqliteState.openRestored.add(db);
    const close = db.closeAsync.bind(db);
    db.closeAsync = async () => {
      await close();
      fakeSqliteState.openRestored.delete(db);
      rmSync(path, { force: true });
    };
    return db;
  },
  backupDatabaseAsync: async ({
    sourceDatabase,
    destDatabase,
  }: {
    sourceDatabase: FakeSQLiteDatabase;
    destDatabase: FakeSQLiteDatabase;
  }): Promise<void> => {
    fakeSqliteState.events.push('backupDatabase');
    if (fakeSqliteState.failBackupDatabase) throw new Error('sqlite3_backup başarısız (taklit)');
    await backup(sourceDatabase.raw, destDatabase.path);
  },
};

const secureValues = new Map<string, string>();

export const secureStoreModule = {
  getItemAsync: async (key: string) => secureValues.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    secureValues.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    secureValues.delete(key);
  },
};

export function clearSecureStore(): void {
  secureValues.clear();
}

/** Güvenli depodaki ham değerler (testte token/durum içeriğini denetlemek için). */
export function secureStoreSnapshot(): ReadonlyMap<string, string> {
  return new Map(secureValues);
}
