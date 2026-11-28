// Token denetimi ve başarısız deneme sınırı. Saat (`now`) dışarıdan verilir.
import { createHash, timingSafeEqual } from 'node:crypto';

const BEARER_PATTERN = /^Bearer (.+)$/;

const sha256 = (text) => createHash('sha256').update(text).digest();

/** Sabit zamanlı karşılaştırma; iki tarafın sha256'sı karşılaştırıldığı için uzunluk da sızmaz. */
export function createTokenChecker(token) {
  const expectedDigest = sha256(token);
  return (authorizationHeader) => {
    const match = BEARER_PATTERN.exec(authorizationHeader ?? '');
    return match !== null && timingSafeEqual(sha256(match[1]), expectedDigest);
  };
}

/**
 * Anahtar (IP) başına: `windowMs` içinde `maxFailures` başarısız deneme → `blockMs` boyunca engel.
 * Harita en çok `maxEntries` kayıt tutar; taşarsa önce süresi geçenler, sonra en eskiler atılır.
 */
export function createFailureLimiter({ maxFailures, windowMs, blockMs, maxEntries }) {
  const entries = new Map();

  const isExpired = (entry, now) => now - entry.windowStart >= windowMs && entry.blockedUntil <= now;

  function isBlocked(key, now) {
    return remainingBlockMs(key, now) > 0;
  }

  /** Engelin bitmesine kalan süre (ms); engel yoksa 0. */
  function remainingBlockMs(key, now) {
    const entry = entries.get(key);
    return entry === undefined ? 0 : Math.max(0, entry.blockedUntil - now);
  }

  function recordFailure(key, now) {
    const previous = entries.get(key);
    const entry = previous === undefined || isExpired(previous, now) ? { failures: 0, windowStart: now, blockedUntil: 0 } : previous;
    entry.failures += 1;
    if (entry.failures >= maxFailures) entry.blockedUntil = now + blockMs;
    // Silip yeniden eklemek kaydı haritanın sonuna (en yeni) taşır.
    entries.delete(key);
    entries.set(key, entry);
    evict(now);
  }

  function evict(now) {
    if (entries.size <= maxEntries) return;
    for (const [key, entry] of entries) if (isExpired(entry, now)) entries.delete(key);
    for (const key of entries.keys()) {
      if (entries.size <= maxEntries) break;
      entries.delete(key);
    }
  }

  return { isBlocked, remainingBlockMs, recordFailure, size: () => entries.size };
}
