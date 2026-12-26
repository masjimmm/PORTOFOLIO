import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { ProjectGalleryPhoto, ProjectPhotoPhase } from '../data/sniData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { idbCacheGet, idbCacheSet, subscribeWithRetry } from './idbCache';
import { isDeletedGrabaganSlide } from './portfolioProjectStore';

const MEDIA_CACHE_KEY = 'jj_portfolio_media_cache_v1';

export interface CustomPortfolioMediaRecord {
  id: string;
  userId: string;
  projectId: string;
  imageUrl: string; // Firestore-safe URL: https://... | data:image/...;base64,... | local://portfolio-media/<id> | /src/assets/...
  phase: ProjectPhotoPhase;
  stageLabel: string;
  caption: string;
  fileName: string;
  takenDate: string;
  createdAtIso?: string;
}

function removeDeletedMediaRecords(
  records: CustomPortfolioMediaRecord[]
): CustomPortfolioMediaRecord[] {
  return records.filter(
    (rec) => !(String(rec.projectId) === '14' && isDeletedGrabaganSlide(rec))
  );
}

const PREVIEW_CACHE_KEY = 'jj_portfolio_media_previews_v1';
const GUEST_RECORDS_KEY = 'jj_portfolio_media_guest_v1';
const MAX_LOCAL_PREVIEWS = 24;
export const MAX_PORTFOLIO_MEDIA_URL_CHARS = 350_000;
const TARGET_MEDIA_DATA_URI_CHARS = 300_000;

export const ALLOWED_DB_URL_REGEX =
  /^(https:\/\/|data:image\/(jpeg|jpg|png|webp);base64,|local:\/\/portfolio-media\/|\/src\/assets\/).+/;

export function generateMediaId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `pm_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `pm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isValidDatabaseImageUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.length > 0 &&
    trimmed.length <= MAX_PORTFOLIO_MEDIA_URL_CHARS &&
    ALLOWED_DB_URL_REGEX.test(trimmed)
  );
}

/**
 * Compresses an uploaded File into a crisp WebP/JPEG data URL under 300 KB
 * so it persists reliably in Firestore and renders across all browsers & Vercel.
 */
export async function compressImageFileToPreview(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      el.src = objectUrl;
    });

    const attempts = [
      { maxDim: 1200, quality: 0.78 },
      { maxDim: 1024, quality: 0.72 },
      { maxDim: 860, quality: 0.66 },
      { maxDim: 700, quality: 0.58 },
      { maxDim: 560, quality: 0.5 },
    ];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D tidak tersedia untuk pratinjau gambar.');
    }

    for (const attempt of attempts) {
      let targetW = img.naturalWidth || 1200;
      let targetH = img.naturalHeight || 800;
      if (targetW > attempt.maxDim || targetH > attempt.maxDim) {
        const ratio = Math.min(attempt.maxDim / targetW, attempt.maxDim / targetH);
        targetW = Math.max(1, Math.round(targetW * ratio));
        targetH = Math.max(1, Math.round(targetH * ratio));
      }

      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      let dataUrl = canvas.toDataURL('image/webp', attempt.quality);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      }
      if (dataUrl.length <= TARGET_MEDIA_DATA_URI_CHARS) {
        return dataUrl;
      }
    }

    throw new Error('Gambar terlalu besar setelah kompresi. Gunakan gambar lebih kecil atau URL HTTPS.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function loadPreviewCache(): Record<string, string> {
  try {
    const raw = localStorage.getItem(PREVIEW_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function savePreviewToCache(mediaId: string, previewDataUrl: string): void {
  try {
    const cache = loadPreviewCache();
    cache[mediaId] = previewDataUrl;
    const keys = Object.keys(cache);
    if (keys.length > MAX_LOCAL_PREVIEWS) {
      delete cache[keys[0]];
    }
    localStorage.setItem(PREVIEW_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Storage quota exceeded — keep runtime preview without crashing
  }
}

export function removePreviewFromCache(mediaId: string): void {
  try {
    const cache = loadPreviewCache();
    if (mediaId in cache) {
      delete cache[mediaId];
      localStorage.setItem(PREVIEW_CACHE_KEY, JSON.stringify(cache));
    }
  } catch {
    // ignore
  }
}

export function loadGuestPortfolioMedia(): CustomPortfolioMediaRecord[] {
  try {
    const raw = localStorage.getItem(GUEST_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? removeDeletedMediaRecords(parsed as CustomPortfolioMediaRecord[])
      : [];
  } catch {
    return [];
  }
}

export function saveGuestPortfolioMedia(records: CustomPortfolioMediaRecord[]): void {
  try {
    localStorage.setItem(
      GUEST_RECORDS_KEY,
      JSON.stringify(removeDeletedMediaRecords(records))
    );
  } catch {
    // ignore
  }
}

export function resolveRenderableMediaUrl(
  record: CustomPortfolioMediaRecord,
  runtimePreviews: Record<string, string>
): string {
  if (
    record.imageUrl.startsWith('data:image/') ||
    record.imageUrl.startsWith('https://') ||
    record.imageUrl.startsWith('/src/assets/')
  ) {
    return record.imageUrl;
  }
  if (runtimePreviews[record.id]) {
    return runtimePreviews[record.id];
  }
  const persistedCache = loadPreviewCache();
  if (persistedCache[record.id]) {
    return persistedCache[record.id];
  }
  return '';
}

export function toProjectGalleryPhoto(
  record: CustomPortfolioMediaRecord,
  resolvedUrl: string
): ProjectGalleryPhoto {
  return {
    id: record.id,
    url: resolvedUrl || record.imageUrl,
    phase: record.phase,
    stageLabel: record.stageLabel,
    stageLabelEn: record.stageLabel,
    caption: record.caption,
    captionEn: record.caption,
    takenDate: record.takenDate,
  };
}

export function subscribePublicPortfolioMedia(
  onRecords: (records: CustomPortfolioMediaRecord[]) => void,
  onCloudSettled?: () => void
): () => void {
  // Cached uploaded gallery photos first, so a Firestore quota wall does
  // not drop Jimmy's real project photos back to dummy seed images.
  let emittedCache = false;
  void idbCacheGet<CustomPortfolioMediaRecord[]>(MEDIA_CACHE_KEY).then((cached) => {
    if (Array.isArray(cached) && cached.length > 0) {
      emittedCache = true;
      onRecords(removeDeletedMediaRecords(cached));
    }
  });
  const q = query(collection(db, 'portfolioMedia'), orderBy('createdAt', 'desc'), limit(150));
  return subscribeWithRetry(
    (onError) =>
      onSnapshot(
        q,
        // Wajib: tanpa ini Firestore tidak mengirim callback saat
        // hanya metadata fromCache berubah (data server sama dengan
        // cache), sehingga settle tidak pernah terpicu dan kartu
        // 0 foto loading selamanya.
        { includeMetadataChanges: true },
        (snap) => {
          if (!snap.metadata.fromCache) onCloudSettled?.();
          const rows: CustomPortfolioMediaRecord[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId || ''),
              projectId: String(data.projectId || ''),
              imageUrl: String(data.imageUrl || ''),
              phase: data.phase === 'construction' ? 'construction' : 'render',
              stageLabel: String(data.stageLabel || 'Foto Proyek Kustom'),
              caption: String(data.caption || ''),
              fileName: String(data.fileName || ''),
              takenDate: String(data.takenDate || ''),
            };
          });
          const keptRows = removeDeletedMediaRecords(rows);
          if (keptRows.length > 0) void idbCacheSet(MEDIA_CACHE_KEY, keptRows);
          // Never let an empty snapshot wipe cached real photos.
          if (keptRows.length > 0 || !emittedCache) onRecords(keptRows);
        },
        onError
      ),
    'Portfolio media',
    onCloudSettled
  );
}

export async function saveCloudPortfolioMedia(
  record: CustomPortfolioMediaRecord
): Promise<void> {
  const path = `portfolioMedia/${record.id}`;
  const cleanUrl = record.imageUrl.trim();
  if (!isValidDatabaseImageUrl(cleanUrl)) {
    throw new Error('Gambar atau URL database tidak valid (gunakan berkas gambar terkompresi atau URL https://).');
  }
  try {
    await setDoc(doc(db, 'portfolioMedia', record.id), {
      userId: record.userId,
      projectId: record.projectId.slice(0, 80),
      imageUrl: cleanUrl.slice(0, MAX_PORTFOLIO_MEDIA_URL_CHARS),
      phase: record.phase,
      stageLabel: record.stageLabel.slice(0, 120),
      caption: record.caption.slice(0, 400),
      fileName: record.fileName.slice(0, 180),
      takenDate: record.takenDate.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudPortfolioMedia(mediaId: string): Promise<void> {
  const path = `portfolioMedia/${mediaId}`;
  try {
    await deleteDoc(doc(db, 'portfolioMedia', mediaId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
