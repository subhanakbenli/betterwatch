import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Gerçek yedek sunucusunu (`server/src/server.mjs`) alt süreç olarak açar. Ortam değişkenleri
 * `server/README.md` "Ortam değişkenleri" ve `server/src/server.mjs` `readConfig`'ten: `DATA_DIR`, `TOKEN_FILE`
 * (≥ 32 karakter), `BASE_PATH`, `PORT` (pozitif tam sayı; 0 kabul edilmez), `HOST`.
 * Süreç "started" günlük satırını yazınca hazır sayılır. `stop()` süreci öldürür ve geçici dizini siler.
 */
export interface RunningBackupServer {
  /** Ör. `http://127.0.0.1:41234/betterwatch-api` (sonunda `/` yok). */
  baseUrl: string;
  origin: string;
  token: string;
  dataDir: string;
  logs: string[];
  stop(): Promise<void>;
}

export const TEST_BASE_PATH = '/betterwatch-api';
const SERVER_ENTRY = resolve(__dirname, '../../server/src/server.mjs');
const START_TIMEOUT_MS = 10_000;

export async function startBackupServer(options: { maxBytes?: number } = {}): Promise<RunningBackupServer> {
  const dir = await mkdtemp(join(tmpdir(), 'bw-yedek-test-'));
  const token = randomBytes(24).toString('hex'); // 48 karakter
  const tokenFile = join(dir, 'token.txt');
  await writeFile(tokenFile, `${token}\n`, { mode: 0o600 });
  const dataDir = join(dir, 'veri');
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const port = await freePort();
      const started = await spawnServer({ port, dataDir, tokenFile, maxBytes: options.maxBytes });
      if (started) {
        const origin = `http://127.0.0.1:${port}`;
        return {
          baseUrl: `${origin}${TEST_BASE_PATH}`,
          origin,
          token,
          dataDir,
          logs: started.logs,
          stop: async () => {
            await killProcess(started.child);
            await rm(dir, { recursive: true, force: true });
          },
        };
      }
    }
    throw new Error('Yedek sunucusu 3 denemede açılamadı.');
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      probe.close(() => resolvePort(port));
    });
  });
}

interface Started {
  child: ChildProcess;
  logs: string[];
}

/** Açılırsa süreç + günlük; port doluysa (startup_failed) null. */
function spawnServer(options: {
  port: number;
  dataDir: string;
  tokenFile: string;
  maxBytes?: number;
}): Promise<Started | null> {
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? '',
    PORT: String(options.port),
    HOST: '127.0.0.1',
    BASE_PATH: TEST_BASE_PATH,
    DATA_DIR: options.dataDir,
    TOKEN_FILE: options.tokenFile,
    ...(options.maxBytes === undefined ? {} : { MAX_BYTES: String(options.maxBytes) }),
  };
  const child: ChildProcess = spawn(process.execPath, [SERVER_ENTRY], {
    env: env as NodeJS.ProcessEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const logs: string[] = [];
  return new Promise((resolveStart, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`Yedek sunucusu ${START_TIMEOUT_MS} ms'de açılmadı. Günlük: ${logs.join(' | ')}`));
    }, START_TIMEOUT_MS);
    child.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        logs.push(line);
        if (line.includes('"event":"started"')) {
          clearTimeout(timer);
          resolveStart({ child, logs });
        }
      }
    });
    child.stderr?.on('data', (chunk: Buffer) => logs.push(`stderr: ${chunk.toString('utf8')}`));
    child.once('exit', () => {
      clearTimeout(timer);
      resolveStart(null);
    });
  });
}

function killProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolveExit) => {
    const force = setTimeout(() => child.kill('SIGKILL'), 3_000);
    child.once('exit', () => {
      clearTimeout(force);
      resolveExit();
    });
    child.kill('SIGTERM');
  });
}
