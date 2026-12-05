import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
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
  Building2,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Home,
  Layers,
  LayoutGrid,
  Leaf,
  MapPin,
  Moon,
  Settings2,
  ShieldCheck,
  Shirt,
  Sun,
  Thermometer,
  UserRound,
  Zap,
} from 'lucide-react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import type { SavedSnapshot } from './components/AccountModal';
import type { AuthTab } from './components/AuthModal';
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
import {
  loadLatestEnvelopeRabSync,
  type EnvelopeRabSyncData,
} from './utils/envelopeRabSync';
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
  DEFAULT_HERO_BG_URL,
  DEFAULT_PORTRAIT_URL,
  DEFAULT_PROFILE,
  PORTFOLIO_PROJECTS,
  sanitizeLegacyAssetUrl,
  type SiteProfileData,
} from './data/sniData';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

// Run safe localStorage hygiene once before state hydration
runSafeStorageHygiene();

// Code-split heavy tabs, 3D WebGL visualizers, Leaflet maps, and modals (loaded strictly on demand)
const PortfolioView = lazy(() =>
  import('./components/PortfolioView').then((m) => ({ default: m.PortfolioView }))
);
const GreenBuildingLab = lazy(() =>
  import('./components/GreenBuildingLab').then((m) => ({ default: m.GreenBuildingLab }))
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

type PageKey = 'home' | 'portfolio' | 'rab' | 'ottv' | 'rttv' | 'ike' | 'comfort' | 'solar' | 'carbon' | 'daylight';

const LAB_MODULE_KEYS: LabModule[] = ['ottv', 'rttv', 'ike', 'comfort', 'solar', 'carbon', 'daylight'];

const ADMIN_EMAIL = 'jimmyjuan0305@gmail.com';

const ModuleLoadingFallback: React.FC<{ label?: string }> = ({
  label = 'Memuat modul...',
}) => (
  <div className="ios-glass-card rounded-3xl min-h-[320px] flex flex-col items-center justify-center gap-3 p-8 text-center">
    <div className="w-8 h-8 rounded-full border-2 border-[#10B981]/30 border-t-[#10B981] animate-spin" />
    <p className="text-xs font-medium text-[#424D46] dark:text-[#A4B0A9]">{label}</p>
  </div>
);

const ManagedSlotImg: React.FC<{
  slotId: string;
  defaultUrl: string;
  alt: string;
  className?: string;
  priority?: boolean;
}> = ({ slotId, defaultUrl, alt, className = '', priority = false }) => {
  const { resolveImage } = useCustomImages();
  const safeDefault = sanitizeLegacyAssetUrl(defaultUrl, defaultUrl);
  const resolved = resolveImage(slotId, safeDefault);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const effectiveSrc = failedSrc === resolved ? safeDefault : resolved;
  return (
    <img
      src={effectiveSrc}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : undefined}
      referrerPolicy="no-referrer"
      onError={() => {
        if (resolved !== safeDefault) {
          setFailedSrc(resolved);
        }
      }}
      className={className}
    />
  );
};

function MainApp() {
  const [activeTab, setActiveTab] = useState<PageKey>('home');
  const [mobileMoreLabOpen, setMobileMoreLabOpen] = useState(false);
  const mobileMoreLabRef = useRef<HTMLDivElement | null>(null);
  const [lang, setLang] = useState<'id' | 'en'>('id');
  const [darkMode, setDarkMode] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [passiveShadingSync, setPassiveShadingSync] = useState<PassiveShadingSyncData | null>(null);
  const [synced3dShading, setSynced3dShading] = useState<Facade3DShadingSyncPayload | null>(null);
  const [envelopeRabSync, setEnvelopeRabSync] = useState<EnvelopeRabSyncData>(() =>
    loadLatestEnvelopeRabSync()
  );
  const [preferredRabSubTab, setPreferredRabSubTab] = useState<
    'hsb' | 'hspk' | 'hsd' | 'rab_green' | 'rab_blank' | null
  >(null);

  // Profile & Owner settings
  const [profile, setProfile] = useState<SiteProfileData>(DEFAULT_PROFILE);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [ownerModalTab, setOwnerModalTab] = useState<OwnerModalTab>('monitor');

  // Auth & Cloud State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfession, setUserProfession] = useState('Arsitek');
  const [pendingProfession, setPendingProfession] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<SavedSnapshot[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthTab>('login');
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  // Admin Real-Time Presence, Visitor Analytics & Moderation State
  const [adminSessions, setAdminSessions] = useState<ActiveSessionRecord[]>([]);
  const [adminBlockedUsers, setAdminBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [adminSubmissions, setAdminSubmissions] = useState<CalculatorSubmissionRecord[]>([]);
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
  const [syncedSiteClimate, setSyncedSiteClimate] = useState<SiteClimateSummary | null>(null);
  const [climateScenarios, setClimateScenarios] = useState<ClimateScenario[]>(() =>
    loadClimateScenarios()
  );
  const [activeOttvScenarioId, setActiveOttvScenarioId] = useState<string | null>(null);

  const pendingProfessionRef = useRef<string | null>(pendingProfession);
  pendingProfessionRef.current = pendingProfession;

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
    IKE: { summary: 'IKE 11.43 kWh/m²/bln', detail: 'Perkantoran (Ber-AC) · Efisien' },
  });

  const showToast = useCallback((title: string, message: string) => {
    setToast({ title, message });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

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

  // Load public site profile settings from Firestore (if customized by admin)
  useEffect(() => {
    let active = true;
    const loadPublicProfile = async () => {
      try {
        const snap = await getDoc(doc(db, 'siteSettings', 'profile'));
        if (active && snap.exists()) {
          const data = snap.data() as Partial<SiteProfileData>;
          setProfile((prev) => ({
            brand: data.brand || prev.brand,
            heroTitle: data.heroTitle || prev.heroTitle,
            educationLine: data.educationLine || prev.educationLine,
            bioText: data.bioText || prev.bioText,
            portraitUrl: sanitizeLegacyAssetUrl(data.portraitUrl, DEFAULT_PORTRAIT_URL),
            heroBgUrl: sanitizeLegacyAssetUrl(data.heroBgUrl, DEFAULT_HERO_BG_URL),
          }));
        }
      } catch {
        // Default profile remains active if document does not exist yet
      }
    };
    void loadPublicProfile();
    return () => {
      active = false;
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
    return () => window.clearInterval(timer);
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
    const sendHeartbeat = async () => {
      if (kickedOrBlocked) return;
      const ok = await createOrHeartbeatUserSession(
        user,
        sessionId,
        activeTabRef.current,
        !hasWritten
      );
      if (ok) {
        if (!hasWritten) {
          void syncToGoogleSheets('USER_LOGIN', {
            uid: user.uid,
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

    const handlePageHide = () => {
      void closeUserSession(sessionId);
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeatTimer);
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
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL
  );

  useEffect(() => {
    if (!isVerifiedAdmin) {
      setAdminSessions([]);
      setAdminBlockedUsers([]);
      setAdminSubmissions([]);
      return;
    }
    const unsubSessions = subscribeAdminActiveSessions(setAdminSessions);
    const unsubBlocked = subscribeAdminBlockedUsers(setAdminBlockedUsers);
    const unsubVisitors = subscribeAdminVisitorAnalytics(setVisitorAnalytics);
    const unsubSubmissions = subscribeAdminCalculatorSubmissions(setAdminSubmissions);
    return () => {
      unsubSessions();
      unsubBlocked();
      unsubVisitors();
      unsubSubmissions();
    };
  }, [isVerifiedAdmin]);

  const liveOnlineSessionsCount = useMemo(
    () => adminSessions.filter((s) => isSessionCurrentlyOnline(s)).length,
    [adminSessions]
  );

  // 4. Export Login Gate: calculators are 100% public, exporting to PDF / Excel requires login
  const requireAuthForExport = useCallback(
    (exportLabel: string): boolean => {
      if (!user) {
        setAuthModalTab('login');
        setAuthModalOpen(true);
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
    setMobileMoreLabOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Close mobile extra-module popover on outside click or Escape
  useEffect(() => {
    if (!mobileMoreLabOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        mobileMoreLabRef.current &&
        !mobileMoreLabRef.current.contains(target)
      ) {
        setMobileMoreLabOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMoreLabOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMoreLabOpen]);

  // Keep browser page title synchronized with activeTab
  useEffect(() => {
    const titleMap: Record<PageKey, string> = {
      home: `${profile.brand} — Green Building Lab & Portofolio Arsitektur`,
      portfolio: `Portofolio Karya — ${profile.brand}`,
      rab: `SIM-AHSP & Audit Gedung (RAB) — ${profile.brand}`,
      ottv: `Kalkulator OTTV (SNI 6389:2020) — Green Building Lab`,
      rttv: `Kalkulator RTTV (SNI 6389:2020) — Green Building Lab`,
      ike: `Kalkulator IKE (Permen ESDM 13/2012) — Green Building Lab`,
      comfort: `Thermal Comfort (PMV/PPD · ASHRAE 55) — Green Building Lab`,
      solar: `Potensi PLTS (Solar PV) — Green Building Lab`,
      carbon: `Embodied Carbon (A1–A3) — Green Building Lab`,
      daylight: `Daylight Autonomy (sDA) — Green Building Lab`,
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
        `"${scenario.name}" siap dijalankan pada kalkulator OTTV (${scenario.siteName}).`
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
      setAuthModalTab('login');
      setAuthModalOpen(true);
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
        projectName: cleanProject || `Simpan ${type} (${active.city || 'Indonesia'})`,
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
        `Sesi ${session.displayName} (${session.deviceLabel}) telah diakhiri secara paksa.`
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
        `${session.displayName} (${session.email}) langsung dikeluarkan dan diblokir dari sistem.`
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
        `Akses untuk ${blocked.displayName} (${blocked.email}) telah dipulihkan.`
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

  const isEn = lang === 'en';
  const primaryPages: { key: 'home' | 'portfolio' | 'rab'; label: string }[] = [
    { key: 'home', label: isEn ? 'Home' : 'Beranda' },
    { key: 'portfolio', label: isEn ? 'Portfolio' : 'Portofolio' },
    { key: 'rab', label: 'RAB' },
  ];

  const labNavModules: {
    key: LabModule;
    shortLabel: string;
    fullLabel: string;
    desc: string;
  }[] = [
    {
      key: 'ottv',
      shortLabel: 'OTTV',
      fullLabel: 'OTTV Selubung',
      desc: isEn ? 'Wall & glazing thermal transfer' : 'SNI 6389:2020 · Dinding & Kaca',
    },
    {
      key: 'rttv',
      shortLabel: 'RTTV',
      fullLabel: 'RTTV Atap',
      desc: isEn ? 'Roof & skylight thermal load' : 'SNI 6389:2020 · Atap & Skylight',
    },
    {
      key: 'ike',
      shortLabel: 'IKE',
      fullLabel: 'IKE Energi',
      desc: isEn ? 'Building energy intensity audit' : 'Permen ESDM 13/2012 · Audit Beban',
    },
    {
      key: 'comfort',
      shortLabel: 'Termal',
      fullLabel: 'Thermal Comfort',
      desc: isEn ? 'ASHRAE 55 PMV/PPD & clothing survey' : 'ASHRAE 55 · PMV/PPD & Kuesioner Pakaian',
    },
    {
      key: 'solar',
      shortLabel: 'PLTS',
      fullLabel: isEn ? 'Solar PV Potential' : 'Potensi PLTS',
      desc: isEn ? 'Annual PV output vs IKE load' : 'Produksi Surya & Offset Beban IKE',
    },
    {
      key: 'carbon',
      shortLabel: isEn ? 'Carbon' : 'Karbon',
      fullLabel: isEn ? 'Embodied Carbon' : 'Embodied Carbon (A1–A3)',
      desc: isEn ? 'EN 15978 & ICE v3 materials' : 'EN 15978 · Emisi Material Struktur',
    },
    {
      key: 'daylight',
      shortLabel: 'Daylight',
      fullLabel: 'Daylight Autonomy',
      desc: isEn ? 'sDA 300/50% & glare check' : 'SNI 03-2396 & IES LM-83 (sDA)',
    },
  ];

  const isLabActive = (LAB_MODULE_KEYS as string[]).includes(activeTab);
  const activeLabMeta = labNavModules.find((m) => m.key === activeTab) || null;
  const isExtraLabActive =
    activeTab === 'rab' ||
    activeTab === 'comfort' ||
    activeTab === 'solar' ||
    activeTab === 'carbon' ||
    activeTab === 'daylight';

  const bioParagraphs = profile.bioText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const userFirstName =
    user?.displayName?.split(/\s+/)[0] || user?.email?.split('@')[0] || 'Akun';

  return (
    <CustomImagesProvider
      isAdmin={isVerifiedAdmin}
      adminEmail={user?.email || null}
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
        <div className="app-fluid-container px-4 sm:px-6 lg:px-8 xl:px-10 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-5">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={(e) => handleNavigate('home', detectCurtainDirectionFromEvent(e))}
            className="no-tactile font-serif-display text-lg sm:text-xl xl:text-2xl font-semibold tracking-tight text-[#0E1E17] dark:text-[#ECFDF5] hover:text-[#10B981] dark:hover:text-[#34D399] transition-colors whitespace-nowrap truncate min-w-0 cursor-pointer shrink-0"
          >
            {profile.brand}
          </button>

          {/* Zone 2 (md+): Glassy Pill Navigation Tabs with Organic Liquid Notch */}
          <div className="hidden md:flex flex-1 min-w-0 justify-center px-1">
            {(() => {
              const navItems: GlassyTabItem<PageKey>[] = [
                { id: 'home', label: isEn ? 'Home' : 'Beranda', icon: Home },
                { id: 'portfolio', label: isEn ? 'Portfolio' : 'Portofolio', icon: Briefcase },
                { id: 'rab', label: 'RAB', icon: Calculator },
                { id: 'ottv', label: 'OTTV', icon: Thermometer, dividerBefore: true },
                { id: 'rttv', label: 'RTTV', icon: Layers },
                { id: 'ike', label: 'IKE', icon: Zap },
                { id: 'comfort', label: 'Termal', icon: Shirt },
                { id: 'solar', label: 'PLTS', icon: Sun },
                { id: 'carbon', label: isEn ? 'Carbon' : 'Karbon', icon: Leaf },
                { id: 'daylight', label: 'Daylight', icon: Aperture },
              ];
              return (
                <GlassyLiquidTabs
                  items={navItems}
                  activeId={activeTab}
                  layoutGroupId="main-desktop-liquid-nav"
                  ariaLabel="Navigasi utama Green Building Lab"
                  size="sm"
                  onSelect={(target, dir) => handleNavigate(target, dir)}
                />
              );
            })()}
          </div>

          {/* Zone 3: Admin Monitor Badge + Theme Toggle + Compact Auth Action */}
          <div className="flex items-center gap-2 shrink-0">
            {isVerifiedAdmin && (
              <button
                type="button"
                onClick={() => {
                  setOwnerModalTab('monitor');
                  setOwnerModalOpen(true);
                }}
                onMouseMove={handleGlassSpecularMove}
                title="Buka Monitor Pengunjung & Kendali Sesi Admin"
                className="glass-specular-sweep px-2.5 sm:px-3 py-2 rounded-full border border-[#10B981]/30 dark:border-[#34D399]/35 bg-white/85 dark:bg-[#0F1C16]/85 hover:border-[#10B981] dark:hover:border-[#34D399] text-[#064E3B] dark:text-[#34D399] text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse shrink-0" />
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Monitor</span>
                <span className="font-mono-data text-[11px] px-1.5 py-0.5 rounded-full bg-[#10B981]/15 dark:bg-[#34D399]/20">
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
              onClick={() => {
                if (user) {
                  setAccountModalOpen(true);
                } else {
                  setAuthModalTab('login');
                  setAuthModalOpen(true);
                }
              }}
              className="glass-specular-sweep px-3.5 sm:px-4 py-2 rounded-full bg-gradient-to-r from-[#064E3B] via-[#059669] to-[#10B981] hover:from-[#047857] hover:to-[#34D399] dark:from-[#10B981] dark:to-[#34D399] text-white dark:text-[#041A12] text-xs font-semibold inline-flex items-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-[0_6px_18px_-4px_rgba(16,185,129,0.5)]"
            >
              <UserRound className="w-3.5 h-3.5" />
              <span className="max-w-[90px] sm:max-w-[120px] truncate">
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
              { id: 'home', label: isEn ? 'Home' : 'Beranda', icon: Home },
              { id: 'portfolio', label: isEn ? 'Portfolio' : 'Portofolio', icon: Briefcase },
              { id: 'rab', label: 'RAB', icon: Calculator },
              { id: 'ottv', label: 'OTTV', icon: Thermometer, dividerBefore: true },
              { id: 'rttv', label: 'RTTV', icon: Layers },
              { id: 'ike', label: 'IKE', icon: Zap },
              { id: 'comfort', label: 'Termal', icon: Shirt },
              { id: 'solar', label: 'PLTS', icon: Sun },
              { id: 'carbon', label: isEn ? 'Carbon' : 'Karbon', icon: Leaf },
              { id: 'daylight', label: 'Daylight', icon: Aperture },
            ];
            return (
              <GlassyLiquidTabs
                items={mobileNavItems}
                activeId={activeTab}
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
              {/* 1A. Desktop & Tablet Panoramic Top Hero Banner */}
              <div
                onMouseMove={handleGlassSpecularMove}
                className="hidden md:block group glass-specular-sweep relative h-64 lg:h-72 w-full rounded-3xl overflow-hidden border border-[#10B981]/25 dark:border-[#34D399]/25 bg-[#081510] shadow-[0_12px_32px_-8px_rgba(6,78,59,0.22)] hover:-translate-y-0.5 hover:border-[#34D399]/60 hover:shadow-[0_16px_38px_-8px_rgba(16,185,129,0.26)] transition-all duration-300"
              >
                <ManagedSlotImg
                  slotId="home-hero-banner"
                  defaultUrl={profile.heroBgUrl || DEFAULT_HERO_BG_URL}
                  alt="Latar belakang arsitektur tropis berkelanjutan"
                  priority
                  className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                />
                <div className="rab-sheen-layer" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0E1512]/88 via-[#0E1512]/38 to-[#0E1512]/10" />
                <AdminImageEditTrigger
                  slotId="home-hero-banner"
                  label="Banner Hero Beranda"
                  defaultUrl={profile.heroBgUrl || DEFAULT_HERO_BG_URL}
                  position="top-right"
                />
                <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 flex flex-wrap items-end justify-between gap-4 text-white">
                  <div className="space-y-1.5 max-w-2xl">
                    <p className="text-xs sm:text-[13px] font-medium tracking-wide text-white/90 drop-shadow-xs">
                      {isEn
                        ? 'Sustainable Tropical Architecture • Green Building Lab'
                        : 'Arsitektur Tropis Berkelanjutan • Green Building Lab'}
                    </p>
                    <p className="font-serif-display text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.06] tracking-tight text-white drop-shadow-xs">
                      {profile.brand}
                    </p>
                  </div>

                  {/* Interactive Bottom-Right Location Badge */}
                  <button
                    type="button"
                    onClick={() => {
                      const simEl = document.getElementById('passive-simulator-section');
                      simEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    title="Buka Simulator Iklim & Peta UHI Tapak"
                    className="group px-3.5 py-2 rounded-full bg-[#061A13]/75 hover:bg-[#06291D]/85 border border-white/30 text-white text-xs inline-flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#34D399] shrink-0" />
                    <MapPin className="w-3.5 h-3.5 text-white/90 shrink-0" />
                    <span className="font-medium">
                      {syncedSiteClimate?.locationName || 'Semarang, Indonesia'}
                    </span>
                    <span className="font-mono-data text-[11px] text-white/85">
                      {syncedSiteClimate
                        ? `· ${syncedSiteClimate.avgTempC.toFixed(1)} °C`
                        : '· 6.99°S, 110.42°E'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-white/80 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                </div>
              </div>

              {/* 1B. Compact Mobile Profile Banner Card (< md) */}
              <div className="md:hidden relative rounded-2xl overflow-hidden border border-white/80 dark:border-white/15 bg-slate-900 shadow-[0_8px_24px_rgba(6,78,59,0.16)]">
                <ManagedSlotImg
                  slotId="home-hero-banner"
                  defaultUrl={profile.heroBgUrl || DEFAULT_HERO_BG_URL}
                  alt="Arsitektur tropis berkelanjutan"
                  priority
                  className="absolute inset-0 w-full h-full object-cover opacity-45"
                />
                <AdminImageEditTrigger
                  slotId="home-hero-banner"
                  label="Banner Hero Beranda"
                  defaultUrl={profile.heroBgUrl || DEFAULT_HERO_BG_URL}
                  position="top-right"
                  compact
                />
                <div className="relative p-4 flex items-center gap-3.5 bg-gradient-to-r from-[#0E1512]/90 via-[#0E1512]/75 to-[#0E1512]/60 text-white">
                  <div className="relative w-20 h-24 rounded-2xl overflow-hidden border border-white/25 shrink-0 bg-[#1B2520] shadow-sm">
                    <ManagedSlotImg
                      slotId="home-architect-portrait"
                      defaultUrl={profile.portraitUrl || DEFAULT_PORTRAIT_URL}
                      alt={`Potret ${profile.brand}`}
                      priority
                      className="w-full h-full object-cover object-top"
                    />
                    <AdminImageEditTrigger
                      slotId="home-architect-portrait"
                      label={`Potret ${profile.brand}`}
                      defaultUrl={profile.portraitUrl || DEFAULT_PORTRAIT_URL}
                      position="bottom-right"
                      compact
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5 flex-1">
                    <p className="text-[11px] font-medium text-[#6EE7B7] leading-tight">
                      Arsitektur Tropis • Green Building Lab
                    </p>
                    <p className="font-serif-display text-xl font-semibold leading-tight truncate">
                      {profile.brand}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const simEl = document.getElementById('passive-simulator-section');
                        simEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#061A13]/75 border border-white/25 text-[11px] text-white/95"
                    >
                      <MapPin className="w-3 h-3 text-[#34D399]" />
                      <span className="truncate max-w-[140px]">
                        {syncedSiteClimate?.locationName || 'Semarang, ID'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 2. Aligned 2-Column Profile Card + 3-Column Credentials Bar */}
              <div
                onMouseMove={handleGlassSpecularMove}
                className="ios-glass-card glass-specular-sweep rounded-3xl p-5 sm:p-8"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
                  {/* Left Column: Editorial Headline, Bio (Collapsible on Mobile), 3-Column Credentials Bar & Actions */}
                  <div className="lg:col-span-7 flex flex-col justify-between gap-5 sm:gap-7">
                    <div className="space-y-4 sm:space-y-5">
                      <h1 className="font-serif-display text-2xl sm:text-4xl lg:text-5xl font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-[1.1] tracking-tight text-balance">
                        {profile.heroTitle}
                      </h1>

                      <div className="space-y-3">
                        <p className="text-xs sm:text-sm font-medium text-[#1E5643] dark:text-[#6EE7B7]">
                          {profile.educationLine}
                        </p>

                        <div className="space-y-3 text-sm sm:text-[15px] text-[#424D46] dark:text-[#B9C4BD] leading-[1.7] max-w-2xl">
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
                        </div>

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

                    {/* Concise 3-Column Credentials Bar Directly Below Bio (35ms Staggered Curtain Reveal) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3.5 pt-4 sm:pt-5 border-t border-[#10B981]/18 dark:border-[#34D399]/18">
                      <CurtainReveal direction={curtainDir} delayMs={0}>
                        <div
                          onMouseMove={handleGlassSpecularMove}
                          className="ios-glass-card glass-specular-sweep h-full rounded-xl p-3 sm:p-3.5 flex items-start gap-2.5"
                        >
                          <Award
                            className="w-4 h-4 text-[#10B981] dark:text-[#34D399] shrink-0 mt-0.5"
                            strokeWidth={1.6}
                          />
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug">
                              HKI Kalkulator OTTV SNI 6389:2020
                            </p>
                            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] leading-snug">
                              Pemegang Hak Cipta 2020
                            </p>
                          </div>
                        </div>
                      </CurtainReveal>

                      <CurtainReveal direction={curtainDir} delayMs={35}>
                        <div
                          onMouseMove={handleGlassSpecularMove}
                          className="ios-glass-card glass-specular-sweep h-full rounded-xl p-3 sm:p-3.5 flex items-start gap-2.5"
                        >
                          <ShieldCheck
                            className="w-4 h-4 text-[#10B981] dark:text-[#34D399] shrink-0 mt-0.5"
                            strokeWidth={1.6}
                          />
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug">
                              Sertifikasi BNSP K3 &amp; Pelaksana Gedung
                            </p>
                            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] leading-snug">
                              KKNI Level 7 &amp; Level 6
                            </p>
                          </div>
                        </div>
                      </CurtainReveal>

                      <CurtainReveal direction={curtainDir} delayMs={70}>
                        <div
                          onMouseMove={handleGlassSpecularMove}
                          className="ios-glass-card glass-specular-sweep h-full rounded-xl p-3 sm:p-3.5 flex items-start gap-2.5"
                        >
                          <Building2
                            className="w-4 h-4 text-[#10B981] dark:text-[#34D399] shrink-0 mt-0.5"
                            strokeWidth={1.6}
                          />
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug">
                              Spesialis Utilitas &amp; Manajemen Fasilitas
                            </p>
                            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] leading-snug">
                              Infrastruktur Klinis &amp; K3RS
                            </p>
                          </div>
                        </div>
                      </CurtainReveal>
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
                            ? `${PORTFOLIO_PROJECTS.length} Works`
                            : `Portofolio (${PORTFOLIO_PROJECTS.length})`}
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
                    </div>
                  </div>

                  {/* Right Column: Editorial Architect Portrait Card (Desktop/Tablet md+) */}
                  <div className="hidden md:flex lg:col-span-5 flex-col">
                    <figure
                      onMouseMove={handleGlassSpecularMove}
                      className="group glass-specular-sweep relative flex-1 min-h-[380px] lg:min-h-full w-full h-full rounded-2xl overflow-hidden border border-[#10B981]/25 dark:border-[#34D399]/25 bg-slate-200/70 dark:bg-slate-800/70 shadow-[0_12px_32px_-8px_rgba(6,78,59,0.16)] hover:-translate-y-0.5 hover:border-[#34D399]/60 hover:shadow-[0_16px_38px_-8px_rgba(16,185,129,0.24)] transition-transform duration-300"
                    >
                      <ManagedSlotImg
                        slotId="home-architect-portrait"
                        defaultUrl={profile.portraitUrl || DEFAULT_PORTRAIT_URL}
                        alt={`Potret ${profile.brand}`}
                        priority
                        className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                      <div className="rab-sheen-layer" />
                      <AdminImageEditTrigger
                        slotId="home-architect-portrait"
                        label={`Potret ${profile.brand}`}
                        defaultUrl={profile.portraitUrl || DEFAULT_PORTRAIT_URL}
                        position="top-right"
                      />
                      <figcaption className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-[#0D1411]/85 via-[#0D1411]/40 to-transparent text-white">
                        <p className="font-serif-display text-xl font-semibold leading-tight">
                          {profile.brand}
                        </p>
                        <p className="text-xs text-white/85 mt-0.5">
                          Arsitektur Berkelanjutan · Rekayasa Bangunan &amp; Manajemen Fasilitas
                        </p>
                      </figcaption>
                    </figure>
                  </div>
                </div>
              </div>

              {/* 3. Human-Centric Design Philosophy Manifesto */}
              <blockquote className="rounded-3xl ios-glass-card px-6 py-8 sm:px-10 sm:py-10 relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-[#1E5643] via-[#34D399] to-[#B85D38]"
                />
                <div className="max-w-4xl space-y-3.5 pl-2 sm:pl-4">
                  <p className="text-[11px] font-mono-data uppercase tracking-[0.18em] text-[#1E5643] dark:text-[#34D399]">
                    {isEn ? 'Design Manifesto · Human-Centric Architecture' : 'Filosofi Desain · Arsitektur Berpusat pada Manusia'}
                  </p>
                  <p className="font-serif-display text-2xl sm:text-3xl lg:text-4xl font-semibold italic text-[#171B18] dark:text-[#EEF1EF] leading-[1.2] tracking-tight">
                    “Pada akhirnya, desain adalah tentang manusia.”
                  </p>
                  <p className="text-sm sm:text-[15px] text-[#424D46] dark:text-[#B9C4BD] leading-[1.75]">
                    {isEn
                      ? 'Every OTTV thermal calculation, embodied carbon audit, and cross-ventilation simulation exists for one fundamental purpose: crafting calm, breathable, thermally comfortable spaces that protect human health and elevate daily life in the humid tropics.'
                      : 'Setiap perhitungan termal OTTV, kalkulasi emisi karbon material, hingga simulasi aliran angin alami pada akhirnya bermuara pada satu tujuan utama: menghadirkan kenyamanan termal, udara sehat, dan kualitas ruang hidup yang memuliakan manusia di iklim tropis.'}
                  </p>
                </div>
              </blockquote>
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
                          `SCeff ${payload.scEff.toFixed(2)} (${payload.summaryLabel}) diterapkan langsung pada tampak ${payload.direction}.`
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
                          `${climate.locationName} → Acuan SNI ${climate.matchedSniCity} (${climate.avgTempC.toFixed(
                            1
                          )} °C · RH ${Math.round(climate.avgHumidityPct)}%) siap untuk OTTV & RTTV.`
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
                    setAuthModalTab('login');
                    setAuthModalOpen(true);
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
                      setAuthModalTab('login');
                      setAuthModalOpen(true);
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
          <CurtainReveal key="rab" direction={curtainDir} className="flex-grow w-full">
            <ErrorBoundary compact sectionName="Modul RAB & SIM-AHSP" resetKey={activeTab}>
              <Suspense fallback={<ModuleLoadingFallback label="Memuat modul RAB & Kurva S..." />}>
                <RabSimAhspModule
                  userUid={user?.uid || null}
                  userEmail={user?.email || null}
                  userName={user?.displayName || null}
                  userPhotoUrl={user?.photoURL || null}
                  isSignedIn={Boolean(user)}
                  isVerifiedAdmin={isVerifiedAdmin}
                  activeSessions={adminSessions}
                  blockedUsers={adminBlockedUsers}
                  calculatorSubmissions={adminSubmissions}
                  envelopeRabSync={envelopeRabSync}
                  preferredSubTab={preferredRabSubTab}
                  onClearPreferredSubTab={() => setPreferredRabSubTab(null)}
                  onNavigateToLab={(mod) => handleNavigate(mod, 'center')}
                  onOpenAuth={() => {
                    setAuthModalTab('login');
                    setAuthModalOpen(true);
                  }}
                  onRequireAuthForExport={requireAuthForExport}
                  onBlockUser={handleAdminBlockUser}
                  onUnblockUser={handleAdminUnblockUser}
                  onOpenOwnerModal={() => {
                    setOwnerModalTab('database');
                    setOwnerModalOpen(true);
                  }}
                  onNotify={showToast}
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
                {profile.brand} · SNI 6389:2020 &amp; Permen ESDM 13/2012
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
              © 2026 {profile.brand} · jimmyjuan0305@gmail.com · +62 8898 9999 677
            </div>
            <div className="flex flex-wrap gap-5">
              {primaryPages.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={(e) => handleNavigate(item.key, detectCurtainDirectionFromEvent(e))}
                  className={`transition-colors cursor-pointer ${
                    activeTab === item.key
                      ? 'text-[#10B981] dark:text-[#34D399] font-semibold'
                      : 'hover:text-[#10B981] dark:hover:text-[#34D399]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              {labNavModules.map((mod) => (
                <button
                  key={mod.key}
                  type="button"
                  onClick={(e) => handleNavigate(mod.key, detectCurtainDirectionFromEvent(e))}
                  className={`transition-colors cursor-pointer ${
                    activeTab === mod.key
                      ? 'text-[#10B981] dark:text-[#34D399] font-semibold'
                      : 'hover:text-[#10B981] dark:hover:text-[#34D399]'
                  }`}
                >
                  {mod.fullLabel}
                </button>
              ))}
            </div>
          </div>
        </div>
      </footer>

      {/* =====================================================================
          FIXED MOBILE BOTTOM NAVIGATION BAR (< md) — FULL 2-WAY SYNC
         ===================================================================== */}
      <div ref={mobileMoreLabRef} className="md:hidden">
        {mobileMoreLabOpen && (
          <div
            role="menu"
            aria-label="Modul Green Building Lab lainnya"
            className="fixed bottom-[72px] right-3 z-50 w-64 rounded-2xl border border-[#10B981]/25 dark:border-[#34D399]/25 bg-white/95 dark:bg-[#0F1C16]/95 shadow-xl p-1.5 space-y-0.5"
          >
            <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-mono-data uppercase tracking-wider text-[#647068] dark:text-[#8E9B93]">
              Modul Lanjutan Lab
            </p>
            {(
              [
                {
                  key: 'rab' as const,
                  label: 'RAB · SIM-AHSP',
                  sub: 'HSB, AHSP PUPR 8/2023 & Audit',
                  icon: Calculator,
                },
                {
                  key: 'comfort' as const,
                  label: 'Thermal Comfort',
                  sub: 'PMV/PPD · Kuesioner Pakaian',
                  icon: Shirt,
                },
                {
                  key: 'solar' as const,
                  label: isEn ? 'Solar PV Potential' : 'Potensi PLTS',
                  sub: 'Produksi Surya vs Beban IKE',
                  icon: Sun,
                },
                {
                  key: 'carbon' as const,
                  label: isEn ? 'Embodied Carbon' : 'Karbon (A1–A3)',
                  sub: 'EN 15978 & Basis Data ICE v3',
                  icon: Leaf,
                },
                {
                  key: 'daylight' as const,
                  label: 'Daylight (sDA)',
                  sub: 'SNI 03-2396 & IES LM-83',
                  icon: Aperture,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate(item.key)}
                  className={`w-full text-left px-2.5 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#34D399]'
                      : 'text-[#171B18] dark:text-[#EEF1EF] hover:bg-[#F7F5F0] dark:hover:bg-[#1B231F]'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#1E5643] text-white dark:bg-[#34D399] dark:text-[#0B1411]'
                        : 'bg-[#F7F5F0] dark:bg-[#0D110F] text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{item.label}</p>
                    <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate">
                      {item.sub}
                    </p>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        <nav
          aria-label="Navigasi bawah seluler"
          className="ios-glass-dock fixed bottom-0 inset-x-0 z-40"
        >
          <div className="grid grid-cols-6 h-16 px-0.5">
            {(
              [
                { key: 'home' as const, label: isEn ? 'Home' : 'Beranda', icon: Home },
                { key: 'portfolio' as const, label: isEn ? 'Works' : 'Karya', icon: Briefcase },
                { key: 'ottv' as const, label: 'OTTV', icon: Thermometer },
                { key: 'rttv' as const, label: 'RTTV', icon: Layers },
                { key: 'ike' as const, label: 'IKE', icon: Zap },
              ]
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={(e) => handleNavigate(tab.key, detectCurtainDirectionFromEvent(e))}
                  aria-current={active ? 'page' : undefined}
                  className={`no-tactile flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#059669] dark:text-[#34D399]'
                      : 'text-[#647068] dark:text-[#8E9B93]'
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
                  <span
                    className={`text-[10px] leading-tight whitespace-nowrap ${
                      active ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}

            {/* 6th Synced Slot: RAB / Thermal Comfort / PLTS / Karbon / Daylight */}
            {(() => {
              const ExtraIcon =
                activeTab === 'rab'
                  ? Calculator
                  : activeTab === 'comfort'
                  ? Shirt
                  : activeTab === 'solar'
                  ? Sun
                  : activeTab === 'carbon'
                  ? Leaf
                  : activeTab === 'daylight'
                  ? Aperture
                  : LayoutGrid;
              const extraLabel =
                activeTab === 'rab'
                  ? 'RAB'
                  : activeTab === 'comfort'
                  ? 'Termal'
                  : activeTab === 'solar'
                  ? 'PLTS'
                  : activeTab === 'carbon'
                  ? isEn
                    ? 'Carbon'
                    : 'Karbon'
                  : activeTab === 'daylight'
                  ? 'Daylight'
                  : 'Lab +';
              const active = isExtraLabActive || mobileMoreLabOpen;
              return (
                <button
                  type="button"
                  onClick={() => setMobileMoreLabOpen((prev) => !prev)}
                  aria-expanded={mobileMoreLabOpen}
                  aria-haspopup="menu"
                  className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#1E5643] dark:text-[#34D399]'
                      : 'text-[#647068] dark:text-[#8E9B93]'
                  }`}
                >
                  <span
                    className={`w-9 h-6 rounded-full flex items-center justify-center transition-colors ${
                      active ? 'bg-[#EDF5F1] dark:bg-[#152821]' : ''
                    }`}
                  >
                    <ExtraIcon className="w-4 h-4" strokeWidth={active ? 2.1 : 1.7} />
                  </span>
                  <span
                    className={`text-[10px] leading-tight whitespace-nowrap ${
                      active ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {extraLabel}
                  </span>
                </button>
              );
            })()}
          </div>
        </nav>
      </div>

      {/* =====================================================================
          MODALS (LAZY-LOADED & MOUNTED STRICTLY ON DEMAND)
         ===================================================================== */}
      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            open={authModalOpen}
            initialTab={authModalTab}
            lang={lang}
            onClose={() => setAuthModalOpen(false)}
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
        <Suspense fallback={null}>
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
        <Suspense fallback={null}>
          <OwnerModal
            open={ownerModalOpen}
            initialTab={ownerModalTab}
            isVerifiedAdmin={isVerifiedAdmin}
            adminUid={user?.uid}
            adminEmail={user?.email}
            profile={profile}
            activeSessions={adminSessions}
            blockedUsers={adminBlockedUsers}
            visitorAnalytics={visitorAnalytics}
            calculatorSubmissions={adminSubmissions}
            onClose={() => setOwnerModalOpen(false)}
            onSave={handleSaveOwnerProfile}
            onKickSession={handleAdminKickSession}
            onRemoveStaleSession={handleAdminRemoveStaleSession}
            onBlockUser={handleAdminBlockUser}
            onUnblockUser={handleAdminUnblockUser}
            onDeleteSubmission={handleAdminDeleteSubmission}
            onNotify={showToast}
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
