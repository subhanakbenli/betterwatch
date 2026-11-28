import type { WatchfaceWarning } from './watchfaceArchive';

/** Uygulama içi kadran kitaplığındaki bir dosya. */
export interface Watchface {
  id: number;
  /** Kullanıcının seçtiği dosyanın adı (ör. "mavi.hwt"). */
  originalName: string;
  /** Kitaplık klasöründeki dosya adı. */
  fileName: string;
  sizeBytes: number;
  title: string | null;
  screenCode: string | null;
  /** Eklerken yapılan denetimin uyarıları; boşsa denetimden geçti. */
  warnings: WatchfaceWarning[];
  /** Unix zaman damgaları (ms). */
  addedAt: number;
  lastSentAt: number | null;
  /** Kullanıcının "saatte göründü mü?" yanıtı; null = hiç yanıtlanmadı. */
  appeared: boolean | null;
  answeredAt: number | null;
}

/**
 * Gadgetbridge sonucu bize bildirmez (docs/arastirma/kadran.md §2.3), bu yüzden kullanıcıya sorulur.
 * Son gönderimden sonra yanıt verilmediyse soru bekliyor demektir.
 */
export function isAwaitingAnswer(face: Pick<Watchface, 'lastSentAt' | 'answeredAt'>): boolean {
  if (face.lastSentAt === null) return false;
  return face.answeredAt === null || face.answeredAt < face.lastSentAt;
}

/**
 * Kadranlar birkaç MB olur. Seçici bütün dosya türlerini gösterdiği için yanlışlıkla seçilen büyük bir dosya
 * (ör. video) belleğe okunmadan bu sınırda reddedilir.
 */
export const MAX_WATCHFACE_BYTES = 50 * 1024 * 1024;

/** Bayt → "1,4 MB" / "820 KB" (1 KB = 1024 bayt). */
export function formatFileSize(bytes: number): string {
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${Math.ceil(kilobytes)} KB`;
  return `${String(Math.round((kilobytes / 1024) * 10) / 10).replace('.', ',')} MB`;
}
