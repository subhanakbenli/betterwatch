import { getApplicationIconAsync } from 'expo-intent-launcher';

import { GADGETBRIDGE_PACKAGES, type GadgetbridgeVariant } from '../../src/domain/gadgetbridge';
import { findInstalledGadgetbridge, isAppInstalled } from '../../src/integrations/gadgetbridge/installedApps';

/**
 * Gereksinim (3. tur ürün kararı): Gadgetbridge sürüm seçimi tek modülde. Sağlık → Kurulum'da seçili sürüm kuruluysa
 * o kullanılır; değilse kurulu diğer sürüme düşülür (kararlı → nightly → nightly_nopebble); hiçbiri yoksa null.
 * "Kurulu mu" yerel modülde `getApplicationIconAsync`'in reddine dayanır; burada o çağrı taklit edilir.
 */
jest.mock('expo-intent-launcher', () => ({
  getApplicationIconAsync: jest.fn(),
  openApplication: jest.fn(),
}));

const iconMock = jest.mocked(getApplicationIconAsync);
const { stable: STABLE, nightly: NIGHTLY, nightly_nopebble: NOPEBBLE } = GADGETBRIDGE_PACKAGES;

function installed(...packages: string[]) {
  iconMock.mockImplementation(async (packageName: string) => {
    if (packages.includes(packageName)) return 'data:image/png;base64,';
    throw new Error(`PackageNotFoundException: ${packageName}`);
  });
}

beforeEach(() => iconMock.mockReset());

test('isAppInstalled: kuruluysa true, PackageNotFound reddinde false (fırlatmaz)', async () => {
  installed(STABLE);
  await expect(isAppInstalled(STABLE)).resolves.toBe(true);
  await expect(isAppInstalled('yok.paket')).resolves.toBe(false);
});

test.each<[GadgetbridgeVariant, string[], string | null]>([
  ['stable', [STABLE, NIGHTLY], STABLE],
  ['nightly', [STABLE, NIGHTLY], NIGHTLY],
  ['nightly_nopebble', [STABLE, NIGHTLY, NOPEBBLE], NOPEBBLE],
  ['nightly', [STABLE], STABLE],
  ['stable', [NIGHTLY], NIGHTLY],
  ['stable', [NOPEBBLE], NOPEBBLE],
  ['nightly_nopebble', [NIGHTLY, STABLE], STABLE],
  ['stable', [], null],
])('seçili %p, kurulu %j → %p', async (selected, packages, expected) => {
  installed(...packages);
  await expect(findInstalledGadgetbridge(selected)).resolves.toBe(expected);
});

test('seçili sürüm kuruluysa diğerleri hiç sorulmaz', async () => {
  installed(NIGHTLY, STABLE);
  await findInstalledGadgetbridge('nightly');
  expect(iconMock.mock.calls.map(([name]) => name)).toEqual([NIGHTLY]);
});
