import {
  BACKUP_ERROR_MESSAGES,
  decideBackupStart,
  EMPTY_BACKUP_STATUS,
  parseBackupStatus,
  type BackupStatus,
} from '../../src/domain/backup';
import {
  clearPairing,
  loadBackupStatus,
  markPaired,
  recordBackupFailure,
  recordBackupSuccess,
} from '../../src/integrations/backup/backupStatusStore';
import { clearSecureStore, secureStoreSnapshot } from '../yardimci/sahteExpoSqlite';

/**
 * 2. tur kararları: yedekleme durumu (son yedek, son deneme/hata, eşleşme) veri tabanında DEĞİL, `expo-secure-store`'da
 * `backup_status` anahtarında tek JSON. Eşleşmemiş telefon + sunucuda yedek → sorulur; eşleşmişse ya da sunucu boşsa sorulmaz.
 */
// jest.mock fabrikası hoist edilir; import kullanamaz, taklit modülü require ile alır.
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-secure-store', () => require('../yardimci/sahteExpoSqlite').secureStoreModule);

const URL_A = 'https://www.subhanakbenli.com/betterwatch-api';
const URL_B = 'https://yedek.example/betterwatch-api';
/** SecureStore'un belgelenmiş değer sınırı (bayt). */
const SECURE_STORE_LIMIT = 2048;

beforeEach(() => clearSecureStore());

describe('decideBackupStart (4 birleşim)', () => {
  test.each([
    [false, true, 'ask'],
    [false, false, 'proceed'],
    [true, true, 'proceed'],
    [true, false, 'proceed'],
  ] as const)('eşleşmiş=%s, sunucuda yedek=%s → %s', (paired, serverHasBackups, expected) => {
    expect(decideBackupStart({ paired, serverHasBackups })).toBe(expected);
  });
});

describe('parseBackupStatus', () => {
  const full: BackupStatus = {
    lastSuccessAtMs: 1_764_324_844_000,
    lastBackupId: '20261128T101404Z-28ab1a40',
    lastBackupBytes: 81_920,
    lastAttemptAtMs: 1_764_324_844_000,
    lastError: 'Token yanlış.',
    pairedServerUrl: URL_A,
  };

  test('tam ve geçerli değer aynen okunur', () => {
    expect(parseBackupStatus(JSON.stringify(full))).toEqual(full);
  });

  test.each([[null], [''], ['bozuk'], ['{'], ['null'], ['[]'], ['"metin"'], ['42'], ['true']])(
    'yok/bozuk/nesne olmayan %j → boş durum (çökmez)',
    (text) => {
      expect(parseBackupStatus(text)).toEqual(EMPTY_BACKUP_STATUS);
    },
  );

  test('eksik alanlar null, diğerleri korunur', () => {
    expect(parseBackupStatus(JSON.stringify({ lastBackupId: 'x' }))).toEqual({ ...EMPTY_BACKUP_STATUS, lastBackupId: 'x' });
  });

  test.each([
    ['lastSuccessAtMs', '1764324844000'],
    ['lastSuccessAtMs', true],
    ['lastBackupBytes', '81920'],
    ['lastAttemptAtMs', null],
    ['lastAttemptAtMs', {}],
    ['lastBackupId', 42],
    ['lastError', ['dizi']],
    ['pairedServerUrl', 1],
    ['pairedServerUrl', { url: URL_A }],
  ])('yanlış tipte %s (%j) → yalnız o alan null', (field, value) => {
    const parsed = parseBackupStatus(JSON.stringify({ ...full, [field]: value }));
    expect(parsed).toEqual({ ...full, [field]: null });
  });

  test('JSON\'da sonsuza taşan sayı (1e400) → null', () => {
    expect(parseBackupStatus('{"lastSuccessAtMs":1e400,"lastAttemptAtMs":-1e400}')).toMatchObject({
      lastSuccessAtMs: null,
      lastAttemptAtMs: null,
    });
  });

  test('fazladan alanlar yok sayılır', () => {
    expect(parseBackupStatus(JSON.stringify({ ...full, token: 'olmamalı', extra: 1 }))).toEqual(full);
  });

  test('2048 bayt sınırına yakın değer (Türkçe karakterli uzun hata, uzun adres) okunur', () => {
    const big: BackupStatus = { ...full, lastError: 'ğüşıöç'.repeat(80), pairedServerUrl: `https://ornek.com/${'a'.repeat(900)}` };
    const text = JSON.stringify(big);
    expect(Buffer.byteLength(text)).toBeGreaterThan(1900);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(SECURE_STORE_LIMIT);
    expect(parseBackupStatus(text)).toEqual(big);
  });
});

describe('backupStatusStore (taklit expo-secure-store)', () => {
  test('hiç kayıt yokken boş durum', async () => {
    expect(await loadBackupStatus()).toEqual(EMPTY_BACKUP_STATUS);
  });

  test('başarı: zamanlar, id, boyut yazılır, hata silinir, telefon o adresle eşleşir', async () => {
    await recordBackupFailure('Sunucuya ulaşılamadı.', 1000);
    await recordBackupSuccess({ id: 'id-1', bytes: 4096 }, 5000, URL_A);
    expect(await loadBackupStatus()).toEqual({
      lastSuccessAtMs: 5000,
      lastAttemptAtMs: 5000,
      lastBackupId: 'id-1',
      lastBackupBytes: 4096,
      lastError: null,
      pairedServerUrl: URL_A,
    });
  });

  test('başarısızlık: deneme zamanı ve hata yazılır; son başarı ve eşleşme değişmez', async () => {
    await recordBackupSuccess({ id: 'id-1', bytes: 4096 }, 5000, URL_A);
    await recordBackupFailure('Token yanlış.', 9000);
    expect(await loadBackupStatus()).toEqual({
      lastSuccessAtMs: 5000,
      lastAttemptAtMs: 9000,
      lastBackupId: 'id-1',
      lastBackupBytes: 4096,
      lastError: 'Token yanlış.',
      pairedServerUrl: URL_A,
    });
  });

  test('markPaired: eşleşme konur ve bekleme hatası silinir; son yedek bilgisi korunur', async () => {
    await recordBackupSuccess({ id: 'id-1', bytes: 1 }, 5000, URL_A);
    await recordBackupFailure(BACKUP_ERROR_MESSAGES.needs_choice, 9000);
    await markPaired(URL_B);
    expect(await loadBackupStatus()).toMatchObject({
      pairedServerUrl: URL_B,
      lastError: null,
      lastSuccessAtMs: 5000,
      lastBackupId: 'id-1',
      lastAttemptAtMs: 9000,
    });
  });

  test('clearPairing: yalnız eşleşme kalkar', async () => {
    await recordBackupSuccess({ id: 'id-1', bytes: 1 }, 5000, URL_A);
    await clearPairing();
    expect(await loadBackupStatus()).toEqual({
      lastSuccessAtMs: 5000,
      lastAttemptAtMs: 5000,
      lastBackupId: 'id-1',
      lastBackupBytes: 1,
      lastError: null,
      pairedServerUrl: null,
    });
  });

  test('tek anahtar (`backup_status`), değer JSON; bozuk kayıt sonraki yazmada düzelir', async () => {
    await recordBackupSuccess({ id: 'id-1', bytes: 1 }, 5000, URL_A);
    expect([...secureStoreSnapshot().keys()]).toEqual(['backup_status']);
    expect(JSON.parse(secureStoreSnapshot().get('backup_status')!)).toMatchObject({ lastBackupId: 'id-1' });

    const SecureStore = jest.requireMock('expo-secure-store') as { setItemAsync(k: string, v: string): Promise<void> };
    await SecureStore.setItemAsync('backup_status', '{bozuk');
    expect(await loadBackupStatus()).toEqual(EMPTY_BACKUP_STATUS);
    await recordBackupFailure('x', 1);
    expect(await loadBackupStatus()).toMatchObject({ lastError: 'x', lastAttemptAtMs: 1 });
  });

  test('gerçekçi en kötü durum değeri 2048 baytın altında (en uzun hata metni + 160 karakterlik beklenmeyen hata + uzun adres)', async () => {
    const longestMessage = Object.values(BACKUP_ERROR_MESSAGES).reduce((a, b) => (Buffer.byteLength(b) > Buffer.byteLength(a) ? b : a));
    const unexpected = `Beklenmeyen hata: ${'ğ'.repeat(200)}`.slice(0, 160);
    const url = `https://${'a'.repeat(60)}.example/${'b'.repeat(120)}`;
    for (const error of [longestMessage, unexpected]) {
      await recordBackupSuccess({ id: '20261128T101404Z-28ab1a40', bytes: 67_108_864 }, Date.now(), url);
      await recordBackupFailure(error, Date.now());
      expect(Buffer.byteLength(secureStoreSnapshot().get('backup_status')!)).toBeLessThan(SECURE_STORE_LIMIT);
    }
  });
});
