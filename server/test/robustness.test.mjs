// Dayanıklılık: bozuk disk durumu, yarım yüklemeler, eşzamanlılık, zarif kapanış, kaynak tüketimi.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdir, readFile, symlink, utimes, writeFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';

import { auth, BASE, DAY, FIXED_NOW, listDir, MINUTE, openServer, send, sha256Hex, sleep, SQLITE_MAGIC, sqliteBody, TOKEN, upload } from './helpers.mjs';

const list = async (port) => (await send(port, { path: `${BASE}/v1/backups`, headers: auth() })).json().backups;
const health = async (port) => (await send(port, { path: `${BASE}/health` })).status;

function metaFor(id, body, overrides = {}) {
  return JSON.stringify({ id, createdAt: '2026-11-01T00:00:00.000Z', bytes: body.length, sha256: sha256Hex(body), schemaVersion: null, appVersion: null, ...overrides });
}

/** Ham soketle PUT başlatır; `write` ile gövde parçası yollanır, `response` yanıtı (durum satırı + gövde) verir. */
function openUploadSocket(port, headers) {
  const socket = connect(port, '127.0.0.1');
  const parts = [];
  socket.on('data', (part) => parts.push(part));
  socket.on('error', () => {});
  const closed = new Promise((resolve) => socket.on('close', resolve));
  const head = Object.entries({ Host: 'x', ...headers }).map(([key, value]) => `${key}: ${value}\r\n`).join('');
  socket.write(`PUT ${BASE}/v1/backups HTTP/1.1\r\n${head}\r\n`);
  return {
    socket,
    closed,
    write: (data) => new Promise((resolve) => socket.write(data, () => resolve())),
    text: () => Buffer.concat(parts).toString('latin1'),
    async response(timeoutMs = 5000) {
      const deadline = Date.now() + timeoutMs;
      while (!/\r\n\r\n/.test(this.text()) || !this.text().includes('}')) {
        if (Date.now() > deadline) return this.text();
        await sleep(10);
      }
      return this.text();
    },
  };
}

describe('Bozuk ya da yabancı disk içeriği', () => {
  it('bozuk/eksik/uyumsuz meta dosyalı yedekler listede atlanır, indirilemez; süreç çökmez', async (t) => {
    const body = Buffer.concat([SQLITE_MAGIC, Buffer.from('saglam')]);
    const good = '20261101T000000Z-00000001';
    const cases = {
      '20261101T000000Z-00000002': '{bozuk json',
      '20261101T000000Z-00000003': '',
      '20261101T000000Z-00000004': 'null',
      '20261101T000000Z-00000005': '[]',
      '20261101T000000Z-00000006': metaFor('20261101T000000Z-99999999', body), // dosya adıyla uyuşmayan id
      '20261101T000000Z-00000007': metaFor('20261101T000000Z-00000007', body, { bytes: -1 }),
      '20261101T000000Z-00000008': metaFor('20261101T000000Z-00000008', body, { sha256: 'xyz' }),
      '20261101T000000Z-00000009': metaFor('20261101T000000Z-00000009', body, { createdAt: 'dün' }),
      '20261101T000000Z-0000000a': JSON.stringify({ id: '20261101T000000Z-0000000a' }),
    };
    const { port, logs } = await openServer(t, {
      beforeStart: async ({ dataDir }) => {
        const dir = join(dataDir, 'backups');
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, `${good}.sqlite.gz`), gzipSync(body));
        await writeFile(join(dir, `${good}.json`), metaFor(good, body));
        for (const [id, meta] of Object.entries(cases)) {
          await writeFile(join(dir, `${id}.sqlite.gz`), gzipSync(body));
          await writeFile(join(dir, `${id}.json`), meta);
        }
        // Meta var, veri yok / veri var, meta yok
        await writeFile(join(dir, '20261101T000000Z-0000000b.json'), metaFor('20261101T000000Z-0000000b', body));
        await writeFile(join(dir, '20261101T000000Z-0000000c.sqlite.gz'), gzipSync(body));
      },
    });
    assert.deepEqual((await list(port)).map((record) => record.id), [good]);
    for (const id of [...Object.keys(cases), '20261101T000000Z-0000000b', '20261101T000000Z-0000000c']) {
      assert.equal((await send(port, { path: `${BASE}/v1/backups/${id}`, headers: auth() })).status, 404, id);
    }
    assert.equal((await send(port, { path: `${BASE}/v1/backups/${good}`, headers: auth() })).status, 200);
    assert.equal((await send(port, { path: `${BASE}/v1/backups/latest`, headers: auth() })).headers['x-backup-id'], good);
    assert.equal(await health(port), 200);
    assert.ok(!logs.some((entry) => entry.status === 500));
  });

  it('backups/ içinde yabancı dosya/dizin/bağlantı çökertmez, yükleme ve saklama onlara dokunmaz', async (t) => {
    const foreign = ['NOTLAR.txt', '.gizli', 'alt-dizin', '20261101T000000Z-0000000d.json', 'x.json', 'kirik-baglanti.json'];
    const { port, dataDir, clock } = await openServer(t, {
      beforeStart: async ({ dataDir: dir }) => {
        const backups = join(dir, 'backups');
        await mkdir(join(backups, 'alt-dizin'), { recursive: true });
        await writeFile(join(backups, 'NOTLAR.txt'), 'elle');
        await writeFile(join(backups, '.gizli'), '');
        await mkdir(join(backups, '20261101T000000Z-0000000d.json')); // meta adlı DİZİN
        await writeFile(join(backups, '20261101T000000Z-0000000d.sqlite.gz'), 'gz değil');
        await writeFile(join(backups, 'x.json'), '{}');
        await symlink('/yok/hedef', join(backups, 'kirik-baglanti.json'));
      },
    });
    assert.deepEqual(await list(port), []);
    for (let i = 0; i < 6; i++) {
      assert.equal((await upload(port, sqliteBody(200, `y${i}`))).status, 201);
      clock.advance(MINUTE);
    }
    assert.equal((await list(port)).length, 3); // aynı gün: en yeni 3
    const names = await listDir(join(dataDir, 'backups'));
    for (const name of foreign) assert.ok(names.includes(name), `${name} silinmemeli`);
  });

  it('SV-03 düzeldi: açılışta 7 günden eski sahipsiz dosyalar (meta\'sız veri, verisiz meta) silinir, yeniler kalır, hepsi günlüğe yazılır', async (t) => {
    const at = (ms) => new Date(FIXED_NOW - ms);
    const files = {
      eskiVeri: ['20261101T000000Z-0000aaaa.sqlite.gz', 8 * DAY],
      eskiMeta: ['20261101T000000Z-0000bbbb.json', 30 * DAY],
      sinirTam7: ['20261102T000000Z-0000cccc.sqlite.gz', 7 * DAY],
      sinirUstu: ['20261102T000000Z-0000dddd.sqlite.gz', 7 * DAY + 1000],
      yeniVeri: ['20261127T000000Z-0000eeee.sqlite.gz', 6 * DAY],
      yeniMeta: ['20261127T000000Z-0000ffff.json', 60_000],
    };
    const removed = ['eskiVeri', 'eskiMeta', 'sinirUstu'];
    const { port, dataDir, logs } = await openServer(t, {
      beforeStart: async ({ dataDir: dir }) => {
        await mkdir(join(dir, 'backups'), { recursive: true });
        for (const [name, age] of Object.values(files)) {
          const path = join(dir, 'backups', name);
          await writeFile(path, name.endsWith('.json') ? '{}' : gzipSync(Buffer.concat([SQLITE_MAGIC, Buffer.from(name)])));
          await utimes(path, at(age), at(age));
        }
      },
    });
    const names = await listDir(join(dataDir, 'backups'));
    for (const [key, [name]] of Object.entries(files)) {
      assert.equal(names.includes(name), !removed.includes(key), `${key} (${name})`);
    }
    const found = logs.filter((entry) => entry.event === 'orphan_found').map((entry) => entry.file).sort();
    const gone = logs.filter((entry) => entry.event === 'orphan_removed').map((entry) => entry.file).sort();
    assert.deepEqual(found, Object.values(files).map(([name]) => name).sort());
    assert.deepEqual(gone, removed.map((key) => files[key][0]).sort());
    for (const entry of logs.filter((e) => String(e.event).startsWith('orphan_'))) {
      assert.ok(!String(entry.file).includes('/'), 'günlükte tam yol değil yalnız dosya adı');
      assert.equal(typeof entry.bytes, 'number');
    }
    assert.deepEqual(await list(port), []);
  });

  it('SV-03: eşli (meta + veri) yedekler ne kadar eski olursa olsun silinmez; yabancı dosya, dizin ve sembolik bağa dokunulmaz', async (t) => {
    const old = new Date(FIXED_NOW - 400 * DAY);
    const id = '20251001T000000Z-12345678';
    const body = Buffer.concat([SQLITE_MAGIC, Buffer.from('eski ama eşli')]);
    const foreign = ['notlar.txt', `${id}.sqlite.gz.bak`, 'yedek.sqlite.gz', '20261101T000000Z-XYZ.json', '.gizli.json'];
    const { port, dataDir, root, logs } = await openServer(t, {
      beforeStart: async ({ dataDir: dir, root: rootDir }) => {
        const backups = join(dir, 'backups');
        await mkdir(backups, { recursive: true });
        await writeFile(join(backups, `${id}.sqlite.gz`), gzipSync(body));
        await writeFile(join(backups, `${id}.json`), metaFor(id, body, { createdAt: '2025-10-01T00:00:00.000Z' }));
        for (const name of foreign) await writeFile(join(backups, name), 'yabancı');
        await mkdir(join(backups, '20261101T000000Z-0000dir0.json'));
        await writeFile(join(rootDir, 'hedef.txt'), 'veri dizini dışında');
        await symlink(join(rootDir, 'hedef.txt'), join(backups, '20261101T000000Z-0000link.sqlite.gz'));
        for (const name of [`${id}.sqlite.gz`, `${id}.json`, ...foreign]) await utimes(join(backups, name), old, old);
      },
    });
    const names = await listDir(join(dataDir, 'backups'));
    for (const name of [`${id}.sqlite.gz`, `${id}.json`, ...foreign, '20261101T000000Z-0000dir0.json', '20261101T000000Z-0000link.sqlite.gz']) {
      assert.ok(names.includes(name), `${name} silinmemeli`);
    }
    assert.equal(await readFile(join(root, 'hedef.txt'), 'utf8'), 'veri dizini dışında');
    assert.deepEqual(logs.filter((entry) => String(entry.event).startsWith('orphan_')), []);
    assert.deepEqual((await list(port)).map((record) => record.id), [id]);
  });

  it('açılışta tmp/ kalıntıları (dosya ve alt dizin) temizlenir', async (t) => {
    const { dataDir, port } = await openServer(t, {
      beforeStart: async ({ dataDir: dir }) => {
        await mkdir(join(dir, 'tmp', 'ic', 'ice'), { recursive: true });
        await writeFile(join(dir, 'tmp', 'yarim.sqlite.gz'), 'yarim');
        await writeFile(join(dir, 'tmp', 'ic', 'ice', 'a.json'), '{}');
      },
    });
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
    assert.equal(await health(port), 200);
  });

  it('bozuk gzip veri dosyası: indirme başarılıymış gibi tamamlanmaz (istemci hatayı görür)', async (t) => {
    const { port, dataDir } = await openServer(t);
    const body = sqliteBody(50_000, 'bozulacak');
    const record = (await upload(port, body)).json();
    const file = join(dataDir, 'backups', `${record.id}.sqlite.gz`);
    const gz = await readFile(file);
    await writeFile(file, gz.subarray(0, Math.floor(gz.length / 2))); // yarıya kes
    let outcome;
    try {
      const response = await send(port, { path: `${BASE}/v1/backups/${record.id}`, headers: auth() });
      outcome = { status: response.status, complete: response.body.length === body.length && response.body.equals(body) };
    } catch (error) {
      outcome = { error: error.code ?? error.message };
    }
    assert.ok(outcome.error !== undefined || outcome.complete === false, JSON.stringify(outcome));
    assert.notDeepEqual(outcome, { status: 200, complete: true });
    assert.equal(await health(port), 200);
  });
});

describe('Yarım kalan yükleme', () => {
  it('Content-Length\'li yükleme ortasında bağlantı koparsa iz kalmaz, listede görünmez', async (t) => {
    const { port, dataDir } = await openServer(t);
    for (let attempt = 0; attempt < 5; attempt++) {
      const client = openUploadSocket(port, { Authorization: `Bearer ${TOKEN}`, 'Content-Length': 200_000 });
      await client.write(sqliteBody(50_000 + attempt * 1000, `yarim${attempt}`));
      await sleep(attempt * 20);
      client.socket.destroy();
      await client.closed;
    }
    await sleep(300);
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
    assert.deepEqual(await listDir(join(dataDir, 'backups')), []);
    assert.deepEqual(await list(port), []);
    assert.equal(await health(port), 200);
  });

  it('chunked yükleme ortasında bağlantı koparsa iz kalmaz', async (t) => {
    const { port, dataDir } = await openServer(t);
    const client = openUploadSocket(port, { Authorization: `Bearer ${TOKEN}`, 'Transfer-Encoding': 'chunked' });
    const chunk = sqliteBody(30_000, 'chunk');
    await client.write(`${chunk.length.toString(16)}\r\n`);
    await client.write(chunk);
    await client.write('\r\n');
    await sleep(50);
    client.socket.destroy();
    await client.closed;
    await sleep(300);
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
    assert.deepEqual(await list(port), []);
  });
});

describe('Eşzamanlı yüklemeler', () => {
  it('aynı içerik aynı anda iki kez → biri 201, biri 200 unchanged; tek yedek, bozuk dosya yok', async (t) => {
    const { port, dataDir } = await openServer(t);
    const body = sqliteBody(200_000, 'ikiz');
    const responses = await Promise.all([upload(port, body), upload(port, body)]);
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 201]);
    const unchanged = responses.find((response) => response.status === 200).json();
    assert.equal(unchanged.unchanged, true);
    const backups = await list(port);
    assert.equal(backups.length, 1);
    assert.equal(unchanged.id, backups[0].id);
    assert.equal((await listDir(join(dataDir, 'backups'))).length, 2);
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
    const fetched = await send(port, { path: `${BASE}/v1/backups/latest`, headers: auth() });
    assert.ok(fetched.body.equals(body));
  });

  it('farklı içerikler aynı anda → hepsi kayıtlı ve sağlam; saklama kuralı sonra uygulanır', async (t) => {
    const { port, dataDir } = await openServer(t);
    const bodies = Array.from({ length: 6 }, (_, i) => sqliteBody(60_000 + i, `paralel${i}`));
    const responses = await Promise.all(bodies.map((body) => upload(port, body)));
    assert.ok(responses.every((response) => response.status === 201), responses.map((r) => r.status).join(','));
    const ids = responses.map((response) => response.json().id);
    assert.equal(new Set(ids).size, 6);
    // Saat sabit (aynı gün, aynı saniye): en yeni 3 kalır. Kalanların her biri bayt bayt sağlam.
    const kept = await list(port);
    assert.equal(kept.length, 3);
    for (const record of kept) {
      const response = await send(port, { path: `${BASE}/v1/backups/${record.id}`, headers: auth() });
      const original = bodies[ids.indexOf(record.id)];
      assert.ok(response.body.equals(original), record.id);
      assert.equal(response.headers['x-backup-sha256'], sha256Hex(original));
    }
    assert.equal((await listDir(join(dataDir, 'backups'))).length, 6);
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
  });
});

describe('Zarif kapanış', () => {
  it('close() sürmekte olan yüklemeyi bekler; yeni bağlantı almaz', async (t) => {
    const { app, port, dataDir } = await openServer(t);
    const body = sqliteBody(100_000, 'kapanis');
    const client = openUploadSocket(port, { Authorization: `Bearer ${TOKEN}`, 'Content-Length': body.length });
    await client.write(body.subarray(0, 40_000));
    await sleep(50);
    let closed = false;
    const closing = app.close(5000).then(() => {
      closed = true;
    });
    await sleep(300);
    assert.equal(closed, false, 'yükleme bitmeden kapanmamalı');
    const refused = await new Promise((resolve) => {
      const probe = connect(port, '127.0.0.1');
      probe.on('connect', () => {
        probe.destroy();
        resolve(false);
      });
      probe.on('error', () => resolve(true));
    });
    assert.equal(refused, true, 'kapanırken yeni bağlantı reddedilmeli');
    await client.write(body.subarray(40_000));
    const text = await client.response();
    assert.match(text, /^HTTP\/1\.1 201/);
    // İstemci bağlantıyı açık tutarsa (keep-alive) Node onu keepAliveTimeout (5 sn) sonunda kapatır; testi bekletmemek için kapatıyoruz.
    client.socket.destroy();
    await closing;
    const files = await listDir(join(dataDir, 'backups'));
    assert.equal(files.length, 2);
  });

  it('bekleme süresi dolunca takılı yükleme kesilir, tmp temizlenir', async (t) => {
    const { app, port, dataDir } = await openServer(t);
    const client = openUploadSocket(port, { Authorization: `Bearer ${TOKEN}`, 'Content-Length': 100_000 });
    await client.write(sqliteBody(10_000, 'takili'));
    await sleep(50);
    const started = Date.now();
    await app.close(300);
    const elapsed = Date.now() - started;
    assert.ok(elapsed >= 250 && elapsed < 3000, `kapanış ${elapsed} ms`);
    await sleep(200);
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), []);
    assert.deepEqual(await listDir(join(dataDir, 'backups')), []);
  });
});

describe('Kaynak tüketimi', () => {
  it('kimliksiz büyük gövde: 401 gövde beklenmeden döner ve bağlantı kapatılır', async (t) => {
    const { port, dataDir } = await openServer(t);
    const client = openUploadSocket(port, { 'Content-Length': 60 * 1024 * 1024, 'Cf-Connecting-Ip': '192.0.2.50' });
    const started = Date.now();
    await client.write(Buffer.alloc(64 * 1024, 1));
    const text = await client.response(3000);
    assert.match(text, /^HTTP\/1\.1 401/);
    assert.match(text, /connection: close/i);
    assert.ok(Date.now() - started < 2000);
    // Göndermeye devam edersek sunucu okumayı sürdürmemeli: bağlantı kısa sürede kapanır.
    let sent = 64 * 1024;
    const deadline = Date.now() + 3000;
    let isClosed = false;
    client.closed.then(() => {
      isClosed = true;
    });
    while (!isClosed && Date.now() < deadline && !client.socket.destroyed) {
      client.socket.write(Buffer.alloc(64 * 1024, 2));
      sent += 64 * 1024;
      await sleep(10);
    }
    await Promise.race([client.closed, sleep(1000)]);
    assert.ok(isClosed || client.socket.destroyed, `bağlantı açık kaldı (${sent} bayt gönderildi)`);
    assert.ok(sent < 60 * 1024 * 1024);
    assert.deepEqual(await listDir(join(dataDir, 'tmp')), [], 'kimliksiz istek diske yazmamalı');
  });

  it('geçerli token\'la sınırsız farklı yükleme diski doldurmaz: 25 saatte 50 yükleme → 3 yedek kalır', async (t) => {
    // 27 Kas 00:00Z'den 30 dk arayla 50 yükleme → son yükleme 28 Kas 00:30Z.
    // Elle: en yeni 3 = 28 Kas 00:30, 00:00, 27 Kas 23:30; 27 Kas'ın en sonu 23:30 zaten içinde → 3 yedek, 6 dosya.
    const { port, dataDir, clock } = await openServer(t, { now: Date.UTC(2026, 10, 27, 0, 0, 0) });
    for (let i = 0; i < 50; i++) {
      assert.equal((await upload(port, sqliteBody(300, `seri${i}`))).status, 201);
      if (i < 49) clock.advance(30 * MINUTE);
    }
    const kept = await list(port);
    assert.deepEqual(kept.map((record) => record.createdAt), ['2026-11-28T00:30:00.000Z', '2026-11-28T00:00:00.000Z', '2026-11-27T23:30:00.000Z']);
    assert.equal((await listDir(join(dataDir, 'backups'))).length, 6);
  });

  it('zaman aşımı ayarları sonlu (slowloris): başlık ≤ 60 sn, istek ≤ 10 dk, boşta soket ≤ 2 dk', async (t) => {
    // Gerçek bir yavaş gönderim denemesi en az 30-60 sn sürer (Node bağlantıları 30 sn'de bir denetler); burada ayarlar okunur.
    const { app } = await openServer(t);
    const { server } = app;
    assert.ok(server.headersTimeout > 0 && server.headersTimeout <= 60_000, `headersTimeout=${server.headersTimeout}`);
    assert.ok(server.requestTimeout > 0 && server.requestTimeout <= 10 * MINUTE, `requestTimeout=${server.requestTimeout}`);
    assert.ok(server.timeout > 0 && server.timeout <= 2 * MINUTE, `timeout=${server.timeout}`);
  });
});
