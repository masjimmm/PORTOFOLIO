import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { idbCacheGet, idbCacheSet, subscribeWithRetry } from './idbCache';

export interface CustomImageRecord {
  slotId: string;
  imageUrl: string;
  label: string;
  updatedBy: string;
}

const LOCAL_CACHE_KEY = 'jj_custom_images_cache_v1';
const MAX_FIRESTORE_DATA_URI_CHARS = 320_000;

export function sanitizeSlotId(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
}

export function loadLocalImageCache(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveLocalImageCache(map: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota if browser storage is tight — Firestore holds truth
  }
}

/**
 * Compresses any local image file into a crisp WebP/JPEG Data URI under 320 KB
 * so it passes Firestore security rules (max 350,000 chars) and loads instantly.
 */
export async function compressImageFileForFirestore(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Harap pilih berkas gambar berformat JPG, PNG, atau WebP.');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Ukuran berkas melebihi 20 MB.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      el.src = bitmapUrl;
    });

    const widths = [1280, 1024, 840, 680];
    const qualities = [0.84, 0.74, 0.64, 0.54];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser tidak mendukung pemrosesan gambar Canvas.');

    for (const maxW of widths) {
      const ratio = img.width > maxW ? maxW / img.width : 1;
      const targetW = Math.max(1, Math.round(img.width * ratio));
      const targetH = Math.max(1, Math.round(img.height * ratio));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const q of qualities) {
        const webp = canvas.toDataURL('image/webp', q);
        if (
          webp.startsWith('data:image/webp;base64,') &&
          webp.length <= MAX_FIRESTORE_DATA_URI_CHARS
        ) {
          return webp;
        }
        const jpeg = canvas.toDataURL('image/jpeg', q);
        if (
          jpeg.startsWith('data:image/jpeg;base64,') &&
          jpeg.length <= MAX_FIRESTORE_DATA_URI_CHARS
        ) {
          return jpeg;
        }
      }
    }

    // Final compact fallback
    canvas.width = 560;
    canvas.height = Math.max(1, Math.round((img.height / img.width) * 560));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const fallback = canvas.toDataURL('image/jpeg', 0.5);
    if (fallback.length > MAX_FIRESTORE_DATA_URI_CHARS) {
      throw new Error('Gambar terlalu kompleks untuk dikompresi ke database cloud.');
    }
    return fallback;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function isValidCustomImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.length < 10 || trimmed.length > 350_000) return false;
  return /^(https:\/\/|data:image\/(jpeg|jpg|png|webp);base64,).+/.test(trimmed);
}

export function subscribeCustomImages(
  onChange: (map: Record<string, string>) => void,
  onCloudSettled?: () => void
): () => void {
  // Cached custom image slots first (portrait, banner, offloaded project
  // photos): data URIs overflow localStorage, so IndexedDB is the durable
  // copy that keeps Jimmy's real photos up during a Firestore quota wall.
  let emittedCache = false;
  void idbCacheGet<Record<string, string>>(LOCAL_CACHE_KEY).then((cached) => {
    if (cached && typeof cached === 'object' && Object.keys(cached).length > 0) {
      emittedCache = true;
      onChange({ ...loadLocalImageCache(), ...cached });
    }
  });
  const colRef = query(collection(db, 'customImages'), limit(200));
  return subscribeWithRetry(
    (onError) =>
      onSnapshot(
        colRef,
        // Wajib: tanpa ini Firestore tidak mengirim callback saat
        // hanya metadata fromCache berubah (data server sama dengan
        // cache), sehingga settle tidak pernah terpicu dan kartu
        // 0 foto loading selamanya.
        { includeMetadataChanges: true },
        (snap) => {
          if (!snap.metadata.fromCache) onCloudSettled?.();
          const next: Record<string, string> = {};
          snap.forEach((d) => {
            const data = d.data() as Partial<CustomImageRecord>;
            if (typeof data.imageUrl === 'string' && data.imageUrl.length >= 10) {
              next[d.id] = data.imageUrl;
            }
          });
          if (Object.keys(next).length > 0) {
            void idbCacheSet(LOCAL_CACHE_KEY, next);
            saveLocalImageCache(next);
          }
          if (Object.keys(next).length > 0 || !emittedCache) onChange(next);
        },
        onError
      ),
    'Custom images',
    onCloudSettled
  );
}

export async function saveCustomImageSlot(params: {
  slotId: string;
  imageUrl: string;
  label: string;
  adminEmail: string;
}): Promise<void> {
  const cleanId = sanitizeSlotId(params.slotId);
  const cleanUrl = params.imageUrl.trim();
  if (!isValidCustomImageUrl(cleanUrl)) {
    throw new Error('URL atau data gambar tidak valid (gunakan berkas gambar atau URL https://).');
  }
  const ref = doc(db, 'customImages', cleanId);
  await setDoc(ref, {
    slotId: cleanId,
    imageUrl: cleanUrl,
    label: (params.label.trim() || cleanId).slice(0, 160),
    updatedBy: params.adminEmail.slice(0, 160),
    updatedAt: serverTimestamp(),
  });
}

export async function resetCustomImageSlot(slotId: string): Promise<void> {
  const cleanId = sanitizeSlotId(slotId);
  const ref = doc(db, 'customImages', cleanId);
  await deleteDoc(ref);
}
