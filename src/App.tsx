import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Activity,
  Aperture,
  ArrowRight,
  Award,
  Briefcase,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  Eye,
  FileBadge2,
  Home,
  Layers,
  LayoutGrid,
  Leaf,
  Lock,
  MapPin,
  Moon,
  Settings2,
  ShieldCheck,
  Shirt,
  Store,
  Sun,
  Thermometer,
  UploadCloud,
  UserRound,
  Zap,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type { SavedSnapshot } from './components/AccountModal';
import type { AuthTab } from './components/AuthModal';
import {
  clearAuthIntent,
  loadAuthIntent,
  saveAuthIntent,
  saveAuthRedirectError,
  type AuthIntent,
} from './authFlow';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { ActiveSummaries, LabModule } from './components/GreenBuildingLab';
import type { OwnerModalTab } from './components/OwnerModal';
import type { Facade3DShadingSyncPayload } from './components/FacadeShading3D';
import {
  adminBlockUser,
  adminKickSession,
  adminRemoveStaleSession,
  adminUnblockUser,
  closeUserSession,
  createOrHeartbeatUserSession,
  detectClientDevice,
  getOrCreateSessionId,
  isSessionCurrentlyOnline,
  recordVisitorHeartbeat,
  subscribeAdminActiveSessions,
  subscribeAdminBlockedUsers,
  subscribeAdminVisitorAnalytics,
  subscribeMyBlockStatus,
  subscribeMySessionKick,
  type ActiveSessionRecord,
  type BlockedUserRecord,
  type VisitorAnalyticsSummary,
} from './utils/sessionPresence';
import {
  deleteAdminCalculatorSubmission,
  logCalculatorSubmissionToAdminDb,
  subscribeAdminCalculatorSubmissions,
  syncToGoogleSheets,
  type CalculatorSubmissionRecord,
} from './utils/ottvSync';
import { ImageLoadingSkeleton, LoadingImage } from './components/LoadingImage';
import {
  deleteAdminActivityAuditLog,
  recordSilentActivityAudit,
  subscribeAdminActivityAuditLogs,
  type ActivityAuditLogRecord,
} from './utils/silentAuditLog';
import {
  AdminImageEditTrigger,
  CustomImagesProvider,
  useCustomImages,
} from './components/AdminEditableImage';
import {
  createDefaultScenarioPack,
  loadClimateScenarios,
  MAX_CLIMATE_SCENARIOS,
  saveClimateScenarios,
  type ClimateScenario,
} from './utils/climateScenarios';
import type { SiteClimateSummary } from './utils/siteClimateFetcher';
import type { PassiveShadingSyncData } from './utils/solarPvCalc';
// envelopeRabSync menarik data AHSP RAB yang besar; hanya dipakai modul
// RAB (lazy), jadi dimuat dinamis setelah render pertama agar tidak
// membebani bundle awal/splash reload.
import type { EnvelopeRabSyncData } from './utils/envelopeRabSync';
import { GlassyLiquidTabs, type GlassyTabItem } from './components/GlassyLiquidTabs';
import { CurtainReveal } from './components/CurtainReveal';
import { ViewportDeferred } from './components/ViewportDeferred';
import { runSafeStorageHygiene } from './utils/storageGuard';
import {
  detectCurtainDirectionFromEvent,
  handleGlassSpecularMove,
  type CurtainDirection,
} from './utils/curtainReveal';
import {
  DEFAULT_PORTRAIT_URL,
  DEFAULT_PROFILE,
  PORTFOLIO_PROJECTS,
  sanitizeLegacyAssetUrl,
  type SiteProfileData,
} from './data/sniData';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  loadLocalHiddenProjectIds,
  loadLocalPortfolioProjects,
  subscribeHiddenPortfolioProjects,
  subscribePublicPortfolioProjects,
  type PortfolioProjectRecord,
} from './utils/portfolioProjectStore';
import {
  CERTIFICATE_DEFINITIONS,
  certificatePreviewUrl,
  fetchCertificateRecord,
  loadCachedCertificates,
  loadLocalCertificates,
  preloadCertificateImages,
  subscribeCertificateRecords,
  type CertificateLoadStatus,
  type CertificateRecord,
  type CertificateSlotId,
} from './utils/certificateStore';
import {
  detectAutoSiteClimate,
  formatCoordPair,
  formatLocationHeadline,
  loadCachedAutoGeoClimate,
} from './utils/autoGeolocation';

// Run safe localStorage hygiene once before state hydration
runSafeStorageHygiene();

// Cache profil situs terakhir yang berhasil termuat dari cloud. Saat Firestore
// kena batas kuota (429), tampilan awal memakai cache ini — foto potret
// unggahan admin tetap tampil, tidak jatuh ke foto bawaan kode.
const SITE_PROFILE_CACHE_KEY = 'gbl_site_profile_cache_v1';

function loadCachedSiteProfile(): SiteProfileData {
  try {
    const raw = window.localStorage.getItem(SITE_PROFILE_CACHE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const data = JSON.parse(raw) as Partial<SiteProfileData>;
    const text = (value: unknown, fallback: string) =>
      typeof value === 'string' && value.trim() ? value : fallback;
    return {
      brand: text(data.brand, DEFAULT_PROFILE.brand),
      heroTitle: text(data.heroTitle, DEFAULT_PROFILE.heroTitle),
      educationLine: text(data.educationLine, DEFAULT_PROFILE.educationLine),
      // Bio cache lama bisa memuat klaim ISO 41001 yang sudah dikoreksi
      // Jimmy (ia tidak punya sertifikat ISO Facility Management).
      bioText: /ISO\s*41001/i.test(text(data.bioText, ''))
        ? DEFAULT_PROFILE.bioText
        : text(data.bioText, DEFAULT_PROFILE.bioText),
      portraitUrl: sanitizeLegacyAssetUrl(data.portraitUrl, DEFAULT_PORTRAIT_URL),
      heroBgUrl: sanitizeLegacyAssetUrl(data.heroBgUrl, ''),
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

function cacheSiteProfile(profile: SiteProfileData): void {
  try {
    window.localStorage.setItem(SITE_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // Abaikan mode privat / kuota penyimpanan perangkat
  }
}

// Code-split heavy tabs, 3D WebGL visualizers, Leaflet maps, and modals (loaded strictly on demand)
const PortfolioView = lazy(() =>
  import('./components/PortfolioView').then((m) => ({ default: m.PortfolioView }))
);
const GreenBuildingLab = lazy(() =>
  import('./components/GreenBuildingLab').then((m) => ({ default: m.GreenBuildingLab }))
);
const TemplateRabPage = lazy(() =>
  import('./components/TemplateRabPage').then((m) => ({ default: m.TemplateRabPage }))
);
const RabSimAhspModule = lazy(() =>
  import('./components/RabSimAhspModule').then((m) => ({ default: m.RabSimAhspModule }))
);
const FacadeShading3D = lazy(() =>
  import('./components/FacadeShading3D').then((m) => ({ default: m.FacadeShading3D }))
);
const PassiveSimulator = lazy(() =>
  import('./components/PassiveSimulator').then((m) => ({ default: m.PassiveSimulator }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const AccountModal = lazy(() =>
  import('./components/AccountModal').then((m) => ({ default: m.AccountModal }))
);
const OwnerModal = lazy(() =>
  import('./components/OwnerModal').then((m) => ({ default: m.OwnerModal }))
);
const loadCertificateGalleryModal = () =>
  import('./components/CertificateGalleryModal').then((m) => ({
    default: m.CertificateGalleryModal,
  }));
const CertificateGalleryModal = lazy(loadCertificateGalleryModal);

let certificateModalPreload: Promise<unknown> | null = null;
function preloadCertificateGalleryModal(): void {
  if (!certificateModalPreload) {
    certificateModalPreload = loadCertificateGalleryModal().catch(() => {
      certificateModalPreload = null;
    });
  }
}

/** Tampil seketika saat kartu diketuk, selagi chunk modal selesai dimuat. */
const CertificateModalLoading: React.FC = () => (
  <div
    role="dialog"
    aria-modal="true"
    aria-label="Memuat dokumen sertifikat"
    className="no-print fixed inset-0 z-[115] bg-slate-900/45 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
  >
    <div className="w-full max-w-5xl min-h-[320px] rounded-[28px] bg-white/90 dark:bg-[#0F1C16]/95 border border-white/80 dark:border-emerald-400/20 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.18)] flex flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="w-8 h-8 min-[400px]:w-9 min-[400px]:h-9 rounded-full border-2 border-[#10B981]/30 border-t-[#10B981] animate-spin" />
      <p className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
        Memuat dokumen sertifikat...
      </p>
      <div className="w-full max-w-md space-y-2" aria-hidden="true">
        <div className="h-3 rounded-full bg-[#10B981]/15 animate-pulse" />
        <div className="h-3 w-2/3 mx-auto rounded-full bg-[#10B981]/15 animate-pulse" />
      </div>
    </div>
  </div>
);

type PageKey = 'home' | 'portfolio' | 'template-rab' | 'rab' | 'ottv' | 'rttv' | 'ike' | 'comfort' | 'solar' | 'carbon' | 'daylight';

const LAB_MODULE_KEYS: LabModule[] = ['ottv', 'rttv', 'ike', 'comfort', 'solar', 'carbon', 'daylight'];

const ADMIN_EMAIL = 'jimmyjuan0305@gmail.com';

const ModuleLoadingFallback: React.FC<{ label?: string }> = ({
  label = 'Memuat modul...',
}) => (
  <div className="ios-glass-card relative min-h-[320px] overflow-hidden rounded-3xl">
    <ImageLoadingSkeleton label={label} showLabel />
  </div>
);

const ManagedSlotImg: React.FC<{
  slotId: string;
  defaultUrl: string;
  alt: string;
  className?: string;
  priority?: boolean;
  /** Sumber gambar lain (mis. profil cloud) masih dalam perjalanan. */
  pending?: boolean;
  /** Nada skeleton loading: 'dark' untuk slot di atas latar gelap. */
  skeletonTone?: 'light' | 'dark';
}> = ({ slotId, defaultUrl, alt, className = '', priority = false, pending = false, skeletonTone = 'light' }) => {
  const { resolveImage, imagesSettled } = useCustomImages();
  const safeDefault = sanitizeLegacyAssetUrl(defaultUrl, defaultUrl);
  const resolved = resolveImage(slotId, safeDefault);
  const stillPending = pending || !imagesSettled;
  if (!resolved) {
    // Belum ada gambarnya dan cloud belum menjawab: animasi loading saja.
    // Sudah pasti kosong (cloud settle): tidak ada area gambar sama sekali.
    return stillPending ? (
      <span className="absolute inset-0 block overflow-hidden" aria-hidden="true">
        <ImageLoadingSkeleton label="Memuat gambar..." tone={skeletonTone} />
      </span>
    ) : null;
  }
  return (
    <LoadingImage
      src={resolved}
      fallbackSrc={safeDefault && safeDefault !== resolved ? safeDefault : undefined}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : undefined}
      referrerPolicy="no-referrer"
      skeletonTone={skeletonTone}
      className={className}
    />
  );
};

function MainApp() {
  const [activeTab, setActiveTab] = useState<PageKey>(() =>
    ['/template-rab', '/layanan', '/jasa', '/toko'].includes(window.location.pathname.replace(/\/+$/, '')) ? 'template-rab' : 'home'
  );

  // Live portfolio count: built-in projects + admin/cloud projects, minus hidden ones.
  // Mirrors the merge logic in PortfolioView so the home CTA matches the gallery total.
  const [liveProjectRecords, setLiveProjectRecords] = useState<PortfolioProjectRecord[]>(() =>
    loadLocalPortfolioProjects()
  );
  const [liveHiddenProjectIds, setLiveHiddenProjectIds] = useState<number[]>(() =>
    loadLocalHiddenProjectIds()
  );

  useEffect(() => {
    const unsubProjects = subscribePublicPortfolioProjects((rows) => {
      setLiveProjectRecords((prev) => {
        const byId = new Map<number, PortfolioProjectRecord>();
        for (const rec of rows) byId.set(rec.projectId, rec);
        for (const rec of prev) {
          const existing = byId.get(rec.projectId);
          if (!existing || (rec.updatedAtMs ?? 0) >= (existing.updatedAtMs ?? 0)) {
            byId.set(rec.projectId, rec);
          }
        }
        return Array.from(byId.values());
      });
    });
    const unsubHidden = subscribeHiddenPortfolioProjects((ids) => {
      setLiveHiddenProjectIds((prev) => Array.from(new Set([...prev, ...ids])));
    });
    return () => {
      unsubProjects();
      unsubHidden();
    };
  }, []);

  const livePortfolioProjectCount = useMemo(() => {
    const hidden = new Set(liveHiddenProjectIds);
    const builtinIds = new Set(PORTFOLIO_PROJECTS.map((p) => p.id));
    const visibleBuiltIns = PORTFOLIO_PROJECTS.filter((p) => !hidden.has(p.id)).length;
    // Same title dedupe as PortfolioView so the CTA count matches the gallery:
    // cloud/admin copies of baked-in projects (e.g. Homestay Pilahan) must
    // not be counted twice.
    const normalizeTitle = (title: string) =>
      title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    // Permanently removed non-architecture works (website/Facility
    // Management dashboards and a traffic photo): never show cloud/admin
    // copies of these titles again, even if old records resurface.
    const removedTitles = new Set([
      'dashboard general affairs ga operations',
      'dashboard audit supervisi ppi',
      'risk register fms ga',
      'sikendi sistem kendali dokumen terintegrasi',
      'senja di kemacetan',
      'mixue telaga bodas f s project',
      'interior godean kitchen set pilahan',
    ]);

    const recordById = new Map(liveProjectRecords.map((rec) => [rec.projectId, rec]));
    const visibleBuiltinTitles = new Set(
      PORTFOLIO_PROJECTS.filter((p) => !hidden.has(p.id)).map((p) =>
        normalizeTitle(
          ['mixue telaga bodas f s project', 'interior godean kitchen set pilahan'].includes(
            normalizeTitle(recordById.get(p.id)?.title || '')
          )
            ? p.title
            : recordById.get(p.id)?.title || p.title
        )
      )
    );
    const customIds = new Set<number>();
    for (const rec of liveProjectRecords) {
      if (
        !builtinIds.has(rec.projectId) &&
        !hidden.has(rec.projectId) &&
        !visibleBuiltinTitles.has(normalizeTitle(rec.title)) &&
        !removedTitles.has(normalizeTitle(rec.title))
      ) {
        customIds.add(rec.projectId);
      }
    }
    return visibleBuiltIns + customIds.size;
  }, [liveProjectRecords, liveHiddenProjectIds]);
  const [lang, setLang] = useState<'id' | 'en'>('id');
  const [darkMode, setDarkMode] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [passiveShadingSync, setPassiveShadingSync] = useState<PassiveShadingSyncData | null>(null);
  const [synced3dShading, setSynced3dShading] = useState<Facade3DShadingSyncPayload | null>(null);
  const [envelopeRabSync, setEnvelopeRabSync] = useState<EnvelopeRabSyncData | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void import('./utils/envelopeRabSync')
        .then((m) => {
          if (!cancelled) setEnvelopeRabSync(m.loadLatestEnvelopeRabSync());
        })
        .catch(() => undefined);
    };
    // Setelah layar pertama tampil; modul RAB memakai default-nya sendiri
    // bila data ini belum tiba.
    const idleId =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(load, { timeout: 2500 })
        : window.setTimeout(load, 1200);
    return () => {
      cancelled = true;
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
      window.clearTimeout(idleId);
    };
  }, []);
  const [preferredRabSubTab, setPreferredRabSubTab] = useState<
    'hsb' | 'hspk' | 'hsd' | 'rab_green' | 'rab_blank' | null
  >(null);

  // Profile & Owner settings
  const [profile, setProfile] = useState<SiteProfileData>(() => loadCachedSiteProfile());
  const [profileSettled, setProfileSettled] = useState(false);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [ownerModalTab, setOwnerModalTab] = useState<OwnerModalTab>('monitor');

  // Official HKI & BNSP Certificates (Public Preview + Admin Upload)
  const [certificates, setCertificates] = useState<Record<CertificateSlotId, CertificateRecord>>(() =>
    loadLocalCertificates()
  );
  const [certModalState, setCertModalState] = useState<{
    open: boolean;
    mode: 'preview' | 'manage';
    certId: CertificateSlotId;
  }>({
    open: false,
    mode: 'preview',
    certId: 'cert_hki_ottv',
  });

  // Status muat per slot sertifikat. Selama gambar dokumen belum tampil
  // modal hanya menampilkan animasi loading; fetch yang gagal dicoba lagi
  // otomatis dengan backoff di balik animasi itu.
  const [certificateStatus, setCertificateStatus] = useState<
    Record<CertificateSlotId, CertificateLoadStatus>
  >(() => {
    const initial = {} as Record<CertificateSlotId, CertificateLoadStatus>;
    for (const def of CERTIFICATE_DEFINITIONS) {
      initial[def.id] = certificatePreviewUrl(certificates[def.id]) ? 'ready' : 'idle';
    }
    return initial;
  });
  const certificateStatusRef = useRef(certificateStatus);
  certificateStatusRef.current = certificateStatus;
  const certificatesRef = useRef(certificates);
  certificatesRef.current = certificates;

  // Dokumen sertifikat dimuat diam-diam segera setelah menu Tentang tampil
  // (bukan menunggu idle sampai 1,8 detik — klik dingin sebelumnya keburu
  // membuka modal kosong). Chunk modal + 4 dokumen Firestore diambil
  // paralel, tetapi tiap dokumen diteruskan ke UI begitu selesai sendiri,
  // jadi dokumen yang diklik tidak menunggu tiga dokumen lainnya.
  const certificatePreloadStartedRef = useRef(false);
  const certificateRetryTimersRef = useRef(new Map<CertificateSlotId, number>());
  const certificateRetryAttemptsRef = useRef(new Map<CertificateSlotId, number>());
  const certificateVersionCheckedRef = useRef(new Set<CertificateSlotId>());
  useEffect(
    () => () => {
      for (const timer of certificateRetryTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      certificateRetryTimersRef.current.clear();
    },
    []
  );
  const preloadCertificates = useCallback((priorityId?: CertificateSlotId) => {
    preloadCertificateGalleryModal();
    // Preview statis CDN (bukan data-URI Firestore) diunduh/didekode segera;
    // inilah yang membuat klik pertama setelah reload <1 detik walau
    // Firestore lambat/kena kuota 429. Dokumen yang disentuh/diklik
    // diunduh duluan sendirian agar tidak berbagi bandwidth dengan tiga
    // preview lainnya; sisanya menyusul di latar.
    if (priorityId) {
      const priorityRecord = certificatesRef.current[priorityId];
      void preloadCertificateImages({ [priorityId]: priorityRecord } as Record<
        CertificateSlotId,
        CertificateRecord
      >).then(() => preloadCertificateImages(certificatesRef.current));
    } else {
      void preloadCertificateImages(certificatesRef.current);
    }
    const applyRecord = (record: CertificateRecord) => {
      setCertificates((prev) =>
        prev[record.id]?.imageUrl === record.imageUrl &&
        prev[record.id]?.previewUrl === record.previewUrl &&
        prev[record.id]?.fullUrl === record.fullUrl &&
        prev[record.id]?.cloudUpdatedAtMs === record.cloudUpdatedAtMs &&
        prev[record.id]?.title === record.title &&
        prev[record.id]?.registrationNumber === record.registrationNumber
          ? prev
          : { ...prev, [record.id]: record }
      );
      setCertificateStatus((prev) =>
        prev[record.id] === 'ready' ? prev : { ...prev, [record.id]: 'ready' }
      );
      if (certificatePreviewUrl(record)) {
        certificateRetryAttemptsRef.current.delete(record.id);
        void preloadCertificateImages({ [record.id]: record } as Record<
          CertificateSlotId,
          CertificateRecord
        >);
      }
    };
    const markLoading = (ids: CertificateSlotId[]) => {
      setCertificateStatus((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const id of ids) {
          if (!certificatePreviewUrl(certificatesRef.current[id]) && next[id] !== 'loading') {
            next[id] = 'loading';
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };
    // Fetch gagal / dokumen belum ada: tetap status loading (animasi di
    // modal) dan coba lagi otomatis dengan backoff. Tidak pernah berhenti
    // di pesan error atau tombol Coba lagi sebagai tampilan utama.
    const scheduleRetry = (id: CertificateSlotId, delayMs: number) => {
      if (certificateVersionCheckedRef.current.has(id)) return;
      if (certificateRetryTimersRef.current.has(id)) return;
      markLoading([id]);
      const timer = window.setTimeout(() => {
        certificateRetryTimersRef.current.delete(id);
        void fetchSlot(id);
      }, delayMs);
      certificateRetryTimersRef.current.set(id, timer);
    };
    const fetchSlot = async (id: CertificateSlotId): Promise<void> => {
      // Preview CDN sudah tampil; fetch ini hanya cek versi Firestore di
      // latar (sekali per sesi), tidak pernah memblokir klik.
      if (certificateVersionCheckedRef.current.has(id)) return;
      markLoading([id]);
      try {
        const record = await fetchCertificateRecord(id);
        certificateVersionCheckedRef.current.add(id);
        applyRecord(record);
        if (!certificatePreviewUrl(record)) {
          // Server menjawab kosong/terhapus: tetap animasi loading dan
          // periksa berkala bila admin mengunggah lagi.
          certificateVersionCheckedRef.current.delete(id);
          scheduleRetry(id, 10_000);
        }
      } catch {
        const attempt = certificateRetryAttemptsRef.current.get(id) ?? 0;
        certificateRetryAttemptsRef.current.set(id, attempt + 1);
        // Ada preview CDN: jangan hantam Firestore yang sedang 429.
        // Cek versi lagi jauh lebih jarang; tanpa preview, backoff biasa
        // di balik animasi loading.
        scheduleRetry(
          id,
          certificatePreviewUrl(certificatesRef.current[id])
            ? 300_000
            : Math.min(1_000 * 2 ** attempt, 30_000)
        );
      }
    };

    // Slot yang diketuk diprioritaskan dan fetch-nya di-dedupe dengan
    // preload latar, jadi klik tidak memulai unduhan kedua.
    if (priorityId) {
      void fetchSlot(priorityId);
    }
    if (certificatePreloadStartedRef.current) return;
    certificatePreloadStartedRef.current = true;
    markLoading(CERTIFICATE_DEFINITIONS.map((d) => d.id));
    void loadCachedCertificates()
      .then((cached) => {
        for (const def of CERTIFICATE_DEFINITIONS) {
          if (certificatePreviewUrl(cached[def.id])) applyRecord(cached[def.id]);
        }
      })
      .catch(() => undefined);
    // Cek versi Firestore berurutan di latar; preview CDN sudah tampil,
    // jadi urutan ini tidak memengaruhi kecepatan klik.
    void (async () => {
      for (const def of CERTIFICATE_DEFINITIONS) {
        await fetchSlot(def.id);
      }
    })();
  }, []);

  useEffect(() => {
    if (activeTab !== 'home') return;
    // Preload preview sertifikat dijadwalkan SETELAH konten utama tampil
    // (idle, maks ~700 ms), bukan 4 preview sekaligus dari HTML: preload
    // ~446 KB yang berebut bandwidth dengan bundle membuat splash reload
    // lama. Klik tetap <1 detik karena preview HKI sudah di-preload
    // prioritas rendah dari HTML, preview lain berurutan, dan
    // pointerdown/hover/focus kartu memprioritaskan unduhannya.
    let idleId = 0;
    let timerId = 0;
    const start = () => preloadCertificates();
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(start, { timeout: 700 });
    } else {
      timerId = window.setTimeout(start, 450);
    }
    return () => {
      if (idleId && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      window.clearTimeout(timerId);
    };
  }, [activeTab, preloadCertificates]);

  // Langganan real-time 4 dokumen hanya dimulai setelah fetch awal selesai,
  // agar tidak berebut jaringan dengan unduhan pertama saat klik dingin.
  const allCertificatesReady = CERTIFICATE_DEFINITIONS.every(
    (def) => certificateStatus[def.id] === 'ready'
  );
  useEffect(() => {
    if (!certModalState.open || !allCertificatesReady) return;
    const unsub = subscribeCertificateRecords((next) => {
      setCertificates((prev) => {
        const merged = { ...prev };
        for (const def of CERTIFICATE_DEFINITIONS) {
          merged[def.id] = next[def.id];
        }
        return merged;
      });
    }, certificates);
    return () => unsub();
    // certificates sengaja tidak jadi dependensi: langganan memakai basis
    // saat dimulai dan emit berikutnya membawa data cloud terbaru.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [certModalState.open, allCertificatesReady]);

  const openCertificate = useCallback(
    (certId: CertificateSlotId, mode: 'preview' | 'manage' = 'preview') => {
      preloadCertificates(certId);
      setCertModalState({ open: true, mode, certId });
    },
    [preloadCertificates]
  );

  // Auth & Cloud State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfession, setUserProfession] = useState('Arsitek');
  const [pendingProfession, setPendingProfession] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<SavedSnapshot[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthTab>('login');
  const pendingCvActionRef = useRef<'view' | 'download' | null>(null);
  // Satu pintu masuk login untuk semua titik (CV, ekspor, admin, header):
  // konteks halaman/aksi disimpan agar selamat dari redirect Google.
  const openAuthModal = useCallback(
    (tab: AuthTab = 'login', action?: AuthIntent['action']) => {
      saveAuthIntent({ page: activeTabRef.current, action });
      setAuthModalTab(tab);
      setAuthModalOpen(true);
    },
    []
  );
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  // Admin Real-Time Presence, Visitor Analytics, Audit Logs & Moderation State
  const [adminSessions, setAdminSessions] = useState<ActiveSessionRecord[]>([]);
  const [adminBlockedUsers, setAdminBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [adminSubmissions, setAdminSubmissions] = useState<CalculatorSubmissionRecord[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<ActivityAuditLogRecord[]>([]);
  const [pendingAuditLoad, setPendingAuditLoad] = useState<ActivityAuditLogRecord | null>(null);
  const [visitorAnalytics, setVisitorAnalytics] = useState<VisitorAnalyticsSummary>({
    totalVisitors: 0,
    activeVisitorsNow: 0,
    byDevice: { Mobile: 0, Tablet: 0, Desktop: 0 },
    recentVisitors: [],
  });
  const activeSessionIdRef = useRef<string | null>(null);
  const activeTabRef = useRef<PageKey>(activeTab);
  activeTabRef.current = activeTab;

  // Toast feedback
  const [toast, setToast] = useState<{ title: string; message: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [syncedSiteClimate, setSyncedSiteClimate] = useState<SiteClimateSummary | null>(() =>
    loadCachedAutoGeoClimate()
  );
  const [geoDetecting, setGeoDetecting] = useState<boolean>(() => !loadCachedAutoGeoClimate());
  const [climateScenarios, setClimateScenarios] = useState<ClimateScenario[]>(() =>
    loadClimateScenarios()
  );
  const [activeOttvScenarioId, setActiveOttvScenarioId] = useState<string | null>(null);

  const pendingProfessionRef = useRef<string | null>(pendingProfession);
  pendingProfessionRef.current = pendingProfession;

  // Automatic Real-Time Device Geolocation (GPS + Free Reverse Geocode -> IP Fallback)
  // Syncs live lat/lng & city automatically to Banner Badge and OTTV / RTTV / IKE calculators
  useEffect(() => {
    let active = true;
    let idleId = 0;
    let timerId = 0;
    const start = () => {
      if (!active) return;
      setGeoDetecting(true);
      void detectAutoSiteClimate(false)
      .then((detected) => {
        if (!active || !detected) return;
        setSyncedSiteClimate((prev) => {
          // Preserve manual user override if they already pinned/searched a custom site
          if (prev && (prev.source === 'pin' || prev.source === 'search')) {
            return prev;
          }
          return detected;
        });
      })
        .finally(() => {
          if (active) setGeoDetecting(false);
        });
    };
    // Geolokasi bukan konten utama: jalankan saat browser idle agar
    // layar pertama muncul dulu di HP.
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(start, { timeout: 2500 });
    } else {
      timerId = window.setTimeout(start, 1200);
    }
    return () => {
      active = false;
      if (idleId) window.cancelIdleCallback(idleId);
      if (timerId) window.clearTimeout(timerId);
    };
  }, []);

  useEffect(() => {
    saveClimateScenarios(climateScenarios);
  }, [climateScenarios]);

  useEffect(() => {
    if (
      activeOttvScenarioId &&
      !climateScenarios.some((s) => s.id === activeOttvScenarioId)
    ) {
      setActiveOttvScenarioId(null);
    }
  }, [climateScenarios, activeOttvScenarioId]);

  useEffect(() => {
    const handleGmpQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleGmpQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleGmpQuota);
  }, []);

  // Active Calculator Summaries (for Cloud Snapshot Save)
  const summariesRef = useRef<ActiveSummaries>({
    OTTV: { summary: 'OTTV 24.0 W/m²', detail: 'Semarang · WWR 30%' },
    RTTV: { summary: 'RTTV 15.5 W/m²', detail: 'Semarang · Rasio skylight 5.0%' },
    IKE: { summary: 'IKE 11.43 kWh/m²/bln', detail: 'Perkantoran · Efisien' },
  });

  const showToast = useCallback((title: string, message: string) => {
    setToast({ title, message });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  // CV hanya untuk pengguna yang sudah masuk akun. PDF tidak pernah jadi
  // aset publik: server memeriksa ID token Firebase sebelum menyajikannya.
  const [cvLoading, setCvLoading] = useState<'view' | 'download' | null>(null);
  const handleCvAccess = useCallback(
    async (mode: 'view' | 'download') => {
      if (!user) {
        openAuthModal('login', mode === 'view' ? 'cv-view' : 'cv-download');
        showToast(
          'CV untuk yang sudah masuk akun',
          'Masuk atau daftar dulu, lalu klik Lihat CV lagi.'
        );
        return;
      }
      if (cvLoading) return;
      setCvLoading(mode);
      // Buka tab kosong lebih dulu agar tidak diblokir popup blocker;
      // isinya diganti blob PDF setelah server memverifikasi token.
      const viewWindow = mode === 'view' ? window.open('', '_blank') : null;
      try {
        const idToken = await user.getIdToken();
        const res = await fetch(`/api/cv${mode === 'download' ? '?download=1' : ''}`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!res.ok) throw new Error(`cv-${res.status}`);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        if (mode === 'view') {
          if (viewWindow) {
            viewWindow.location.href = blobUrl;
          } else {
            window.location.href = blobUrl;
          }
        } else {
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = 'Jimmy-Juan-CV.pdf';
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      } catch {
        viewWindow?.close();
        showToast('CV belum bisa dimuat', 'Coba lagi sebentar, atau masuk ulang ke akunmu.');
      } finally {
        setCvLoading(null);
      }
    },
    [user, cvLoading, showToast, openAuthModal]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Sync dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Load public site profile settings from Firestore (if customized by admin).
  // Bila gagal (mis. Firestore 429 kuota habis), profil cache perangkat tetap
  // tampil dan pemuatan dicoba ulang berkala sampai berhasil.
  useEffect(() => {
    let active = true;
    let loaded = false;
    let inFlight = false;
    let retryTimer: number | null = null;
    let retryDelayMs = 15_000;

    const scheduleRetry = () => {
      if (!active || loaded || retryTimer !== null) return;
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        void loadPublicProfile();
      }, retryDelayMs);
      retryDelayMs = Math.min(retryDelayMs * 2, 300_000);
    };

    const loadPublicProfile = async () => {
      if (!active || loaded || inFlight) return;
      inFlight = true;
      try {
        const snap = await getDoc(doc(db, 'siteSettings', 'profile'));
        if (!active) return;
        loaded = true;
        setProfileSettled(true);
        if (snap.exists()) {
          const data = snap.data() as Partial<SiteProfileData>;
          const rawBrand = data.brand?.trim() || '';
          const rawTitle = data.heroTitle?.trim() || '';
          const rawBio = data.bioText?.trim() || '';
          const hasLegacyBio =
            !rawBio ||
            /ISO\s*41001/i.test(rawBio) ||
            /K3RS|MFK|Spesialis|rumah sakit|klinis kritis/i.test(rawBio);
          const hasLegacyTitle =
            !rawTitle ||
            rawTitle === 'Sustainable Architecture & Engineering Design.';
          const hasLegacyBrand =
            !rawBrand || rawBrand === 'Jimmy Juan, S.Tr.T., IAI';

          const nextProfile: SiteProfileData = {
            brand: hasLegacyBrand ? DEFAULT_PROFILE.brand : rawBrand,
            heroTitle: hasLegacyTitle ? DEFAULT_PROFILE.heroTitle : rawTitle,
            educationLine: DEFAULT_PROFILE.educationLine,
            bioText: hasLegacyBio ? DEFAULT_PROFILE.bioText : rawBio,
            portraitUrl: sanitizeLegacyAssetUrl(data.portraitUrl, DEFAULT_PORTRAIT_URL),
            heroBgUrl: sanitizeLegacyAssetUrl(data.heroBgUrl, ''),
          };
          setProfile(nextProfile);
          cacheSiteProfile(nextProfile);
        }
      } catch {
        // Profil cache/default tetap tampil; coba lagi berkala sampai
        // berhasil. Settle sekarang agar animasi loading tidak menutupi
        // potret/banner selamanya saat kuota/error; hasil retry yang
        // berhasil tetap memperbarui profil.
        setProfileSettled(true);
        scheduleRetry();
      } finally {
        inFlight = false;
      }
    };

    const retryNow = () => {
      if (loaded || document.visibilityState === 'hidden') return;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      void loadPublicProfile();
    };

    void loadPublicProfile();
    // Pengaman: getDoc yang menggantung (jaringan mati tanpa error)
    // tidak boleh membuat skeleton profil tampil selamanya.
    const settleTimer = window.setTimeout(() => {
      if (active) setProfileSettled(true);
    }, 8_000);
    document.addEventListener('visibilitychange', retryNow);
    window.addEventListener('online', retryNow);
    window.addEventListener('focus', retryNow);
    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      window.clearTimeout(settleTimer);
      document.removeEventListener('visibilitychange', retryNow);
      window.removeEventListener('online', retryNow);
      window.removeEventListener('focus', retryNow);
    };
  }, []);

  // Ensure verified user's profile doc exists in Firestore
  const ensureUserProfileDoc = useCallback(
    async (u: User, preferredProfession?: string) => {
      if (!u.emailVerified) return;
      const userDocRef = doc(db, 'users', u.uid);
      try {
        const existing = await getDoc(userDocRef);
        if (existing.exists()) {
          const data = existing.data();
          if (typeof data.profession === 'string' && data.profession.trim()) {
            setUserProfession(data.profession);
          }
          return;
        }
        const safeName = (u.displayName || u.email?.split('@')[0] || 'Pengguna').slice(0, 120);
        const safeEmail = (u.email || 'user@greenbuildinglab.id').slice(0, 160);
        const safeProfession = (preferredProfession || 'Arsitek').slice(0, 80);
        await setDoc(userDocRef, {
          uid: u.uid,
          displayName: safeName,
          profession: safeProfession,
          email: safeEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setUserProfession(safeProfession);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${u.uid}`);
      }
    },
    []
  );

  // Firebase Auth listener (subscribed once; reads pendingProfession via ref)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
      if (current && current.emailVerified) {
        void ensureUserProfileDoc(current, pendingProfessionRef.current || undefined);
      } else if (!current) {
        setSnapshots([]);
      }
    });
    return () => unsub();
  }, [ensureUserProfileDoc]);

  // Selesaikan login Google jalur redirect (popup diblokir / in-app browser):
  // pulihkan halaman asal dan lanjutkan aksi CV yang tertunda.
  useEffect(() => {
    let active = true;
    void getRedirectResult(auth)
      .then((result) => {
        if (!active) return;
        const intent = loadAuthIntent();
        if (result?.user) {
          const pages: PageKey[] = ['home','portfolio','template-rab','rab','ottv','rttv','ike','comfort','solar','carbon','daylight'];
          if (intent?.page && pages.includes(intent.page as PageKey)) {
            setActiveTab(intent.page as PageKey);
          }
          if (intent?.action === 'cv-view') pendingCvActionRef.current = 'view';
          if (intent?.action === 'cv-download') pendingCvActionRef.current = 'download';
          clearAuthIntent();
          const name = result.user.displayName || result.user.email || 'Pengguna';
          showToast('Berhasil Masuk dengan Google', `Selamat datang, ${name}.`);
        } else if (intent && intent.action && intent.action !== 'auth') {
          // Kembali tanpa hasil (mis. dibatalkan di Google): konteks tetap
          // disimpan, modal dibuka lagi agar pengguna bisa mencoba ulang.
          setAuthModalTab('login');
          setAuthModalOpen(true);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        const code = (err as { code?: string })?.code || '';
        if (code) saveAuthRedirectError(code);
        setAuthModalTab('login');
        setAuthModalOpen(true);
      });
    return () => { active = false; };
    // showToast stabil (useCallback tanpa dependensi berubah)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Jalankan aksi CV tertunda begitu sesi hasil redirect siap.
  useEffect(() => {
    if (!authReady || !user || !pendingCvActionRef.current) return;
    const action = pendingCvActionRef.current;
    pendingCvActionRef.current = null;
    void handleCvAccess(action);
  }, [authReady, user, handleCvAccess]);

  // Firestore real-time snapshots listener (only when authenticated)
  useEffect(() => {
    if (!authReady || !user) {
      setSnapshots([]);
      return;
    }
    const path = `users/${user.uid}/snapshots`;
    const q = query(
      collection(db, 'users', user.uid, 'snapshots'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SavedSnapshot[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId || user.uid),
            calcType: (data.calcType as 'OTTV' | 'RTTV' | 'IKE') || 'OTTV',
            summary: String(data.summary || ''),
            detail: String(data.detail || ''),
            displayTime: String(data.displayTime || ''),
          };
        });
        setSnapshots(list);
      },
      (err) => {
        // Fallback silently if index/new user hasn't created snapshots yet, unless permission denied
        if (err.code === 'permission-denied') {
          handleFirestoreError(err, OperationType.LIST, path);
        }
      }
    );

    return () => unsub();
  }, [authReady, user]);

  // 1. Cumulative visitor counter & live device heartbeat (runs for ALL visitors)
  useEffect(() => {
    void recordVisitorHeartbeat();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void recordVisitorHeartbeat();
      }
    }, 60_000);
    // Heartbeat segera saat halaman kembali ke depan, jangan menunggu interval
    const handleReturn = () => {
      if (document.visibilityState === 'visible') {
        void recordVisitorHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', handleReturn);
    window.addEventListener('pageshow', handleReturn);
    window.addEventListener('focus', handleReturn);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleReturn);
      window.removeEventListener('pageshow', handleReturn);
      window.removeEventListener('focus', handleReturn);
    };
  }, []);

  // 2. Real-time authenticated session presence + instant Kick & Block enforcement
  useEffect(() => {
    if (!authReady || !user) {
      if (activeSessionIdRef.current) {
        const prevId = activeSessionIdRef.current;
        activeSessionIdRef.current = null;
        void closeUserSession(prevId);
      }
      return;
    }

    const sessionId = getOrCreateSessionId(user.uid);
    activeSessionIdRef.current = sessionId;
    let kickedOrBlocked = false;

    // Immediate blocklist listener
    const unsubBlock = subscribeMyBlockStatus(user.uid, (reason) => {
      if (kickedOrBlocked) return;
      kickedOrBlocked = true;
      void closeUserSession(sessionId);
      void signOut(auth);
      showToast('Akses Akun Diblokir', reason);
    });

    // Immediate remote kick listener
    const unsubKick = subscribeMySessionKick(sessionId, () => {
      if (kickedOrBlocked) return;
      kickedOrBlocked = true;
      void closeUserSession(sessionId);
      void signOut(auth);
      showToast(
        'Sesi Diakhiri oleh Admin',
        'Administrator telah mengeluarkan sesi login Anda. Silakan hubungi pengelola bila diperlukan.'
      );
    });

    // Initial write + periodic heartbeat every 30s
    let hasWritten = false;
    let lastHeartbeatAt = 0;
    const sendHeartbeat = async () => {
      if (kickedOrBlocked) return;
      // Cegah heartbeat beruntun dari visibilitychange+pageshow+focus sekaligus
      const now = Date.now();
      if (now - lastHeartbeatAt < 5_000) return;
      lastHeartbeatAt = now;
      const ok = await createOrHeartbeatUserSession(
        user,
        sessionId,
        activeTabRef.current,
        !hasWritten
      );
      if (ok) {
        if (!hasWritten) {
          void syncToGoogleSheets('USER_LOGIN', {
            sessionId,
            uid: user.uid,
            role:
              user.emailVerified &&
              (user.email || '').trim().toLowerCase() === ADMIN_EMAIL
                ? 'admin'
                : 'user',
            email: user.email || '',
            displayName: user.displayName || user.email?.split('@')[0] || 'Pengguna',
            activePage: activeTabRef.current,
          });
        }
        hasWritten = true;
      }
    };
    void sendHeartbeat();

    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void sendHeartbeat();
      }
    }, 30_000);

    // Heartbeat segera saat halaman kembali terlihat (pindah aplikasi/tab,
    // kunci layar, kembali dari bfcache), bukan menunggu interval 30 detik.
    // Bila dokumen sesi sempat terhapus pagehide, heartbeat ini membuatnya lagi.
    const handleReturn = () => {
      if (document.visibilityState === 'visible') {
        void sendHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', handleReturn);
    window.addEventListener('pageshow', handleReturn);
    window.addEventListener('focus', handleReturn);

    const handlePageHide = (event: PageTransitionEvent) => {
      // Halaman masuk bfcache: sesi jangan dihapus, pengguna bisa kembali
      // ke halaman yang sama persis tanpa muat ulang.
      if (event.persisted) return;
      void closeUserSession(sessionId);
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleReturn);
      window.removeEventListener('pageshow', handleReturn);
      window.removeEventListener('focus', handleReturn);
      window.removeEventListener('pagehide', handlePageHide);
      unsubBlock();
      unsubKick();
    };
  }, [authReady, user, showToast]);

  // Keep activePage synced in real time when signed-in user switches modules
  useEffect(() => {
    if (!user || !activeSessionIdRef.current) return;
    void createOrHeartbeatUserSession(user, activeSessionIdRef.current, activeTab, false);
  }, [activeTab, user]);

  // 3. Admin-only real-time monitor subscriptions
  const isVerifiedAdmin = Boolean(
    user && user.emailVerified && (user.email || '').trim().toLowerCase() === ADMIN_EMAIL
  );

  useEffect(() => {
    if (!isVerifiedAdmin) {
      // Jangan kosongkan riwayat: cache perangkat tetap ditampilkan
      // selama auth belum terverifikasi / Firestore kena kuota.
      return;
    }
    const unsubSessions = subscribeAdminActiveSessions(setAdminSessions);
    const unsubBlocked = subscribeAdminBlockedUsers(setAdminBlockedUsers);
    const unsubVisitors = subscribeAdminVisitorAnalytics(setVisitorAnalytics);
    const unsubSubmissions = subscribeAdminCalculatorSubmissions(setAdminSubmissions);
    const unsubAuditLogs = subscribeAdminActivityAuditLogs(setAdminAuditLogs);
    return () => {
      unsubSessions();
      unsubBlocked();
      unsubVisitors();
      unsubSubmissions();
      unsubAuditLogs();
    };
  }, [isVerifiedAdmin]);

  // Tick berkala agar sesi lain yang kedaluwarsa (>2 menit tanpa heartbeat)
  // ikut turun dari hitungan walau tidak ada snapshot Firestore baru.
  const [presenceNowTick, setPresenceNowTick] = useState(() => Date.now());
  useEffect(() => {
    if (!isVerifiedAdmin) return;
    const timer = window.setInterval(() => setPresenceNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isVerifiedAdmin]);

  // Daftar sesi untuk panel admin + badge header: sesi admin sendiri selalu
  // disuntikkan (penanda "Sesi ini") bila dokumennya belum/sudah tidak ada di
  // activeSessions Firestore, jadi panel tidak pernah menampilkan 0 saat
  // admin sendiri sedang login dan membuka situs.
  const displayAdminSessions = useMemo<ActiveSessionRecord[]>(() => {
    if (!isVerifiedAdmin || !user) return adminSessions;
    const ownSessionId = activeSessionIdRef.current ?? getOrCreateSessionId(user.uid);
    const now = presenceNowTick;
    let found = false;
    const marked = adminSessions.map((ses) => {
      if (ses.sessionId !== ownSessionId) return ses;
      found = true;
      return { ...ses, isOwnSession: true, online: true, forceLogout: false, lastSeenAtMs: now };
    });
    if (found) return marked;
    const device = detectClientDevice();
    const own: ActiveSessionRecord = {
      sessionId: ownSessionId,
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'Admin',
      deviceType: device.deviceType,
      os: device.os,
      browser: device.browser,
      deviceLabel: device.deviceLabel,
      activePage: activeTab,
      online: true,
      forceLogout: false,
      createdAtMs: now,
      lastSeenAtMs: now,
      isOwnSession: true,
    };
    return [own, ...marked];
  }, [adminSessions, isVerifiedAdmin, user, presenceNowTick, activeTab]);

  const liveOnlineSessionsCount = useMemo(
    () =>
      displayAdminSessions.filter((s) => isSessionCurrentlyOnline(s, presenceNowTick)).length,
    [displayAdminSessions, presenceNowTick]
  );

  // 4. Export Login Gate: calculators are 100% public, exporting to PDF / Excel requires login
  const requireAuthForExport = useCallback(
    (exportLabel: string): boolean => {
      if (!user) {
        openAuthModal('login');
        showToast(
          'Masuk Diperlukan untuk Ekspor',
          `Kalkulator dapat digunakan umum. Silakan masuk terlebih dahulu untuk mengekspor ${exportLabel}.`
        );
        return false;
      }
      return true;
    },
    [user, showToast]
  );

  const [curtainDir, setCurtainDir] = useState<CurtainDirection>('center');

  const handleNavigate = useCallback((target: PageKey, dir?: CurtainDirection) => {
    if (dir) {
      setCurtainDir(dir);
    }
    setActiveTab(target);
    const nextPath = target === 'template-rab' ? '/template-rab' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);


  // Keep browser page title synchronized with activeTab
  useEffect(() => {
    const titleMap: Record<PageKey, string> = {
      home: `${profile.brand} — Green Building Lab & Portofolio Arsitektur`,
      portfolio: `Portofolio Karya — ${profile.brand}`,
      'template-rab': 'Jasa Arsitektur & Sipil — Seven Architect',
      rab: `SIM-AHSP & Audit Gedung RAB — ${profile.brand}`,
      ottv: `Kalkulator OTTV · SNI 6389:2020 — Green Building Lab`,
      rttv: `Kalkulator RTTV · SNI 6389:2020 — Green Building Lab`,
      ike: `Kalkulator IKE · Permen ESDM 13/2012 — Green Building Lab`,
      comfort: `Thermal — Green Building Lab`,
      solar: `PLTS — Green Building Lab`,
      carbon: `Embodied Carbon — Green Building Lab`,
      daylight: `Daylight Autonomy — Green Building Lab`,
    };
    document.title = titleMap[activeTab];
  }, [activeTab, profile.brand]);

  const handleSummariesChange = useCallback((next: ActiveSummaries) => {
    summariesRef.current = next;
  }, []);

  const handleSaveClimateScenario = useCallback(
    (scenario: ClimateScenario) => {
      setClimateScenarios((prev) => {
        const exists = prev.some((s) => s.id === scenario.id);
        if (exists) {
          return prev.map((s) => (s.id === scenario.id ? scenario : s));
        }
        if (prev.length >= MAX_CLIMATE_SCENARIOS) {
          return prev;
        }
        return [...prev, scenario];
      });
      showToast(
        'Skenario Iklim Tersimpan',
        `"${scenario.name}" siap dijalankan pada kalkulator OTTV · ${scenario.siteName}.`
      );
    },
    [showToast]
  );

  const handleDeleteClimateScenario = useCallback(
    (scenarioId: string) => {
      setClimateScenarios((prev) => prev.filter((s) => s.id !== scenarioId));
      setActiveOttvScenarioId((cur) => (cur === scenarioId ? null : cur));
      showToast('Skenario Dihapus', 'Slot skenario iklim telah dikosongkan.');
    },
    [showToast]
  );

  const handleSeedDefaultScenarios = useCallback(() => {
    const pack = createDefaultScenarioPack(syncedSiteClimate);
    setClimateScenarios(pack);
    showToast(
      '3 Skenario Iklim Dibuat',
      'Paket Optimis, Rata-rata, dan Pesimis siap digunakan di Simulator Pasif dan kalkulator OTTV.'
    );
  }, [syncedSiteClimate, showToast]);

  const handleSaveSnapshot = async (type: 'OTTV' | 'RTTV' | 'IKE', projectName?: string) => {
    if (!user) {
      openAuthModal('login');
      showToast('Masuk Diperlukan', 'Silakan masuk atau buat akun untuk menyimpan hasil kalkulasi ke cloud.');
      return;
    }
    if (!user.emailVerified) {
      setAccountModalOpen(true);
      showToast('Verifikasi Email', 'Verifikasi email Anda terlebih dahulu agar data dapat disimpan ke cloud.');
      return;
    }

    await ensureUserProfileDoc(user, userProfession);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const displayTime = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(
      now.getHours()
    )}:${pad(now.getMinutes())}`;
    const active = summariesRef.current[type];
    const cleanProject = projectName?.replace(/[\[\]]/g, '').trim().slice(0, 80);
    const fullDetail = cleanProject ? `[${cleanProject}] · ${active.detail}` : active.detail;
    const path = `users/${user.uid}/snapshots`;
    try {
      await addDoc(collection(db, 'users', user.uid, 'snapshots'), {
        userId: user.uid,
        calcType: type,
        summary: active.summary.slice(0, 160),
        detail: fullDetail.slice(0, 320),
        displayTime: displayTime.slice(0, 40),
        createdAt: serverTimestamp(),
      });
      void logCalculatorSubmissionToAdminDb({
        userId: user.uid,
        userEmail: user.email || 'pengguna@greenbuildinglab.id',
        userName: user.displayName || user.email?.split('@')[0] || 'Pengguna Lab',
        calcType: type,
        projectName: cleanProject || `Simpan ${type} · ${active.city || 'Indonesia'}`,
        city: active.city || 'Indonesia',
        typologyName: active.typologyName || 'Bangunan Gedung',
        primaryMetric: active.primaryMetric ?? 0,
        targetMetric: active.targetMetric ?? 35,
        pass: active.pass ?? true,
        activeFacadesCount: active.activeFacadesCount ?? 0,
        totalAreaM2: active.totalAreaM2 ?? 0,
        summary: `${active.summary} · ${fullDetail}`,
        facadesPayload: active.facadesPayload || '{}',
      });
      void recordSilentActivityAudit({
        actionType: 'SAVE_PROJECT',
        calcType: type,
        city: active.city || 'Indonesia',
        typologyName: active.typologyName || 'Bangunan Gedung',
        areaM2: active.totalAreaM2 ?? 0,
        primaryMetric: active.primaryMetric ?? 0,
        metricLabel: active.summary,
        pass: active.pass ?? true,
        summary: `Simpan ${cleanProject || type} · ${active.summary}`,
        parameters: active.facadesPayload || '{}',
      });
      showToast(
        'Tersimpan di Cloud',
        `${cleanProject ? `${cleanProject} — ` : ''}${active.summary} berhasil disimpan ke akun Anda.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleDeleteSnapshot = async (snapId: string) => {
    if (!user) return;
    const path = `users/${user.uid}/snapshots/${snapId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'snapshots', snapId));
      showToast('Riwayat Dihapus', 'Catatan kalkulasi telah dihapus dari cloud.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const updated = auth.currentUser;
    setUser(updated);
    if (updated.emailVerified) {
      await ensureUserProfileDoc(updated, pendingProfession || userProfession);
      showToast('Email Terverifikasi', 'Sinkronisasi cloud lintas perangkat kini aktif.');
    } else {
      showToast('Belum Terverifikasi', 'Silakan klik tautan verifikasi pada kotak masuk email Anda terlebih dahulu.');
    }
  };

  const handleSaveOwnerProfile = async (next: SiteProfileData, persistCloud: boolean) => {
    if (!isVerifiedAdmin) {
      showToast(
        'Akses Dibatasi',
        'Hanya administrator terverifikasi yang dapat mengubah isi profil dan portofolio.'
      );
      return;
    }
    setProfile(next);
    cacheSiteProfile(next);
    if (persistCloud) {
      const path = 'siteSettings/profile';
      try {
        await setDoc(doc(db, 'siteSettings', 'profile'), {
          brand: next.brand.slice(0, 120),
          heroTitle: next.heroTitle.slice(0, 160),
          educationLine: next.educationLine.slice(0, 200),
          bioText: next.bioText.slice(0, 3000),
          portraitUrl: next.portraitUrl.slice(0, 500),
          heroBgUrl: next.heroBgUrl.slice(0, 500),
          updatedAt: serverTimestamp(),
        });
        showToast('Profil Tersimpan di Cloud', 'Pembaruan profil beranda telah disimpan permanen.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    } else {
      showToast('Profil Diperbarui', 'Perubahan profil diterapkan pada sesi admin.');
    }
  };

  const handleAdminKickSession = useCallback(
    async (session: ActiveSessionRecord) => {
      if (!isVerifiedAdmin) return;
      await adminKickSession(session.sessionId);
      showToast(
        'Pengguna Dikeluarkan',
        `Sesi ${session.displayName} · ${session.deviceLabel} telah diakhiri secara paksa.`
      );
    },
    [isVerifiedAdmin, showToast]
  );

  const handleAdminRemoveStaleSession = useCallback(
    async (sessionId: string) => {
      if (!isVerifiedAdmin) return;
      await adminRemoveStaleSession(sessionId);
    },
    [isVerifiedAdmin]
  );

  const handleAdminBlockUser = useCallback(
    async (session: ActiveSessionRecord, reason: string) => {
      if (!isVerifiedAdmin || !user?.email) return;
      await adminBlockUser(
        { uid: session.uid, email: session.email, displayName: session.displayName },
        user.email,
        reason,
        adminSessions
      );
      showToast(
        'Pengguna Diblokir',
        `${session.displayName} · ${session.email} langsung dikeluarkan dan diblokir dari sistem.`
      );
    },
    [isVerifiedAdmin, user, adminSessions, showToast]
  );

  const handleAdminUnblockUser = useCallback(
    async (blocked: BlockedUserRecord) => {
      if (!isVerifiedAdmin) return;
      await adminUnblockUser(blocked.uid);
      showToast(
        'Blokir Dibuka',
        `Akses untuk ${blocked.displayName} · ${blocked.email} telah dipulihkan.`
      );
    },
    [isVerifiedAdmin, showToast]
  );

  const handleAdminDeleteSubmission = useCallback(
    async (submissionId: string) => {
      if (!isVerifiedAdmin) return;
      await deleteAdminCalculatorSubmission(submissionId);
      showToast('Data Dihapus', 'Catatan desain pengguna telah dihapus dari database admin.');
    },
    [isVerifiedAdmin, showToast]
  );

  const handleAdminDeleteAuditLog = useCallback(
    async (logId: string) => {
      if (!isVerifiedAdmin) return;
      await deleteAdminActivityAuditLog(logId);
      showToast('Log Dihapus', 'Entri log aktivitas pengunjung telah dihapus.');
    },
    [isVerifiedAdmin, showToast]
  );

  const handleAdminLoadAuditConfig = useCallback(
    (log: ActivityAuditLogRecord) => {
      if (!isVerifiedAdmin) return;
      const tabMap: Record<ActivityAuditLogRecord['calcType'], PageKey> = {
        OTTV: 'ottv',
        RTTV: 'rttv',
        IKE: 'ike',
        COMFORT: 'comfort',
        SOLAR: 'solar',
        CARBON: 'carbon',
        DAYLIGHT: 'daylight',
        RAB: 'rab',
      };
      const targetTab = tabMap[log.calcType] || 'ottv';
      setPendingAuditLoad(log);
      setOwnerModalOpen(false);
      handleNavigate(targetTab, 'center');
    },
    [isVerifiedAdmin, handleNavigate]
  );

  const isEn = lang === 'en';
  const primaryPages: { key: 'home' | 'portfolio' | 'ottv' | 'template-rab'; label: string }[] = [
    { key: 'home', label: isEn ? 'About' : 'Tentang' },
    { key: 'portfolio', label: isEn ? 'Works' : 'Karya' },
    { key: 'ottv', label: 'Lab' },
    { key: 'template-rab', label: isEn ? 'Services' : 'Layanan' },
  ];

  const isLabActive = (LAB_MODULE_KEYS as string[]).includes(activeTab);

  const bioParagraphs = profile.bioText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const userFirstName =
    user?.displayName?.split(/\s+/)[0] || user?.email?.split('@')[0] || 'Akun';

  const certificateCards: {
    certId: CertificateSlotId;
    title: string;
    subtitle: string;
    Icon: typeof Award;
  }[] = [
    {
      certId: 'cert_hki_ottv',
      title: 'Green Architecture & OTTV',
      subtitle: 'Hak Cipta Kalkulator OTTV · SNI 6389:2020',
      Icon: Award,
    },
    {
      certId: 'cert_bnsp_k3_lv7',
      title: 'Sertifikasi Kompetensi BNSP',
      subtitle:
        'Ahli Muda K3 Konstruksi Jenjang 7, Pelaksana Lapangan Gedung Jenjang 6 & Licensed Videographer',
      Icon: ShieldCheck,
    },
  ];

  return (
    <CustomImagesProvider
      isAdmin={Boolean(authReady && isVerifiedAdmin)}
      adminEmail={authReady && isVerifiedAdmin ? user?.email || null : null}
      onNotify={showToast}
    >
    <div
      id="app-interactive-shell"
      className="ios-glass-shell relative min-h-screen flex flex-col text-[#171B18] dark:text-[#EEF1EF] transition-colors duration-200 overflow-x-hidden pb-20 md:pb-0"
    >
      {/* Ambient Tropical Emerald & Sage Mesh Orbs (GPU-free pure radial gradients — zero filter blur VRAM) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        <div
          className="absolute -top-36 -left-28 w-[540px] h-[540px] rounded-full opacity-45 dark:opacity-30"
          style={{
            background:
              'radial-gradient(circle, rgba(16,185,129,0.28) 0%, rgba(52,211,153,0.12) 42%, transparent 72%)',
          }}
        />
        <div
          className="absolute top-[24%] -right-32 w-[560px] h-[560px] rounded-full opacity-40 dark:opacity-28"
          style={{
            background:
              'radial-gradient(circle, rgba(52,211,153,0.24) 0%, rgba(6,78,59,0.14) 46%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-36 left-[24%] w-[600px] h-[480px] rounded-full opacity-35 dark:opacity-24"
          style={{
            background:
              'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(6,78,59,0.12) 44%, transparent 72%)',
          }}
        />
      </div>

      {gmpQuotaExceeded && (
        <div className="relative z-50 bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* =====================================================================
          TOP NAVIGATION BAR — FROSTED GLASS + LIQUID NOTCH PILL TABS
         ===================================================================== */}
      <header className="ios-glass-header sticky top-0 z-40 w-full">
        <div className="app-fluid-container px-2.5 min-[400px]:px-4 sm:px-6 lg:px-8 xl:px-10 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-5">
          {/* Zone 1: Architectural Studio Monogram & Stacked Typography */}
          <button
            type="button"
            onClick={(e) => handleNavigate('home', detectCurtainDirectionFromEvent(e))}
            aria-label="Kembali ke Beranda Green Building Lab"
            className="no-tactile group flex items-center gap-2.5 sm:gap-3 text-left min-w-0 cursor-pointer shrink-0"
          >
            <span
              aria-hidden="true"
              className="w-8 h-8 min-[400px]:w-9 min-[400px]:h-9 rounded-[15px] bg-white flex items-center justify-center shrink-0 border border-slate-200 shadow-[0_4px_12px_-3px_rgba(0,0,0,0.25)] overflow-hidden group-hover:scale-[1.03] transition-transform"
            >
              <LoadingImage src="/logo-7-architect.svg" alt="" className="w-full h-full object-contain p-[3px]" />
            </span>
            <span className="flex flex-col min-w-0">
              <span className="text-[11px] min-[400px]:text-xs sm:text-[13px] font-semibold tracking-wider text-[#064E3B] dark:text-[#ECFDF5] group-hover:text-[#10B981] dark:group-hover:text-[#34D399] transition-colors leading-none whitespace-nowrap">
                GREEN BUILDING LAB
              </span>
              <span className="text-[7px] min-[400px]:text-[8.5px] sm:text-[10px] md:max-lg:hidden uppercase tracking-[0.02em] sm:tracking-widest text-slate-500 dark:text-[#94A89E] leading-tight mt-1 whitespace-nowrap">
                JIMMY JUAN RUBINO LAMIA, S.Tr.T., IAI
              </span>
            </span>
          </button>

          {/* Zone 2 (md+): Glassy Pill Navigation Tabs with Organic Liquid Notch */}
          <div className="hidden md:flex flex-1 min-w-0 justify-center px-1">
            {(() => {
              const navItems: GlassyTabItem<PageKey>[] = [
                { id: 'home', label: isEn ? 'About' : 'Tentang', icon: Home },
                { id: 'portfolio', label: isEn ? 'Works' : 'Karya', icon: Briefcase },
                { id: 'ottv', label: 'Lab', icon: LayoutGrid },
                { id: 'template-rab', label: isEn ? 'Services' : 'Layanan', icon: Store },
              ];
              return (
                <GlassyLiquidTabs
                  items={navItems}
                  activeId={isLabActive || activeTab === 'rab' ? 'ottv' : activeTab}
                  layoutGroupId="main-desktop-liquid-nav"
                  ariaLabel="Navigasi utama Green Building Lab"
                  size="sm"
                  onSelect={(target, dir) => handleNavigate(target, dir)}
                />
              );
            })()}
          </div>

          {/* Zone 3: Admin Monitor Badge + Theme Toggle + Compact Auth Action */}
          <div className="flex items-center gap-1.5 min-[400px]:gap-2 shrink-0">
            {isVerifiedAdmin && (
              <button
                type="button"
                onClick={() => {
                  setOwnerModalTab('monitor');
                  setOwnerModalOpen(true);
                }}
                onMouseMove={handleGlassSpecularMove}
                title="Buka Pengaturan"
                className="glass-specular-sweep px-2 min-[400px]:px-2.5 sm:px-3 py-2 rounded-full border border-[#10B981]/30 dark:border-[#34D399]/35 bg-white/85 dark:bg-[#0F1C16]/85 hover:border-[#10B981] dark:hover:border-[#34D399] text-[#064E3B] dark:text-[#34D399] text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse shrink-0" />
                <Activity className="hidden min-[400px]:block w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline md:max-lg:hidden">Monitor</span>
                <span className="hidden lg:inline-block font-mono-data text-[11px] px-1.5 py-0.5 rounded-full bg-[#10B981]/15 dark:bg-[#34D399]/20">
                  {liveOnlineSessionsCount}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Ganti tema terang atau gelap"
              className="w-9 h-9 rounded-full border border-[#10B981]/25 dark:border-[#34D399]/28 bg-white/85 dark:bg-[#0F1C16]/85 flex items-center justify-center text-[#064E3B] dark:text-[#A7F3D0] hover:border-[#10B981] dark:hover:border-[#34D399] transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onMouseMove={handleGlassSpecularMove}
              aria-label={user ? `Akun ${userFirstName}` : isEn ? 'Sign In' : 'Masuk'}
              onClick={() => {
                if (user) {
                  setAccountModalOpen(true);
                } else {
                  openAuthModal('login');
                }
              }}
              className="glass-specular-sweep px-2.5 min-[400px]:px-3.5 sm:px-4 py-2 rounded-full bg-gradient-to-r from-[#064E3B] via-[#059669] to-[#10B981] hover:from-[#047857] hover:to-[#34D399] dark:from-[#10B981] dark:to-[#34D399] text-white dark:text-[#041A12] text-xs font-semibold inline-flex items-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-[0_6px_18px_-4px_rgba(16,185,129,0.5)]"
            >
              <UserRound className="w-3.5 h-3.5" />
              <span className="hidden min-[400px]:inline max-w-[90px] sm:max-w-[120px] truncate">
                {user ? userFirstName : isEn ? 'Sign In' : 'Masuk'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* =====================================================================
          MAIN CONTENT
         ===================================================================== */}
      <main className="relative z-10 flex-1 flex flex-col app-fluid-container w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-5 sm:py-9">
        {/* Mobile (< md) Horizontally Scrollable Glassy Pill Liquid-Notch Nav (auto-centers active tab) */}
        <div className="md:hidden mb-5">
          {(() => {
            const mobileNavItems: GlassyTabItem<PageKey>[] = [
                { id: 'home', label: isEn ? 'About' : 'Tentang', icon: Home },
                { id: 'portfolio', label: isEn ? 'Works' : 'Karya', icon: Briefcase },
                { id: 'ottv', label: 'Lab', icon: LayoutGrid },
                { id: 'template-rab', label: isEn ? 'Services' : 'Layanan', icon: Store },
            ];
            return (
              <GlassyLiquidTabs
                items={mobileNavItems}
                activeId={isLabActive || activeTab === 'rab' ? 'ottv' : activeTab}
                layoutGroupId="main-mobile-liquid-nav"
                ariaLabel="Navigasi seluler Green Building Lab"
                size="sm"
                onSelect={(target, dir) => handleNavigate(target, dir)}
              />
            );
          })()}
        </div>

        <AnimatePresence mode="wait">
          {/* ================= PAGE 1: HOMEPAGE ================= */}
          {activeTab === 'home' && (
            <CurtainReveal key="home" direction={curtainDir} className="space-y-14">
            {/* Panoramic Top Hero Banner (md+) + Compact Mobile Profile Header (< md) + 2-Column Editorial Profile Grid */}
            <section className="space-y-5 md:space-y-8">
              {/* 1A. Desktop & Tablet Compact Identity Banner */}
              <div
                onMouseMove={handleGlassSpecularMove}
                className="hidden md:flex group glass-specular-sweep relative min-h-[148px] lg:min-h-[164px] w-full items-end rounded-3xl overflow-hidden border border-[#10B981]/25 dark:border-[#34D399]/25 bg-[linear-gradient(120deg,#081510_0%,#0D2B1E_52%,#123B2A_100%)] shadow-[0_12px_32px_-8px_rgba(6,78,59,0.22)] hover:-translate-y-0.5 hover:border-[#34D399]/60 hover:shadow-[0_16px_38px_-8px_rgba(16,185,129,0.26)] transition-all duration-300"
              >
                <ManagedSlotImg
                  slotId="home-hero-banner"
                  defaultUrl={profile.heroBgUrl || ''}
                  alt="Latar belakang arsitektur tropis berkelanjutan"
                  priority
                  pending={!profileSettled}
                  skeletonTone="dark"
                  className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                />
                <div aria-hidden="true" className="absolute -right-24 -top-32 h-72 w-72 rounded-full bg-[#34D399]/18 blur-3xl" />
                <div aria-hidden="true" className="absolute right-[18%] -bottom-36 h-64 w-64 rounded-full bg-[#A7F3D0]/10 blur-3xl" />
                <div aria-hidden="true" className="absolute inset-y-0 right-0 w-1/2 opacity-[0.13] [background-image:linear-gradient(to_right,rgba(255,255,255,0.55)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:linear-gradient(to_left,black,transparent)]" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0E1512]/88 via-[#0E1512]/42 to-[#0E1512]/12" />
                {authReady && isVerifiedAdmin && (
                  <AdminImageEditTrigger
                    slotId="home-hero-banner"
                    label="Banner Hero Beranda"
                    defaultUrl={profile.heroBgUrl || ''}
                    position="top-right"
                  />
                )}
                <div className="relative z-10 w-full p-6 lg:p-8 flex flex-wrap items-end justify-between gap-4 text-white">
                  <div className="space-y-2 max-w-2xl">
                    <p className="inline-flex items-center gap-2 text-xs sm:text-[13px] font-medium tracking-wide text-[#A7F3D0] drop-shadow-xs">
                      <span aria-hidden="true" className="h-px w-7 bg-[#34D399]" />
                      {isEn
                        ? 'Sustainable Tropical Architecture • Green Building Lab'
                        : 'Arsitektur Tropis Berkelanjutan • Green Building Lab'}
                    </p>
                    <p className="font-serif-display text-[clamp(26px,3.4vw,40px)] font-semibold leading-[1.06] tracking-tight text-white drop-shadow-xs whitespace-nowrap">
                      {profile.brand}
                    </p>
                  </div>

                  {/* Interactive Bottom-Right Real-Time Geolocation Badge */}
                  <button
                    type="button"
                    onClick={() => {
                      const simEl = document.getElementById('passive-simulator-section');
                      simEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    title={
                      syncedSiteClimate
                        ? `Lokasi terdeteksi · ${syncedSiteClimate.source === 'gps' ? 'GPS Perangkat' : syncedSiteClimate.source === 'ip' ? 'IP Geolocation' : 'Pilihan Manual'} · Aktif di OTTV/RTTV/IKE: ${syncedSiteClimate.matchedSniCity}. Klik untuk ubah kota/koordinat manual.`
                        : 'Mendeteksi lokasi perangkat otomatis · Klik untuk ubah kota/koordinat manual'
                    }
                    className="group px-3.5 py-2 rounded-full bg-[#061A13]/80 hover:bg-[#06291D]/90 border border-white/30 text-white text-xs inline-flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
                  >
                    <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#34D399] opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#34D399]" />
                    </span>
                    <MapPin className="w-3.5 h-3.5 text-white/90 shrink-0" />
                    <span className="font-medium">
                      {geoDetecting && !syncedSiteClimate
                        ? 'Mendeteksi lokasi...'
                        : formatLocationHeadline(syncedSiteClimate)}
                    </span>
                    <span className="font-mono-data text-[11px] text-white/85">
                      {syncedSiteClimate
                        ? `· ${formatCoordPair(syncedSiteClimate.latitude, syncedSiteClimate.longitude)}`
                        : geoDetecting
                        ? ''
                        : '· 6.99°S, 110.42°E'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-white/80 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                </div>
              </div>

              {/* 1B. Compact Mobile Profile Banner Card (< md) */}
              <div className="md:hidden relative rounded-2xl overflow-hidden border border-white/80 dark:border-white/15 bg-[linear-gradient(125deg,#081510_0%,#0D2B1E_58%,#16402E_100%)] shadow-[0_8px_24px_rgba(6,78,59,0.16)]">
                <ManagedSlotImg
                  slotId="home-hero-banner"
                  defaultUrl={profile.heroBgUrl || ''}
                  alt="Arsitektur tropis berkelanjutan"
                  priority
                  pending={!profileSettled}
                  skeletonTone="dark"
                  className="absolute inset-0 w-full h-full object-cover opacity-45"
                />
                <div aria-hidden="true" className="absolute -right-16 -top-20 h-44 w-44 rounded-full bg-[#34D399]/20 blur-3xl" />
                <div className="relative z-10 p-4 bg-gradient-to-r from-[#0E1512]/88 via-[#0E1512]/62 to-[#0E1512]/28 text-white">
                  <div className="flex items-center gap-3">
                    <div className="relative w-14 h-[4.5rem] rounded-2xl overflow-hidden border border-white/25 shrink-0 bg-[#1B2520] shadow-sm">
                      <ManagedSlotImg
                        slotId="home-architect-portrait"
                        defaultUrl={profile.portraitUrl || DEFAULT_PORTRAIT_URL}
                        alt={`Potret ${profile.brand}`}
                        priority
                        pending={!profileSettled}
                        skeletonTone="dark"
                        className="w-full h-full object-cover object-[38%_top]"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11.5px] font-medium text-[#6EE7B7] leading-snug whitespace-nowrap">
                        Green Architecture &amp; Facility Management
                      </p>
                      <p className="mt-1 font-serif-display text-[clamp(13px,3.85vw,16px)] font-semibold leading-tight tracking-[-0.01em] whitespace-nowrap">
                        {profile.brand}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const simEl = document.getElementById('passive-simulator-section');
                      simEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#061A13]/80 border border-white/25 text-[clamp(10px,2.95vw,12px)] leading-tight whitespace-nowrap text-white/95 max-w-full"
                  >
                    <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#34D399] opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#34D399]" />
                    </span>
                    <MapPin className="w-3 h-3 text-[#34D399] shrink-0" />
                    <span className="whitespace-nowrap">
                      {geoDetecting && !syncedSiteClimate
                        ? 'Mendeteksi lokasi...'
                        : syncedSiteClimate
                        ? `${formatLocationHeadline(syncedSiteClimate)} · ${formatCoordPair(
                            syncedSiteClimate.latitude,
                            syncedSiteClimate.longitude
                          )}`
                        : 'Semarang, Indonesia · 6.99°S, 110.42°E'}
                    </span>
                  </button>
                  {authReady && isVerifiedAdmin && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <AdminImageEditTrigger
                        slotId="home-hero-banner"
                        label="Banner Hero Beranda"
                        defaultUrl={profile.heroBgUrl || ''}
                        compact
                        inline
                        textLabel="Atur Banner"
                      />
                      <AdminImageEditTrigger
                        slotId="home-architect-portrait"
                        label={`Potret ${profile.brand}`}
                        defaultUrl={profile.portraitUrl || DEFAULT_PORTRAIT_URL}
                        compact
                        inline
                        textLabel="Atur Foto"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Aligned 2-Column Profile Card + 3-Column Credentials Bar */}
              <div
                onMouseMove={handleGlassSpecularMove}
                className="ios-glass-card glass-specular-sweep rounded-3xl p-5 sm:p-8"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
                  {/* Left Column: Editorial Headline, Bio (Collapsible on Mobile), 3-Column Credentials Bar & Actions */}
                  <div className="lg:col-span-7 flex flex-col justify-start gap-5 sm:gap-7">
                    <div className="space-y-4 sm:space-y-5">
                      <motion.h1
                        initial={{ opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.55, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
                        className="font-serif-display text-2xl sm:text-4xl lg:text-5xl font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-[1.1] tracking-tight text-balance"
                      >
                        {profile.heroTitle}
                      </motion.h1>

                      <div className="space-y-3">
                        <motion.p
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.5, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
                          className="text-xs sm:text-sm font-medium text-[#1E5643] dark:text-[#6EE7B7]"
                        >
                          {profile.educationLine}
                        </motion.p>

                        <motion.div
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.55, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          className="space-y-3 text-sm sm:text-[15px] text-[#424D46] dark:text-[#B9C4BD] leading-[1.7] max-w-2xl"
                        >
                          {bioParagraphs.map((para, idx) => (
                            <p
                              key={idx}
                              className={
                                idx > 0 && !bioExpanded ? 'hidden md:block' : 'block'
                              }
                            >
                              {para}
                            </p>
                          ))}
                        </motion.div>

                        {bioParagraphs.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setBioExpanded((v) => !v)}
                            className="md:hidden inline-flex items-center gap-1 text-xs font-semibold text-[#1E5643] dark:text-[#34D399] cursor-pointer"
                          >
                            <span>{bioExpanded ? 'Tampilkan lebih ringkas' : 'Baca selengkapnya'}</span>
                            {bioExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* CV — hanya bisa dibuka setelah masuk akun */}
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => void handleCvAccess('view')}
                        disabled={cvLoading !== null}
                        aria-label="Lihat CV Jimmy Juan"
                        className="glass-specular-sweep px-5 sm:px-6 py-3 rounded-xl bg-gradient-to-r from-[#064E3B] via-[#059669] to-[#10B981] hover:from-[#047857] hover:to-[#34D399] dark:from-[#10B981] dark:to-[#34D399] text-white dark:text-[#041A12] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer shadow-[0_8px_22px_-6px_rgba(16,185,129,0.55)] disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2"
                      >
                        <Eye className="w-4 h-4 shrink-0" />
                        <span>{cvLoading === 'view' ? 'Memuat CV…' : 'Lihat CV'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCvAccess('download')}
                        disabled={cvLoading !== null}
                        aria-label="Unduh CV Jimmy Juan"
                        className="glass-specular-sweep px-5 py-3 rounded-xl border border-[#10B981]/40 dark:border-[#34D399]/40 bg-white/85 dark:bg-[#0F1C16]/85 hover:border-[#34D399] text-xs sm:text-sm font-semibold text-[#064E3B] dark:text-[#D1FAE5] hover:text-[#047857] dark:hover:text-[#34D399] transition-colors whitespace-nowrap inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>{cvLoading === 'download' ? 'Mengunduh…' : 'Unduh CV'}</span>
                      </button>
                      {!user && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#515C55] dark:text-[#96A39B]">
                          <Lock className="w-3.5 h-3.5 text-[#10B981] dark:text-[#34D399] shrink-0" />
                          <span>Masuk akun dulu untuk melihat CV</span>
                        </span>
                      )}
                    </div>

                    {/* Interactive 3-Column Credentials & Certification Bar (Flexible Height, Non-Clipped, Click to Preview) */}
                    <div className="space-y-3 pt-4 sm:pt-5 border-t border-[#10B981]/18 dark:border-[#34D399]/18">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#515C55] dark:text-[#96A39B]">
                          <FileBadge2 className="w-3.5 h-3.5 text-[#10B981] dark:text-[#34D399] shrink-0" />
                          <span>Klik kartu untuk melihat dokumen sertifikat</span>
                        </span>

                        {authReady && isVerifiedAdmin && (
                          <button
                            type="button"
                            onClick={() => openCertificate('cert_hki_ottv', 'manage')}
                            className="px-3 py-1.5 rounded-xl bg-[#064E3B] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] text-white dark:text-[#041A12] text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                          >
                            <UploadCloud className="w-3.5 h-3.5 shrink-0" />
                            <span>Kelola Sertifikat</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                        {certificateCards.map(({ certId, title, subtitle, Icon }, idx) => (
                          <CurtainReveal
                            key={certId}
                            direction={curtainDir}
                            delayMs={idx * 35}
                            className="h-full"
                          >
                            <motion.button
                              type="button"
                              aria-label={`Lihat dokumen ${title}`}
                              whileHover={{ scale: 1.02, y: -3 }}
                              whileTap={{ scale: 0.98 }}
                              transition={{ type: 'spring', stiffness: 320, damping: 22, mass: 0.7 }}
                              onMouseMove={handleGlassSpecularMove}
                              onPointerDown={() => preloadCertificates(certId)}
                              onMouseEnter={() => preloadCertificates(certId)}
                              onFocus={() => preloadCertificates(certId)}
                              onClick={() => openCertificate(certId)}
                              className="group ios-glass-card glass-specular-sweep relative overflow-hidden w-full h-full min-h-0 rounded-xl p-3.5 sm:p-4 pl-4 sm:pl-5 text-left flex flex-col gap-3 cursor-pointer border-2 border-[#10B981]/50 dark:border-[#34D399]/45 bg-gradient-to-br from-[#ECFDF5]/95 via-white/90 to-[#D1FAE5]/70 dark:from-[#0B2A1F]/95 dark:via-[#0F1C16]/90 dark:to-[#064E3B]/55 shadow-[0_10px_26px_-12px_rgba(16,185,129,0.45)] hover:border-[#059669] dark:hover:border-[#34D399] hover:shadow-[0_16px_34px_-10px_rgba(16,185,129,0.5)] active:border-[#047857] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 transition-[border-color,box-shadow,background-color] before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:bg-gradient-to-b before:from-[#34D399] before:to-[#064E3B]"
                            >
                              <span className="flex items-start gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-[#064E3B] text-[#6EE7B7] flex items-center justify-center shrink-0 shadow-[0_6px_16px_-6px_rgba(6,78,59,0.7)]">
                                  <Icon className="w-5 h-5" strokeWidth={1.7} />
                                </span>
                                <span className="min-w-0 flex-1 space-y-1">
                                  <span className="block text-left [hyphens:none] text-xs font-bold text-[#171B18] dark:text-[#EEF1EF] leading-snug whitespace-normal break-words">
                                    {title}
                                  </span>
                                  <span className="block text-left [hyphens:none] text-[11px] text-[#47564D] dark:text-[#A9BBB1] leading-relaxed whitespace-normal break-words">
                                    {subtitle}
                                  </span>
                                </span>
                              </span>
                              <span className="mt-auto self-end inline-flex items-center gap-1 rounded-full bg-[#064E3B] group-hover:bg-[#047857] dark:bg-[#10B981] dark:group-hover:bg-[#34D399] text-white dark:text-[#041A12] px-3 py-1.5 text-[11px] font-bold shadow-[0_6px_16px_-6px_rgba(6,78,59,0.8)] transition-colors">
                                Lihat dokumen
                                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                              </span>
                            </motion.button>
                          </CurtainReveal>
                        ))}
                      </div>
                    </div>

                    {/* Focused Primary CTA + Secondary Link (2-Column Side-by-Side on Mobile) */}
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-4 pt-1">
                      <button
                        type="button"
                        onMouseMove={handleGlassSpecularMove}
                        onClick={(e) => handleNavigate('portfolio', detectCurtainDirectionFromEvent(e))}
                        className="glass-specular-sweep px-3.5 sm:px-6 py-3 rounded-xl bg-gradient-to-r from-[#064E3B] via-[#059669] to-[#10B981] hover:from-[#047857] hover:to-[#34D399] dark:from-[#10B981] dark:to-[#34D399] text-white dark:text-[#041A12] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap cursor-pointer shadow-[0_8px_22px_-6px_rgba(16,185,129,0.55)]"
                      >
                        <span className="truncate">
                          {isEn
                            ? `${livePortfolioProjectCount} Works`
                            : `Portofolio · ${livePortfolioProjectCount}`}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onMouseMove={handleGlassSpecularMove}
                        onClick={(e) => handleNavigate('ottv', detectCurtainDirectionFromEvent(e))}
                        className="glass-specular-sweep px-3.5 sm:px-5 py-3 rounded-xl border border-[#10B981]/30 dark:border-[#34D399]/30 bg-white/85 dark:bg-[#0F1C16]/85 hover:border-[#34D399] text-xs sm:text-sm font-medium text-[#064E3B] dark:text-[#D1FAE5] hover:text-[#047857] dark:hover:text-[#34D399] transition-colors whitespace-nowrap text-center cursor-pointer"
                      >
                        Green Building Lab
                      </button>
                      <button
                        type="button"
                        onMouseMove={handleGlassSpecularMove}
                        onClick={(e) => handleNavigate('template-rab', detectCurtainDirectionFromEvent(e))}
                        className="glass-specular-sweep col-span-2 sm:col-span-1 px-3.5 sm:px-5 py-3 rounded-xl border border-[#10B981]/30 dark:border-[#34D399]/30 bg-white/85 dark:bg-[#0F1C16]/85 hover:border-[#34D399] text-xs sm:text-sm font-medium text-[#064E3B] dark:text-[#D1FAE5] hover:text-[#047857] dark:hover:text-[#34D399] transition-colors whitespace-nowrap text-center cursor-pointer"
                      >
                        Layanan
                      </button>
                    </div>
                  </div>

                  {/* Right Column: Editorial Architect Portrait Card (Desktop/Tablet md+) */}
                  <div className="hidden md:flex lg:col-span-5 flex-col">
                    <figure
                      onMouseMove={handleGlassSpecularMove}
                      className="group glass-specular-sweep relative flex-1 min-h-[380px] lg:min-h-0 w-full rounded-2xl overflow-hidden border border-[#10B981]/25 dark:border-[#34D399]/25 bg-slate-200/70 dark:bg-slate-800/70 shadow-[0_12px_32px_-8px_rgba(6,78,59,0.16)] hover:-translate-y-0.5 hover:border-[#34D399]/60 hover:shadow-[0_16px_38px_-8px_rgba(16,185,129,0.24)] transition-transform duration-300"
                    >
                      <ManagedSlotImg
                        slotId="home-architect-portrait"
                        defaultUrl={profile.portraitUrl || DEFAULT_PORTRAIT_URL}
                        alt={`Potret ${profile.brand}`}
                        priority
                        pending={!profileSettled}
                        skeletonTone="dark"
                        className="absolute inset-0 w-full h-full object-cover object-[38%_50%] transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                      {authReady && isVerifiedAdmin && (
                        <AdminImageEditTrigger
                          slotId="home-architect-portrait"
                          label={`Potret ${profile.brand}`}
                          defaultUrl={profile.portraitUrl || DEFAULT_PORTRAIT_URL}
                          position="top-right"
                        />
                      )}
                      <figcaption className="absolute inset-x-0 bottom-0 z-10 p-5 bg-gradient-to-t from-[#0D1411]/85 via-[#0D1411]/40 to-transparent text-white">
                        <p className="font-serif-display text-[clamp(16px,1.6vw,20px)] font-semibold leading-tight whitespace-nowrap">
                          {profile.brand}
                        </p>
                        <p className="text-xs text-white/85 mt-0.5">
                          Green Architecture &amp; Facility Management
                        </p>
                      </figcaption>
                    </figure>
                  </div>
                </div>
              </div>

              {/* 3. Applied Green Building Architecture Principle */}
              <motion.blockquote
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                onMouseMove={handleGlassSpecularMove}
                className="ios-glass-card glass-specular-sweep rounded-3xl px-7 py-9 sm:px-11 sm:py-12 relative overflow-hidden"
              >
                <div className="max-w-2xl space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="h-[1.5px] w-6 bg-[#10B981] dark:bg-[#34D399] shrink-0" />
                    <p className="text-[11px] font-mono-data font-medium uppercase tracking-[0.18em] text-[#047857] dark:text-[#34D399] not-italic">
                      {isEn
                        ? 'APPLIED ARCHITECTURE PRINCIPLE • GREEN BUILDING'
                        : 'PRINSIP ARSITEKTUR TERAPAN • GREEN BUILDING'}
                    </p>
                  </div>

                  <p className="font-sans text-3xl sm:text-4xl font-semibold not-italic text-[#0F1C16] dark:text-[#F0FDF7] leading-[1.12] tracking-[-0.025em]">
                    Form follows function.
                  </p>

                  <p className="text-sm sm:text-base font-normal not-italic text-[#42524A] dark:text-[#BDD0C6] leading-relaxed">
                    {isEn
                      ? 'Every building form and envelope is determined by spatial function, energy efficiency, and structural precision.'
                      : 'Setiap bentuk dan selubung bangunan ditentukan oleh fungsi ruang, efisiensi energi, dan presisi struktur.'}
                  </p>
                </div>
              </motion.blockquote>
            </section>

            {/* Interactive Three.js 3D Facade & Solar Shading Visualizer (Deferred until scrolled near view) */}
            <div id="facade-shading-3d-section" className="scroll-mt-24">
              <ErrorBoundary compact sectionName="Simulator Peneduh 3D" resetKey={activeTab}>
                <ViewportDeferred
                  minHeightClass="min-h-[420px]"
                  label="Menyiapkan simulator peneduh fasad 3D..."
                >
                  <Suspense
                    fallback={<ModuleLoadingFallback label="Memuat simulator peneduh fasad 3D..." />}
                  >
                    <FacadeShading3D
                      city={syncedSiteClimate?.matchedSniCity || 'Semarang'}
                      latitudeDeg={syncedSiteClimate?.latitude ?? -6.97}
                      onApplyToOttv={(payload) => {
                        setSynced3dShading(payload);
                        handleNavigate('ottv');
                        showToast(
                          'Peneduh 3D Diterapkan ke OTTV',
                          `SCeff ${payload.scEff.toFixed(2)} · ${payload.summaryLabel} diterapkan langsung pada tampak ${payload.direction}.`
                        );
                      }}
                    />
                  </Suspense>
                </ViewportDeferred>
              </ErrorBoundary>
            </div>

            {/* Interactive Tropical Passive Climate Section Simulator (Deferred until scrolled near view) */}
            <div id="passive-simulator-section" className="scroll-mt-24">
              <ErrorBoundary compact sectionName="Simulator Iklim Pasif" resetKey={activeTab}>
                <ViewportDeferred
                  minHeightClass="min-h-[460px]"
                  label="Menyiapkan simulator iklim & peta UHI tapak..."
                >
                  <Suspense
                    fallback={<ModuleLoadingFallback label="Memuat simulator iklim & peta UHI..." />}
                  >
                    <PassiveSimulator
                      syncedClimate={syncedSiteClimate}
                      onClimateFetched={(climate) => {
                        setSyncedSiteClimate(climate);
                        showToast(
                          'Lokasi Tapak & Iklim Disinkronkan',
                          `${climate.locationName} → Acuan SNI ${climate.matchedSniCity} · ${climate.avgTempC.toFixed(
                            1
                          )} °C · RH ${Math.round(climate.avgHumidityPct)}% siap untuk OTTV & RTTV.`
                        );
                      }}
                      onOpenLabWithClimate={(targetMod, climate) => {
                        setSyncedSiteClimate(climate);
                        handleNavigate(targetMod);
                        showToast(
                          `Parameter Tapak Diterapkan ke ${targetMod.toUpperCase()}`,
                          `${climate.locationName} disinkronkan ke kota acuan SNI ${climate.matchedSniCity}.`
                        );
                      }}
                      onNotify={showToast}
                      climateScenarios={climateScenarios}
                      onSaveClimateScenario={handleSaveClimateScenario}
                      onDeleteClimateScenario={handleDeleteClimateScenario}
                      onSeedDefaultScenarios={handleSeedDefaultScenarios}
                      onRunScenarioInOttv={(scenario) => {
                        setActiveOttvScenarioId(scenario.id);
                        handleNavigate('ottv');
                        showToast(
                          `Skenario "${scenario.name}" Aktif di OTTV`,
                          `Perhitungan OTTV dijalankan dengan SF ×${scenario.solarFactorMultiplier.toFixed(
                            2
                          )} dan ΔT kaca ${scenario.deltaTGlassK.toFixed(1)} K.`
                        );
                      }}
                      onPassiveShadingChange={setPassiveShadingSync}
                      isSignedIn={Boolean(user)}
                      onRequireAuthForExport={requireAuthForExport}
                    />
                  </Suspense>
                </ViewportDeferred>
              </ErrorBoundary>
            </div>
          </CurtainReveal>
        )}

        {activeTab === 'template-rab' && (
          <CurtainReveal key="template-rab" direction={curtainDir}>
            <ErrorBoundary compact sectionName="Layanan Seven Architect" resetKey={activeTab}>
              <Suspense fallback={<ModuleLoadingFallback label="Memuat layanan..." />}>
                <TemplateRabPage
                  isSignedIn={Boolean(user)}
                  userEmail={user?.email || null}
                  onRequireAuth={() => openAuthModal('login')}
                  getIdToken={user ? () => user.getIdToken() : undefined}
                />
              </Suspense>
            </ErrorBoundary>
          </CurtainReveal>
        )}

        {/* ================= PAGE 2: PORTFOLIO ================= */}
        {activeTab === 'portfolio' && (
          <CurtainReveal key="portfolio" direction={curtainDir}>
            <ErrorBoundary compact sectionName="Portofolio" resetKey={activeTab}>
              <Suspense fallback={<ModuleLoadingFallback label="Memuat galeri portofolio..." />}>
                <PortfolioView
                  lang={lang}
                  user={user}
                  isAdmin={isVerifiedAdmin}
                  onOpenAuth={() => {
                    openAuthModal('login');
                  }}
                  onNotify={showToast}
                />
              </Suspense>
            </ErrorBoundary>
          </CurtainReveal>
        )}

        {/* ================= PAGES 3–8: GREEN BUILDING LAB ================= */}
        {isLabActive && (
          <CurtainReveal key="lab" direction={curtainDir}>
            <ErrorBoundary compact sectionName="Green Building Lab" resetKey={activeTab}>
              <Suspense
                fallback={
                  <ModuleLoadingFallback label="Memuat kalkulator Green Building Lab..." />
                }
              >
                <GreenBuildingLab
                  activeModule={activeTab as LabModule}
                  curtainDirection={curtainDir}
                  onChangeModule={(m, dir) => handleNavigate(m, dir)}
                  onSummariesChange={handleSummariesChange}
                  onRequestSave={handleSaveSnapshot}
                  snapshots={snapshots}
                  isSignedIn={Boolean(user)}
                  onRequireAuthForExport={requireAuthForExport}
                  onOpenSnapshots={() => {
                    if (user) {
                      setAccountModalOpen(true);
                    } else {
                      openAuthModal('login');
                    }
                  }}
                  userName={user?.displayName || profile.brand}
                  userEmail={user?.email || null}
                  onNotify={showToast}
                  syncedSiteClimate={syncedSiteClimate}
                  onSiteClimateSync={setSyncedSiteClimate}
                  climateScenarios={climateScenarios}
                  activeClimateScenarioId={activeOttvScenarioId}
                  onSelectClimateScenarioId={setActiveOttvScenarioId}
                  onSeedDefaultScenarios={handleSeedDefaultScenarios}
                  passiveShadingSync={passiveShadingSync}
                  synced3dShading={synced3dShading}
                  userUid={user?.uid || null}
                  isVerifiedUser={Boolean(user?.emailVerified)}
                  isAdmin={isVerifiedAdmin}
                  pendingAuditLoad={pendingAuditLoad}
                  onConsumeAuditLoad={() => setPendingAuditLoad(null)}
                  onEnvelopeSyncChange={setEnvelopeRabSync}
                  onOpenGreenRab={() => {
                    setPreferredRabSubTab('rab_green');
                    handleNavigate('rab', 'center');
                  }}
                />
              </Suspense>
            </ErrorBoundary>
          </CurtainReveal>
        )}

        {/* ================= PAGE 10: RAB (SIM-AHSP & AUDIT GEDUNG) ================= */}
        {activeTab === 'rab' && (
          <CurtainReveal key="rab" direction={curtainDir} className="flex-grow w-full min-w-0 overflow-x-hidden">
            <ErrorBoundary compact sectionName="Modul RAB & SIM-AHSP" resetKey={activeTab}>
              <Suspense fallback={<ModuleLoadingFallback label="Memuat modul RAB & Kurva S..." />}>
                <RabSimAhspModule
                  userUid={user?.uid || null}
                  userEmail={user?.email || null}
                  userName={user?.displayName || null}
                  userPhotoUrl={user?.photoURL || null}
                  isSignedIn={Boolean(user)}
                  isVerifiedAdmin={isVerifiedAdmin}
                  activeSessions={displayAdminSessions}
                  blockedUsers={adminBlockedUsers}
                  calculatorSubmissions={adminSubmissions}
                  envelopeRabSync={envelopeRabSync}
                  preferredSubTab={preferredRabSubTab}
                  onClearPreferredSubTab={() => setPreferredRabSubTab(null)}
                  onNavigateToLab={(mod) => handleNavigate(mod, 'center')}
                  onOpenAuth={() => {
                    openAuthModal('login');
                  }}
                  onRequireAuthForExport={requireAuthForExport}
                  onBlockUser={handleAdminBlockUser}
                  onUnblockUser={handleAdminUnblockUser}
                  onOpenOwnerModal={() => {
                    setOwnerModalTab('database');
                    setOwnerModalOpen(true);
                  }}
                  onNotify={showToast}
                  pendingAuditLoad={pendingAuditLoad}
                  onConsumeAuditLoad={() => setPendingAuditLoad(null)}
                />
              </Suspense>
            </ErrorBoundary>
          </CurtainReveal>
        )}
        </AnimatePresence>
      </main>

      {/* =====================================================================
          QUIET 2-ROW ARCHITECTURAL GLASS FOOTER
         ===================================================================== */}
      <footer className="relative z-10 mt-12 border-t border-[#10B981]/20 dark:border-[#34D399]/20 bg-white/85 dark:bg-[#0F1C16]/88 w-full">
        <div className="app-fluid-container px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="space-y-1">
              <p className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                Green Building Lab
              </p>
              <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                 <span className="whitespace-nowrap">{profile.brand}</span> · SNI 6389:2020 &amp; Permen ESDM 13/2012
              </p>
            </div>

            {/* Quiet Utility Controls & Social Links */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setLang((l) => (l === 'id' ? 'en' : 'id'))}
                className="px-3 py-1.5 rounded-lg border border-[#DFDDD6] dark:border-[#2A352F] text-xs font-mono-data text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white transition-colors cursor-pointer"
              >
                {lang === 'id' ? 'ID / EN' : 'EN / ID'}
              </button>

              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label="Ganti mode tampilan"
                className="px-3 py-1.5 rounded-lg border border-[#DFDDD6] dark:border-[#2A352F] text-xs text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{darkMode ? 'Terang' : 'Gelap'}</span>
              </button>

              {isVerifiedAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setOwnerModalTab('profile');
                    setOwnerModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#1E5643]/30 dark:border-[#34D399]/30 bg-[#EDF5F1]/70 dark:bg-[#152821]/70 text-xs font-medium text-[#1E5643] dark:text-[#34D399] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Panel Admin</span>
                </button>
              )}

              <div className="flex items-center gap-2 pl-2 border-l border-[#DFDDD6] dark:border-[#242D28]">
                <a
                  href="https://www.facebook.com/profile.php?id=100089105601921"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook Jimmy Juan"
                  className="w-8 h-8 rounded-full border border-[#DFDDD6] dark:border-[#2A352F] flex items-center justify-center text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1F5C46] hover:text-[#1F5C46] dark:hover:border-[#34D399] dark:hover:text-[#34D399] transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current">
                    <path d="M13.5 9H16V6h-2.5C11.6 6 10 7.6 10 9.5V11H8v3h2v7h3v-7h2.4l.6-3H13v-1.5c0-.3.2-.5.5-.5z" />
                  </svg>
                </a>
                <a
                  href="https://www.instagram.com/jimmy.juan_/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram Jimmy Juan"
                  className="w-8 h-8 rounded-full border border-[#DFDDD6] dark:border-[#2A352F] flex items-center justify-center text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1F5C46] hover:text-[#1F5C46] dark:hover:border-[#34D399] dark:hover:text-[#34D399] transition-colors"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-3.5 h-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                  </svg>
                </a>
                <a
                  href="https://www.linkedin.com/in/jimmy-juan-rubino-lamia-76b0a91bb"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn Jimmy Juan"
                  className="w-8 h-8 rounded-full border border-[#DFDDD6] dark:border-[#2A352F] flex items-center justify-center text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1F5C46] hover:text-[#1F5C46] dark:hover:border-[#34D399] dark:hover:text-[#34D399] transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current">
                    <path d="M6.5 8.5A1.5 1.5 0 1 1 6.5 5.5a1.5 1.5 0 0 1 0 3zM5 10h3v9H5v-9zm5 0h2.8v1.3h.1c.4-.8 1.4-1.6 2.9-1.6 3.1 0 3.7 2 3.7 4.7V19h-3v-4.1c0-1 0-2.2-1.4-2.2s-1.6 1.1-1.6 2.1V19h-3v-9z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-[#ECEAE3] dark:border-[#202924] flex flex-wrap items-center justify-between gap-4 text-xs text-[#647068] dark:text-[#8E9B93]">
            <div>
              © {new Date().getFullYear()} <span className="whitespace-nowrap">{profile.brand}</span> · jimmyjuan0305@gmail.com · +62 8898 9999 677
            </div>
            <div className="flex flex-wrap gap-5">
              {primaryPages.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={(e) => handleNavigate(item.key, detectCurtainDirectionFromEvent(e))}
                  className={`transition-colors cursor-pointer ${
                    (activeTab === item.key || (item.key === 'ottv' && (isLabActive || activeTab === 'rab')))
                      ? 'text-[#10B981] dark:text-[#34D399] font-semibold'
                      : 'hover:text-[#10B981] dark:hover:text-[#34D399]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </footer>

      {/* Navigasi bawah seluler: Tentang, Karya, Lab, Layanan */}
      <nav aria-label="Navigasi bawah seluler" className="ios-glass-dock fixed bottom-0 inset-x-0 z-40 md:hidden">
        <div className="grid grid-cols-4 h-16 px-0.5">
          {(
            [
              { key: 'home' as const, label: isEn ? 'About' : 'Tentang', icon: Home },
              { key: 'portfolio' as const, label: isEn ? 'Works' : 'Karya', icon: Briefcase },
              { key: 'ottv' as const, label: 'Lab', icon: LayoutGrid },
              { key: 'template-rab' as const, label: isEn ? 'Services' : 'Layanan', icon: Store },
            ]
          ).map((tab) => {
            const Icon = tab.icon;
            const active =
              activeTab === tab.key ||
              (tab.key === 'ottv' && (isLabActive || activeTab === 'rab'));
            return (
              <button
                key={tab.key}
                type="button"
                onClick={(e) => handleNavigate(tab.key, detectCurtainDirectionFromEvent(e))}
                aria-current={active ? 'page' : undefined}
                className={`no-tactile flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#647068] dark:text-[#8E9B93]'
                }`}
              >
                <span
                  className={`w-9 h-6 rounded-full flex items-center justify-center transition-all ${
                    active
                      ? 'bg-[#10B981]/18 dark:bg-[#34D399]/20 shadow-[0_0_12px_rgba(16,185,129,0.35)] ring-1 ring-[#10B981]/35'
                      : ''
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={active ? 2.1 : 1.7} />
                </span>
                <span className={`text-[11px] leading-tight whitespace-nowrap ${active ? 'font-semibold' : 'font-medium'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* =====================================================================
          MODALS (LAZY-LOADED & MOUNTED STRICTLY ON DEMAND)
         ===================================================================== */}
      {authModalOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-[120]"><ImageLoadingSkeleton label="Memuat..." showLabel /></div>}>
          <AuthModal
            open={authModalOpen}
            initialTab={authModalTab}
            lang={lang}
            onClose={() => {
              clearAuthIntent();
              setAuthModalOpen(false);
            }}
            onSuccess={(title, message, prof) => {
              if (prof) {
                setPendingProfession(prof);
                setUserProfession(prof);
              }
              showToast(title, message);
            }}
          />
        </Suspense>
      )}

      {accountModalOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-[120]"><ImageLoadingSkeleton label="Memuat..." showLabel /></div>}>
          <AccountModal
            open={accountModalOpen}
            user={user}
            profession={userProfession}
            snapshots={snapshots}
            onClose={() => setAccountModalOpen(false)}
            onSaveSnapshot={handleSaveSnapshot}
            onDeleteSnapshot={handleDeleteSnapshot}
            onNotify={showToast}
            onRefreshVerification={handleRefreshVerification}
          />
        </Suspense>
      )}

      {ownerModalOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-[120]"><ImageLoadingSkeleton label="Memuat..." showLabel /></div>}>
          <OwnerModal
            open={ownerModalOpen}
            initialTab={ownerModalTab}
            isVerifiedAdmin={isVerifiedAdmin}
            adminUid={user?.uid}
            adminEmail={user?.email}
            profile={profile}
            activeSessions={displayAdminSessions}
            blockedUsers={adminBlockedUsers}
            visitorAnalytics={visitorAnalytics}
            calculatorSubmissions={adminSubmissions}
            activityAuditLogs={adminAuditLogs}
            onClose={() => setOwnerModalOpen(false)}
            onSave={handleSaveOwnerProfile}
            onKickSession={handleAdminKickSession}
            onRemoveStaleSession={handleAdminRemoveStaleSession}
            onBlockUser={handleAdminBlockUser}
            onUnblockUser={handleAdminUnblockUser}
            onDeleteSubmission={handleAdminDeleteSubmission}
            onDeleteAuditLog={handleAdminDeleteAuditLog}
            onLoadAuditConfig={handleAdminLoadAuditConfig}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {certModalState.open && (
        <Suspense fallback={<CertificateModalLoading />}>
          <CertificateGalleryModal
            open={certModalState.open}
            initialMode={certModalState.mode}
            initialCertId={certModalState.certId}
            certificates={certificates}
            certificateStatus={certificateStatus}
            onRetryCertificate={(certId) => preloadCertificates(certId)}
            isAdmin={Boolean(authReady && isVerifiedAdmin)}
            adminEmail={authReady && isVerifiedAdmin ? user?.email || null : null}
            onUpdateCertificates={setCertificates}
            onNotify={showToast}
            onClose={() => setCertModalState((prev) => ({ ...prev, open: false }))}
          />
        </Suspense>
      )}

      {/* Toast Notification (lifted above bottom nav on mobile) */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 sm:max-w-sm rounded-2xl bg-[#171B18] text-white border border-[#2D3D35] shadow-xl px-4 py-3.5"
        >
          <p className="text-xs font-semibold text-[#6EE7B7]">{toast.title}</p>
          <p className="text-xs text-[#D5DDD8] mt-0.5 leading-relaxed">{toast.message}</p>
        </div>
      )}
    </div>
    </CustomImagesProvider>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <MainApp />
      </ErrorBoundary>
    </MotionConfig>
  );
}
