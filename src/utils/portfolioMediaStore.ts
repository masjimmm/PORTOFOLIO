import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { ProjectGalleryPhoto, ProjectPhotoPhase } from '../data/sniData';
import { db, handleFirestoreError, OperationType } from '../firebase';

export interface CustomPortfolioMediaRecord {
  id: string;
  userId: string;
  projectId: string;
  imageUrl: string; // Firestore-safe URL: https://... | local://portfolio-media/<id> | /src/assets/...
  phase: ProjectPhotoPhase;
  stageLabel: string;
  caption: string;
  fileName: string;
  takenDate: string;
  createdAtIso?: string;
}

const PREVIEW_CACHE_KEY = 'jj_portfolio_media_previews_v1';
const GUEST_RECORDS_KEY = 'jj_portfolio_media_guest_v1';
const MAX_LOCAL_PREVIEWS = 24;

export const ALLOWED_DB_URL_REGEX = /^(https:\/\/|local:\/\/portfolio-media\/|\/src\/assets\/).+/;

export function generateMediaId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `pm_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `pm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isValidDatabaseImageUrl(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.length > 0 && trimmed.length <= 1000 && ALLOWED_DB_URL_REGEX.test(trimmed);
}

/**
 * Compresses an uploaded File into a lightweight WebP/JPEG data URL strictly for
 * client-side preview rendering (never written to Firestore documents).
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

    const maxDim = 1280;
    let targetW = img.naturalWidth || 1200;
    let targetH = img.naturalHeight || 800;
    if (targetW > maxDim || targetH > maxDim) {
      const ratio = Math.min(maxDim / targetW, maxDim / targetH);
      targetW = Math.max(1, Math.round(targetW * ratio));
      targetH = Math.max(1, Math.round(targetH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D tidak tersedia untuk pratinjau gambar.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP for compact client cache; fall back to JPEG
    let dataUrl = canvas.toDataURL('image/webp', 0.8);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    }
    return dataUrl;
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
    return Array.isArray(parsed) ? (parsed as CustomPortfolioMediaRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveGuestPortfolioMedia(records: CustomPortfolioMediaRecord[]): void {
  try {
    localStorage.setItem(GUEST_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // ignore
  }
}

export function resolveRenderableMediaUrl(
  record: CustomPortfolioMediaRecord,
  runtimePreviews: Record<string, string>
): string {
  if (runtimePreviews[record.id]) {
    return runtimePreviews[record.id];
  }
  const persistedCache = loadPreviewCache();
  if (persistedCache[record.id]) {
    return persistedCache[record.id];
  }
  if (record.imageUrl.startsWith('https://') || record.imageUrl.startsWith('/src/assets/')) {
    return record.imageUrl;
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
  onRecords: (records: CustomPortfolioMediaRecord[]) => void
): () => void {
  const q = query(collection(db, 'portfolioMedia'), orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snap) => {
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
      onRecords(rows);
    },
    () => {
      // Silently ignore read errors if collection has not been initialized yet
    }
  );
}

export async function saveCloudPortfolioMedia(
  record: CustomPortfolioMediaRecord
): Promise<void> {
  const path = `portfolioMedia/${record.id}`;
  if (!isValidDatabaseImageUrl(record.imageUrl)) {
    throw new Error('URL database gambar harus diawali https:// atau local://portfolio-media/.');
  }
  try {
    await setDoc(doc(db, 'portfolioMedia', record.id), {
      userId: record.userId,
      projectId: record.projectId.slice(0, 80),
      imageUrl: record.imageUrl.slice(0, 1000),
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
