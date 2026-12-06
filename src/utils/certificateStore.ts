import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import {
  compressImageFileForFirestore,
  resetCustomImageSlot,
  saveCustomImageSlot,
  type CustomImageRecord,
} from './customImageStore';

export type CertificateSlotId =
  | 'cert_hki_ottv'
  | 'cert_bnsp_k3_lv7'
  | 'cert_bnsp_gedung_lv6'
  | 'cert_bnsp_videografer';

export type CredentialCardKey = 'green_ottv' | 'bnsp' | 'facility';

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
  try {
    const slim: Record<string, { title: string; registrationNumber: string; imageUrl: string }> = {};
    for (const def of CERTIFICATE_DEFINITIONS) {
      const item = map[def.id];
      slim[def.id] = {
        title: item.title,
        registrationNumber: item.registrationNumber,
        imageUrl: item.imageUrl,
      };
    }
    window.localStorage.setItem(CERT_LOCAL_STORAGE_KEY, JSON.stringify(slim));
  } catch {
    // ignore storage quota overflow — Firestore remains source of truth
  }
}

/**
 * Real-time public subscription to certificate evidence saved inside Firestore /customImages/{cert_*}.
 * Merges with local cache cleanly so all visitors see uploaded certificates instantly across devices.
 */
export function subscribeCertificateRecords(
  onChange: (map: Record<CertificateSlotId, CertificateRecord>) => void
): () => void {
  const colRef = collection(db, 'customImages');
  return onSnapshot(
    colRef,
    (snap) => {
      const merged = loadLocalCertificates();
      const cloudSeen = new Set<string>();

      snap.forEach((docSnap) => {
        if (!VALID_CERT_IDS.has(docSnap.id)) return;
        const slotId = docSnap.id as CertificateSlotId;
        cloudSeen.add(slotId);
        const data = docSnap.data() as Partial<CustomImageRecord>;
        const def = CERTIFICATE_DEFINITIONS.find((d) => d.id === slotId);
        if (!def) return;
        const decoded = decodeCertificateLabel(data.label, def.defaultTitle);
        merged[slotId] = {
          ...merged[slotId],
          title: decoded.title,
          registrationNumber: decoded.registrationNumber,
          imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
        };
      });

      // Keep local text-only metadata if no cloud image exists yet, otherwise cloud governs imageUrl
      for (const def of CERTIFICATE_DEFINITIONS) {
        if (!cloudSeen.has(def.id) && merged[def.id].imageUrl.startsWith('data:image/')) {
          // Preserve local preview only if offline; cloud-synced devices receive real docs when uploaded
        }
      }

      saveLocalCertificates(merged);
      onChange(merged);
    },
    (err) => {
      console.warn('Certificate subscription fallback to local cache:', err);
    }
  );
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
