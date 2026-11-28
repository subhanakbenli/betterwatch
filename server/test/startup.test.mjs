// server.mjs giriş noktası (alt süreç): yapılandırma denetimi, SIGTERM'de zarif kapanış, gerçek süreçte bellek.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { BASE, freePort, listDir, makeTempDir, removeDir, send, sha256Hex, sleep, SQLITE_MAGIC, sqliteBody, spawnServer } from './helpers.mjs';
import { Buffer } from 'node:buffer';

async function setup(t, tokenContent) {
  const root = await makeTempDir('bw-sqa-proc-');
  t.after(() => removeDir(root));
  const tokenFile = join(root, 'token.txt');
  if (tokenContent !== undefined) await writeFile(tokenFile, tokenContent);
  const port = await freePort();
  const env = { DATA_DIR: join(root, 'veri'), TOKEN_FILE: tokenFile, BASE_PATH: BASE, HOST: '127.0.0.1', PORT: String(port) };
  return { root, tokenFile, port, env };
}

function start(t, env, nodeArgs) {
  const proc = spawnServer(env, nodeArgs);
  t.after(async () => {
    if (proc.child.exitCode === null && proc.child.signalCode === null) {
      proc.child.kill('SIGKILL');
      await proc.exited;
    }
  });
  return proc;
}

async function expectStartupFailure(t, env, forbidden = []) {
  const proc = start(t, env);
  const result = await Promise.race([proc.exited, sleep(10_000).then(() => ({ code: 'zaman aşımı' }))]);
  assert.equal(result.code, 1, proc.stdout());
  assert.match(proc.stdout(), /"event":"startup_failed"/);
  for (const text of forbidden) assert.ok(!proc.stdout().includes(text), `çıktıda "${text}" var`);
  return proc.stdout();
}

describe('Açılış yapılandırması', () => {
  it('token dosyası yok → çıkış kodu 1, açık hata', async (t) => {
    const { env } = await setup(t);
    assert.match(await expectStartupFailure(t, env), /Token dosyası okunamadı/);
  });

  it('token dosyası boş / yalnız boşluk → 1', async (t) => {
    for (const content of ['', '   \n\t\n']) {
      const { env } = await setup(t, content);
      assert.match(await expectStartupFailure(t, env), /boş ya da 32 karakterden kısa/);
    }
  });

  it('31 karakter (kırpıldıktan sonra) → 1 ve token içeriği çıktıya yazılmaz', async (t) => {
    const short = 'KISA-TOKEN-ISARETI-0123456789ab'; // 31
    assert.equal(short.length, 31);
    for (const content of [short, `  ${short}\n\n`]) {
      const { env } = await setup(t, content);
      await expectStartupFailure(t, env, [short]);
    }
  });

  it('token dosyası bir dizinse → 1', async (t) => {
    const { env, root } = await setup(t);
    await mkdir(join(root, 'dizin-token'));
    await expectStartupFailure(t, { ...env, TOKEN_FILE: join(root, 'dizin-token') });
  });

  it('DATA_DIR / TOKEN_FILE tanımsız ya da BASE_PATH biçimsiz → 1', async (t) => {
    const { env } = await setup(t, 'x'.repeat(40));
    await expectStartupFailure(t, { ...env, DATA_DIR: '' });
    await expectStartupFailure(t, { ...env, TOKEN_FILE: '' });
    for (const basePath of ['betterwatch-api', '/betterwatch-api/', '/a b', '//x']) {
      await expectStartupFailure(t, { ...env, BASE_PATH: basePath });
    }
  });

  it('tam 32 karakter (sondaki satır sonu kırpılır) → açılır; çıktıda token yok; SIGTERM → 0', async (t) => {
    const token = randomBytes(16).toString('hex'); // 32 karakter
    const { env, port } = await setup(t, `${token}\n`);
    const proc = start(t, env);
    await proc.waitFor(/"event":"started"/);
    assert.equal((await send(port, { path: `${BASE}/v1/backups`, headers: { Authorization: `Bearer ${token}` } })).status, 200);
    proc.child.kill('SIGTERM');
    const result = await proc.exited;
    assert.equal(result.code, 0, proc.stdout());
    assert.ok(!proc.stdout().includes(token));
  });
});

describe('Gerçek süreç: SIGTERM ve bellek', () => {
  it('SIGTERM sürmekte olan yüklemeyi bekler (201), sonra 0 ile çıkar; stdout\'ta token ve IP yok', async (t) => {
    const token = randomBytes(32).toString('hex');
    const { env, port, root } = await setup(t, token);
    const proc = start(t, env);
    await proc.waitFor(/"event":"started"/);
    const body = sqliteBody(300_000, 'sigterm');
    const socket = connect(port, '127.0.0.1');
    let response = '';
    socket.on('data', (part) => {
      response += part;
    });
    socket.on('error', () => {});
    socket.write(
      `PUT ${BASE}/v1/backups HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${token}\r\nCf-Connecting-Ip: 203.0.113.99\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n`,
    );
    socket.write(body.subarray(0, 100_000));
    await sleep(100);
    proc.child.kill('SIGTERM');
    await proc.waitFor(/"event":"stopping"/);
    await sleep(300);
    assert.equal(proc.child.exitCode, null, 'yükleme bitmeden çıkmamalı');
    socket.write(body.subarray(100_000));
    const result = await proc.exited;
    assert.equal(result.code, 0, proc.stdout());
    assert.match(response, /^HTTP\/1\.1 201/);
    assert.match(proc.stdout(), /"event":"stopped"/);
    const files = await listDir(join(root, 'veri', 'backups'));
    assert.equal(files.length, 2);
    const meta = JSON.parse(await readFile(join(root, 'veri', 'backups', files.find((name) => name.endsWith('.json'))), 'utf8'));
    assert.equal(meta.sha256, sha256Hex(body));
    for (const secret of [token, '203.0.113.99', 'SQLite format']) assert.ok(!proc.stdout().includes(secret), secret);
  });

  it('üretim ayarlarıyla (--max-old-space-size=64, MAX_BYTES 64 MB): 16 MB gidiş-dönüş ve 70 MB → 413; RSS 128 MB altında', async (t) => {
    // Tek büyük deneme (~70 MB). Gövde 1 MB'lık rastgele bloğun tekrarı: gzip penceresi (32 KB) tekrarı göremez,
    // yani sıkıştırılamaz veri gibi davranır (en kötü durum).
    const token = randomBytes(32).toString('hex');
    const { env, port, root } = await setup(t, token);
    const proc = start(t, { ...env, MAX_BYTES: String(64 * 1024 * 1024) }, ['--max-old-space-size=64']);
    await proc.waitFor(/"event":"started"/);
    const block = Buffer.concat([SQLITE_MAGIC, randomBytes(1024 * 1024 - SQLITE_MAGIC.length)]);
    const peakRssMb = async () => {
      const status = await readFile(`/proc/${proc.child.pid}/status`, 'utf8');
      return Number(/VmHWM:\s+(\d+) kB/.exec(status)[1]) / 1024;
    };
    const baseline = await peakRssMb();

    const sixteen = Buffer.concat(Array.from({ length: 16 }, () => block));
    const created = await streamUpload(port, token, 16, block);
    assert.equal(created.status, 201, created.body);
    const record = JSON.parse(created.body);
    assert.equal(record.sha256, sha256Hex(sixteen));
    const fetched = await send(port, { path: `${BASE}/v1/backups/${record.id}`, headers: { Authorization: `Bearer ${token}` } });
    assert.equal(fetched.body.length, sixteen.length);
    assert.ok(fetched.body.equals(sixteen));
    const afterRoundTrip = await peakRssMb();

    const rejected = await streamUpload(port, token, 70, block);
    assert.equal(rejected.status, 413, rejected.body);
    assert.equal(JSON.parse(rejected.body).error, 'too_large');
    assert.ok(rejected.sentMb <= 70);
    const afterReject = await peakRssMb();

    assert.equal((await send(port, { path: `${BASE}/health` })).status, 200, 'süreç ayakta olmalı');
    await sleep(200);
    assert.deepEqual(await listDir(join(root, 'veri', 'tmp')), []);
    t.diagnostic(`RSS tepe (MB): açılış ${baseline.toFixed(1)}, 16 MB gidiş-dönüş sonrası ${afterRoundTrip.toFixed(1)}, 70 MB red sonrası ${afterReject.toFixed(1)}`);
    assert.ok(afterReject < 128, `RSS tepe ${afterReject.toFixed(1)} MB (container sınırı 128 MB)`);
    proc.child.kill('SIGTERM');
    assert.equal((await proc.exited).code, 0);
  });
});

/** `megabytes` adet bloğu chunked olarak, geri basınca uyarak gönderir; yanıt gelince durur. */
function streamUpload(port, token, megabytes, block) {
  return new Promise((resolve, reject) => {
    let sent = 0;
    let finished = false;
    const req = httpRequest(
      { host: '127.0.0.1', port, method: 'PUT', path: `${BASE}/v1/backups`, agent: false, headers: { Authorization: `Bearer ${token}`, 'Transfer-Encoding': 'chunked' } },
      (res) => {
        finished = true;
        const parts = [];
        res.on('data', (part) => parts.push(part));
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts).toString('utf8'), sentMb: sent }));
        res.on('error', reject);
      },
    );
    req.on('error', (error) => {
      if (!finished) reject(error);
    });
    const pump = () => {
      while (!finished && sent < megabytes) {
        sent += 1;
        if (sent === megabytes) {
          req.end(block);
          return;
        }
        if (!req.write(block)) {
          req.once('drain', pump);
          return;
        }
      }
    };
    pump();
  });
}
