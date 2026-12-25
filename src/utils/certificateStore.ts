import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import {
  compressImageFileForFirestore,
  resetCustomImageSlot,
  saveCustomImageSlot,
  type CustomImageRecord,
} from './customImageStore';
import { idbCacheGet, idbCacheSet } from './idbCache';

export type CertificateSlotId =
  | 'cert_hki_ottv'
  | 'cert_bnsp_k3_lv7'
  | 'cert_bnsp_gedung_lv6'
  | 'cert_bnsp_videografer';

export type CredentialCardKey = 'green_ottv' | 'bnsp' | 'facility';

/**
 * Status muat per slot. `ready` hanya setelah fetch slot itu selesai
 * (termasuk hasil kosong dari server); selama `idle`/`loading` UI wajib
 * menampilkan state memuat, bukan "belum diunggah".
 */
export type CertificateLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface CertificateRecord {
  id: CertificateSlotId;
  cardKey: CredentialCardKey;
  issuer: string;
  badge: string;
  defaultTitle: string;
  title: string;
  registrationNumber: string;
  imageUrl: string;
  updatedAtLabel?: string;
}

export const CERTIFICATE_DEFINITIONS: Omit<
  CertificateRecord,
  'title' | 'registrationNumber' | 'imageUrl'
>[] = [
  {
    id: 'cert_hki_ottv',
    cardKey: 'green_ottv',
    issuer: 'Direktorat Jenderal Kekayaan Intelektual · DJKI',
    badge: 'HKI · SNI 6389:2020',
    defaultTitle: 'Sertifikat HKI Kalkulator OTTV · DJKI',
  },
  {
    id: 'cert_bnsp_k3_lv7',
    cardKey: 'bnsp',
    issuer: 'LPJK / BNSP',
    badge: 'BNSP · Jenjang 7',
    defaultTitle: 'Sertifikat Kompetensi LPJK/BNSP — Ahli Muda K3 Konstruksi Jenjang 7',
  },
  {
    id: 'cert_bnsp_gedung_lv6',
    cardKey: 'bnsp',
    issuer: 'LPJK / BNSP',
    badge: 'BNSP · Jenjang 6',
    defaultTitle: 'Sertifikat Kompetensi LPJK/BNSP — Pelaksana Lapangan Pekerjaan Gedung Jenjang 6',
  },
  {
    id: 'cert_bnsp_videografer',
    cardKey: 'bnsp',
    issuer: 'BNSP · LSP Fotografi Indonesia',
    badge: 'BNSP · Licensed Videographer',
    defaultTitle: 'Sertifikat Kompetensi BNSP — Videografer · LSP Fotografi Indonesia',
  },
];

const CERT_LOCAL_STORAGE_KEY = 'jj_certificates_store_v1';
const LABEL_DELIMITER = ' ||| ';

const VALID_CERT_IDS = new Set<string>(CERTIFICATE_DEFINITIONS.map((c) => c.id));

export function buildDefaultCertificatesMap(): Record<CertificateSlotId, CertificateRecord> {
  const result = {} as Record<CertificateSlotId, CertificateRecord>;
  for (const def of CERTIFICATE_DEFINITIONS) {
    result[def.id] = {
      ...def,
      title: def.defaultTitle,
      registrationNumber: '',
      imageUrl: '',
    };
  }
  return result;
}

export function encodeCertificateLabel(title: string, registrationNumber: string): string {
  const cleanTitle = title.trim().replace(/\s+/g, ' ').slice(0, 96);
  const cleanReg = registrationNumber.trim().replace(/\s+/g, ' ').slice(0, 56);
  if (!cleanReg) return cleanTitle.slice(0, 160);
  return `${cleanTitle}${LABEL_DELIMITER}${cleanReg}`.slice(0, 160);
}

export function decodeCertificateLabel(
  rawLabel: string | undefined,
  fallbackTitle: string
): { title: string; registrationNumber: string } {
  if (!rawLabel || typeof rawLabel !== 'string') {
    return { title: fallbackTitle, registrationNumber: '' };
  }
  const idx = rawLabel.indexOf(LABEL_DELIMITER);
  if (idx === -1) {
    return {
      title: rawLabel.trim() || fallbackTitle,
      registrationNumber: '',
    };
  }
  const title = rawLabel.slice(0, idx).trim() || fallbackTitle;
  const registrationNumber = rawLabel.slice(idx + LABEL_DELIMITER.length).trim();
  return { title, registrationNumber };
}

export function loadLocalCertificates(): Record<CertificateSlotId, CertificateRecord> {
  const defaults = buildDefaultCertificatesMap();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(CERT_LOCAL_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<
      Record<CertificateSlotId, Partial<CertificateRecord>>
    >;
    if (!parsed || typeof parsed !== 'object') return defaults;
    for (const def of CERTIFICATE_DEFINITIONS) {
      const saved = parsed[def.id];
      if (!saved) continue;
      defaults[def.id] = {
        ...defaults[def.id],
        title: typeof saved.title === 'string' && saved.title.trim() ? saved.title.trim() : def.defaultTitle,
        registrationNumber:
          typeof saved.registrationNumber === 'string' ? saved.registrationNumber.trim() : '',
        imageUrl: typeof saved.imageUrl === 'string' ? saved.imageUrl : '',
      };
    }
  } catch {
    // ignore malformed cache
  }
  return defaults;
}

export function saveLocalCertificates(map: Record<CertificateSlotId, CertificateRecord>): void {
  if (typeof window === 'undefined') return;
  const slim: Record<string, { title: string; registrationNumber: string; imageUrl: string }> = {};
  for (const def of CERTIFICATE_DEFINITIONS) {
    const item = map[def.id];
    slim[def.id] = {
      title: item.title,
      registrationNumber: item.registrationNumber,
      imageUrl: item.imageUrl,
    };
  }
  try {
    window.localStorage.setItem(CERT_LOCAL_STORAGE_KEY, JSON.stringify(slim));
  } catch {
    // ignore storage quota overflow — IndexedDB/Firestore remain the fallback
  }
  // Data-URI dokumen bisa melewati kuota localStorage; IndexedDB menyimpan
  // salinan terakhir agar klik berikutnya langsung menampilkan dokumen.
  void idbCacheSet(CERT_LOCAL_STORAGE_KEY, slim);
}

type CertificateSlimMap = Partial<
  Record<CertificateSlotId, { title?: string; registrationNumber?: string; imageUrl?: string }>
>;

function mergeSlimCertificates(
  base: Record<CertificateSlotId, CertificateRecord>,
  slim: CertificateSlimMap | null | undefined
): Record<CertificateSlotId, CertificateRecord> {
  if (!slim || typeof slim !== 'object') return base;
  const merged = { ...base };
  for (const def of CERTIFICATE_DEFINITIONS) {
    const saved = slim[def.id];
    if (!saved) continue;
    merged[def.id] = {
      ...merged[def.id],
      title: typeof saved.title === 'string' && saved.title.trim() ? saved.title.trim() : merged[def.id].title,
      registrationNumber:
        typeof saved.registrationNumber === 'string'
          ? saved.registrationNumber.trim()
          : merged[def.id].registrationNumber,
      imageUrl: typeof saved.imageUrl === 'string' && saved.imageUrl ? saved.imageUrl : merged[def.id].imageUrl,
    };
  }
  return merged;
}

/** Salinan terakhir dari IndexedDB (lebih muat data-URI daripada localStorage). */
export async function loadCachedCertificates(): Promise<
  Record<CertificateSlotId, CertificateRecord>
> {
  const base = loadLocalCertificates();
  try {
    const cached = await idbCacheGet<CertificateSlimMap>(CERT_LOCAL_STORAGE_KEY);
    return mergeSlimCertificates(base, cached);
  } catch {
    return base;
  }
}

function applyCloudCertificate(
  merged: Record<CertificateSlotId, CertificateRecord>,
  slotId: CertificateSlotId,
  data: Partial<CustomImageRecord> | undefined
): void {
  if (!data) return;
  const def = CERTIFICATE_DEFINITIONS.find((d) => d.id === slotId);
  if (!def) return;
  const decoded = decodeCertificateLabel(data.label, def.defaultTitle);
  merged[slotId] = {
    ...merged[slotId],
    title: decoded.title,
    registrationNumber: decoded.registrationNumber,
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
  };
}

/**
 * Ambil hanya 4 dokumen sertifikat (bukan seluruh koleksi customImages yang
 * juga berisi foto proyek). Setiap dokumen diteruskan ke UI begitu fetch-nya
 * selesai sendiri-sendiri — klik dingin tidak lagi menunggu dokumen paling
 * lambat dari keempatnya (dulu Promise.all menahan semuanya, sehingga modal
 * sempat menampilkan "belum diunggah" padahal data masih dalam perjalanan).
 *
 * Fetch per slot di-dedupe: preload latar dan klik kartu yang bersamaan
 * memakai promise yang sama, bukan dua unduhan data-URI yang sama.
 */
const certificateFetchInFlight = new Map<CertificateSlotId, Promise<CertificateRecord>>();

/** Peta terakhir yang diketahui, agar simpan cache per slot tidak saling timpa. */
let latestCertificates: Record<CertificateSlotId, CertificateRecord> | null = null;

function rememberCertificates(
  map: Record<CertificateSlotId, CertificateRecord>
): Record<CertificateSlotId, CertificateRecord> {
  latestCertificates = map;
  return map;
}

export function fetchCertificateRecord(
  slotId: CertificateSlotId
): Promise<CertificateRecord> {
  const existing = certificateFetchInFlight.get(slotId);
  if (existing) return existing;
  const promise = (async (): Promise<CertificateRecord> => {
    const base = latestCertificates ?? (await loadCachedCertificates());
    rememberCertificates(base);
    const snap = await getDoc(doc(db, 'customImages', slotId));
    const merged: Record<CertificateSlotId, CertificateRecord> = {
      ...(latestCertificates ?? base),
    };
    if (snap.exists()) {
      applyCloudCertificate(merged, slotId, snap.data() as Partial<CustomImageRecord>);
    } else {
      // Slot memang kosong di server: kosongkan juga salinan lokal agar UI
      // berani menampilkan "belum diunggah" hanya pada keadaan ini.
      merged[slotId] = { ...merged[slotId], imageUrl: '' };
    }
    rememberCertificates(merged);
    saveLocalCertificates(merged);
    return merged[slotId];
  })();
  certificateFetchInFlight.set(slotId, promise);
  const clear = () => {
    if (certificateFetchInFlight.get(slotId) === promise) {
      certificateFetchInFlight.delete(slotId);
    }
  };
  promise.then(clear, clear);
  return promise;
}

export async function fetchCertificateRecords(
  onEach?: (record: CertificateRecord) => void,
  onError?: (slotId: CertificateSlotId, error: unknown) => void
): Promise<Record<CertificateSlotId, CertificateRecord>> {
  const cached = await loadCachedCertificates();
  rememberCertificates(mergeSlimCertificates(cached, latestCertificates ?? undefined));
  const results = await Promise.allSettled(
    CERTIFICATE_DEFINITIONS.map((def) =>
      fetchCertificateRecord(def.id).then((record) => {
        onEach?.(record);
        return record;
      })
    )
  );
  results.forEach((result, idx) => {
    if (result.status === 'rejected') {
      onError?.(CERTIFICATE_DEFINITIONS[idx].id, result.reason);
    }
  });
  if (results.every((r) => r.status === 'rejected')) {
    throw (results[0] as PromiseRejectedResult).reason;
  }
  return latestCertificates ?? cached;
}

/** Dekode gambar dokumen di latar agar paint pertama modal tidak menunggu. */
export async function preloadCertificateImages(
  map: Record<CertificateSlotId, CertificateRecord>
): Promise<void> {
  if (typeof window === 'undefined') return;
  const urls = [...new Set(CERTIFICATE_DEFINITIONS.map((d) => map[d.id]?.imageUrl).filter(Boolean))];
  await Promise.all(
    urls.map(async (url) => {
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        await img.decode();
      } catch {
        // Gambar tetap dimuat normal oleh <img> di modal bila dekode awal gagal.
      }
    })
  );
}

/**
 * Langganan real-time terarah ke 4 dokumen sertifikat saja, dipakai saat
 * modal terbuka agar perubahan admin langsung terlihat.
 */
export function subscribeCertificateRecords(
  onChange: (map: Record<CertificateSlotId, CertificateRecord>) => void,
  baseMap?: Record<CertificateSlotId, CertificateRecord>
): () => void {
  // Mulai dari data yang sudah tampil di UI, bukan cache lokal yang bisa
  // kosong (kuota localStorage) — emit kosong sesaat membuat dokumen yang
  // sudah terlihat berkedip jadi "belum diunggah".
  let merged: Record<CertificateSlotId, CertificateRecord> = baseMap
    ? { ...baseMap }
    : loadLocalCertificates();
  let cancelled = false;
  void loadCachedCertificates().then((cached) => {
    if (cancelled) return;
    merged = mergeSlimCertificates(merged, cached);
    rememberCertificates(merged);
    onChange(merged);
  });
  const unsubs = CERTIFICATE_DEFINITIONS.map((def) =>
    onSnapshot(
      doc(db, 'customImages', def.id),
      (snap) => {
        if (snap.exists()) {
          applyCloudCertificate(merged, def.id, snap.data() as Partial<CustomImageRecord>);
          rememberCertificates(merged);
          saveLocalCertificates(merged);
          onChange({ ...merged });
        }
      },
      (err) => {
        console.warn('Certificate subscription fallback to cache:', err);
      }
    )
  );
  return () => {
    cancelled = true;
    unsubs.forEach((unsub) => unsub());
  };
}

export async function compressCertificateImage(file: File): Promise<string> {
  return compressImageFileForFirestore(file);
}

export async function persistCertificateRecord(params: {
  slotId: CertificateSlotId;
  title: string;
  registrationNumber: string;
  imageUrl: string;
  adminEmail: string;
  currentMap: Record<CertificateSlotId, CertificateRecord>;
}): Promise<Record<CertificateSlotId, CertificateRecord>> {
  const def = CERTIFICATE_DEFINITIONS.find((d) => d.id === params.slotId);
  if (!def) throw new Error('Slot sertifikat tidak ditemukan.');

  const cleanTitle = params.title.trim() || def.defaultTitle;
  const cleanReg = params.registrationNumber.trim();
  const cleanUrl = params.imageUrl.trim();

  if (cleanUrl) {
    await saveCustomImageSlot({
      slotId: params.slotId,
      imageUrl: cleanUrl,
      label: encodeCertificateLabel(cleanTitle, cleanReg),
      adminEmail: params.adminEmail,
    });
  }

  const nextMap: Record<CertificateSlotId, CertificateRecord> = {
    ...params.currentMap,
    [params.slotId]: {
      ...params.currentMap[params.slotId],
      title: cleanTitle,
      registrationNumber: cleanReg,
      imageUrl: cleanUrl,
    },
  };
  saveLocalCertificates(nextMap);
  return nextMap;
}

export async function removeCertificateEvidence(params: {
  slotId: CertificateSlotId;
  currentMap: Record<CertificateSlotId, CertificateRecord>;
}): Promise<Record<CertificateSlotId, CertificateRecord>> {
  const def = CERTIFICATE_DEFINITIONS.find((d) => d.id === params.slotId);
  if (!def) throw new Error('Slot sertifikat tidak ditemukan.');

  try {
    await resetCustomImageSlot(params.slotId);
  } catch {
    // Ignore if document wasn't in cloud yet
  }

  const nextMap: Record<CertificateSlotId, CertificateRecord> = {
    ...params.currentMap,
    [params.slotId]: {
      ...params.currentMap[params.slotId],
      imageUrl: '',
    },
  };
  saveLocalCertificates(nextMap);
  return nextMap;
}
