import { doc, getDocFromServer, onSnapshot } from 'firebase/firestore';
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
  /** Gambar cloud Firestore (sumber kebenaran admin). */
  imageUrl: string;
  /** Preview yang ditampilkan modal: aset statis CDN, atau cloud bila lebih baru. */
  previewUrl: string;
  /** Versi penuh untuk zoom/unduh. */
  fullUrl: string;
  /** updatedAt Firestore terakhir yang diketahui (ms epoch). */
  cloudUpdatedAtMs?: number;
  updatedAtLabel?: string;
}

/**
 * Preview statis v1 dibuat dari dokumen sumber yang sama dengan slot publik
 * pada 25 Des 2026. Firestore tetap sumber kebenaran: bila admin menyimpan
 * dokumen setelah cutoff ini (saveCustomImageSlot selalu menulis
 * updatedAt=serverTimestamp), preview statis otomatis tidak dipakai lagi
 * dan modal menampilkan gambar cloud terbaru. Bila Firestore kena kuota
 * 429/lambat, preview CDN tetap tampil <1 detik.
 */
export const CERTIFICATE_STATIC_PREVIEW_CUTOFF_MS = Date.parse(
  '2026-12-25T05:35:00.000Z'
);

/**
 * Privasi HKI (permintaan Jimmy 27 Des 2026): hanya teks CA-18 pada kedua
 * blok alamat dan bagian tengah QR yang diblur permanen di aset v2.
 * Gambar cloud/cache slot ini tidak boleh menimpa aset terblur, agar versi
 * asli tidak muncul lagi lewat Firestore/customImages atau cache perangkat.
 */
const PRIVACY_BLURRED_CERT_ID: CertificateSlotId = 'cert_hki_ottv';

export const CERTIFICATE_DEFINITIONS: Omit<
  CertificateRecord,
  'title' | 'registrationNumber' | 'imageUrl' | 'cloudUpdatedAtMs'
>[] = [
  {
    id: 'cert_hki_ottv',
    cardKey: 'green_ottv',
    issuer: 'Direktorat Jenderal Kekayaan Intelektual · DJKI',
    badge: 'HKI · SNI 6389:2020',
    defaultTitle: 'Sertifikat HKI Kalkulator OTTV · DJKI',
    previewUrl: '/certificates/v2/cert_hki_ottv-preview.svg',
    fullUrl: '/certificates/v2/cert_hki_ottv-full.svg',
  },
  {
    id: 'cert_bnsp_k3_lv7',
    cardKey: 'bnsp',
    issuer: 'LPJK / BNSP',
    badge: 'BNSP · Jenjang 7',
    defaultTitle: 'Sertifikat Kompetensi LPJK/BNSP — Ahli Muda K3 Konstruksi Jenjang 7',
    previewUrl: '/certificates/v1/cert_bnsp_k3_lv7-preview.svg',
    fullUrl: '/certificates/v1/cert_bnsp_k3_lv7-full.svg',
  },
  {
    id: 'cert_bnsp_gedung_lv6',
    cardKey: 'bnsp',
    issuer: 'LPJK / BNSP',
    badge: 'BNSP · Jenjang 6',
    defaultTitle: 'Sertifikat Kompetensi LPJK/BNSP — Pelaksana Lapangan Pekerjaan Gedung Jenjang 6',
    previewUrl: '/certificates/v1/cert_bnsp_gedung_lv6-preview.svg',
    fullUrl: '/certificates/v1/cert_bnsp_gedung_lv6-full.svg',
  },
  {
    id: 'cert_bnsp_videografer',
    cardKey: 'bnsp',
    issuer: 'BNSP · LSP Fotografi Indonesia',
    badge: 'BNSP · Licensed Videographer',
    defaultTitle: 'Sertifikat Kompetensi BNSP — Videografer · LSP Fotografi Indonesia',
    previewUrl: '/certificates/v1/cert_bnsp_videografer-preview.svg',
    fullUrl: '/certificates/v1/cert_bnsp_videografer-full.svg',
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
      previewUrl: def.previewUrl,
      fullUrl: def.fullUrl,
    };
  }
  return result;
}

export function certificatePreviewUrl(
  record: CertificateRecord | null | undefined
): string {
  return record?.previewUrl || record?.imageUrl || record?.fullUrl || '';
}

export function certificateFullUrl(
  record: CertificateRecord | null | undefined
): string {
  return record?.fullUrl || record?.imageUrl || record?.previewUrl || '';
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
      const savedImage = typeof saved.imageUrl === 'string' ? saved.imageUrl : '';
      const savedUpdatedAt =
        typeof saved.cloudUpdatedAtMs === 'number' ? saved.cloudUpdatedAtMs : undefined;
      const savedIsNewerThanStatic =
        def.id !== PRIVACY_BLURRED_CERT_ID &&
        savedUpdatedAt !== undefined &&
        savedUpdatedAt > CERTIFICATE_STATIC_PREVIEW_CUTOFF_MS;
      defaults[def.id] = {
        ...defaults[def.id],
        title: typeof saved.title === 'string' && saved.title.trim() ? saved.title.trim() : def.defaultTitle,
        registrationNumber:
          typeof saved.registrationNumber === 'string' ? saved.registrationNumber.trim() : '',
        imageUrl: def.id === PRIVACY_BLURRED_CERT_ID ? '' : savedImage,
        previewUrl: savedIsNewerThanStatic ? savedImage : def.previewUrl,
        fullUrl: savedIsNewerThanStatic ? savedImage : def.fullUrl,
        cloudUpdatedAtMs: savedUpdatedAt,
      };
    }
  } catch {
    // ignore malformed cache
  }
  return defaults;
}

export function saveLocalCertificates(map: Record<CertificateSlotId, CertificateRecord>): void {
  if (typeof window === 'undefined') return;
  const slim: Record<
    string,
    {
      title: string;
      registrationNumber: string;
      imageUrl: string;
      cloudUpdatedAtMs?: number;
    }
  > = {};
  for (const def of CERTIFICATE_DEFINITIONS) {
    const item = map[def.id];
    slim[def.id] = {
      title: item.title,
      registrationNumber: item.registrationNumber,
      imageUrl: item.imageUrl,
      cloudUpdatedAtMs: item.cloudUpdatedAtMs,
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
  Record<
    CertificateSlotId,
    {
      title?: string;
      registrationNumber?: string;
      imageUrl?: string;
      cloudUpdatedAtMs?: number;
    }
  >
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
    const savedImage =
      typeof saved.imageUrl === 'string' && saved.imageUrl
        ? saved.imageUrl
        : merged[def.id].imageUrl;
    const savedUpdatedAt =
      typeof saved.cloudUpdatedAtMs === 'number'
        ? saved.cloudUpdatedAtMs
        : merged[def.id].cloudUpdatedAtMs;
    const savedIsNewerThanStatic =
      def.id !== PRIVACY_BLURRED_CERT_ID &&
      savedUpdatedAt !== undefined &&
      savedUpdatedAt > CERTIFICATE_STATIC_PREVIEW_CUTOFF_MS;
    merged[def.id] = {
      ...merged[def.id],
      title: typeof saved.title === 'string' && saved.title.trim() ? saved.title.trim() : merged[def.id].title,
      registrationNumber:
        typeof saved.registrationNumber === 'string'
          ? saved.registrationNumber.trim()
          : merged[def.id].registrationNumber,
      imageUrl: def.id === PRIVACY_BLURRED_CERT_ID ? '' : savedImage,
      previewUrl: savedIsNewerThanStatic ? savedImage : def.previewUrl,
      fullUrl: savedIsNewerThanStatic ? savedImage : def.fullUrl,
      cloudUpdatedAtMs: savedUpdatedAt,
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

type CloudCertificateData = Partial<CustomImageRecord> & {
  updatedAt?: { toMillis?: () => number } | null;
};

function applyCloudCertificate(
  merged: Record<CertificateSlotId, CertificateRecord>,
  slotId: CertificateSlotId,
  data: CloudCertificateData | undefined
): void {
  if (!data) return;
  const def = CERTIFICATE_DEFINITIONS.find((d) => d.id === slotId);
  if (!def) return;
  const decoded = decodeCertificateLabel(data.label, def.defaultTitle);
  const cloudImage = typeof data.imageUrl === 'string' ? data.imageUrl : '';
  const cloudUpdatedAtMs =
    data.updatedAt && typeof data.updatedAt.toMillis === 'function'
      ? data.updatedAt.toMillis()
      : undefined;
  const cloudIsNewerThanStatic =
    slotId !== PRIVACY_BLURRED_CERT_ID &&
    cloudUpdatedAtMs !== undefined &&
    cloudUpdatedAtMs > CERTIFICATE_STATIC_PREVIEW_CUTOFF_MS;
  merged[slotId] = {
    ...merged[slotId],
    title: decoded.title,
    registrationNumber: decoded.registrationNumber,
    imageUrl: slotId === PRIVACY_BLURRED_CERT_ID ? '' : cloudImage,
    // Dokumen admin yang lebih baru dari preview statis selalu menang;
    // dokumen lama yang sama memakai preview/full CDN agar klik <1 detik
    // dan tidak bergantung kuota Firestore.
    previewUrl: cloudIsNewerThanStatic ? cloudImage : def.previewUrl,
    fullUrl: cloudIsNewerThanStatic ? cloudImage : def.fullUrl,
    cloudUpdatedAtMs,
  };
}

function clearCloudCertificate(
  merged: Record<CertificateSlotId, CertificateRecord>,
  slotId: CertificateSlotId
): void {
  merged[slotId] = {
    ...merged[slotId],
    imageUrl: '',
    previewUrl: '',
    fullUrl: '',
    cloudUpdatedAtMs: Date.now(),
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
    const snap = await getDocFromServer(doc(db, 'customImages', slotId));
    const merged: Record<CertificateSlotId, CertificateRecord> = {
      ...(latestCertificates ?? base),
    };
    if (snap.exists()) {
      applyCloudCertificate(merged, slotId, snap.data() as CloudCertificateData);
    } else {
      // Slot memang terhapus/kosong di server: preview statis tidak boleh
      // menutupi penghapusan admin.
      clearCloudCertificate(merged, slotId);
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
  const urls = [...new Set(CERTIFICATE_DEFINITIONS.map((d) => certificatePreviewUrl(map[d.id])).filter(Boolean))];
  // Berurutan sesuai urutan definisi (HKI dulu): unduhan paralel 4 preview
  // membuat dokumen pertama yang paling mungkin diklik justru selesai
  // paling akhir di jaringan lambat.
  for (const url of urls) {
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
    } catch {
      // Gambar tetap dimuat normal oleh <img> di modal bila dekode awal gagal.
    }
  }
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
          applyCloudCertificate(merged, def.id, snap.data() as CloudCertificateData);
        } else if (!snap.metadata.fromCache) {
          // Hanya jawaban server yang boleh menyatakan dokumen terhapus.
          // Snapshot cache offline kosong bukan bukti penghapusan dan tidak
          // boleh mengosongkan preview CDN.
          clearCloudCertificate(merged, def.id);
        } else {
          return;
        }
        rememberCertificates(merged);
        saveLocalCertificates(merged);
        onChange({ ...merged });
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

  const current = params.currentMap[params.slotId];
  const nextMap: Record<CertificateSlotId, CertificateRecord> = {
    ...params.currentMap,
    [params.slotId]: {
      ...current,
      title: cleanTitle,
      registrationNumber: cleanReg,
      imageUrl:
        params.slotId === PRIVACY_BLURRED_CERT_ID ? '' : cleanUrl || current.imageUrl,
      // Simpan gambar baru langsung menggantikan preview statis. Bila hanya
      // judul/nomor yang diubah tanpa gambar cloud ter-load, preview lama
      // dipertahankan agar tidak kosong.
      previewUrl:
        params.slotId === PRIVACY_BLURRED_CERT_ID
          ? def.previewUrl
          : cleanUrl || current.previewUrl,
      fullUrl:
        params.slotId === PRIVACY_BLURRED_CERT_ID
          ? def.fullUrl
          : cleanUrl || current.fullUrl,
      cloudUpdatedAtMs: cleanUrl ? Date.now() : current.cloudUpdatedAtMs,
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
      previewUrl: '',
      fullUrl: '',
      cloudUpdatedAtMs: Date.now(),
    },
  };
  saveLocalCertificates(nextMap);
  return nextMap;
}
