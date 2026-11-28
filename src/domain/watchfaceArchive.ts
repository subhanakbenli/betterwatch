import { decodeUtf8, isScalarValue, looksLikeZip, readStoredEntry, readZipEntries, type ZipEntry } from './zipArchive';

/**
 * Kadran dosyası (.hwt) ön denetimi. Gadgetbridge'in baktığı şeyler (docs/arastirma/kadran.md §1.2):
 * dosya zip olmalı, kökte `description.xml` (kök öğesi `HwTheme` ya da Honor için `HnTheme`) ve
 * `com.huawei.watchface` (Honor: `com.honor.watchface`) girdisi bulunmalı; `description.xml` içindeki
 * `screen` kodu saatin çözünürlüğüne uymalı. Uzantıya Gadgetbridge bakmaz, biz yalnız uyarı için bakarız.
 */

export const DESCRIPTION_ENTRY = 'description.xml';
export const HUAWEI_PAYLOAD_ENTRY = 'com.huawei.watchface';
export const HONOR_PAYLOAD_ENTRY = 'com.honor.watchface';
export const NESTED_BINARY_ENTRY = 'watchface.bin';

/** Gadgetbridge'in çözünürlük tablosunda 466*466'ya karşılık gelen kodlar (Watch GT 6: 466 × 466). */
export const GT6_SCREEN_CODES: readonly string[] = ['HWHD09', 'HNHD01'];
const HONOR_SCREEN_CODE_PREFIX = 'HN';

export const WATCHFACE_WARNINGS = [
  'not_hwt_extension',
  'not_zip',
  'missing_description',
  'missing_payload',
  'missing_nested_binary',
  'resolution_mismatch',
  'resolution_unknown',
] as const;

export type WatchfaceWarning = (typeof WATCHFACE_WARNINGS)[number];

export function isWatchfaceWarning(value: string): value is WatchfaceWarning {
  return (WATCHFACE_WARNINGS as readonly string[]).includes(value);
}

export interface WatchfaceInspection {
  /** `description.xml` okunabildiyse içindeki `title`. */
  title: string | null;
  /** `description.xml` okunabildiyse içindeki `screen` kodu (ör. "HWHD09"). */
  screenCode: string | null;
  /** Boşsa dosya Gadgetbridge'in baktığı her denetimden geçiyor. */
  warnings: WatchfaceWarning[];
}

/** Dosya adı ve içerik → denetim sonucu. Okunamayan bilgi uydurulmaz: "doğrulanamadı" uyarısı olur. */
export function inspectWatchface(fileName: string, bytes: Uint8Array): WatchfaceInspection {
  const extensionWarnings: WatchfaceWarning[] = hasHwtExtension(fileName) ? [] : ['not_hwt_extension'];
  const entries = looksLikeZip(bytes) ? readZipEntries(bytes) : null;
  if (!entries) return { title: null, screenCode: null, warnings: [...extensionWarnings, 'not_zip'] };

  const descriptionEntry = findEntry(entries, DESCRIPTION_ENTRY);
  const description = descriptionEntry ? readDescription(bytes, descriptionEntry) : null;
  const warnings: WatchfaceWarning[] = [...extensionWarnings];
  if (!descriptionEntry) warnings.push('missing_description');
  warnings.push(...payloadWarnings(bytes, entries, description?.isHonor ?? null));
  const resolution = descriptionEntry ? resolutionWarning(description) : null;
  if (resolution) warnings.push(resolution);
  return { title: description?.title ?? null, screenCode: description?.screenCode ?? null, warnings };
}

export function hasHwtExtension(fileName: string): boolean {
  return fileName.trim().toLowerCase().endsWith('.hwt');
}

/**
 * `description.xml` okunamadıysa (sıkıştırılmış) çözünürlük doğrulanamaz. Okunduysa kod GT 6 tablosunda
 * olmalı; `screen` öğesi yoksa Gadgetbridge de boş kodu reddeder.
 */
function resolutionWarning(description: WatchfaceDescription | null): WatchfaceWarning | null {
  if (description === null) return 'resolution_unknown';
  return GT6_SCREEN_CODES.includes(description.screenCode ?? '') ? null : 'resolution_mismatch';
}

export interface WatchfaceDescription {
  title: string | null;
  screenCode: string | null;
  /** Kök öğesi `HnTheme` ise true, `HwTheme` ise false, ikisi de değilse null. */
  isHonor: boolean | null;
}

/** `description.xml` yalnız sıkıştırılmadan saklanmışsa okunabilir; değilse null (çözünürlük doğrulanamaz). */
function readDescription(bytes: Uint8Array, entry: ZipEntry): WatchfaceDescription | null {
  const content = readStoredEntry(bytes, entry);
  if (!content) return null;
  return parseDescriptionXml(decodeUtf8(content));
}

/**
 * Tam bir XML ayrıştırıcı gerekmez: Gadgetbridge de yalnız birkaç öğenin ilk metnini okur
 * (`getElementsByTagName(tag).item(0).getTextContent().trim()`). Baştaki BOM atlanır.
 */
export function parseDescriptionXml(xml: string): WatchfaceDescription {
  const text = xml.replace(/^﻿/, '');
  return {
    title: readElement(text, 'title'),
    screenCode: readElement(text, 'screen'),
    isHonor: rootIsHonor(text),
  };
}

function readElement(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  const value = match?.[1] === undefined ? undefined : elementText(match[1]).trim();
  return value ? value : null;
}

const NAMED_ENTITIES: ReadonlyMap<string, string> = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
]);

/**
 * DOM `getTextContent()` karşılığı: CDATA içeriği olduğu gibi kalır, dışındaki XML varlıkları
 * (`&amp;`, `&#38;`, `&#x26;` …) çözülür. Tanınmayan ya da geçersiz varlık olduğu gibi bırakılır.
 */
function elementText(raw: string): string {
  return raw.replace(
    /<!\[CDATA\[([\s\S]*?)\]\]>|&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g,
    (whole, cdata: string | undefined, entity: string | undefined) => {
      if (cdata !== undefined) return cdata;
      return decodeEntity(entity ?? '') ?? whole;
    },
  );
}

function decodeEntity(entity: string): string | null {
  if (!entity.startsWith('#')) return NAMED_ENTITIES.get(entity) ?? null;
  const codePoint = entity.startsWith('#x') ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
  return isScalarValue(codePoint) ? String.fromCodePoint(codePoint) : null;
}

function rootIsHonor(xml: string): boolean | null {
  if (/<HnTheme[\s>]/.test(xml)) return true;
  if (/<HwTheme[\s>]/.test(xml)) return false;
  return null;
}

/**
 * Yük girdisi kök öğesine göre seçilir (Gadgetbridge'teki gibi). Kök bilinmiyorsa ikisinden biri yeter.
 * Girdi iç içe bir zip ise ve sıkıştırılmadan saklanmışsa içinde `watchface.bin` aranır;
 * Gadgetbridge iç zip açılamazsa girdinin kendisini bin sayar, bu yüzden okunamayan iç paket uyarı değildir.
 */
function payloadWarnings(bytes: Uint8Array, entries: readonly ZipEntry[], isHonor: boolean | null): WatchfaceWarning[] {
  const candidates = isHonor === null ? [HUAWEI_PAYLOAD_ENTRY, HONOR_PAYLOAD_ENTRY] : [isHonor ? HONOR_PAYLOAD_ENTRY : HUAWEI_PAYLOAD_ENTRY];
  const payload = candidates.map((name) => findEntry(entries, name)).find((entry) => entry !== undefined);
  if (!payload) return ['missing_payload'];
  const nested = readStoredEntry(bytes, payload);
  if (!nested || !looksLikeZip(nested)) return [];
  const nestedEntries = readZipEntries(nested);
  if (!nestedEntries) return [];
  return findEntry(nestedEntries, NESTED_BINARY_ENTRY) ? [] : ['missing_nested_binary'];
}

/**
 * Kayıtlı kadranın yük girdisinin adı (kartta gösterilir). Kayıtta kök öğe saklanmıyor; ekran kodu
 * Honor koduysa (HN…) Honor yükü sayılır.
 */
// DOĞRULANMADI: Honor kadranının (`HnTheme`) ekran kodunun her zaman HN ile başladığı; rapor yalnız
// Gadgetbridge tablosundaki HNHD01 = 466*466 eşlemesini gösteriyor.
export function payloadEntryForScreenCode(screenCode: string | null): string {
  return screenCode?.startsWith(HONOR_SCREEN_CODE_PREFIX) ? HONOR_PAYLOAD_ENTRY : HUAWEI_PAYLOAD_ENTRY;
}

function findEntry(entries: readonly ZipEntry[], name: string): ZipEntry | undefined {
  return entries.find((entry) => entry.name === name);
}
