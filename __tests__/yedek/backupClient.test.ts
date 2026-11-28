import { BackupError, type BackupErrorCode } from '../../src/domain/backup';
import {
  checkHealth,
  downloadBackup,
  listBackups,
  testConnection,
  uploadBackup,
  type BackupClientConfig,
  type HttpRequest,
  type HttpResponse,
} from '../../src/integrations/backup/backupClient';

/**
 * Sözleşme (`server/README.md`): istek biçimi ve hata kodları. Taklit fetch; gerçek sunucuyla aynı akış
 * `sozlesme.test.ts`'te. Gereksinim: token hiçbir hata mesajına/nesnesine girmez.
 */
const TOKEN = 'gizli-token-0123456789abcdef0123456789abcdef';
const BASE = 'https://ornek.example/betterwatch-api';
const SHA = 'b'.repeat(64);
const RECORD = {
  id: '20261128T101404Z-bbbbbbbb',
  createdAt: '2026-11-28T10:14:04.000Z',
  bytes: 5,
  sha256: SHA,
  schemaVersion: 3,
  appVersion: '0.1.0',
};

interface Call {
  url: string;
  request: HttpRequest;
}

function response(
  status: number,
  body: string | Uint8Array = '',
  headers: Record<string, string> = {},
): HttpResponse {
  const lower = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
  return {
    status,
    headers: { get: (name: string) => lower.get(name.toLowerCase()) ?? null },
    text: async () => new TextDecoder().decode(bytes),
    arrayBuffer: async () => bytes.slice().buffer as ArrayBuffer,
  };
}

const json = (status: number, value: unknown) => response(status, JSON.stringify(value));
const errorBody = (status: number, error: string) => json(status, { error, message: 'açıklama' });

function client(handler: (call: Call) => Promise<HttpResponse> | HttpResponse) {
  const calls: Call[] = [];
  const config: BackupClientConfig = {
    baseUrl: BASE,
    token: TOKEN,
    fetch: async (url, request) => {
      calls.push({ url, request });
      return handler({ url, request });
    },
  };
  return { config, calls };
}

async function expectBackupError(promise: Promise<unknown>, code: BackupErrorCode): Promise<BackupError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BackupError);
  expect((error as BackupError).code).toBe(code);
  assertNoToken(error);
  return error as BackupError;
}

function assertNoToken(error: unknown) {
  const e = error as Error;
  for (const text of [e.message, String(e), e.stack ?? '', JSON.stringify(e), JSON.stringify(Object.entries(e))]) {
    expect(text).not.toContain(TOKEN);
  }
}

describe('checkHealth', () => {
  test('GET {taban}/health, Authorization YOK', async () => {
    const { config, calls } = client(() => json(200, { ok: true }));
    await checkHealth(config);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(`${BASE}/health`);
    expect(calls[0]!.request.method).toBe('GET');
    expect(Object.keys(calls[0]!.request.headers).map((h) => h.toLowerCase())).not.toContain('authorization');
  });
  test('200 ama sağlık gövdesi değil (ör. başka sitenin HTML sayfası) → wrong_address', async () => {
    const { config } = client(() => response(200, '<html>portfolyo</html>'));
    await expectBackupError(checkHealth(config), 'wrong_address');
  });
  test('404 HTML (başka site) → wrong_address', async () => {
    const { config } = client(() => response(404, '<html>404 Not Found</html>'));
    await expectBackupError(checkHealth(config), 'wrong_address');
  });
  test('502 Cloudflare sayfası → server_error', async () => {
    const { config } = client(() => response(502, '<html>502 Bad gateway</html>'));
    await expectBackupError(checkHealth(config), 'server_error');
  });
  // Y-03 düzeldi: yedek sunucusunun kendisi yanlış taban yolda `404 {"error":"not_found"}` döner.
  test('yanlış taban yol (sunucunun JSON 404\'ü) → wrong_address ("Adres yanlış")', async () => {
    const { config } = client(() => errorBody(404, 'not_found'));
    await expectBackupError(checkHealth(config), 'wrong_address');
  });
});

describe('listBackups', () => {
  test('GET {taban}/v1/backups, Authorization: Bearer <token>', async () => {
    const { config, calls } = client(() => json(200, { backups: [RECORD] }));
    const list = await listBackups(config);
    expect(calls[0]!.url).toBe(`${BASE}/v1/backups`);
    expect(calls[0]!.request.method).toBe('GET');
    expect(calls[0]!.request.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(calls[0]!.request.body).toBeUndefined();
    expect(list.map((b) => b.id)).toEqual([RECORD.id]);
  });
  test.each([
    [errorBody(401, 'unauthorized'), 'unauthorized'],
    [errorBody(429, 'rate_limited'), 'rate_limited'],
    [response(200, 'tamam değil'), 'bad_response'],
    [json(200, { backups: null }), 'bad_response'],
    [response(500, ''), 'server_error'],
    [errorBody(404, 'not_found'), 'wrong_address'],
    [response(404, '<html>404</html>'), 'wrong_address'],
    [response(404, ''), 'wrong_address'],
  ] as const)('hata yanıtı → %#', async (res, code) => {
    const { config } = client(() => res);
    await expectBackupError(listBackups(config), code);
  });

  test('bağlantı sınama: sağlık geçer ama liste 404 → wrong_address', async () => {
    const { config } = client(({ url }) => (url.endsWith('/health') ? json(200, { ok: true }) : errorBody(404, 'not_found')));
    await expectBackupError(testConnection(config), 'wrong_address');
  });
});

describe('uploadBackup', () => {
  const bytes = new Uint8Array([83, 81, 76, 105, 116]);

  test('PUT {taban}/v1/backups; gövde baytları, Content-Type, X-Schema-Version, X-App-Version, Authorization', async () => {
    const { config, calls } = client(() => json(201, RECORD));
    const result = await uploadBackup(config, bytes, { schemaVersion: 3, appVersion: '0.1.0' });
    const { url, request } = calls[0]!;
    expect(url).toBe(`${BASE}/v1/backups`);
    expect(request.method).toBe('PUT');
    expect(request.headers).toEqual({
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/octet-stream',
      'X-Schema-Version': '3',
      'X-App-Version': '0.1.0',
    });
    expect(Array.from(request.body!)).toEqual(Array.from(bytes));
    expect(result).toMatchObject({ id: RECORD.id, bytes: 5, sha256: SHA, schemaVersion: 3, unchanged: false });
  });
  test('200 + unchanged:true → unchanged', async () => {
    const { config } = client(() => json(200, { ...RECORD, unchanged: true }));
    expect((await uploadBackup(config, bytes, { schemaVersion: 3, appVersion: '0.1.0' })).unchanged).toBe(true);
  });
  test.each([
    [errorBody(413, 'too_large'), 'too_large'],
    [errorBody(400, 'not_sqlite'), 'not_sqlite'],
    [errorBody(400, 'empty'), 'empty'],
    [errorBody(400, 'invalid_header'), 'invalid_header'],
    [errorBody(401, 'unauthorized'), 'unauthorized'],
    [json(201, { ...RECORD, sha256: 'kısa' }), 'bad_response'],
    [json(201, { ok: true }), 'bad_response'],
  ] as const)('hata → %#', async (res, code) => {
    const { config } = client(() => res);
    await expectBackupError(uploadBackup(config, bytes, { schemaVersion: 3, appVersion: '0.1.0' }), code);
  });
});

describe('downloadBackup', () => {
  const body = new Uint8Array([1, 2, 3, 4, 5, 250]);
  const okHeaders = { 'X-Backup-Id': RECORD.id, 'X-Backup-Sha256': SHA, 'X-Backup-Created-At': RECORD.createdAt };

  test('GET {taban}/v1/backups/{id} → baytlar + sunucunun bildirdiği sha ve id', async () => {
    const { config, calls } = client(() => response(200, body, okHeaders));
    const downloaded = await downloadBackup(config, RECORD.id);
    expect(calls[0]!.url).toBe(`${BASE}/v1/backups/${RECORD.id}`);
    expect(calls[0]!.request.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(Array.from(downloaded.bytes)).toEqual(Array.from(body));
    expect(downloaded.sha256).toBe(SHA);
    expect(downloaded.id).toBe(RECORD.id);
  });
  test('"latest" → id başlıktan', async () => {
    const { config, calls } = client(() => response(200, body, okHeaders));
    expect((await downloadBackup(config, 'latest')).id).toBe(RECORD.id);
    expect(calls[0]!.url).toBe(`${BASE}/v1/backups/latest`);
  });
  test('id yol parçası olarak kodlanır (/ ve ? yolu bozamaz)', async () => {
    const { config, calls } = client(() => response(200, body, okHeaders));
    await downloadBackup(config, 'a/../b?c');
    expect(calls[0]!.url).toBe(`${BASE}/v1/backups/a%2F..%2Fb%3Fc`);
  });
  test('X-Backup-Sha256 başlığı yoksa hata (doğrulanamayan yedek geri yüklenmez)', async () => {
    const { config } = client(() => response(200, body, { 'X-Backup-Id': RECORD.id }));
    await expectBackupError(downloadBackup(config, RECORD.id), 'bad_response');
  });
  test('404 not_found → not_found', async () => {
    const { config } = client(() => errorBody(404, 'not_found'));
    await expectBackupError(downloadBackup(config, RECORD.id), 'not_found');
  });
});

describe('ağ hataları ve token sızıntısı', () => {
  test('fetch reddederse → unreachable; ham mesaj (token içerse bile) taşınmaz', async () => {
    const { config } = client(() => {
      throw new TypeError(`Headers.append: "Bearer ${TOKEN}\u0000" is an invalid header value.`);
    });
    for (const call of [
      () => checkHealth(config),
      () => listBackups(config),
      () => uploadBackup(config, new Uint8Array([1]), { schemaVersion: 3, appVersion: 'x' }),
      () => downloadBackup(config, 'latest'),
    ]) {
      await expectBackupError(call(), 'unreachable');
    }
  });
  test('yanıt gövdesi okunurken bağlantı koparsa → unreachable', async () => {
    const { config } = client(() => ({
      ...response(200),
      text: () => Promise.reject(new Error(`socket hang up ${TOKEN}`)),
      arrayBuffer: () => Promise.reject(new Error('socket hang up')),
    }));
    await expectBackupError(listBackups(config), 'unreachable');
  });
  test('testConnection: sağlık başarısızsa kimlik doğrulamalı istek hiç gönderilmez', async () => {
    const { config, calls } = client(() => response(404, '<html/>'));
    await expectBackupError(testConnection(config), 'wrong_address');
    expect(calls).toHaveLength(1);
  });
  test('testConnection: yanlış token → unauthorized', async () => {
    const { config } = client(({ url }) => (url.endsWith('/health') ? json(200, { ok: true }) : errorBody(401, 'unauthorized')));
    await expectBackupError(testConnection(config), 'unauthorized');
  });
});

describe('zaman aşımı (sahte zamanlayıcı)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  /** İptal sinyaline uyan, hiç yanıt vermeyen sunucu. */
  function hangingClient() {
    return client(
      ({ request }) =>
        new Promise<HttpResponse>((_resolve, reject) => {
          request.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
  }

  test('liste 20 sn\'de timeout; 19,9 sn\'de hâlâ bekliyor', async () => {
    const { config } = hangingClient();
    let settled = false;
    const promise = listBackups(config).finally(() => {
      settled = true;
    });
    const caught = expectBackupError(promise, 'timeout');
    await jest.advanceTimersByTimeAsync(19_900);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(200);
    await caught;
  });

  test('yükleme ve indirme 180 sn\'ye kadar bekler, sonra timeout', async () => {
    for (const run of [
      (c: BackupClientConfig) => uploadBackup(c, new Uint8Array([1]), { schemaVersion: 3, appVersion: 'x' }),
      (c: BackupClientConfig) => downloadBackup(c, 'latest'),
    ]) {
      const { config } = hangingClient();
      let settled = false;
      const promise = run(config).finally(() => {
        settled = true;
      });
      const caught = expectBackupError(promise, 'timeout');
      await jest.advanceTimersByTimeAsync(179_000);
      expect(settled).toBe(false);
      await jest.advanceTimersByTimeAsync(2_000);
      await caught;
    }
  });

  test('başlıklar geldi ama gövde akmıyorsa da timeout (gövde okuma aynı süreye dahil)', async () => {
    const { config } = client(({ request }) => ({
      ...response(200, '', { 'X-Backup-Sha256': SHA }),
      arrayBuffer: () =>
        new Promise<ArrayBuffer>((_resolve, reject) => {
          request.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    }));
    const caught = expectBackupError(downloadBackup(config, 'latest'), 'timeout');
    await jest.advanceTimersByTimeAsync(181_000);
    await caught;
  });

  test('başarılı istekten sonra zamanlayıcı kalmaz', async () => {
    const { config } = client(() => json(200, { ok: true }));
    await checkHealth(config);
    expect(jest.getTimerCount()).toBe(0);
  });
});
