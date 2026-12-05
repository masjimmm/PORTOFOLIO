import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  CONSTRUCTION_CAMPUS_URL,
  DEFAULT_HERO_BG_URL,
  RENDER_COMMERCIAL_CAFE_URL,
  RENDER_WARM_INTERIOR_URL,
  SHOWCASE_CAMPUS_URL,
  SHOWCASE_RESIDENCE_URL,
  type PortfolioProject,
} from '../data/sniData';
import { db, handleFirestoreError, OperationType } from '../firebase';

export type PortfolioCategory = PortfolioProject['category'];
export type PortfolioStatus = PortfolioProject['status'];

export const PORTFOLIO_CATEGORIES: PortfolioCategory[] = [
  'Pendidikan',
  'Publik',
  'Komersial',
  'Residensial',
  'Interior',
  'Masterplan',
];

export const PORTFOLIO_STATUSES: PortfolioStatus[] = [
  'Sudah Terbangun',
  'Terbangun Sebagian',
  'Konsep / Skripsi',
  'Tidak Terbangun',
];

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
  updatedAtMs?: number;
}

const LOCAL_PROJECTS_KEY = 'jj_portfolio_projects_v1';
const LOCAL_HIDDEN_IDS_KEY = 'jj_portfolio_hidden_ids_v1';

export const COVER_IMAGE_REGEX = /^($|(https:\/\/|data:image\/(jpeg|jpg|png|webp);base64,).+)$/;
export const MAX_COVER_IMAGE_CHARS = 340000;

export function makeProjectDocId(projectId: number): string {
  return `proj_${Math.floor(Math.abs(projectId))}`;
}

export function makeHiddenDocId(projectId: number): string {
  return `hidden_${Math.floor(Math.abs(projectId))}`;
}

export function getDefaultCoverByCategory(category: PortfolioCategory): string {
  switch (category) {
    case 'Pendidikan':
      return SHOWCASE_CAMPUS_URL;
    case 'Publik':
      return CONSTRUCTION_CAMPUS_URL;
    case 'Komersial':
      return RENDER_COMMERCIAL_CAFE_URL;
    case 'Residensial':
      return SHOWCASE_RESIDENCE_URL;
    case 'Interior':
      return RENDER_WARM_INTERIOR_URL;
    case 'Masterplan':
    default:
      return DEFAULT_HERO_BG_URL;
  }
}

export function isValidCoverImageInput(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  return trimmed.length <= MAX_COVER_IMAGE_CHARS && COVER_IMAGE_REGEX.test(trimmed);
}

/**
 * Compresses an uploaded image file so that its data URL stays safely under Firestore's
 * 350,000-character limit and loads swiftly in the portfolio grid.
 */
export async function compressPortfolioCoverImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas gambar sampul.'));
      el.src = objectUrl;
    });

    const attempts: Array<{ maxDim: number; quality: number }> = [
      { maxDim: 1200, quality: 0.78 },
      { maxDim: 960, quality: 0.7 },
      { maxDim: 760, quality: 0.62 },
      { maxDim: 600, quality: 0.55 },
    ];

    for (const attempt of attempts) {
      let targetW = img.naturalWidth || 1200;
      let targetH = img.naturalHeight || 750;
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
      if (dataUrl.length <= MAX_COVER_IMAGE_CHARS) {
        return dataUrl;
      }
    }

    throw new Error('Gambar terlalu besar setelah kompresi. Gunakan gambar lebih kecil atau URL HTTPS.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function loadLocalPortfolioProjects(): PortfolioProjectRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PortfolioProjectRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalPortfolioProjects(records: PortfolioProjectRecord[]): void {
  try {
    localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota issues gracefully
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

function sanitizeCategory(val: unknown): PortfolioCategory {
  return PORTFOLIO_CATEGORIES.includes(val as PortfolioCategory)
    ? (val as PortfolioCategory)
    : 'Publik';
}

function sanitizeStatus(val: unknown): PortfolioStatus {
  return PORTFOLIO_STATUSES.includes(val as PortfolioStatus)
    ? (val as PortfolioStatus)
    : 'Konsep / Skripsi';
}

export function subscribePublicPortfolioProjects(
  onRecords: (records: PortfolioProjectRecord[]) => void
): () => void {
  const q = query(collection(db, 'portfolioProjects'), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const rows: PortfolioProjectRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const updatedAtMs =
          data.updatedAt && typeof data.updatedAt.toMillis === 'function'
            ? data.updatedAt.toMillis()
            : Date.now();
        return {
          docId: d.id,
          projectId: Number(data.projectId) || 0,
          userId: String(data.userId || ''),
          title: String(data.title || 'Proyek Tanpa Judul'),
          category: sanitizeCategory(data.category),
          location: String(data.location || 'Indonesia'),
          year: String(data.year || new Date().getFullYear()),
          status: sanitizeStatus(data.status),
          tools: String(data.tools || 'Revit · SketchUp'),
          desc: String(data.desc || ''),
          rev: String(data.rev || ''),
          coverImageUrl: String(data.coverImageUrl || ''),
          isBuiltInOverride: Boolean(data.isBuiltInOverride),
          updatedAtMs,
        };
      });
      onRecords(rows.filter((r) => r.projectId > 0));
    },
    () => {
      // Ignore transient read errors if offline or uninitialized
    }
  );
}

export function subscribeHiddenPortfolioProjects(
  onHiddenIds: (ids: number[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'portfolioHiddenProjects'),
    (snap) => {
      const ids = snap.docs
        .map((d) => Number(d.data().projectId))
        .filter((n) => Number.isFinite(n) && n > 0);
      onHiddenIds(ids);
    },
    () => {
      // Ignore transient read errors if offline or uninitialized
    }
  );
}

export async function saveCloudPortfolioProject(
  record: PortfolioProjectRecord
): Promise<void> {
  const docId = makeProjectDocId(record.projectId);
  const path = `portfolioProjects/${docId}`;
  const cleanCover = record.coverImageUrl.trim();

  if (!isValidCoverImageInput(cleanCover)) {
    throw new Error('Gambar sampul tidak valid atau terlalu besar (maks. 340 KB).');
  }

  const normalizedFields = {
    title: (record.title.trim() || 'Proyek Arsitektur Baru').slice(0, 160),
    category: sanitizeCategory(record.category),
    location: (record.location.trim() || 'Indonesia').slice(0, 120),
    year: (record.year.trim() || String(new Date().getFullYear())).slice(0, 20),
    status: sanitizeStatus(record.status),
    tools: (record.tools.trim() || 'Arsitektur · BIM').slice(0, 180),
    desc: (record.desc.trim() || 'Deskripsi proyek arsitektur.').slice(0, 1500),
    rev: record.rev.trim().slice(0, 1000),
    coverImageUrl: cleanCover.slice(0, MAX_COVER_IMAGE_CHARS),
  };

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
  const coverUrl = record.coverImageUrl.trim() || getDefaultCoverByCategory(record.category);
  return {
    id: record.projectId,
    title: record.title,
    category: record.category,
    location: record.location,
    year: record.year,
    status: record.status,
    tools: record.tools,
    desc: record.desc,
    rev:
      record.rev ||
      'Dokumentasi proyek arsitektur & rekayasa yang ditambahkan melalui editor portofolio.',
    image: coverUrl,
    gallery: [
      {
        id: `custom-cover-${record.projectId}`,
        url: coverUrl,
        phase: 'render',
        stageLabel: `${record.title} — Tampak Utama`,
        stageLabelEn: `${record.title} — Primary View`,
        caption: record.desc,
        captionEn: record.desc,
        takenDate: `${record.status} · ${record.year}`,
      },
    ],
  };
}
