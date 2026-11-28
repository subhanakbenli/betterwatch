import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../../src/data/migrations';
import {
  AUTO_BACKUP_INTERVAL_MS,
  AUTO_BACKUP_RETRY_MS,
  BACKUP_ERROR_MESSAGES,
  checkDownloadedBackup,
  DEFAULT_BACKUP_SERVER_URL,
  errorCodeForResponse,
  forceRollbackJournal,
  isAutoBackupDue,
  isHealthyResponse,
  isNewerSchema,
  isSqliteFile,
  normalizeServerUrl,
  normalizeToken,
  parseBackupInfo,
  parseBackupList,
  parseUploadResult,
  readSchemaVersion,
  type BackupInfo,
} from '../../src/domain/backup';
import { createRealisticDbFile, dumpAllTables, readBytes, tempDir } from '../yardimci/yedekVeri';

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 28, 9, 0, 0);
const SUPPORTED = MIGRATIONS.length;
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

let tmp: ReturnType<typeof tempDir>;
beforeAll(() => {
  tmp = tempDir();
});
afterAll(() => tmp.remove());

describe('sabitler (gereksinim)', () => {
  test('varsayılan adres, 20 saat, 1 saat', () => {
    expect(DEFAULT_BACKUP_SERVER_URL).toBe('https://www.subhanakbenli.com/betterwatch-api');
    expect(AUTO_BACKUP_INTERVAL_MS).toBe(20 * HOUR);
    expect(AUTO_BACKUP_RETRY_MS).toBe(HOUR);
  });
});

describe('isAutoBackupDue', () => {
  const due = (lastSuccessAtMs: number | null, lastAttemptAtMs: number | null, configured = true) =>
    isAutoBackupDue({ nowMs: NOW, lastSuccessAtMs, lastAttemptAtMs, configured });

  test('yapılandırılmamışsa hiçbir durumda', () => {
    expect(due(null, null, false)).toBe(false);
    expect(due(NOW - 100 * HOUR, NOW - 100 * HOUR, false)).toBe(false);
  });
  test('hiç yedek ve deneme yoksa hemen', () => {
    expect(due(null, null)).toBe(true);
  });
  test('son başarıdan tam 20 saat sonra evet, 1 ms önce hayır', () => {
    expect(due(NOW - 20 * HOUR, NOW - 20 * HOUR)).toBe(true);
    expect(due(NOW - 20 * HOUR + 1, NOW - 20 * HOUR + 1)).toBe(false);
  });
  test('başarısız denemeden tam 1 saat sonra yeniden, 1 ms önce değil', () => {
    expect(due(NOW - 48 * HOUR, NOW - HOUR)).toBe(true);
    expect(due(NOW - 48 * HOUR, NOW - HOUR + 1)).toBe(false);
    expect(due(null, NOW - HOUR + 1)).toBe(false);
    expect(due(null, NOW - HOUR)).toBe(true);
  });
  test('saat geri alınmışsa (son başarı ve deneme "gelecekte") beklemeden yedeklenir', () => {
    expect(due(NOW + 5 * 60_000, NOW + 5 * 60_000)).toBe(true);
    expect(due(NOW + 400 * 24 * HOUR, NOW + 400 * 24 * HOUR)).toBe(true);
    expect(due(NOW + HOUR, null)).toBe(true);
  });
  test('saat geri alındıktan sonra yeni deneme yazılınca 1 saat içinde tekrar denenmez (döngü yok)', () => {
    expect(due(NOW + 24 * HOUR, NOW - 1)).toBe(false);
  });
});

describe('normalizeServerUrl', () => {
  test.each([
    ['https://www.subhanakbenli.com/betterwatch-api/', 'https://www.subhanakbenli.com/betterwatch-api'],
    ['  https://www.subhanakbenli.com/betterwatch-api//  ', 'https://www.subhanakbenli.com/betterwatch-api'],
    ['https://www.subhanakbenli.com/betterwatch-api\n', 'https://www.subhanakbenli.com/betterwatch-api'],
    ['https://ornek.com', 'https://ornek.com'],
    ['https://ornek.com:8443/a/b', 'https://ornek.com:8443/a/b'],
    ['HTTPS://ORNEK.COM/API', 'HTTPS://ORNEK.COM/API'],
    ['https://[2001:db8::1]:8443/betterwatch-api', 'https://[2001:db8::1]:8443/betterwatch-api'],
    ['https://[::1]/api/', 'https://[::1]/api'],
    ['https://192.0.2.10/api', 'https://192.0.2.10/api'],
  ])('%j → %j', (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected);
  });

  test.each([
    [''],
    ['   '],
    ['/'],
    ['www.subhanakbenli.com/betterwatch-api'],
    ['ftp://ornek.com'],
    ['https://'],
    ['https:///yol'],
    ['https://ornek.com/api?anahtar=1'],
    ['https://ornek.com/api#parca'],
    ['https://ornek .com/api'],
    ['https://ornek.com/a b'],
    ['https:// ornek.com/api'],
    ['https://?x=1'],
    ['https://#a'],
  ])('%j geçersiz (null)', (input) => {
    expect(normalizeServerUrl(input)).toBeNull();
  });

  // Y-02 kararı: yalnız https; yerel deneme için de istisna yok.
  test.each([
    ['http://www.subhanakbenli.com/betterwatch-api'],
    ['HTTP://www.subhanakbenli.com/betterwatch-api'],
    ['http://127.0.0.1:8790/betterwatch-api'],
    ['http://localhost/betterwatch-api'],
    ['http://[::1]/api'],
    ['httpss://ornek.com'],
    ['https:ornek.com/api'],
    ['https:/ornek.com/api'],
    ['//ornek.com/api'],
    ['ornek.com'],
    ['  http://ornek.com/  '],
  ])('https olmayan %j reddedilir', (input) => {
    expect(normalizeServerUrl(input)).toBeNull();
  });

  // Belgeleme (gereksinimde yok): adres içinde kullanıcı adı/parola kabul ediliyor. fetch böyle adresle istek
  // kurmayı reddedebilir (Node: TypeError → "Sunucuya ulaşılamadı"); bkz. bulgular-yedek.md "Notlar".
  test('belgeleme: https://kullanici:parola@ana-makine kabul ediliyor', () => {
    expect(normalizeServerUrl('https://kullanici:parola@ornek.com/api')).toBe('https://kullanici:parola@ornek.com/api');
  });
});

describe('normalizeToken', () => {
  test.each([
    [' abc123 ', 'abc123'],
    ['abc\n', 'abc'],
    ['ab cd\r\nef\tgh', 'abcdefgh'],
    [' abc ', 'abc'],
    ['', ''],
    ['  \n ', ''],
    ['\u200Babc\u200B', 'abc'],
    ['ab\u200Ccd\u200Def', 'abcdef'],
    ['ab\u2060cd', 'abcd'],
    ['\uFEFFabc', 'abc'],
    ['a\u00A0b\u2028c\u2029d\u3000e', 'abcde'],
    ['\u200B \u2060\n\u00A0', ''],
  ])('%j → %j', (input, expected) => {
    expect(normalizeToken(input)).toBe(expected);
  });

  test('onaltılık token\'ın kendisine dokunulmaz (büyük/küçük harf, uzunluk)', () => {
    const token = 'AbCdEf0123456789'.repeat(4);
    expect(normalizeToken(`\u200B ${token}\r\n`)).toBe(token);
  });

  test('kırpılan sonuç her zaman HTTP başlığına yazılabilir (yalnız görünür ASCII token\'larda)', () => {
    const cleaned = normalizeToken('\u200B\u200C\u200D\u2060\uFEFF 9f86d081884c7d659a2feaa0c55ad015\n');
    expect(cleaned).toMatch(/^[\x21-\x7e]+$/);
  });
});

const VALID_SHA = 'a'.repeat(64);
const validRecord = {
  id: '20261128T101404Z-28ab1a40',
  createdAt: '2026-11-28T10:14:04.000Z',
  bytes: 4096,
  sha256: VALID_SHA,
  schemaVersion: 3,
  appVersion: '0.1.0',
};

describe('parseBackupInfo / parseUploadResult / parseBackupList', () => {
  test('geçerli kayıt', () => {
    expect(parseBackupInfo(validRecord)).toEqual({
      id: validRecord.id,
      createdAtMs: Date.parse(validRecord.createdAt),
      bytes: 4096,
      sha256: VALID_SHA,
      schemaVersion: 3,
      appVersion: '0.1.0',
    });
  });
  test('schemaVersion / appVersion null ya da hiç yok → null alanlar, kayıt geçerli', () => {
    expect(parseBackupInfo({ ...validRecord, schemaVersion: null, appVersion: null })).toMatchObject({
      schemaVersion: null,
      appVersion: null,
    });
    const { schemaVersion: _s, appVersion: _a, ...bare } = validRecord;
    expect(parseBackupInfo(bare)).toMatchObject({ schemaVersion: null, appVersion: null });
  });
  test('büyük harfli sha kabul edilir ve küçük harfe çevrilir (karşılaştırma küçük harfle)', () => {
    expect(parseBackupInfo({ ...validRecord, sha256: 'ABCDEF'.repeat(10) + 'ABCD' })?.sha256).toBe(
      'abcdef'.repeat(10) + 'abcd',
    );
  });
  test('fazladan alan yok sayılır', () => {
    expect(parseBackupInfo({ ...validRecord, extra: { nested: true }, unchanged: 'x' })).not.toBeNull();
  });
  test('gelecekteki tarih ayrıştırılır (sunucu saati ileri olabilir; reddetmek yedeği görünmez yapar)', () => {
    expect(parseBackupInfo({ ...validRecord, createdAt: '2099-01-01T00:00:00.000Z' })?.createdAtMs).toBe(
      Date.UTC(2099, 0, 1),
    );
  });

  test.each([
    ['id yok', { id: undefined }],
    ['id boş', { id: '' }],
    ['id sayı', { id: 42 }],
    ['createdAt yok', { createdAt: undefined }],
    ['createdAt bozuk', { createdAt: 'dün' }],
    ['createdAt sayı (ms)', { createdAt: 1764324844000 }],
    ['bytes negatif', { bytes: -1 }],
    ['bytes ondalıklı', { bytes: 1.5 }],
    ['bytes metin', { bytes: '4096' }],
    ['bytes NaN', { bytes: Number.NaN }],
    ['sha 63 hane', { sha256: 'a'.repeat(63) }],
    ['sha 65 hane', { sha256: 'a'.repeat(65) }],
    ['sha onaltılık değil', { sha256: 'g'.repeat(64) }],
    ['sha yok', { sha256: undefined }],
    ['schemaVersion metin', { schemaVersion: '3' }],
    ['schemaVersion ondalıklı', { schemaVersion: 2.5 }],
    ['schemaVersion negatif', { schemaVersion: -1 }],
  ])('%s → null', (_name, patch) => {
    expect(parseBackupInfo({ ...validRecord, ...patch })).toBeNull();
  });

  test.each([[null], [undefined], ['metin'], [42], [[validRecord]]])('nesne olmayan %j → null', (value) => {
    expect(parseBackupInfo(value)).toBeNull();
  });

  test('parseUploadResult: unchanged yalnız true iken true', () => {
    expect(parseUploadResult({ ...validRecord, unchanged: true })?.unchanged).toBe(true);
    expect(parseUploadResult(validRecord)?.unchanged).toBe(false);
    expect(parseUploadResult({ ...validRecord, unchanged: 'true' })?.unchanged).toBe(false);
    expect(parseUploadResult({ ...validRecord, bytes: -5 })).toBeNull();
  });

  test('parseBackupList: sıra korunur, bozuk girdiler atlanır', () => {
    const second = { ...validRecord, id: '20261127T101404Z-11111111', createdAt: '2026-11-27T10:14:04.000Z' };
    const list = parseBackupList({ backups: [validRecord, { id: 'bozuk' }, null, second] });
    expect(list?.map((b) => b.id)).toEqual([validRecord.id, second.id]);
  });
  test('parseBackupList: boş liste, biçimsiz gövde', () => {
    expect(parseBackupList({ backups: [] })).toEqual([]);
    expect(parseBackupList({ backups: null })).toBeNull();
    expect(parseBackupList({ backups: 'x' })).toBeNull();
    expect(parseBackupList([validRecord])).toBeNull();
    expect(parseBackupList(null)).toBeNull();
  });
  test('parseBackupList: 20.000 girdilik liste', () => {
    const backups = Array.from({ length: 20_000 }, (_, i) => ({ ...validRecord, id: `id-${i}` }));
    const list = parseBackupList({ backups });
    expect(list).toHaveLength(20_000);
    expect(list?.[19_999]?.id).toBe('id-19999');
  });
});

describe('errorCodeForResponse', () => {
  const json = (error: string) => JSON.stringify({ error, message: 'açıklama' });
  test.each([
    [401, json('unauthorized'), 'unauthorized'],
    [429, json('rate_limited'), 'rate_limited'],
    [413, json('too_large'), 'too_large'],
    [400, json('not_sqlite'), 'not_sqlite'],
    [400, json('empty'), 'empty'],
    [400, json('invalid_header'), 'invalid_header'],
    [404, json('not_found'), 'not_found'],
    [500, json('internal'), 'server_error'],
  ])('sunucu hata gövdesi: %i %s → %s', (status, body, expected) => {
    expect(errorCodeForResponse(status, body)).toBe(expected);
  });

  const cloudflare502 =
    '<!DOCTYPE html><html><head><title>www.subhanakbenli.com | 502: Bad gateway</title></head><body>Cloudflare</body></html>';
  test.each([
    [404, '<html><body><h1>404 Not Found</h1>nginx</body></html>', 'wrong_address'],
    [404, '', 'wrong_address'],
    [404, '404 page not found', 'wrong_address'],
    [502, cloudflare502, 'server_error'],
    [530, '<html>error code: 1033</html>', 'server_error'],
    [503, '', 'server_error'],
    [401, '<html>Cloudflare Access</html>', 'unauthorized'],
    [429, '', 'rate_limited'],
    [413, '<html>413 Request Entity Too Large</html>', 'too_large'],
    [418, json('teapot'), 'bad_response'],
    [400, 'null', 'bad_response'],
    [405, json('method_not_allowed'), 'bad_response'],
  ])('%i %j → %s', (status, body, expected) => {
    expect(errorCodeForResponse(status, body)).toBe(expected);
  });

  test('hata mesajlarının hiçbiri boş değil ve hepsi Türkçe metin', () => {
    for (const message of Object.values(BACKUP_ERROR_MESSAGES)) expect(message.length).toBeGreaterThan(5);
  });
});

describe('isHealthyResponse', () => {
  test.each([
    ['{"ok":true}', true],
    ['{"ok":true,"extra":1}', true],
    ['{"ok":"true"}', false],
    ['{"ok":false}', false],
    ['<html>ok</html>', false],
    ['', false],
  ])('%j → %s', (body, expected) => {
    expect(isHealthyResponse(body)).toBe(expected);
  });
});

/** Gerçek sqlite dosyası üretir; user_version ve journal modu verilir. */
function sqliteBytes(name: string, options: { userVersion?: number; wal?: boolean; rows?: number } = {}) {
  const path = join(tmp.dir, `${name}.db`);
  const raw = new DatabaseSync(path);
  raw.exec('PRAGMA synchronous = OFF');
  if (options.wal) raw.exec('PRAGMA journal_mode = WAL');
  raw.exec('BEGIN; CREATE TABLE t (id INTEGER PRIMARY KEY, ad TEXT, deger REAL)');
  const insert = raw.prepare('INSERT INTO t (ad, deger) VALUES (?, ?)');
  for (let i = 0; i < (options.rows ?? 50); i++) insert.run(`satır ğüşiöç ${i}`, i / 3);
  raw.exec(`COMMIT; PRAGMA user_version = ${options.userVersion ?? 0}`);
  raw.close();
  return { path, bytes: readBytes(path) };
}

describe('readSchemaVersion (gerçek dosyalar, node:sqlite ile karşılaştırma)', () => {
  test.each([0, 1, 3, 255, 256, 65_536, 2 ** 31 - 1])('user_version %i, WAL ve rollback modunda', (version) => {
    for (const wal of [true, false]) {
      const { path, bytes } = sqliteBytes(`uv-${version}-${wal}`, { userVersion: version, wal });
      const raw = new DatabaseSync(path, { readOnly: true });
      const expected = (raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
      raw.close();
      expect(expected).toBe(version);
      expect(readSchemaVersion(bytes)).toBe(version);
    }
  });

  test('daha büyük bir tamponun parçası olan görüntüde de doğru okunur', () => {
    const { bytes } = sqliteBytes('uv-view', { userVersion: 7 });
    const padded = new Uint8Array(bytes.length + 10);
    padded.set(bytes, 10);
    expect(readSchemaVersion(padded.subarray(10))).toBe(7);
  });

  test('negatif user_version (sqlite işaretli tutar) desteklenen sürümden yeni sayılır, geri yüklenmez', () => {
    const { bytes } = sqliteBytes('uv-neg', { userVersion: -1 });
    expect(checkDownloadedBackup(bytes, sha(bytes), SUPPORTED)).toBe('newer_schema');
  });
});

describe('forceRollbackJournal (gerçek dosyalar)', () => {
  test('WAL modundaki dosyada 18-19. baytları 1 yapar, başka hiçbir baytı değiştirmez', () => {
    const { bytes } = sqliteBytes('wal-1', { wal: true, rows: 500 });
    expect([bytes[18], bytes[19]]).toEqual([2, 2]);
    const copy = Uint8Array.from(bytes);
    forceRollbackJournal(copy);
    expect([copy[18], copy[19]]).toEqual([1, 1]);
    const changed = copy.reduce<number[]>((acc, value, i) => (value !== bytes[i] ? [...acc, i] : acc), []);
    expect(changed).toEqual([18, 19]);
  });

  test('rollback modundaki dosyayı hiç değiştirmez', () => {
    const { bytes } = sqliteBytes('rb-1', { wal: false });
    expect([bytes[18], bytes[19]]).toEqual([1, 1]);
    const copy = Uint8Array.from(bytes);
    forceRollbackJournal(copy);
    expect(copy).toEqual(bytes);
  });

  test('uygulamanın gerçek şemalı WAL veri tabanı: dönüştürülen kopya salt okunur açılır, TÜM satırlar aynı', () => {
    const source = join(tmp.dir, 'gercekci-wal.db');
    createRealisticDbFile(source, { wal: true });
    const original = new DatabaseSync(source, { readOnly: true });
    const expected = dumpAllTables(original);
    original.close();

    const bytes = readBytes(source);
    expect([bytes[18], bytes[19]]).toEqual([2, 2]);
    forceRollbackJournal(bytes);
    const target = join(tmp.dir, 'gercekci-rollback.db');
    writeFileSync(target, bytes);

    const reopened = new DatabaseSync(target, { readOnly: true });
    expect(reopened.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'delete' });
    expect(reopened.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
    expect((reopened.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(SUPPORTED);
    expect(dumpAllTables(reopened)).toEqual(expected);
    reopened.close();
    expect(Object.values(expected).every((rows) => Array.isArray(rows))).toBe(true);
    expect(expected.log_entries).toHaveLength(40);
  });
});

describe('isSqliteFile / checkDownloadedBackup', () => {
  test('geçerli, aynı şema sürümü → sorun yok', () => {
    const { bytes } = sqliteBytes('ok-eq', { userVersion: SUPPORTED });
    expect(isSqliteFile(bytes)).toBe(true);
    expect(checkDownloadedBackup(bytes, sha(bytes), SUPPORTED)).toBeNull();
  });
  test('eski şema sürümü geri yüklenebilir (migration yükseltir)', () => {
    const { bytes } = sqliteBytes('ok-old', { userVersion: 1 });
    expect(checkDownloadedBackup(bytes, sha(bytes), SUPPORTED)).toBeNull();
  });
  test('yeni şema sürümü reddedilir', () => {
    const { bytes } = sqliteBytes('new', { userVersion: SUPPORTED + 1 });
    expect(checkDownloadedBackup(bytes, sha(bytes), SUPPORTED)).toBe('newer_schema');
  });
  test('büyük harfli beklenen özet de kabul edilir', () => {
    const { bytes } = sqliteBytes('upper', { userVersion: 1 });
    expect(checkDownloadedBackup(bytes, sha(bytes).toUpperCase(), SUPPORTED)).toBeNull();
  });
  test('özet uyuşmazsa (tek bit değişmiş) → checksum_mismatch', () => {
    const { bytes } = sqliteBytes('flip', { userVersion: 1 });
    const expected = sha(bytes);
    const flipped = Uint8Array.from(bytes);
    flipped[2000] = flipped[2000]! ^ 1;
    expect(checkDownloadedBackup(flipped, expected, SUPPORTED)).toBe('checksum_mismatch');
  });
  test('yarıda kesilmiş indirme (özet tam dosyanınki) → checksum_mismatch', () => {
    const { bytes } = sqliteBytes('cut', { userVersion: 1 });
    expect(checkDownloadedBackup(bytes.subarray(0, bytes.length / 2), sha(bytes), SUPPORTED)).toBe('checksum_mismatch');
  });
  test('sqlite olmayan dosya (özeti tutsa da) → invalid_backup', () => {
    const html = new TextEncoder().encode('<html><body>Cloudflare 502</body></html>'.repeat(10));
    expect(checkDownloadedBackup(html, sha(html), SUPPORTED)).toBe('invalid_backup');
  });
  test('başlığın yalnız ilk 50 baytı (özeti tutsa da) → invalid_backup', () => {
    const { bytes } = sqliteBytes('short', { userVersion: 1 });
    const cut = bytes.subarray(0, 50);
    expect(isSqliteFile(cut)).toBe(false);
    expect(checkDownloadedBackup(cut, sha(cut), SUPPORTED)).toBe('invalid_backup');
  });
  test('boş dosya → invalid_backup', () => {
    const empty = new Uint8Array(0);
    expect(checkDownloadedBackup(empty, sha(empty), SUPPORTED)).toBe('invalid_backup');
  });
  test('özet uyuşmazlığı başlık denetiminden önce gelir', () => {
    const junk = new Uint8Array(200);
    expect(checkDownloadedBackup(junk, VALID_SHA, SUPPORTED)).toBe('checksum_mismatch');
  });
});

describe('isNewerSchema (listedeki ön denetim)', () => {
  const info = (schemaVersion: number | null): BackupInfo => ({
    id: 'x',
    createdAtMs: 0,
    bytes: 1,
    sha256: VALID_SHA,
    schemaVersion,
    appVersion: null,
  });
  test('bilinmeyen sürüm indirilmeden reddedilmez (indirdikten sonra denetlenir)', () => {
    expect(isNewerSchema(info(null), SUPPORTED)).toBe(false);
  });
  test('eşit/eski hayır, yeni evet', () => {
    expect(isNewerSchema(info(SUPPORTED), SUPPORTED)).toBe(false);
    expect(isNewerSchema(info(1), SUPPORTED)).toBe(false);
    expect(isNewerSchema(info(SUPPORTED + 1), SUPPORTED)).toBe(true);
  });
});
