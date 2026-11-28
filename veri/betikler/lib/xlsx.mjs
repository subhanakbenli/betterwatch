// Minimal reader for an already-unzipped .xlsx (sharedStrings + one sheet). No dependencies.
import fs from 'node:fs';
import path from 'node:path';

function decodeXml(s) {
  return s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

function readSharedStrings(dir) {
  const file = path.join(dir, 'xl', 'sharedStrings.xml');
  if (!fs.existsSync(file)) return [];
  const xml = fs.readFileSync(file, 'utf8');
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decodeXml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')),
  );
}

function columnIndex(ref) {
  const letters = ref.match(/^[A-Z]+/)[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function sheetFileByName(dir, sheetName) {
  const wb = fs.readFileSync(path.join(dir, 'xl', 'workbook.xml'), 'utf8');
  const rels = fs.readFileSync(path.join(dir, 'xl', '_rels', 'workbook.xml.rels'), 'utf8');
  const sheet = [...wb.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)].find((m) => decodeXml(m[1]) === sheetName);
  if (!sheet) throw new Error(`Sheet not found: ${sheetName}`);
  const rel = [...rels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${sheet[2]}"`));
  const target = rel.match(/Target="([^"]+)"/)[1];
  return path.join(dir, 'xl', target);
}

/** Returns the sheet as an array of rows, each row an array of cell strings. */
export function readSheet(dir, sheetName) {
  const strings = readSharedStrings(dir);
  const xml = fs.readFileSync(sheetFileByName(dir, sheetName), 'utf8');
  const rows = [];
  for (const rowMatch of xml.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of rowMatch[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, ref, attrs, inner = ''] = c;
      const type = (attrs.match(/t="([^"]+)"/) || [])[1];
      const v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let value = '';
      if (type === 's' && v !== undefined) value = strings[Number(v)];
      else if (type === 'inlineStr') value = decodeXml((inner.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || '');
      else if (v !== undefined) value = decodeXml(v);
      row[columnIndex(ref)] = value;
    }
    rows.push(Array.from(row, (x) => x ?? ''));
  }
  return rows;
}
