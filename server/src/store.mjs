// Diskteki yedekler. Düzen:
//   <dataDir>/backups/<id>.sqlite.gz  gzip'li sqlite dosyası
//   <dataDir>/backups/<id>.json       meta veri; yedeğin "tamamlandı" işareti, en son yazılır
//   <dataDir>/tmp/                    yarım yüklemeler; açılışta temizlenir
// Liste her istekte dizinden kurulur (yedek sayısı ~50); ayrı bir dizin dosyası yoktur.
import { Buffer } from 'node:buffer';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { access, lstat, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';

import { compareNewestFirst, isSqliteHeader, isValidBackupId, parseBackupMeta, SQLITE_HEADER_LENGTH } from './backupFormat.mjs';

const BACKUPS_DIR = 'backups';
const TMP_DIR = 'tmp';
const DATA_SUFFIX = '.sqlite.gz';
const META_SUFFIX = '.json';

export class UploadRejected extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

const backupsDir = (dataDir) => join(dataDir, BACKUPS_DIR);
const tmpDir = (dataDir) => join(dataDir, TMP_DIR);
const dataPath = (dataDir, id) => join(backupsDir(dataDir), id + DATA_SUFFIX);
const metaPath = (dataDir, id) => join(backupsDir(dataDir), id + META_SUFFIX);
const tmpPath = (dataDir, suffix) => join(tmpDir(dataDir), randomUUID() + suffix);

export async function prepareDataDir(dataDir) {
  await mkdir(backupsDir(dataDir), { recursive: true });
  await rm(tmpDir(dataDir), { recursive: true, force: true });
  await mkdir(tmpDir(dataDir));
}

/** Meta dosyası geçerli ve veri dosyası var olan yedekler, en yeni önce. */
export async function listBackups(dataDir) {
  const names = new Set(await readdir(backupsDir(dataDir)));
  const ids = [...names]
    .filter((name) => name.endsWith(META_SUFFIX))
    .map((name) => name.slice(0, -META_SUFFIX.length))
    .filter((id) => isValidBackupId(id) && names.has(id + DATA_SUFFIX));
  const records = await Promise.all(ids.map((id) => readMeta(dataDir, id)));
  return records.filter((record) => record !== null).sort(compareNewestFirst);
}

/** `idOrLatest`: geçerli biçimde bir kimlik ya da `latest`. Yoksa null. */
export async function findBackup(dataDir, idOrLatest) {
  if (idOrLatest === 'latest') return (await listBackups(dataDir))[0] ?? null;
  if (!isValidBackupId(idOrLatest)) return null;
  const record = await readMeta(dataDir, idOrLatest);
  return record !== null && (await exists(dataPath(dataDir, idOrLatest))) ? record : null;
}

/** Yedeği açıp (gunzip) `destination`'a yazar. */
export async function streamBackup(dataDir, id, destination) {
  await pipeline(createReadStream(dataPath(dataDir, id)), createGunzip(), destination);
}

/**
 * Gövdeyi belleğe almadan geçici dosyaya gzip'leyerek yazar; sha256'yı ve açık boyutu akış sırasında
 * hesaplar. Reddedilirse ya da bağlantı koparsa geçici dosyayı siler.
 */
export async function receiveUpload(source, dataDir, maxBytes) {
  const path = tmpPath(dataDir, DATA_SUFFIX);
  const inspector = createUploadInspector(maxBytes);
  const abortIfIncomplete = () => {
    if (!source.complete) inspector.destroy(new Error('upload aborted'));
  };
  source.on('close', abortIfIncomplete);
  source.on('error', abortIfIncomplete);
  source.pipe(inspector);
  try {
    await pipeline(inspector, createGzip(), createWriteStream(path, { flush: true }));
    return { tmpPath: path, ...inspector.result() };
  } catch (error) {
    source.unpipe(inspector);
    await rm(path, { force: true });
    throw error;
  } finally {
    source.off('close', abortIfIncomplete);
    source.off('error', abortIfIncomplete);
  }
}

function createUploadInspector(maxBytes) {
  const hash = createHash('sha256');
  let bytes = 0;
  let header = Buffer.alloc(0);
  const inspector = new Transform({
    transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      if (bytes > maxBytes) return callback(new UploadRejected('too_large'));
      if (header.length < SQLITE_HEADER_LENGTH) {
        header = Buffer.concat([header, chunk.subarray(0, SQLITE_HEADER_LENGTH - header.length)]);
        // Başlık belli olur olmaz reddet: sqlite olmayan gövdenin tamamını okumaya gerek yok.
        if (header.length === SQLITE_HEADER_LENGTH && !isSqliteHeader(header)) return callback(new UploadRejected('not_sqlite'));
      }
      hash.update(chunk);
      callback(null, chunk);
    },
    flush(callback) {
      if (bytes === 0) return callback(new UploadRejected('empty'));
      if (!isSqliteHeader(header)) return callback(new UploadRejected('not_sqlite'));
      callback();
    },
  });
  inspector.result = () => ({ bytes, sha256: hash.digest('hex') });
  return inspector;
}

/** Önce veri dosyası, sonra meta yerine konur: meta yoksa yedek yarım sayılır ve listede görünmez. */
export async function commitBackup(dataDir, uploadedPath, record) {
  await rename(uploadedPath, dataPath(dataDir, record.id));
  const metaTmp = tmpPath(dataDir, META_SUFFIX);
  await writeFile(metaTmp, JSON.stringify(record), { flush: true });
  await rename(metaTmp, metaPath(dataDir, record.id));
}

export async function discardUpload(uploadedPath) {
  await rm(uploadedPath, { force: true });
}

export async function deleteBackup(dataDir, id) {
  await rm(metaPath(dataDir, id), { force: true });
  await rm(dataPath(dataDir, id), { force: true });
}

/**
 * Eşi olmayan yedek dosyaları (meta'sız veri ya da verisiz meta): kayıt ya da silme iki adım arasında
 * süreç ölürse kalır. Yalnız geçerli kimlik adlı normal dosyalar; yabancı dosyalara dokunulmaz.
 * Dönen: `{ name, bytes, mtimeMs }`.
 */
export async function findOrphanFiles(dataDir) {
  const names = new Set(await readdir(backupsDir(dataDir)));
  const orphans = [];
  for (const name of names) {
    const partner = partnerFileName(name);
    if (partner === null || names.has(partner)) continue;
    const stats = await lstat(join(backupsDir(dataDir), name));
    if (stats.isFile()) orphans.push({ name, bytes: stats.size, mtimeMs: stats.mtimeMs });
  }
  return orphans;
}

export async function removeOrphanFile(dataDir, name) {
  await rm(join(backupsDir(dataDir), name), { force: true });
}

/** `<id>.sqlite.gz` ↔ `<id>.json`; yedek dosyası adı değilse null. */
function partnerFileName(name) {
  for (const [suffix, partnerSuffix] of [[DATA_SUFFIX, META_SUFFIX], [META_SUFFIX, DATA_SUFFIX]]) {
    if (!name.endsWith(suffix)) continue;
    const id = name.slice(0, -suffix.length);
    return isValidBackupId(id) ? id + partnerSuffix : null;
  }
  return null;
}

async function readMeta(dataDir, id) {
  try {
    return parseBackupMeta(await readFile(metaPath(dataDir, id), 'utf8'), id);
  } catch {
    return null;
  }
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
