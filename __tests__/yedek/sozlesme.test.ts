import { createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';

import { MIGRATIONS } from '../../src/data/migrations';
import {
  BackupError,
  checkDownloadedBackup,
  forceRollbackJournal,
  normalizeServerUrl,
  type BackupErrorCode,
} from '../../src/domain/backup';
import {
  checkHealth,
  downloadBackup,
  listBackups,
  testConnection,
  uploadBackup,
  type BackupClientConfig,
  type FetchLike,
} from '../../src/integrations/backup/backupClient';
import { startBackupServer, type RunningBackupServer } from '../yardimci/yedekSunucusu';
import { createRealisticDbFile, readBytes, tempDir } from '../yardimci/yedekVeri';

/**
 * SÖZLEŞME TESTİ: uygulamanın GERÇEK istemcisi (`backupClient`) GERÇEK sunucuya (`node server/src/server.mjs`,
 * alt süreç, geçici dizin, 127.0.0.1) Node'un global fetch'iyle bağlanır. İki tarafı ayrı geliştiriciler yazdı;
 * bu test aralarındaki uyumu kanıtlar. Cihazdaki `expo/fetch` burada kullanılamaz (yerel modül).
 */
jest.setTimeout(30_000);

const nodeFetch: FetchLike = (url, request) => fetch(url, request);
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

let server: RunningBackupServer;
let tmp: ReturnType<typeof tempDir>;
let config: BackupClientConfig;

beforeAll(async () => {
  tmp = tempDir();
  server = await startBackupServer();
  config = { baseUrl: server.baseUrl, token: server.token, fetch: nodeFetch };
});
afterAll(async () => {
  await server?.stop();
  tmp?.remove();
});

async function expectCode(promise: Promise<unknown>, code: BackupErrorCode) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BackupError);
  expect((error as BackupError).code).toBe(code);
  expect(String(error)).not.toContain(server.token);
}

/** Uygulamanın gerçek şemasıyla, WAL modunda üretilmiş ve yükleme biçimine (18-19 = 1) getirilmiş baytlar. */
function appDbBytes(name: string, seed: number, migrations = MIGRATIONS.length) {
  const path = join(tmp.dir, `${name}.db`);
  createRealisticDbFile(path, { seed, migrations });
  const bytes = readBytes(path);
  forceRollbackJournal(bytes);
  return bytes;
}

test('sağlık: GET /health → 200 {"ok":true}', async () => {
  await expect(checkHealth(config)).resolves.toBeUndefined();
});

test('bağlantı sınama: doğru token → boş liste', async () => {
  await expect(testConnection(config)).resolves.toEqual([]);
});

test('bağlantı sınama: yanlış token → unauthorized', async () => {
  await expectCode(testConnection({ ...config, token: 'yanlis'.repeat(8) }), 'unauthorized');
});

describe('yükle → listele → indir', () => {
  let first: Uint8Array<ArrayBuffer>;
  let firstId: string;

  test('yükleme 201: id biçimi, bytes, sha, schemaVersion, appVersion', async () => {
    first = appDbBytes('ilk', 1);
    const before = Date.now();
    const result = await uploadBackup(config, first, { schemaVersion: MIGRATIONS.length, appVersion: '0.1.0' });
    firstId = result.id;
    expect(result.unchanged).toBe(false);
    expect(result.id).toMatch(/^\d{8}T\d{6}Z-[0-9a-f]{8}$/);
    expect(result.id.endsWith(sha(first).slice(0, 8))).toBe(true);
    expect(result.bytes).toBe(first.length);
    expect(result.sha256).toBe(sha(first));
    expect(result.schemaVersion).toBe(MIGRATIONS.length);
    expect(result.appVersion).toBe('0.1.0');
    expect(result.createdAtMs).toBeGreaterThanOrEqual(before - 1000);
    expect(result.createdAtMs).toBeLessThanOrEqual(Date.now() + 1000);
  });

  test('liste en yeni önce ve aynı alanlar', async () => {
    const list = await listBackups(config);
    expect(list[0]).toMatchObject({ id: firstId, bytes: first.length, sha256: sha(first), schemaVersion: MIGRATIONS.length });
  });

  test('id ile indirme: baytlar birebir, sunucunun bildirdiği sha doğru, doğrulama geçer', async () => {
    const downloaded = await downloadBackup(config, firstId);
    expect(downloaded.id).toBe(firstId);
    expect(downloaded.sha256).toBe(sha(first));
    expect(Buffer.from(downloaded.bytes).equals(Buffer.from(first))).toBe(true);
    expect(checkDownloadedBackup(downloaded.bytes, downloaded.sha256, MIGRATIONS.length)).toBeNull();
  });

  test('aynı içerik yeniden → 200 unchanged, aynı id, yeni yedek yok', async () => {
    const again = await uploadBackup(config, first, { schemaVersion: MIGRATIONS.length, appVersion: '0.1.0' });
    expect(again.unchanged).toBe(true);
    expect(again.id).toBe(firstId);
    expect((await listBackups(config)).filter((b) => b.id === firstId)).toHaveLength(1);
  });

  test('farklı içerik → yeni yedek, "latest" onu verir', async () => {
    const second = appDbBytes('ikinci', 2);
    const result = await uploadBackup(config, second, { schemaVersion: MIGRATIONS.length, appVersion: '0.1.0' });
    expect(result.unchanged).toBe(false);
    const latest = await downloadBackup(config, 'latest');
    expect(latest.id).toBe(result.id);
    expect(Buffer.from(latest.bytes).equals(Buffer.from(second))).toBe(true);
    expect((await listBackups(config)).map((b) => b.id).slice(0, 2)).toEqual([result.id, firstId]);
  });

  test('eski şema sürümlü yedek: schemaVersion listede ve indirmede korunur', async () => {
    const old = appDbBytes('eski', 3, 1);
    const result = await uploadBackup(config, old, { schemaVersion: 1, appVersion: '0.0.9' });
    expect(result.schemaVersion).toBe(1);
    const downloaded = await downloadBackup(config, result.id);
    expect(checkDownloadedBackup(downloaded.bytes, downloaded.sha256, MIGRATIONS.length)).toBeNull();
  });

  test('~2 MB veri tabanı (gzip\'li saklama) baytı baytına geri gelir', async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 123);
    big.set(appDbBytes('buyuk-taban', 4));
    big.set(randomBytes(big.length - 200_000), 200_000);
    const result = await uploadBackup(config, big, { schemaVersion: MIGRATIONS.length, appVersion: '0.1.0' });
    const downloaded = await downloadBackup(config, result.id);
    expect(downloaded.bytes.length).toBe(big.length);
    expect(sha(downloaded.bytes)).toBe(sha(big));
  });
});

describe('hata kodları uçtan uca', () => {
  test('olmayan (geçerli biçimli) id → not_found', async () => {
    await expectCode(downloadBackup(config, '20200101T000000Z-00000000'), 'not_found');
  });
  test('biçimsiz id → not_found', async () => {
    await expectCode(downloadBackup(config, 'yok'), 'not_found');
  });
  test('sqlite olmayan gövde → not_sqlite', async () => {
    await expectCode(
      uploadBackup(config, new TextEncoder().encode('bu bir veri tabanı değil, düz metin'), {
        schemaVersion: 3,
        appVersion: '0.1.0',
      }),
      'not_sqlite',
    );
  });
  test('boş gövde → empty', async () => {
    await expectCode(uploadBackup(config, new Uint8Array(0), { schemaVersion: 3, appVersion: '0.1.0' }), 'empty');
  });
  test('X-App-Version 64 karakter kabul, 65 karakter → invalid_header', async () => {
    const bytes = appDbBytes('surum', 5);
    await expect(uploadBackup(config, bytes, { schemaVersion: 3, appVersion: 'v'.repeat(64) })).resolves.toBeDefined();
    await expectCode(uploadBackup(config, bytes, { schemaVersion: 3, appVersion: 'v'.repeat(65) }), 'invalid_header');
  });
});

describe('adres', () => {
  // Yerel sunucu düz http'de; uygulama yalnız https kabul ettiği (Y-02) için normalleştirme ayrı sınanır, istemciye
  // taban adres doğrudan verilir.
  test('kullanıcının "/" ve boşlukla yazdığı adres normalleşir; normalleşmiş biçimdeki taban adresle her uç çalışır', async () => {
    expect(normalizeServerUrl('  https://www.subhanakbenli.com/betterwatch-api/ \n')).toBe(
      'https://www.subhanakbenli.com/betterwatch-api',
    );
    const typed = { ...config, baseUrl: server.baseUrl.replace(/\/+$/, '') };
    await checkHealth(typed);
    expect((await testConnection(typed)).length).toBeGreaterThan(0);
    expect((await downloadBackup(typed, 'latest')).bytes.length).toBeGreaterThan(0);
  });

  test('normalleştirilmemiş adres ("/" ile biten) istemciye verilirse uçlar bulunmaz → wrong_address', async () => {
    await expectCode(checkHealth({ ...config, baseUrl: `${server.baseUrl}/` }), 'wrong_address');
  });

  test('adres eksik (taban yol unutulmuş) → hata, veri gönderilmez', async () => {
    const error = await checkHealth({ ...config, baseUrl: server.origin }).then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(BackupError);
  });

  // Y-03 düzeldi.
  test('yanlış taban yol → wrong_address ("Adres yanlış"): sağlıkta ve bağlantı sınamasında', async () => {
    for (const baseUrl of [`${server.origin}/betterwatch`, `${server.baseUrl}/v1`, server.origin]) {
      await expectCode(checkHealth({ ...config, baseUrl }), 'wrong_address');
      await expectCode(testConnection({ ...config, baseUrl }), 'wrong_address');
    }
  });

  test('olmayan yedeği indirmek hâlâ not_found (adres değil, yedek yok)', async () => {
    await expectCode(downloadBackup(config, '20200101T000000Z-00000000'), 'not_found');
  });

  test('sunucu kapalı / port boş → unreachable', async () => {
    await expectCode(checkHealth({ ...config, baseUrl: 'http://127.0.0.1:1/betterwatch-api' }), 'unreachable');
  });
});

describe('ayrı sunucu örnekleri', () => {
  test('MAX_BYTES aşılınca → too_large (sunucu gövdeyi okumadan bağlantıyı kapatır)', async () => {
    const small = await startBackupServer({ maxBytes: 64 * 1024 });
    try {
      const big = new Uint8Array(1024 * 1024);
      big.set(appDbBytes('cok-buyuk', 6));
      await expectCode(
        uploadBackup({ ...config, baseUrl: small.baseUrl, token: small.token }, big, { schemaVersion: 3, appVersion: '0.1.0' }),
        'too_large',
      );
    } finally {
      await small.stop();
    }
  });

  test('10 yanlış token denemesinden sonra (doğru token\'la da) → rate_limited', async () => {
    const limited = await startBackupServer();
    try {
      const wrong = { ...config, baseUrl: limited.baseUrl, token: 'z'.repeat(48) };
      for (let i = 0; i < 10; i++) await expectCode(listBackups(wrong), 'unauthorized');
      await expectCode(listBackups({ ...wrong, token: limited.token }), 'rate_limited');
    } finally {
      await limited.stop();
    }
  });
});
