// Giriş noktası: ortam değişkenlerini okur, sunucuyu açar, SIGTERM'de zarif kapanır.
import { readFileSync } from 'node:fs';

import { DEFAULT_MAX_BYTES, startServer } from './app.mjs';
import { writeLog } from './log.mjs';

const DEFAULT_PORT = 8790;
const MIN_TOKEN_LENGTH = 32;
const BASE_PATH_PATTERN = /^(\/[A-Za-z0-9._-]+)*$/;

function readConfig(env) {
  const basePath = env.BASE_PATH ?? '';
  if (!BASE_PATH_PATTERN.test(basePath)) throw new Error('BASE_PATH "/" ile başlamalı ve "/" ile bitmemeli (ör. /betterwatch-api).');
  if (!env.DATA_DIR) throw new Error('DATA_DIR tanımlı değil.');
  if (!env.TOKEN_FILE) throw new Error('TOKEN_FILE tanımlı değil.');
  return {
    basePath,
    dataDir: env.DATA_DIR,
    token: readToken(env.TOKEN_FILE),
    maxBytes: readPositiveInt(env.MAX_BYTES, DEFAULT_MAX_BYTES, 'MAX_BYTES'),
    port: readPositiveInt(env.PORT, DEFAULT_PORT, 'PORT'),
    host: env.HOST || undefined,
  };
}

function readToken(file) {
  let token;
  try {
    token = readFileSync(file, 'utf8').trim();
  } catch (error) {
    throw new Error(`Token dosyası okunamadı (${file}): ${error.code ?? error.message}`);
  }
  if (token.length < MIN_TOKEN_LENGTH) throw new Error(`Token dosyası boş ya da ${MIN_TOKEN_LENGTH} karakterden kısa (${file}).`);
  return token;
}

function readPositiveInt(raw, fallback, name) {
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${name} pozitif tam sayı olmalı.`);
  return value;
}

async function main() {
  const config = readConfig(process.env);
  const app = await startServer(config);
  writeLog({ event: 'started', port: app.port, basePath: config.basePath, maxBytes: config.maxBytes });
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, async () => {
      writeLog({ event: 'stopping', signal });
      await app.close();
      writeLog({ event: 'stopped' });
      process.exit(0);
    });
  }
}

main().catch((error) => {
  writeLog({ event: 'startup_failed', message: error.message });
  process.exit(1);
});
