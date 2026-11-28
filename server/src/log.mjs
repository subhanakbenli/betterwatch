// stdout'a tek satırlık JSON olaylar. IP'nin kendisi değil, süreç başına rastgele anahtarlı kısa özeti yazılır.
import { createHmac, randomBytes } from 'node:crypto';

export function writeLog(fields) {
  process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), ...fields })}\n`);
}

export function createIpDigest() {
  const key = randomBytes(32);
  return (ip) => createHmac('sha256', key).update(ip).digest('hex').slice(0, 8);
}
