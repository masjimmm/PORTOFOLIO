import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  sanitizePhotoUrl,
  type GreenPerformanceSpec,
  type PerformanceMetricItem,
  type PortfolioProject,
  type ProjectGalleryPhoto,
} from '../data/sniData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { saveCustomImageSlot } from './customImageStore';
import { idbCacheGet, idbCacheSet, subscribeWithRetry } from './idbCache';

export type PortfolioCategory = string;
export type PortfolioStatus = string;

export const PORTFOLIO_CATEGORIES: PortfolioCategory[] = [
  'Pendidikan',
  'Publik',
  'Komersial',
  'Hunian',
  'Interior',
  'Masterplan',
];

export const PORTFOLIO_CATEGORY_SUGGESTIONS: PortfolioCategory[] = [
  ...PORTFOLIO_CATEGORIES,
  'Peribadatan',
  'Fasilitas Kesehatan',
  'Ruang Publik',
];

export const PORTFOLIO_STATUSES: PortfolioStatus[] = [
  'Terbangun',
  'Desain/Visualisasi',
  'Terbangun Sebagian',
];

export function normalizePortfolioStatus(val: unknown): PortfolioStatus {
  const lower = typeof val === 'string' ? val.trim().toLowerCase() : '';
  if (lower.includes('sebagian')) return 'Terbangun Sebagian';
  if (
    lower.includes('tidak terbangun') ||
    lower.includes('konsep') ||
    lower.includes('skripsi') ||
    lower.includes('desain') ||
    lower.includes('visualisasi')
  ) {
    return 'Desain/Visualisasi';
  }
  if (lower.includes('terbangun') || lower.includes('selesai')) return 'Terbangun';
  return 'Desain/Visualisasi';
}


// Locations are shown consistently as "Kota/Kabupaten, Provinsi" only:
// no street addresses. Known project titles/place names from cloud, admin,
// and cached records are mapped to their regency/city and province.
export function normalizePortfolioLocation(title: unknown, val: unknown): string {
  const raw = typeof val === 'string' ? val.trim() : '';
  const hay = `${typeof title === 'string' ? title : ''} ${raw}`.toLowerCase();
  if (hay.includes('godean') && hay.includes('pilahan'))
    return 'Kab. Sleman & Kota Yogyakarta, DI Yogyakarta';
  if (hay.includes('pilahan')) return 'Kota Yogyakarta, DI Yogyakarta';
  if (hay.includes('godean')) return 'Kab. Sleman, DI Yogyakarta';
  if (hay.includes('timbulsloko') || hay.includes('timbulslooko') || hay.includes('demak'))
    return 'Kab. Demak, Jawa Tengah';
  if (hay.includes('ruko platinum') || hay.includes('arifin ahmad') || hay.includes('pekanbaru'))
    return 'Kota Pekanbaru, Riau';
  // Jimmy correction 2026-12-26: Pabrik Kayu Grabagan is in Grabag,
  // Kabupaten Magelang. This also repairs older cloud/cache records that
  // still carry the wrong Purworejo location for this project.
  if (
    hay.includes('grabag') ||
    hay.includes('magelang') ||
    (hay.includes('pabrik kayu') && hay.includes('purworejo'))
  )
    return 'Kab. Magelang, Jawa Tengah';
  if (hay.includes('purworejo')) return 'Kab. Purworejo, Jawa Tengah';
  if (hay.includes('purwokerto') || hay.includes('banyumas'))
    return 'Kab. Banyumas, Jawa Tengah';
  if (hay.includes('pekalongan')) return 'Kota Pekalongan, Jawa Tengah';
  // Jimmy correction 2026-12-28: Mixue Telaga Bodas (Semarang) and
  // F***S Project (DKI Jakarta) are separate projects, never combined.
  // An old combined record resolves to Mixue's Semarang location here;
  // the F***S card is its own built-in project.
  if (hay.includes('mixue') || hay.includes('telaga bodas'))
    return 'Kota Semarang, Jawa Tengah';
  if (hay.includes('f***s')) return 'DKI Jakarta';
  if (hay.includes('semarang') || hay.includes('tembalang') || hay.includes('k-house'))
    return 'Kota Semarang, Jawa Tengah';
  if (hay.includes('bandung')) return 'Kota Bandung, Jawa Barat';
  if (hay.includes('yogyakarta') || hay.includes('jogja'))
    return 'Kota Yogyakarta, DI Yogyakarta';
  if (hay.includes('jakarta')) return 'DKI Jakarta';
  if (/^(kota|kab\.)\s+.+,\s*.+$/i.test(raw)) return raw.slice(0, 120);
  return (raw || 'Indonesia').slice(0, 120);
}

// Jimmy asked on 2026-12-26 to delete the second Pabrik Kayu Grabagan
// image ("Tampak Udara Sisi dan Atap"). Older Firestore/cache records can
// still contain that slide, so filter it on every read/write path; the
// first and third images remain and counts renumber from the filtered list.
function normalizeSlideIdentity(value: unknown): string {
  return String(value || '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isDeletedGrabaganSlide(slide: {
  id?: unknown;
  stageLabel?: unknown;
  stageLabelEn?: unknown;
  caption?: unknown;
  captionEn?: unknown;
  url?: unknown;
  imageUrl?: unknown;
  fileName?: unknown;
}): boolean {
  const id = normalizeSlideIdentity(slide.id);
  const label = normalizeSlideIdentity(
    `${slide.stageLabel || ''} ${slide.stageLabelEn || ''}`
  );
  const caption = normalizeSlideIdentity(
    `${slide.caption || ''} ${slide.captionEn || ''}`
  );
  const source = normalizeSlideIdentity(
    `${slide.url || ''} ${slide.imageUrl || ''} ${slide.fileName || ''}`
  );
  const labelTokens = new Set(label.split(' ').filter(Boolean));
  return (
    id === 'p14 udara 2' ||
    label.includes('tampak udara sisi dan atap') ||
    label.includes('aerial side and roof') ||
    (labelTokens.has('udara') && labelTokens.has('sisi') && labelTokens.has('atap')) ||
    caption.startsWith('tampak udara sisi dan atap') ||
    source.includes('pabrik kayu grabagan tampak udara sisi') ||
    source.includes('grabagan tampak udara sisi atap')
  );
}

export function removeDeletedPortfolioSlides(
  projectId: number,
  title: unknown,
  gallery: ProjectGalleryPhoto[] | undefined
): ProjectGalleryPhoto[] | undefined {
  if (!gallery) return gallery;
  const isGrabagan =
    projectId === 14 || normalizeSlideIdentity(title).includes('grabag');
  if (!isGrabagan) return gallery;
  return gallery.filter((slide) => !isDeletedGrabaganSlide(slide));
}

export interface PortfolioProjectRecord {
  docId: string;
  projectId: number;
  userId: string;
  title: string;
  category: PortfolioCategory;
  location: string;
  year: string;
  status: PortfolioStatus;
  tools: string;
  desc: string;
  rev: string;
  coverImageUrl: string;
  isBuiltInOverride: boolean;
  gallery?: ProjectGalleryPhoto[];
  greenSpecs?: GreenPerformanceSpec[];
  performanceBadge?: string;
  performanceMetrics?: PerformanceMetricItem[];
  performanceNote?: string;
  updatedAtMs?: number;
}

const LOCAL_PROJECTS_KEY = 'jj_portfolio_projects_v1';
const LOCAL_HIDDEN_IDS_KEY = 'jj_portfolio_hidden_ids_v1';

export const COVER_IMAGE_REGEX = /^($|(https:\/\/|data:image\/(jpeg|jpg|png|webp);base64,).+)$/;
export const MAX_COVER_IMAGE_CHARS = 340000;
export const MAX_SLIDE_IMAGE_CHARS = 180000;
export const MAX_GALLERY_SLIDES = 12;
export const MAX_GREEN_SPECS = 12;
export const MAX_PERF_METRICS = 12;

export function makeProjectDocId(projectId: number): string {
  return `proj_${Math.floor(Math.abs(projectId))}`;
}

export function makeHiddenDocId(projectId: number): string {
  return `hidden_${Math.floor(Math.abs(projectId))}`;
}

export function isValidCoverImageInput(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  return trimmed.length <= MAX_COVER_IMAGE_CHARS && COVER_IMAGE_REGEX.test(trimmed);
}

/**
 * Compresses an uploaded image file so that its data URL stays safely under Firestore's
 * size limit and loads swiftly on mobile devices.
 */
async function compressImageWithBudget(
  file: File,
  maxChars: number,
  attempts: Array<{ maxDim: number; quality: number }>
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      el.src = objectUrl;
    });

    for (const attempt of attempts) {
      let targetW = img.naturalWidth || 960;
      let targetH = img.naturalHeight || 600;
      if (targetW > attempt.maxDim || targetH > attempt.maxDim) {
        const ratio = Math.min(attempt.maxDim / targetW, attempt.maxDim / targetH);
        targetW = Math.max(1, Math.round(targetW * ratio));
        targetH = Math.max(1, Math.round(targetH * ratio));
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D tidak tersedia.');
      ctx.drawImage(img, 0, 0, targetW, targetH);

      let dataUrl = canvas.toDataURL('image/webp', attempt.quality);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      }
      if (dataUrl.length <= maxChars) {
        return dataUrl;
      }
    }

    throw new Error('Gambar terlalu besar setelah kompresi. Gunakan gambar lebih kecil atau URL HTTPS.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressPortfolioCoverImage(file: File): Promise<string> {
  return compressImageWithBudget(file, MAX_SLIDE_IMAGE_CHARS, [
    { maxDim: 1120, quality: 0.74 },
    { maxDim: 920, quality: 0.68 },
    { maxDim: 760, quality: 0.6 },
    { maxDim: 600, quality: 0.54 },
    { maxDim: 480, quality: 0.48 },
  ]);
}

/**
 * Mobile-optimized compression for multi-slide gallery images (lightweight payload <= 180 KB).
 */
export async function compressPortfolioSlideImage(file: File): Promise<string> {
  return compressImageWithBudget(file, MAX_SLIDE_IMAGE_CHARS, [
    { maxDim: 1080, quality: 0.72 },
    { maxDim: 900, quality: 0.66 },
    { maxDim: 740, quality: 0.6 },
    { maxDim: 600, quality: 0.54 },
    { maxDim: 480, quality: 0.48 },
  ]);
}

export function loadLocalPortfolioProjects(): PortfolioProjectRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as PortfolioProjectRecord[]).map((rec) => ({
      ...rec,
      category: resolvePortfolioCategory(rec.title || '', rec.category),
      location: normalizePortfolioLocation(rec.title || '', rec.location),
      gallery: removeDeletedPortfolioSlides(rec.projectId, rec.title, rec.gallery),
    }));
  } catch {
    return [];
  }
}

export function saveLocalPortfolioProjects(records: PortfolioProjectRecord[]): void {
  // Durable copy in IndexedDB: uploaded photos are data URIs and the full
  // JSON easily exceeds the localStorage quota, which used to make this
  // cache silently empty and the gallery fall back to dummy seed photos
  // whenever Firestore hit its daily read quota.
  void idbCacheSet(LOCAL_PROJECTS_KEY, records);
  try {
    localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(records));
  } catch {
    // Too large for localStorage; IndexedDB copy above is the real cache.
  }
}


export function loadLocalHiddenProjectIds(): number[] {
  try {
    const raw = localStorage.getItem(LOCAL_HIDDEN_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
  } catch {
    return [];
  }
}

export function saveLocalHiddenProjectIds(ids: number[]): void {
  try {
    localStorage.setItem(LOCAL_HIDDEN_IDS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

// Category aliases merged into one canonical name (Jimmy's decision
// 2026-12-19: housing projects use "Hunian" only, so the gallery filter does
// not split them between "Hunian" and "Residensial"). Applied in
// sanitizeCategory, which every record path (cloud, local, admin save) goes
// through, so re-saving from admin also writes the canonical name.
const CATEGORY_ALIASES: Record<string, PortfolioCategory> = {
  residensial: 'Hunian',
};

function sanitizeCategory(val: unknown): PortfolioCategory {
  if (typeof val === 'string') {
    const trimmed = val.trim().slice(0, 48);
    if (trimmed) return CATEGORY_ALIASES[trimmed.toLowerCase()] ?? trimmed;
  }
  return 'Publik';
}

// Category corrections for cloud/admin records whose stored category is
// wrong (Masjid Pilahan was saved as "Pendidikan"; a mosque belongs to
// "Peribadatan"). Keyed by normalized title, same pattern as the
// removed-title blocklist, so the gallery and category filter always show the
// corrected category even before the cloud record itself is re-saved.
const CATEGORY_OVERRIDES_BY_TITLE: Record<string, PortfolioCategory> = {
  'masjid pilahan': 'Peribadatan',
};

export function resolvePortfolioCategory(
  title: string,
  category: unknown
): PortfolioCategory {
  const normalizedTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return CATEGORY_OVERRIDES_BY_TITLE[normalizedTitle] ?? sanitizeCategory(category);
}

function sanitizeStatus(val: unknown): PortfolioStatus {
  return normalizePortfolioStatus(val);
}

function sanitizeGallerySlides(
  raw: unknown,
  budgetBytes = 640000,
  offloadCollector?: Array<{ id: string; url: string; stageLabel: string }>
): ProjectGalleryPhoto[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ProjectGalleryPhoto[] = [];
  let usedChars = 0;
  for (let i = 0; i < Math.min(raw.length, MAX_GALLERY_SLIDES); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 80)
        : `slide-${i + 1}`;
    const phase = obj.phase === 'construction' ? 'construction' : 'render';
    const stageLabel =
      typeof obj.stageLabel === 'string' && obj.stageLabel.trim()
        ? obj.stageLabel.trim().slice(0, 140)
        : `Slide ${String(i + 1).padStart(2, '0')}`;
    const stageLabelEn =
      typeof obj.stageLabelEn === 'string' && obj.stageLabelEn.trim()
        ? obj.stageLabelEn.trim().slice(0, 140)
        : stageLabel;
    const caption =
      typeof obj.caption === 'string' ? obj.caption.trim().slice(0, 600) : '';
    const captionEn =
      typeof obj.captionEn === 'string' && obj.captionEn.trim()
        ? obj.captionEn.trim().slice(0, 600)
        : caption;
    const takenDate =
      typeof obj.takenDate === 'string' ? obj.takenDate.trim().slice(0, 64) : '';
    const categoryLabel =
      typeof obj.categoryLabel === 'string' && obj.categoryLabel.trim()
        ? obj.categoryLabel.trim().slice(0, 40)
        : phase === 'construction'
          ? 'Konstruksi'
          : 'Render';

    const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
    let url = sanitizePhotoUrl(rawUrl);
    if (url.startsWith('data:image/')) {
      if (url.length > MAX_COVER_IMAGE_CHARS) {
        continue;
      }
      if (url.length <= MAX_SLIDE_IMAGE_CHARS && usedChars + url.length <= budgetBytes) {
        usedChars += url.length;
      } else if (offloadCollector) {
        // Offload larger/overflow slide image to /customImages/portfolio-photo-${id}
        offloadCollector.push({ id, url, stageLabel });
        url = '';
      } else {
        // On read, keep intact if within safe size
        if (usedChars + url.length <= budgetBytes) {
          usedChars += url.length;
        }
      }
    } else if (url.length > 1000) {
      url = url.slice(0, 1000);
    }

    out.push({
      id,
      url,
      phase,
      categoryLabel,
      stageLabel,
      stageLabelEn,
      caption,
      captionEn,
      takenDate,
    });
  }
  return out;
}

function sanitizeGreenSpecs(raw: unknown): GreenPerformanceSpec[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: GreenPerformanceSpec[] = [];
  for (let i = 0; i < Math.min(raw.length, MAX_GREEN_SPECS); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 120) : '';
    const value = typeof obj.value === 'string' ? obj.value.trim().slice(0, 100) : '';
    const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 320) : '';
    if (!label && !value && !note) continue;
    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : `gs-${i + 1}`,
      label: label || 'Parameter Kinerja',
      value: value || '—',
      note,
    });
  }
  return out;
}

function sanitizePerfMetrics(raw: unknown): PerformanceMetricItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: PerformanceMetricItem[] = [];
  for (let i = 0; i < Math.min(raw.length, MAX_PERF_METRICS); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 160) : '';
    const value = typeof obj.value === 'string' ? obj.value.trim().slice(0, 180) : '';
    if (!label && !value) continue;
    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : `pm-${i + 1}`,
      label: label || 'Metrik Kinerja',
      value: value || '—',
    });
  }
  return out;
}

export function subscribePublicPortfolioProjects(
  onRecords: (records: PortfolioProjectRecord[]) => void,
  onCloudSettled?: () => void
): () => void {
  // Show Jimmy's real uploaded photos from the on-device cache first, so a
  // Firestore quota wall never swaps them for dummy seed photos.
  void idbCacheGet<PortfolioProjectRecord[]>(LOCAL_PROJECTS_KEY).then((cached) => {
    if (Array.isArray(cached) && cached.length > 0) {
      onRecords(
        cached
          .filter((r) => r && r.projectId > 0)
          .map((rec) => ({
            ...rec,
            category: resolvePortfolioCategory(rec.title || '', rec.category),
            location: normalizePortfolioLocation(rec.title || '', rec.location),
            gallery: removeDeletedPortfolioSlides(rec.projectId, rec.title, rec.gallery),
          }))
      );
    }
  });
  const q = query(collection(db, 'portfolioProjects'), orderBy('updatedAt', 'desc'), limit(100));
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
          const rows: PortfolioProjectRecord[] = snap.docs.map((d) => {
            const data = d.data();
            const updatedAtMs =
              data.updatedAt && typeof data.updatedAt.toMillis === 'function'
                ? data.updatedAt.toMillis()
                : Date.now();
            const parsedGallery = removeDeletedPortfolioSlides(
              Number(data.projectId) || 0,
              String(data.title || ''),
              sanitizeGallerySlides(data.gallery, 950000)
            );
            const parsedGreenSpecs = sanitizeGreenSpecs(data.greenSpecs);
            const parsedMetrics = sanitizePerfMetrics(data.performanceMetrics);
            return {
              docId: d.id,
              projectId: Number(data.projectId) || 0,
              userId: String(data.userId || ''),
              title: String(data.title || 'Proyek Tanpa Judul'),
              category: resolvePortfolioCategory(
                String(data.title || ''),
                data.category
              ),
              location: normalizePortfolioLocation(String(data.title || ''), data.location),
              year: String(data.year || new Date().getFullYear()),
              status: sanitizeStatus(data.status),
              tools: String(data.tools || 'Revit · SketchUp'),
              desc: String(data.desc || ''),
              rev: String(data.rev || ''),
              coverImageUrl: sanitizePhotoUrl(String(data.coverImageUrl || '')),
              isBuiltInOverride: Boolean(data.isBuiltInOverride),
              ...(parsedGallery !== undefined ? { gallery: parsedGallery } : {}),
              ...(parsedGreenSpecs !== undefined ? { greenSpecs: parsedGreenSpecs } : {}),
              ...(typeof data.performanceBadge === 'string'
                ? { performanceBadge: data.performanceBadge.slice(0, 40) }
                : {}),
              ...(parsedMetrics !== undefined ? { performanceMetrics: parsedMetrics } : {}),
              ...(typeof data.performanceNote === 'string'
                ? { performanceNote: data.performanceNote.slice(0, 1000) }
                : {}),
              updatedAtMs,
            };
          });
          const valid = rows.filter((r) => r.projectId > 0);
          if (valid.length > 0) saveLocalPortfolioProjects(valid);
          onRecords(valid);
        },
        onError
      ),
    'Portfolio projects',
    onCloudSettled
  );
}

export function subscribeHiddenPortfolioProjects(
  onHiddenIds: (ids: number[]) => void
): () => void {
  const q = query(collection(db, 'portfolioHiddenProjects'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const ids = snap.docs
        .map((d) => Number(d.data().projectId))
        .filter((n) => Number.isFinite(n) && n > 0);
      onHiddenIds(ids);
    },
    (err) => {
      console.warn('Hidden portfolio projects subscription fallback:', err);
    }
  );
}

export async function saveCloudPortfolioProject(
  record: PortfolioProjectRecord,
  adminEmail?: string | null
): Promise<void> {
  const docId = makeProjectDocId(record.projectId);
  const path = `portfolioProjects/${docId}`;
  const offloadSlides: Array<{ id: string; url: string; stageLabel: string }> = [];
  const cloudGallery = removeDeletedPortfolioSlides(
    record.projectId,
    record.title,
    sanitizeGallerySlides(record.gallery, 640000, offloadSlides)
  );

  // Offload any overflow slide images into /customImages/portfolio-photo-${id}
  if (offloadSlides.length > 0 && adminEmail) {
    for (const slide of offloadSlides) {
      await saveCustomImageSlot({
        slotId: `portfolio-photo-${slide.id}`,
        imageUrl: slide.url,
        label: `${record.title} · ${slide.stageLabel}`,
        adminEmail,
      });
    }
  }

  // Derive Firestore coverImageUrl without duplicating heavy base64 already inside gallery[0].url
  const firstSlideUrl = cloudGallery?.[0]?.url?.trim() || '';
  const rawCover = record.coverImageUrl.trim();
  let effectiveCover = '';
  if (firstSlideUrl.startsWith('https://')) {
    effectiveCover = firstSlideUrl;
  } else if (firstSlideUrl.startsWith('data:image/')) {
    // Already persisted inside gallery[0].url — leave coverImageUrl empty to save ~180KB per doc
    effectiveCover = '';
  } else if (rawCover && isValidCoverImageInput(rawCover)) {
    effectiveCover = rawCover;
  }

  const normalizedFields: Record<string, unknown> = {
    title: (record.title.trim() || 'Proyek Arsitektur Baru').slice(0, 160),
    category: resolvePortfolioCategory(record.title, record.category),
    location: normalizePortfolioLocation(record.title, record.location),
    year: (record.year.trim() || String(new Date().getFullYear())).slice(0, 20),
    status: sanitizeStatus(record.status),
    tools: (record.tools.trim() || 'Arsitektur · BIM').slice(0, 240),
    desc: (record.desc.trim() || 'Deskripsi proyek arsitektur.').slice(0, 2500),
    rev: record.rev.trim().slice(0, 1200),
    coverImageUrl: effectiveCover.slice(0, MAX_COVER_IMAGE_CHARS),
  };

  if (cloudGallery !== undefined) {
    normalizedFields.gallery = cloudGallery;
  }
  const cloudGreenSpecs = sanitizeGreenSpecs(record.greenSpecs);
  if (cloudGreenSpecs !== undefined) {
    normalizedFields.greenSpecs = cloudGreenSpecs;
  }
  if (typeof record.performanceBadge === 'string') {
    normalizedFields.performanceBadge = record.performanceBadge.trim().slice(0, 40);
  }
  const cloudPerfMetrics = sanitizePerfMetrics(record.performanceMetrics);
  if (cloudPerfMetrics !== undefined) {
    normalizedFields.performanceMetrics = cloudPerfMetrics;
  }
  if (typeof record.performanceNote === 'string') {
    normalizedFields.performanceNote = record.performanceNote.trim().slice(0, 1000);
  }

  const ref = doc(db, 'portfolioProjects', docId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...normalizedFields,
        userId: record.userId.slice(0, 128),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        docId,
        projectId: Math.floor(Math.abs(record.projectId)),
        userId: record.userId.slice(0, 128),
        ...normalizedFields,
        isBuiltInOverride: Boolean(record.isBuiltInOverride),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudPortfolioProject(projectId: number): Promise<void> {
  const docId = makeProjectDocId(projectId);
  const path = `portfolioProjects/${docId}`;
  try {
    await deleteDoc(doc(db, 'portfolioProjects', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function hideCloudBuiltInProject(
  projectId: number,
  userId: string
): Promise<void> {
  const docId = makeHiddenDocId(projectId);
  const path = `portfolioHiddenProjects/${docId}`;
  try {
    await setDoc(doc(db, 'portfolioHiddenProjects', docId), {
      docId,
      projectId: Math.floor(Math.abs(projectId)),
      userId: userId.slice(0, 128),
      hiddenAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function restoreCloudBuiltInProject(projectId: number): Promise<void> {
  const docId = makeHiddenDocId(projectId);
  const path = `portfolioHiddenProjects/${docId}`;
  try {
    await deleteDoc(doc(db, 'portfolioHiddenProjects', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function buildPortfolioProjectFromRecord(
  record: PortfolioProjectRecord
): PortfolioProject {
  const keptGallery = removeDeletedPortfolioSlides(
    record.projectId,
    record.title,
    record.gallery
  );
  const firstSlideUrl = sanitizePhotoUrl(keptGallery?.[0]?.url);
  const coverUrl = firstSlideUrl || sanitizePhotoUrl(record.coverImageUrl);
  const gallery: ProjectGalleryPhoto[] =
    keptGallery && keptGallery.length > 0
      ? keptGallery.map((g) => ({ ...g, url: sanitizePhotoUrl(g.url) }))
      : coverUrl
        ? [
          {
            id: `custom-cover-${record.projectId}`,
            url: coverUrl,
            phase: 'render',
            categoryLabel: 'Render',
            stageLabel: `${record.title} — Tampak Utama`,
            stageLabelEn: `${record.title} — Primary View`,
            caption: record.desc,
            captionEn: record.desc,
            takenDate: `${record.status} · ${record.year}`,
          },
        ]
        : [];

  return {
    id: record.projectId,
    title: record.title,
    category: resolvePortfolioCategory(record.title, record.category),
    location: normalizePortfolioLocation(record.title, record.location),
    year: record.year,
    status: record.status,
    tools: record.tools,
    desc: record.desc,
    rev:
      record.rev ||
      'Dokumentasi proyek arsitektur & rekayasa yang dikelola melalui editor portofolio.',
    image: coverUrl,
    gallery,
    ...(record.greenSpecs !== undefined ? { greenSpecs: record.greenSpecs } : {}),
    ...(record.performanceBadge !== undefined
      ? { performanceBadge: record.performanceBadge }
      : {}),
    ...(record.performanceMetrics !== undefined
      ? { performanceMetrics: record.performanceMetrics }
      : {}),
    ...(record.performanceNote !== undefined
      ? { performanceNote: record.performanceNote }
      : {}),
  };
}
