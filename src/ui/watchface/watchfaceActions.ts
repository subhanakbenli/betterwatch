import { Alert } from 'react-native';

import { loadHealthSettings } from '../../data/healthSettingsRepository';
import type { SqlDatabase } from '../../data/sqlDatabase';
import { addWatchface, deleteWatchface, markWatchfaceSent } from '../../data/watchfaceRepository';
import { MAX_WATCHFACE_BYTES, formatFileSize, type Watchface } from '../../domain/watchface';
import { inspectWatchface, type WatchfaceInspection } from '../../domain/watchfaceArchive';
import { firmwareVerdict } from '../../domain/watchFirmware';
import { findInstalledGadgetbridge, openApp } from '../../integrations/gadgetbridge/installedApps';
import { sendToGadgetbridge } from '../../integrations/watchface/gadgetbridgeInstaller';
import {
  copyToLibrary,
  deleteFromLibrary,
  discardPicked,
  libraryFile,
  pickWatchfaceFile,
  type PickedWatchface,
} from '../../integrations/watchface/watchfaceFiles';
import { confirm } from '../confirm';
import { WATCHFACE_WARNING_LABELS } from '../labels';

const GADGETBRIDGE_MISSING_MESSAGE =
  'Kadranı saate Gadgetbridge yükler. Gadgetbridge (F-Droid kararlı sürümü ya da nightly) kurulu ve saat onunla ' +
  'eşleştirilmiş olmalı.';

/**
 * Dosya seç → denetle → (uyarı varsa onay) → kitaplığa kopyala → kaydet. Eklendiyse true.
 * "Çözünürlük doğrulanamadı" tek başına onay istemez: dosya bozuk demek değil, kartta görünür.
 */
export async function addWatchfaceFromPicker(db: SqlDatabase): Promise<boolean> {
  const result = await pickWatchfaceFile();
  if (result.kind === 'cancelled') return false;
  if (result.kind === 'too_large') {
    Alert.alert(
      'Dosya çok büyük',
      `${result.name} ${formatFileSize(result.sizeBytes)}. Kadran dosyaları birkaç MB olur; en çok ` +
        `${formatFileSize(MAX_WATCHFACE_BYTES)} kabul edilir. Yanlış dosya seçilmiş olabilir.`,
    );
    return false;
  }
  const picked = result.watchface;
  const inspection = inspectSafely(picked);
  const problems = inspection.warnings.filter((warning) => warning !== 'resolution_unknown');
  if (problems.length > 0) {
    const message = problems.map((warning) => WATCHFACE_WARNING_LABELS[warning]).join('\n\n');
    if (!(await confirm('Dosyada sorun olabilir', message, 'Yine de ekle'))) {
      discardPicked(picked);
      return false;
    }
  }
  await saveToLibrary(db, picked, inspection);
  return true;
}

/**
 * Denetim kullanıcının seçtiği güvenilmez baytları elle ayrıştırıyor. Beklenmedik bir hata "Yine de ekle"
 * yolunu kapatmasın diye dosya "okunamadı" sayılır.
 */
function inspectSafely(picked: PickedWatchface): WatchfaceInspection {
  try {
    return inspectWatchface(picked.name, picked.bytes);
  } catch {
    return { title: null, screenCode: null, warnings: ['not_zip'] };
  }
}

async function saveToLibrary(db: SqlDatabase, picked: PickedWatchface, inspection: WatchfaceInspection): Promise<void> {
  const sizeBytes = picked.bytes.length;
  const fileName = copyToLibrary(picked);
  try {
    await addWatchface(db, {
      originalName: picked.name,
      fileName,
      sizeBytes,
      title: inspection.title,
      screenCode: inspection.screenCode,
      warnings: inspection.warnings,
    });
  } catch (error) {
    deleteFromLibrary(fileName);
    throw error;
  }
}

/**
 * Gadgetbridge'in yükleyicisine gönderir. Gönderim başlarsa kayda işlenir; kullanıcı döndüğünde kartta
 * "saatte göründü mü?" sorusu çıkar (sonuç bize gelmediği için). Gönderildiyse true.
 */
export async function sendWatchface(db: SqlDatabase, face: Watchface, firmwareText: string): Promise<boolean> {
  if (firmwareVerdict(firmwareText) === 'blocked') {
    const message = `Saatin yazılımı ${firmwareText}: bu sürümde imzasız kadran saatte görünmüyor. Yine de gönderilsin mi?`;
    if (!(await confirm('Büyük olasılıkla çalışmaz', message, 'Yine de gönder'))) return false;
  }
  const packageName = await gadgetbridgePackage(db);
  if (!packageName) return false;
  const file = libraryFile(face.fileName);
  if (!file.exists) {
    Alert.alert('Dosya bulunamadı', 'Kadran dosyası kitaplıkta yok. Kaydı silip dosyayı yeniden ekle.');
    return false;
  }
  await sendToGadgetbridge(packageName, file.contentUri);
  await markWatchfaceSent(db, face.id);
  return true;
}

export async function removeWatchface(db: SqlDatabase, face: Watchface): Promise<boolean> {
  const message = `${face.title ?? face.originalName} kitaplıktan silinsin mi? Saatteki kadranlar etkilenmez.`;
  if (!(await confirm('Kadranı sil', message, 'Sil', true))) return false;
  deleteFromLibrary(face.fileName);
  await deleteWatchface(db, face.id);
  return true;
}

/** Saatteki kadranları seçmek/silmek Gadgetbridge'in içinde (dışa açık değil); yalnız uygulamayı açarız. */
export async function openGadgetbridgeApp(db: SqlDatabase): Promise<void> {
  const packageName = await gadgetbridgePackage(db);
  if (packageName) openApp(packageName);
}

/** Sağlık → Kurulum'daki sürüm seçimine göre kurulu paket; yoksa kullanıcıya söylenir ve null döner. */
async function gadgetbridgePackage(db: SqlDatabase): Promise<string | null> {
  const { variant } = await loadHealthSettings(db);
  const packageName = await findInstalledGadgetbridge(variant);
  if (!packageName) Alert.alert('Gadgetbridge bulunamadı', GADGETBRIDGE_MISSING_MESSAGE);
  return packageName;
}
