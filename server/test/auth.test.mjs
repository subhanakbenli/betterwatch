// Kimlik doğrulama ve başarısız deneme sınırı (saf fonksiyonlar + HTTP).
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { describe, it } from 'node:test';

import { createFailureLimiter, createTokenChecker } from '../src/auth.mjs';
import { auth, BASE, MINUTE, openServer, rawRequest, send, sqliteBody, TOKEN } from './helpers.mjs';

const LIMIT = { maxFailures: 10, windowMs: 10 * MINUTE, blockMs: 10 * MINUTE, maxEntries: 1000 };

describe('createTokenChecker', () => {
  const check = createTokenChecker(TOKEN);

  it('yalnız "Bearer <token>" kabul edilir', () => {
    assert.equal(check(`Bearer ${TOKEN}`), true);
  });

  it('biçim varyantları ve yakın token\'lar reddedilir', () => {
    const rejected = [
      undefined,
      '',
      'Bearer',
      'Bearer ',
      TOKEN,
      `bearer ${TOKEN}`,
      `BEARER ${TOKEN}`,
      `Bearer  ${TOKEN}`,
      `Bearer\t${TOKEN}`,
      `Bearer ${TOKEN} `,
      ` Bearer ${TOKEN}`,
      `Basic ${Buffer.from(`x:${TOKEN}`).toString('base64')}`,
      `Token ${TOKEN}`,
      `Bearer ${TOKEN.slice(0, -1)}`,
      `Bearer ${TOKEN}x`,
      `Bearer x${TOKEN}`,
      `Bearer ${TOKEN.slice(0, 32)}`,
      `Bearer ${TOKEN.toUpperCase()}`,
      `Bearer ${TOKEN}, Bearer ${TOKEN}`,
      `Bearer ${TOKEN}\n`,
      `Bearer "${TOKEN}"`,
      `Bearer ${'a'.repeat(100_000)}`,
    ];
    for (const value of rejected) assert.equal(check(value), false, JSON.stringify(value?.slice?.(0, 80)));
  });
});

describe('createFailureLimiter', () => {
  it('10. başarısızlıkta engellenir, engel tam 10 dk sürer', () => {
    const limiter = createFailureLimiter(LIMIT);
    const t0 = 1_000_000;
    for (let i = 0; i < 9; i++) limiter.recordFailure('ip', t0 + i);
    assert.equal(limiter.isBlocked('ip', t0 + 9), false);
    limiter.recordFailure('ip', t0 + 9);
    assert.equal(limiter.isBlocked('ip', t0 + 9), true);
    assert.equal(limiter.isBlocked('ip', t0 + 9 + 10 * MINUTE - 1), true);
    assert.equal(limiter.isBlocked('ip', t0 + 9 + 10 * MINUTE), false);
    assert.equal(limiter.isBlocked('baska', t0 + 9), false);
  });

  it('10 dk\'dan uzun aralığa yayılmış 10 başarısızlık engellemez; 10 dk içindekiler engeller', () => {
    const spread = createFailureLimiter(LIMIT);
    for (let i = 0; i < 9; i++) spread.recordFailure('ip', i);
    spread.recordFailure('ip', 10 * MINUTE + 1);
    assert.equal(spread.isBlocked('ip', 10 * MINUTE + 1), false);

    const dense = createFailureLimiter(LIMIT);
    for (let i = 0; i < 5; i++) dense.recordFailure('ip', i);
    for (let i = 0; i < 5; i++) dense.recordFailure('ip', 9 * MINUTE + i);
    assert.equal(dense.isBlocked('ip', 9 * MINUTE + 5), true);
  });

  it('bellek sınırlı: farklı anahtar sayısı ne olursa olsun en çok maxEntries kayıt', () => {
    const limiter = createFailureLimiter(LIMIT);
    for (let i = 0; i < 5000; i++) limiter.recordFailure(`ip-${i}`, 1000 + i);
    assert.ok(limiter.size() <= 1000, `size=${limiter.size()}`);
  });
});

describe('HTTP: kimlik doğrulama', () => {
  it('/health dışındaki tüm uçlar token ister: 401 unauthorized', async (t) => {
    const { port } = await openServer(t);
    const requests = [
      { method: 'GET', path: `${BASE}/v1/backups` },
      { method: 'PUT', path: `${BASE}/v1/backups`, body: sqliteBody(100) },
      { method: 'GET', path: `${BASE}/v1/backups/latest` },
      { method: 'GET', path: `${BASE}/v1/backups/20261128T101404Z-deadbeef` },
    ];
    let n = 0;
    for (const request of requests) {
      for (const headers of [{}, auth('yanlis-token'), { Authorization: `bearer ${TOKEN}` }, { Authorization: `Basic ${TOKEN}` }]) {
        const response = await send(port, { ...request, headers: { ...headers, 'Cf-Connecting-Ip': `198.51.100.${(n += 1)}` } });
        assert.equal(response.status, 401, `${request.method} ${request.path} ${JSON.stringify(headers)}`);
        assert.equal(response.json().error, 'unauthorized');
        assert.equal(response.headers['cache-control'], 'no-store');
      }
    }
  });

  it('HTTP düzeyinde varyantlar: sondaki boşluk HTTP gereği kırpılır (kabul); diğerleri 401; çok uzun başlık 431, süreç ayakta', async (t) => {
    const { port } = await openServer(t);
    const statusFor = async (headerLines) =>
      (await rawRequest(port, `GET ${BASE}/v1/backups HTTP/1.1\r\nHost: x\r\n${headerLines}Connection: close\r\n\r\n`)).status;
    // Başlık değerinin sonundaki boşluk (OWS) HTTP'de değerin parçası değildir; Node kırpar.
    assert.equal(await statusFor(`Authorization: Bearer ${TOKEN}   \r\n`), 200);
    assert.equal(await statusFor(`Authorization:    Bearer ${TOKEN}\r\n`), 200);
    assert.equal(await statusFor(`Authorization: Bearer  ${TOKEN}\r\n`), 401);
    assert.equal(await statusFor(`Authorization: Bearer\t${TOKEN}\r\n`), 401);
    assert.equal(await statusFor(`Authorization: bearer ${TOKEN}\r\n`), 401);
    assert.equal(await statusFor(`Authorization: Bearer \r\n`), 401);
    // Birden çok Authorization: Node ilkini kullanır; ikinci başlıktaki doğru token kapıyı açmaz.
    assert.equal(await statusFor(`Authorization: Bearer yanlis\r\nAuthorization: Bearer ${TOKEN}\r\n`), 401);
    assert.equal(await statusFor(`Authorization: Bearer ${'x'.repeat(8000)}\r\n`), 401);
    assert.equal(await statusFor(`Authorization: Bearer ${'x'.repeat(20_000)}\r\n`), 431);
    assert.equal((await send(port, { path: `${BASE}/health` })).status, 200);
  });
});

describe('HTTP: başarısız deneme sınırı', () => {
  const wrong = (ip) => ({ Authorization: 'Bearer yanlis', 'Cf-Connecting-Ip': ip });
  const right = (ip) => ({ ...auth(), 'Cf-Connecting-Ip': ip });
  const listWith = (port, headers) => send(port, { path: `${BASE}/v1/backups`, headers });

  it('aynı IP\'den 10 başarısızlık → 10 dk 429 (doğru token\'la bile); başka IP etkilenmez; süre dolunca açılır', async (t) => {
    const { port, clock } = await openServer(t);
    for (let i = 0; i < 10; i++) assert.equal((await listWith(port, wrong('203.0.113.5'))).status, 401);
    const blocked = await listWith(port, right('203.0.113.5'));
    assert.equal(blocked.status, 429);
    assert.equal(blocked.json().error, 'rate_limited');
    assert.equal(blocked.headers['cache-control'], 'no-store');
    // Yükleme ve indirme de engelli
    assert.equal((await send(port, { method: 'PUT', path: `${BASE}/v1/backups`, headers: right('203.0.113.5'), body: sqliteBody(100) })).status, 429);
    assert.equal((await send(port, { path: `${BASE}/v1/backups/latest`, headers: right('203.0.113.5') })).status, 429);
    // Başka IP
    assert.equal((await listWith(port, right('198.51.100.7'))).status, 200);
    // Sağlık uç noktası etkilenmez
    assert.equal((await send(port, { path: `${BASE}/health`, headers: { 'Cf-Connecting-Ip': '203.0.113.5' } })).status, 200);
    clock.advance(10 * MINUTE - 1);
    assert.equal((await listWith(port, right('203.0.113.5'))).status, 429);
    clock.advance(1);
    assert.equal((await listWith(port, right('203.0.113.5'))).status, 200);
  });

  it('9 başarısızlıktan sonra doğru token çalışır', async (t) => {
    const { port } = await openServer(t);
    for (let i = 0; i < 9; i++) await listWith(port, wrong('203.0.113.9'));
    assert.equal((await listWith(port, right('203.0.113.9'))).status, 200);
  });

  it('Cf-Connecting-Ip yoksa soket adresi kullanılır', async (t) => {
    const { port } = await openServer(t);
    for (let i = 0; i < 10; i++) await listWith(port, { Authorization: 'Bearer yanlis' });
    assert.equal((await listWith(port, auth())).status, 429);
  });

  it('SV-01 (kabul edilen varsayım): Cf-Connecting-Ip istemciden gelirse her istekte farklı değerle sınır atlatılır', async (t) => {
    // Sunucu bu başlığa koşulsuz güvenir. Yalnız Cloudflare başlığı ezdiği ve container'a başka yoldan
    // erişilemediği sürece güvenli. Bu test davranışı belgeler (yerel örnek, Cloudflare yok).
    const { port } = await openServer(t);
    for (let i = 0; i < 50; i++) assert.equal((await listWith(port, wrong(`192.0.2.${i}`))).status, 401);
    assert.equal((await listWith(port, right('192.0.2.200'))).status, 200);
  });

  it('SV-01 (kabul edilen varsayım): saldırgan kullanıcının IP\'sini başlıkla taklit edip onu 10 dk kilitleyebilir', async (t) => {
    const { port } = await openServer(t);
    const victim = '203.0.113.77';
    for (let i = 0; i < 10; i++) await listWith(port, wrong(victim));
    assert.equal((await listWith(port, right(victim))).status, 429);
  });

  it('engelliyken yapılan istekler engeli uzatmaz (10 dk, son denemeden değil ilk engelden sayılır)', async (t) => {
    const { port, clock } = await openServer(t);
    for (let i = 0; i < 10; i++) await listWith(port, wrong('203.0.113.10'));
    clock.advance(5 * MINUTE);
    for (let i = 0; i < 20; i++) assert.equal((await listWith(port, wrong('203.0.113.10'))).status, 429);
    clock.advance(5 * MINUTE);
    assert.equal((await listWith(port, right('203.0.113.10'))).status, 200);
  });
});

describe('HTTP: kimlik doğrulama başlıkları (2. tur)', () => {
  const listWith = (port, headers) => send(port, { path: `${BASE}/v1/backups`, headers });
  const wrong = (ip) => ({ Authorization: 'Bearer yanlis', 'Cf-Connecting-Ip': ip });

  it('401 yanıtında WWW-Authenticate: Bearer (token yok, yanlış token, yanlış şema; her uç)', async (t) => {
    const { port } = await openServer(t);
    for (const request of [
      { path: `${BASE}/v1/backups`, headers: {} },
      { path: `${BASE}/v1/backups`, headers: { Authorization: 'Bearer yanlis' } },
      { path: `${BASE}/v1/backups/latest`, headers: { Authorization: `Basic ${TOKEN}` } },
      { method: 'PUT', path: `${BASE}/v1/backups`, headers: {}, body: sqliteBody(100) },
    ]) {
      const response = await send(port, request);
      assert.equal(response.status, 401);
      assert.equal(response.headers['www-authenticate'], 'Bearer');
      assert.ok(!String(response.headers['www-authenticate']).includes(TOKEN));
    }
    // Başarılı yanıtta ve sağlık ucunda yok
    assert.equal((await listWith(port, auth())).headers['www-authenticate'], undefined);
    assert.equal((await send(port, { path: `${BASE}/health` })).headers['www-authenticate'], undefined);
  });

  it('429 yanıtında Retry-After: engelin kalan saniyesi (yukarı yuvarlanmış), zamanla azalır, sonunda engel kalkar', async (t) => {
    const { port, clock } = await openServer(t);
    const ip = '203.0.113.50';
    for (let i = 0; i < 10; i++) await listWith(port, wrong(ip));
    const retryAfter = async () => {
      const response = await listWith(port, { ...auth(), 'Cf-Connecting-Ip': ip });
      return response.status === 429 ? response.headers['retry-after'] : `durum ${response.status}`;
    };
    assert.equal(await retryAfter(), '600');
    clock.advance(1);
    assert.equal(await retryAfter(), '600'); // 599,999 sn → yukarı 600
    clock.advance(4 * MINUTE - 1);
    assert.equal(await retryAfter(), '360');
    clock.advance(6 * MINUTE - 1000);
    assert.equal(await retryAfter(), '1');
    clock.advance(999);
    assert.equal(await retryAfter(), '1'); // 1 ms kaldı
    clock.advance(1);
    assert.equal(await retryAfter(), 'durum 200');
  });

  it('Retry-After her zaman pozitif tam sayı saniye (HTTP delta-seconds)', async (t) => {
    const { port, clock } = await openServer(t);
    const ip = '203.0.113.51';
    for (let i = 0; i < 10; i++) await listWith(port, wrong(ip));
    for (let step = 0; step < 12; step++) {
      const response = await listWith(port, wrong(ip));
      assert.equal(response.status, 429);
      assert.match(response.headers['retry-after'], /^[1-9]\d*$/);
      clock.advance(49_999);
    }
  });
});
