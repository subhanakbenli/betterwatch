// Günlük: token, gövde ve IP'nin kendisi asla görünmez; IP yerine süreç başına anahtarlı kısa özet yazılır.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { auth, BASE, openServer, send, sha256Hex, SQLITE_MAGIC, TOKEN, upload } from './helpers.mjs';
import { Buffer } from 'node:buffer';

const BODY_MARKER = 'GOVDE-ISARETI-7f3a9c';
const WRONG_TOKEN = 'YANLIS-TOKEN-ISARETI-1b2c3d4e5f60718293a4b5c6d7e8f9';
const IP_A = '203.0.113.77';
const IP_B = '203.0.113.88';

describe('Günlük içeriği', () => {
  it('token, yanlış token, gövde ve IP adresleri günlükte yok; olaylar ve özetler var', async (t) => {
    const { port, logs } = await openServer(t);
    const body = Buffer.concat([SQLITE_MAGIC, Buffer.from(`${BODY_MARKER} kisisel saglik verisi`)]);
    const created = await upload(port, body, { 'Cf-Connecting-Ip': IP_A, 'X-App-Version': '1.0' });
    assert.equal(created.status, 201);
    await send(port, { path: `${BASE}/v1/backups`, headers: { Authorization: `Bearer ${WRONG_TOKEN}`, 'Cf-Connecting-Ip': IP_B } });
    await send(port, { path: `${BASE}/v1/backups?token=${TOKEN}&q=${BODY_MARKER}`, headers: { ...auth(), 'Cf-Connecting-Ip': IP_A } });
    await send(port, { path: `${BASE}/v1/backups/latest`, headers: { ...auth(), 'Cf-Connecting-Ip': IP_A } });
    await send(port, { path: `${BASE}/v1/backups`, headers: auth() }); // soket adresi 127.0.0.1
    await upload(port, Buffer.from(`${BODY_MARKER} sqlite degil`), { 'Cf-Connecting-Ip': IP_A });

    const text = JSON.stringify(logs);
    for (const secret of [TOKEN, WRONG_TOKEN, BODY_MARKER, 'SQLite format', 'kisisel', IP_A, IP_B, '127.0.0.1', '::ffff:']) {
      assert.ok(!text.includes(secret), `günlükte "${secret.slice(0, 20)}" var`);
    }
    // Token'ın parçası da yok (ör. ilk 16 karakter)
    assert.ok(!text.includes(TOKEN.slice(0, 16)));

    const requests = logs.filter((entry) => entry.event === 'request' || entry.event?.startsWith('backup_'));
    assert.ok(requests.length >= 6);
    for (const entry of logs) if ('ip' in entry) assert.match(entry.ip, /^[0-9a-f]{8}$/);
    const digestsOf = (status) => new Set(logs.filter((entry) => entry.status === status).map((entry) => entry.ip));
    const created201 = logs.find((entry) => entry.status === 201);
    assert.equal(created201.event, 'backup_created');
    assert.equal(created201.id, created.json().id);
    const unauthorized = logs.find((entry) => entry.status === 401);
    assert.ok(unauthorized, '401 denemeleri günlüğe yazılmalı');
    assert.notEqual(unauthorized.ip, created201.ip, 'farklı IP → farklı özet');
    assert.ok(digestsOf(200).has(created201.ip), 'aynı IP → aynı özet');
    // Özet, IP'nin düz sha256'sı değil (sözlük saldırısıyla geri çevrilemesin diye anahtarlı)
    assert.notEqual(created201.ip, sha256Hex(IP_A).slice(0, 8));
  });

  it('IP özeti süreç (sunucu örneği) başına değişir', async (t) => {
    const first = await openServer(t);
    const second = await openServer(t);
    for (const { port } of [first, second]) await send(port, { path: `${BASE}/v1/backups`, headers: { 'Cf-Connecting-Ip': IP_A } });
    assert.notEqual(first.logs[0].ip, second.logs[0].ip);
  });

  it('başarılı sağlık denetimi yazılmaz, başarısız/yanlış yöntemli olan yazılır', async (t) => {
    const { port, logs } = await openServer(t);
    await send(port, { path: `${BASE}/health` });
    await send(port, { method: 'HEAD', path: `${BASE}/health` });
    assert.equal(logs.length, 0);
    await send(port, { method: 'POST', path: `${BASE}/health` });
    assert.equal(logs.length, 1);
    assert.equal(logs[0].status, 405);
  });
});

describe('Günlükte yol uzunluğu (2. tur)', () => {
  it('çok uzun yol günlüğe en çok 200 karakter yazılır; yanıt yine 404', async (t) => {
    const { port, logs } = await openServer(t);
    const longPath = `${BASE}/v1/backups/${'x'.repeat(6000)}`;
    const response = await send(port, { path: longPath, headers: auth() });
    assert.equal(response.status, 404);
    const unknown = await send(port, { path: `/${'y'.repeat(7000)}` });
    assert.equal(unknown.status, 404);
    const entries = logs.filter((entry) => entry.event === 'request');
    assert.ok(entries.length >= 2);
    for (const entry of entries) assert.ok(entry.path.length <= 200, `yol ${entry.path.length} karakter`);
    assert.equal(entries.find((entry) => entry.path.startsWith(`${BASE}/v1/backups/x`)).path, longPath.slice(0, 200));
  });

  it('sorgu dizgesi (token içerebilir) günlüğe hiç yazılmaz, kısaltmayla da sızmaz', async (t) => {
    const { port, logs } = await openServer(t);
    await send(port, { path: `${BASE}/v1/backups?t=${TOKEN}`, headers: auth() });
    const text = JSON.stringify(logs);
    assert.ok(!text.includes(TOKEN.slice(0, 12)));
    assert.ok(!text.includes('?t='));
  });
});
