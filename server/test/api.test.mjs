// API sözleşmesi: sağlık, yükleme, liste, indirme, hata kodları, ortak başlıklar.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawErrorResponse } from '../src/http.mjs';
import { auth, BASE, listDir, MINUTE, openServer, rawRequest, send, sha256Hex, SQLITE_MAGIC, sqliteBody, TOKEN, upload } from './helpers.mjs';

const ERROR_STATUS = { unauthorized: 401, not_found: 404, method_not_allowed: 405, too_large: 413, empty: 400, not_sqlite: 400, invalid_header: 400, internal: 500 };

function assertCommonHeaders(response) {
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
}

function assertError(response, code) {
  assert.equal(response.status, ERROR_STATUS[code], `durum (${code}): ${response.body}`);
  assertCommonHeaders(response);
  assert.match(response.headers['content-type'], /^application\/json/);
  const body = response.json();
  assert.equal(body.error, code);
  assert.equal(typeof body.message, 'string');
  assert.ok(body.message.length > 0);
  assert.deepEqual(Object.keys(body).sort(), ['error', 'message']);
}

const list = (port) => send(port, { path: `${BASE}/v1/backups`, headers: auth() });
const download = (port, id) => send(port, { path: `${BASE}/v1/backups/${id}`, headers: auth() });

describe('GET /health', () => {
  it('kimlik doğrulamasız 200 {"ok":true}, no-store, JSON', async (t) => {
    const { port } = await openServer(t);
    const response = await send(port, { path: `${BASE}/health` });
    assert.equal(response.status, 200);
    assert.deepEqual(response.json(), { ok: true });
    assertCommonHeaders(response);
    assert.match(response.headers['content-type'], /^application\/json/);
  });

  it('yanlış token gönderilse de 200 (sağlık kimlik doğrulamaz)', async (t) => {
    const { port } = await openServer(t);
    const response = await send(port, { path: `${BASE}/health`, headers: auth('yanlis') });
    assert.equal(response.status, 200);
  });

  it('taban yolsuz /health → 404 (BASE_PATH uygulanır)', async (t) => {
    const { port } = await openServer(t);
    assertError(await send(port, { path: '/health' }), 'not_found');
  });

  it('BASE_PATH boşsa kökten çalışır', async (t) => {
    const { port } = await openServer(t, { basePath: '' });
    assert.equal((await send(port, { path: '/health' })).status, 200);
    assert.equal((await send(port, { path: '/v1/backups', headers: auth() })).status, 200);
  });
});

describe('PUT /v1/backups', () => {
  it('201 ve kayıt: id = YYYYMMDDTHHMMSSZ-<sha ilk 8> (UTC), alanlar doğru', async (t) => {
    const { port } = await openServer(t);
    const body = sqliteBody(5000, 'ilk');
    const response = await upload(port, body, { 'X-Schema-Version': '7', 'X-App-Version': '1.2.3 (45)' });
    assert.equal(response.status, 201);
    assertCommonHeaders(response);
    const sha = sha256Hex(body);
    // FIXED_NOW = 2026-11-28T10:14:04.123Z
    assert.deepEqual(response.json(), {
      id: `20261128T101404Z-${sha.slice(0, 8)}`,
      createdAt: '2026-11-28T10:14:04.123Z',
      bytes: 5000,
      sha256: sha,
      schemaVersion: 7,
      appVersion: '1.2.3 (45)',
    });
  });

  it('başlıklar yoksa schemaVersion ve appVersion null', async (t) => {
    const { port } = await openServer(t);
    const response = await upload(port, sqliteBody(100, 'b'));
    assert.equal(response.status, 201);
    const record = response.json();
    assert.equal(record.schemaVersion, null);
    assert.equal(record.appVersion, null);
  });

  it('yalnız 16 baytlık sqlite başlığı geçerli bir gövdedir', async (t) => {
    const { port } = await openServer(t);
    const response = await upload(port, Buffer.from(SQLITE_MAGIC));
    assert.equal(response.status, 201);
    assert.equal(response.json().bytes, 16);
  });

  it('chunked gövde de kabul edilir ve bayt bayt aynı geri gelir', async (t) => {
    const { port } = await openServer(t);
    const body = sqliteBody(70_000, 'parca');
    const response = await send(port, {
      method: 'PUT',
      path: `${BASE}/v1/backups`,
      headers: auth(),
      chunks: [body.subarray(0, 7), body.subarray(7, 20), body.subarray(20)],
    });
    assert.equal(response.status, 201);
    const fetched = await download(port, response.json().id);
    assert.ok(fetched.body.equals(body));
  });

  it('içerik en son yedekle aynıysa 200 + aynı kayıt + unchanged:true; diskte yeni dosya yok', async (t) => {
    const { port, dataDir, clock } = await openServer(t);
    const body = sqliteBody(3000, 'ayni');
    const first = await upload(port, body, { 'X-Schema-Version': '3' });
    assert.equal(first.status, 201);
    const filesBefore = await listDir(join(dataDir, 'backups'));
    clock.advance(5 * MINUTE);
    const second = await upload(port, body, { 'X-Schema-Version': '4', 'X-App-Version': 'baska' });
    assert.equal(second.status, 200);
    assertCommonHeaders(second);
    assert.deepEqual(second.json(), { ...first.json(), unchanged: true });
    assert.deepEqual(await listDir(join(dataDir, 'backups')), filesBefore);
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
    assert.equal((await list(port)).json().backups.length, 1);
  });

  it('en son değil daha eski bir yedekle aynı içerik → yeni yedek (201)', async (t) => {
    const { port, clock } = await openServer(t);
    const a = sqliteBody(1000, 'A');
    const b = sqliteBody(1000, 'B');
    assert.equal((await upload(port, a)).status, 201);
    clock.advance(MINUTE);
    assert.equal((await upload(port, b)).status, 201);
    clock.advance(MINUTE);
    assert.equal((await upload(port, a)).status, 201);
    assert.equal((await list(port)).json().backups.length, 3);
  });

  it('boş gövde → 400 empty (Content-Length: 0 ve chunked)', async (t) => {
    const { port, dataDir } = await openServer(t);
    assertError(await upload(port, Buffer.alloc(0)), 'empty');
    assertError(await send(port, { method: 'PUT', path: `${BASE}/v1/backups`, headers: auth(), chunks: [] }), 'empty');
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
    assert.deepEqual(await listDir(join(dataDir, 'backups')), []);
  });

  it('sqlite olmayan gövde → 400 not_sqlite', async (t) => {
    const { port, dataDir } = await openServer(t);
    const cases = [
      Buffer.from('bu bir veri tabanı değil ama 16 bayttan uzun'),
      Buffer.from('SQLite format 3 '), // \0 yerine boşluk
      Buffer.from('SQLite format 3', 'latin1'), // 15 bayt
      Buffer.from('sqlite format 3\0xxxxxxxx', 'latin1'), // küçük harf
      Buffer.from([0x1f, 0x8b, 0x08, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), // gzip
      Buffer.from('S'),
    ];
    for (const body of cases) assertError(await upload(port, body), 'not_sqlite');
    // Başlık iki parçaya bölünmüş ve bozuk (chunked)
    assertError(await send(port, { method: 'PUT', path: `${BASE}/v1/backups`, headers: auth(), chunks: ['SQLite for', 'mat 4\0 ve devamı'] }), 'not_sqlite');
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
    assert.deepEqual(await listDir(join(dataDir, 'backups')), []);
  });

  it('X-Schema-Version 32 bit tam sayı değilse 400 invalid_header; sınır değerler geçerli', async (t) => {
    const { port, clock } = await openServer(t);
    for (const value of ['abc', '1.5', '1e3', '0x10', '2147483648', '-2147483649', '99999999999', '', '+5', '5a', '1 2']) {
      assertError(await upload(port, sqliteBody(100, `x${value}`), { 'X-Schema-Version': value }), 'invalid_header');
    }
    for (const [index, value] of ['2147483647', '-2147483648', '0', '42'].entries()) {
      clock.advance(1000);
      const response = await upload(port, sqliteBody(100, `ok${index}`), { 'X-Schema-Version': value });
      assert.equal(response.status, 201, `"${value}" geçerli olmalı`);
      assert.equal(response.json().schemaVersion, Number(value));
    }
  });

  it('X-App-Version boşsa ya da 64 karakterden uzunsa 400 invalid_header; 1 ve 64 karakter geçerli', async (t) => {
    const { port, clock } = await openServer(t);
    assertError(await upload(port, sqliteBody(100, 'e'), { 'X-App-Version': '' }), 'invalid_header');
    assertError(await upload(port, sqliteBody(100, 'f'), { 'X-App-Version': 'v'.repeat(65) }), 'invalid_header');
    assert.equal((await upload(port, sqliteBody(100, 'g'), { 'X-App-Version': 'v' })).status, 201);
    clock.advance(1000);
    const long = await upload(port, sqliteBody(100, 'h'), { 'X-App-Version': 'v'.repeat(64) });
    assert.equal(long.status, 201);
    assert.equal(long.json().appVersion, 'v'.repeat(64));
  });

  it('maxBytes: tam sınır kabul, 1 bayt fazlası 413 too_large (Content-Length ve chunked); iz kalmaz', async (t) => {
    const { port, dataDir } = await openServer(t, { maxBytes: 4096 });
    assertError(await upload(port, sqliteBody(4097, 'buyuk')), 'too_large');
    const big = sqliteBody(5000, 'buyuk-parca');
    assertError(await send(port, { method: 'PUT', path: `${BASE}/v1/backups`, headers: auth(), chunks: [big.subarray(0, 4000), big.subarray(4000)] }), 'too_large');
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
    assert.deepEqual(await listDir(join(dataDir, 'backups')), []);
    const exact = await upload(port, sqliteBody(4096, 'tam'));
    assert.equal(exact.status, 201);
    assert.equal(exact.json().bytes, 4096);
  });

  it('Content-Length maxBytes\'tan büyükse gövde beklenmeden 413 döner', async (t) => {
    const { port } = await openServer(t, { maxBytes: 4096 });
    // 10 MB bildirip yalnız 16 bayt gönderiyoruz: sunucu gövdeyi beklerse yanıt gelmez.
    const response = await rawRequest(
      port,
      `PUT ${BASE}/v1/backups HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${TOKEN}\r\nContent-Length: 10485760\r\n\r\nSQLite format 3\0`,
      2000,
    );
    assert.equal(response.status, 413);
    assert.equal(JSON.parse(response.body).error, 'too_large');
  });
});

describe('GET /v1/backups', () => {
  it('boşken {"backups":[]}', async (t) => {
    const { port } = await openServer(t);
    const response = await list(port);
    assert.equal(response.status, 200);
    assertCommonHeaders(response);
    assert.deepEqual(response.json(), { backups: [] });
  });

  it('en yeni önce; kayıtlar yükleme yanıtlarıyla aynı', async (t) => {
    const { port, clock } = await openServer(t);
    const records = [];
    for (const seed of ['1', '2', '3']) {
      records.push((await upload(port, sqliteBody(500, seed))).json());
      clock.advance(7 * MINUTE);
    }
    assert.deepEqual((await list(port)).json(), { backups: records.reverse() });
  });
});

describe('GET /v1/backups/{id|latest}', () => {
  it('ham baytlar bayt bayt aynı; X-Backup-* başlıkları', async (t) => {
    const { port } = await openServer(t);
    const body = sqliteBody(123_457, 'indir');
    const record = (await upload(port, body, { 'X-Schema-Version': '-12' })).json();
    const response = await download(port, record.id);
    assert.equal(response.status, 200);
    assertCommonHeaders(response);
    assert.ok(response.body.equals(body));
    assert.equal(response.headers['content-type'], 'application/octet-stream');
    assert.equal(response.headers['content-length'], String(body.length));
    assert.equal(response.headers['x-backup-id'], record.id);
    assert.equal(response.headers['x-backup-sha256'], sha256Hex(body));
    assert.equal(response.headers['x-backup-created-at'], '2026-11-28T10:14:04.123Z');
    assert.equal(response.headers['x-backup-schema-version'], '-12');
  });

  it('schemaVersion yoksa X-Backup-Schema-Version başlığı da yok', async (t) => {
    const { port } = await openServer(t);
    const record = (await upload(port, sqliteBody(200, 's'))).json();
    const response = await download(port, record.id);
    assert.equal(response.status, 200);
    assert.equal(response.headers['x-backup-schema-version'], undefined);
  });

  it('latest en yeni yedeği verir', async (t) => {
    const { port, clock } = await openServer(t);
    await upload(port, sqliteBody(200, 'eski'));
    clock.advance(MINUTE);
    const newest = sqliteBody(200, 'yeni');
    const record = (await upload(port, newest)).json();
    const response = await download(port, 'latest');
    assert.equal(response.status, 200);
    assert.equal(response.headers['x-backup-id'], record.id);
    assert.ok(response.body.equals(newest));
  });

  it('yokken latest → 404; biçimi geçerli ama olmayan id → 404 not_found', async (t) => {
    const { port } = await openServer(t);
    assertError(await download(port, 'latest'), 'not_found');
    assertError(await download(port, '20261128T101404Z-deadbeef'), 'not_found');
  });
});

describe('Bilinmeyen yollar ve yöntemler', () => {
  it('bilinmeyen yol 404 not_found', async (t) => {
    const { port } = await openServer(t);
    for (const path of [BASE, `${BASE}/`, `${BASE}/v1`, `${BASE}/v2/backups`, `${BASE}/v1/backups/x/y`, '/', '/v1/backups']) {
      assertError(await send(port, { path, headers: auth() }), 'not_found');
    }
  });

  it('yanlış yöntem 405 method_not_allowed + Allow; silme ucu yok (dosya yerinde kalır)', async (t) => {
    const { port, dataDir } = await openServer(t);
    const record = (await upload(port, sqliteBody(200, 'silinmez'))).json();
    const cases = [
      ['DELETE', `${BASE}/v1/backups/${record.id}`, 'GET'],
      ['PUT', `${BASE}/v1/backups/${record.id}`, 'GET'],
      ['POST', `${BASE}/v1/backups`, 'GET, PUT'],
      ['DELETE', `${BASE}/v1/backups`, 'GET, PUT'],
      ['PATCH', `${BASE}/v1/backups`, 'GET, PUT'],
      ['POST', `${BASE}/health`, 'GET, HEAD'],
    ];
    for (const [method, path, allow] of cases) {
      const response = await send(port, { method, path, headers: auth() });
      assertError(response, 'method_not_allowed');
      assert.equal(response.headers.allow, allow, `${method} ${path}`);
    }
    assert.equal((await download(port, record.id)).status, 200);
    assert.equal((await listDir(join(dataDir, 'backups'))).length, 2);
  });
});

describe('Hata yanıtlarında sızıntı yok', () => {
  it('500 internal: gövdede dosya yolu, hata kodu ya da yığın izi yok', { skip: process.getuid?.() === 0 ? 'root ile chmod engellemez' : false }, async (t) => {
    const { port, dataDir, logs } = await openServer(t);
    const backups = join(dataDir, 'backups');
    await chmod(backups, 0o000);
    try {
      const response = await list(port);
      assertError(response, 'internal');
      const text = response.body.toString();
      assert.ok(!text.includes(dataDir), 'veri yolu sızmamalı');
      assert.ok(!/EACCES|errno|\bat \w|\.mjs/.test(text), text);
    } finally {
      await chmod(backups, 0o755);
    }
    // Ayrıntı yalnız günlüğe gider
    assert.ok(logs.some((entry) => entry.status === 500 && typeof entry.error === 'string'));
  });
});

describe('Node\'un kendi ürettiği hata yanıtları (SV-04 düzeldi)', () => {
  /** Ham yanıtın ortak başlıkları, JSON gövdesi ve Content-Length'in gövdeyle tutarlılığı. */
  function assertRawError(response, status, code) {
    assert.equal(response.status, status, response.statusLine);
    assert.equal(response.headers['cache-control'], 'no-store', `${status}: Cache-Control`);
    assert.equal(response.headers['x-content-type-options'], 'nosniff', `${status}: nosniff`);
    assert.match(response.headers['content-type'] ?? '', /^application\/json/, `${status}: Content-Type`);
    assert.equal(response.headers.connection, 'close');
    assert.equal(Number(response.headers['content-length']), Buffer.byteLength(response.body, 'latin1'));
    const body = JSON.parse(Buffer.from(response.body, 'latin1').toString('utf8'));
    assert.deepEqual(Object.keys(body).sort(), ['error', 'message']);
    assert.equal(body.error, code);
    assert.ok(body.message.length > 0);
  }

  it('çok büyük başlık → 431 headers_too_large, no-store + nosniff + JSON', async (t) => {
    const { port } = await openServer(t);
    const response = await rawRequest(port, `GET ${BASE}/health HTTP/1.1\r\nHost: x\r\nX-Dolgu: ${'a'.repeat(20_000)}\r\n\r\n`);
    assertRawError(response, 431, 'headers_too_large');
  });

  it('bozuk başlık adı, bozuk istek satırı, bozuk Content-Length → 400 bad_request; süreç ayakta', async (t) => {
    const { port } = await openServer(t);
    for (const text of [
      `GET ${BASE}/health HTTP/1.1\r\nHost: x\r\nBozuk Baslik: 1\r\n\r\n`,
      'MERHABA DUNYA\r\n\r\n',
      `PUT ${BASE}/v1/backups HTTP/1.1\r\nHost: x\r\nContent-Length: on\r\n\r\n`,
      `GET ${BASE}/health HTTP/1.1\r\nHost: x\r\nContent-Length: 1\r\nContent-Length: 2\r\n\r\n`,
    ]) {
      assertRawError(await rawRequest(port, text), 400, 'bad_request');
    }
    assert.equal((await send(port, { path: `${BASE}/health` })).status, 200);
  });

  it('kimlik doğrulamasız bozuk istek token ya da yol yankılamaz', async (t) => {
    const { port } = await openServer(t);
    const response = await rawRequest(port, `GET ${BASE}/v1/backups?gizli=${TOKEN} HTTP/1.1\r\nAuthorization: Bearer ${TOKEN}\r\nBozuk Baslik: 1\r\n\r\n`);
    assert.equal(response.status, 400);
    assert.ok(!response.raw.includes(TOKEN));
    assert.ok(!response.raw.includes('gizli'));
  });

  it('408 request_timeout yanıtı da aynı biçimde kurulur (zaman aşımı 30 sn sürdüğü için yanıt kurucusu doğrudan)', async () => {
    const raw = rawErrorResponse('request_timeout');
    const [head, body] = raw.split('\r\n\r\n');
    assert.match(head, /^HTTP\/1\.1 408 Request Timeout\r\n/);
    assert.match(head, /\r\nCache-Control: no-store/);
    assert.match(head, /\r\nX-Content-Type-Options: nosniff/);
    assert.match(head, new RegExp(`\\r\\nContent-Length: ${Buffer.byteLength(body)}`));
    assert.equal(JSON.parse(body).error, 'request_timeout');
  });
});
