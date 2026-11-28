// HTTP yanıt yardımcıları ve hata kodları.

import { Buffer } from 'node:buffer';
import { STATUS_CODES } from 'node:http';

export const COMMON_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const ERRORS = {
  unauthorized: [401, 'Kimlik doğrulama başarısız.'],
  rate_limited: [429, 'Çok fazla başarısız deneme. 10 dakika sonra tekrar deneyin.'],
  not_found: [404, 'Bulunamadı.'],
  method_not_allowed: [405, 'Bu yol için yöntem desteklenmiyor.'],
  too_large: [413, 'Yedek dosyası izin verilen boyutu aşıyor.'],
  empty: [400, 'Gövde boş.'],
  not_sqlite: [400, 'Gövde bir SQLite veri tabanı dosyası değil.'],
  invalid_header: [400, 'X-Schema-Version tam sayı, X-App-Version en çok 64 karakter olmalı.'],
  internal: [500, 'Sunucu hatası.'],
  // Node'un istek ayrıştırıcısının hataları (`clientError`); yanıt sokete doğrudan yazılır.
  bad_request: [400, 'İstek bozuk.'],
  headers_too_large: [431, 'İstek başlıkları çok büyük.'],
  request_timeout: [408, 'İstek zamanında tamamlanmadı.'],
};

export function sendJson(res, status, body, headers = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...COMMON_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...headers,
  });
  res.end(payload);
}

/** Gövdesi okunmamış istekte bağlantı kapatılır; yoksa Node kalan gövdeyi okuyup atmaya çalışır. */
export function sendError(res, code, headers = {}) {
  const [status, message] = ERRORS[code];
  const connection = res.req.complete ? {} : { Connection: 'close' };
  sendJson(res, status, { error: code, message }, { ...connection, ...headers });
}

/** `clientError`'da istek/yanıt nesnesi yoktur: ortak başlıklı JSON hata yanıtı ham HTTP metni olarak kurulur. */
export function rawErrorResponse(code) {
  const [status, message] = ERRORS[code];
  const payload = JSON.stringify({ error: code, message });
  const headers = {
    ...COMMON_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    Connection: 'close',
  };
  const head = Object.entries(headers).map(([name, value]) => `${name}: ${value}\r\n`).join('');
  return `HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\n${head}\r\n${payload}`;
}

export function clientIp(req) {
  return req.headers['cf-connecting-ip'] || req.socket.remoteAddress || 'unknown';
}
