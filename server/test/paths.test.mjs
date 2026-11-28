// Yol geçişi ve yol normalleştirme ile korumayı atlatma denemeleri.
// Kanıt yöntemi: veri dizininin DIŞINA (ve backups/ dışına) geçerli biçimli, gerçek yedek gibi görünen "tuzak" dosyalar
// konur; içlerinde GIZLI işareti var. Yol geçişi işe yarasaydı 200 ve bu işaret dönerdi.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';

import { BASE, openServer, rawRequest, sha256Hex, SQLITE_MAGIC, TOKEN, upload, sqliteBody } from './helpers.mjs';

const OUTSIDE_ID = '20260101T000000Z-deadbeef';
const DATA_ROOT_ID = '20260101T000000Z-cafebabe';

async function plantDecoy(dir, id, marker) {
  const body = Buffer.concat([SQLITE_MAGIC, Buffer.from(marker)]);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${id}.sqlite.gz`), gzipSync(body));
  const record = { id, createdAt: '2026-01-01T00:00:00.000Z', bytes: body.length, sha256: sha256Hex(body), schemaVersion: null, appVersion: null };
  await writeFile(join(dir, `${id}.json`), JSON.stringify(record));
}

async function openWithDecoys(t) {
  return openServer(t, {
    beforeStart: async ({ root, dataDir }) => {
      await plantDecoy(root, OUTSIDE_ID, 'GIZLI-VERI-DIZINI-DISINDA');
      await plantDecoy(dataDir, DATA_ROOT_ID, 'GIZLI-BACKUPS-DISINDA');
    },
  });
}

const get = (port, path, headers = `Authorization: Bearer ${TOKEN}\r\n`, method = 'GET') =>
  rawRequest(port, `${method} ${path} HTTP/1.1\r\nHost: x\r\n${headers}Connection: close\r\n\r\n`);

describe('Yol geçişi: GET /v1/backups/{id}', () => {
  it('geçersiz ya da yol geçişi içeren id → 404 not_found; veri dizini dışındaki dosya okunmaz', async (t) => {
    const { port } = await openWithDecoys(t);
    const real = (await upload(port, sqliteBody(300, 'gercek'))).json().id;
    const ids = [
      `..%2F${DATA_ROOT_ID}`,
      `..%2f${DATA_ROOT_ID}`,
      `..%2F..%2F${OUTSIDE_ID}`,
      `%2e%2e%2f${DATA_ROOT_ID}`,
      `%2E%2E%2F%2E%2E%2F${OUTSIDE_ID}`,
      `%252e%252e%252f${DATA_ROOT_ID}`,
      `..%5c${DATA_ROOT_ID}`,
      `..\\${DATA_ROOT_ID}`,
      `..\\..\\${OUTSIDE_ID}`,
      `${DATA_ROOT_ID}%00`,
      `${real}%00`,
      `${real}%00.json`,
      `${real}.json`,
      `${real}.sqlite.gz`,
      `${real}%20`,
      `${real}.`,
      `${real.toUpperCase()}`,
      '..',
      '.',
      '%2e%2e',
      '%2e',
      'LATEST',
      'latest.json',
      'latest%00',
      'a'.repeat(5000),
      `${'1'.repeat(8)}T${'1'.repeat(6)}Z-${'a'.repeat(9)}`,
      '%2Fetc%2Fpasswd',
      '..%2F..%2F..%2F..%2F..%2F..%2Fetc%2Fpasswd',
    ];
    for (const id of ids) {
      const response = await get(port, `${BASE}/v1/backups/${id}`);
      assert.equal(response.status, 404, `id=${id.slice(0, 60)} → ${response.statusLine}`);
      assert.equal(JSON.parse(response.body).error, 'not_found');
      assert.ok(!response.raw.includes('GIZLI'), `id=${id.slice(0, 60)} veri dışından okudu`);
      assert.ok(!response.raw.includes('SQLite format'), `id=${id.slice(0, 60)} bir yedek döndürdü`);
    }
  });

  it('ham yol segmentleri (.., //) yönlendirmeyi de geçemez', async (t) => {
    const { port } = await openWithDecoys(t);
    const paths = [
      `${BASE}/v1/backups/../${DATA_ROOT_ID}`,
      `${BASE}/v1/backups/../../${OUTSIDE_ID}`,
      `${BASE}/v1/backups/../../../../etc/passwd`,
      `${BASE}/v1/backups//${DATA_ROOT_ID}`,
      `${BASE}/v1/backups/./${DATA_ROOT_ID}`,
      `${BASE}/../${OUTSIDE_ID}`,
    ];
    for (const path of paths) {
      const response = await get(port, path);
      assert.equal(response.status, 404, `${path} → ${response.statusLine}`);
      assert.ok(!response.raw.includes('GIZLI'));
    }
  });

  it('null bayt içeren ham istek satırı süreci çökertmez (Node 400 döner)', async (t) => {
    const { port } = await openWithDecoys(t);
    const response = await get(port, `${BASE}/v1/backups/${DATA_ROOT_ID}\0.json`);
    assert.ok(response.status === 400 || response.status === 404, response.statusLine);
    assert.equal((await get(port, `${BASE}/health`, '')).status, 200);
  });
});

describe('Yol normalleştirme ile kimlik doğrulamayı atlatma', () => {
  it('kimlik doğrulamasız hiçbir varyant liste/yedek döndürmez', async (t) => {
    const { port } = await openWithDecoys(t);
    await upload(port, sqliteBody(300, 'liste'));
    const paths = [
      `${BASE}//v1/backups`,
      `${BASE}///v1/backups`,
      '/BETTERWATCH-API/v1/backups',
      `${BASE}/V1/backups`,
      `${BASE}/v1/Backups`,
      `${BASE}/../betterwatch-api/v1/backups`,
      `${BASE}/./v1/backups`,
      `${BASE}/v1/./backups`,
      `${BASE}/v1%2fbackups`,
      `${BASE}%2fv1%2fbackups`,
      `${BASE}%2Fv1%2Fbackups`,
      `${BASE}/v1/backups/`,
      `${BASE}/v1/backups/.`,
      `${BASE}/v1/backups;x`,
      `${BASE}/v1/backups%00`,
      `${BASE}/health/../v1/backups`,
      `${BASE}/health/..%2fv1/backups`,
      `${BASE}/health%2f..%2fv1/backups/latest`,
      `//betterwatch-api/v1/backups`,
      `/betterwatch-api%2Fv1/backups/latest`,
      `http://x${BASE}/v1/backups`,
      `http://x${BASE}/v1/backups/latest`,
    ];
    for (const path of paths) {
      const response = await get(port, path, '');
      assert.notEqual(response.status, 200, `${path} kimliksiz 200 döndü`);
      assert.ok(!response.body.includes('"backups"'), `${path} liste sızdırdı`);
      assert.ok(!response.raw.includes('SQLite format'), `${path} yedek sızdırdı`);
    }
  });

  it('sorgu dizgesi korumayı kaldırmaz: kimliksiz 401, kimlikli 200', async (t) => {
    const { port } = await openWithDecoys(t);
    assert.equal((await get(port, `${BASE}/v1/backups?x=1`, '')).status, 401);
    assert.equal((await get(port, `${BASE}/v1/backups?token=${TOKEN}`, '')).status, 401);
    assert.equal((await get(port, `${BASE}/v1/backups?/health`, '')).status, 401);
    assert.equal((await get(port, `${BASE}/v1/backups/latest?x=/health`, '')).status, 401);
    assert.equal((await get(port, `${BASE}/v1/backups?x=1`)).status, 200);
  });

  it('yöntem × yol: kimlik doğrulamasız 2xx yalnız GET/HEAD /health', async (t) => {
    const { port } = await openWithDecoys(t);
    const record = (await upload(port, sqliteBody(300, 'matris'))).json();
    const paths = [`${BASE}/health`, `${BASE}/v1/backups`, `${BASE}/v1/backups/latest`, `${BASE}/v1/backups/${record.id}`, BASE, `${BASE}/`];
    const methods = ['GET', 'HEAD', 'PUT', 'POST', 'DELETE', 'PATCH', 'OPTIONS', 'TRACE'];
    for (const path of paths) {
      for (const method of methods) {
        const response = await get(port, path, 'Content-Length: 0\r\n', method);
        const ok = response.status >= 200 && response.status < 300;
        const allowed = path === `${BASE}/health` && (method === 'GET' || method === 'HEAD');
        assert.equal(ok, allowed, `${method} ${path} → ${response.statusLine}`);
      }
    }
  });
});
