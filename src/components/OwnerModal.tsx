import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Ban,
  Check,
  CheckCircle2,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  ImagePlus,
  Laptop,
  Lock,
  LogOut,
  Monitor,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_PORTRAIT_URL,
  type SiteProfileData,
} from '../data/sniData';
import {
  isSessionCurrentlyOnline,
  isVisitorCurrentlyActive,
  type ActiveSessionRecord,
  type BlockedUserRecord,
  type DeviceCategory,
  type VisitorAnalyticsSummary,
} from '../utils/sessionPresence';
import {
  exportAdminMasterExcelXlsx,
  generateMasterAdminAppsScriptCode,
  getDeviceCachedAdminSyncConfig,
  loadAdminSyncConfigWithStatus,
  pushAccessSessionsToAdminSheet,
  pushAllSubmissionsToAdminSheet,
  saveAdminSyncConfig,
  type CalculatorSubmissionRecord,
} from '../utils/ottvSync';
import {
  exportActivityAuditLogsToCsv,
  exportActivityAuditLogsToExcelXlsx,
  pushAuditLogsToAdminSheet,
  type ActivityAuditLogRecord,
  type AuditActionType,
  type AuditCalcType,
} from '../utils/silentAuditLog';
import { compressImageFileForFirestore } from '../utils/customImageStore';
import { useCustomImages } from './AdminEditableImage';
import { LoadingImage } from './LoadingImage';

export type OwnerModalTab = 'monitor' | 'database' | 'profile';

interface OwnerModalProps {
  open: boolean;
  initialTab?: OwnerModalTab;
  isVerifiedAdmin: boolean;
  adminUid?: string | null;
  adminEmail?: string | null;
  profile: SiteProfileData;
  activeSessions: ActiveSessionRecord[];
  blockedUsers: BlockedUserRecord[];
  visitorAnalytics: VisitorAnalyticsSummary;
  calculatorSubmissions?: CalculatorSubmissionRecord[];
  activityAuditLogs?: ActivityAuditLogRecord[];
  onClose: () => void;
  onSave: (next: SiteProfileData, persistCloud: boolean) => Promise<void>;
  onKickSession: (session: ActiveSessionRecord) => Promise<void>;
  onRemoveStaleSession: (sessionId: string) => Promise<void>;
  onBlockUser: (session: ActiveSessionRecord, reason: string) => Promise<void>;
  onUnblockUser: (blocked: BlockedUserRecord) => Promise<void>;
  onDeleteSubmission?: (submissionId: string) => Promise<void>;
  onDeleteAuditLog?: (logId: string) => Promise<void>;
  onLoadAuditConfig?: (log: ActivityAuditLogRecord) => void;
  onNotify?: (title: string, msg: string) => void;
}

const PAGE_LABEL_MAP: Record<string, string> = {
  home: 'Beranda',
  portfolio: 'Portofolio',
  rab: 'RAB · SIM-AHSP',
  ottv: 'OTTV',
  rttv: 'RTTV',
  ike: 'IKE',
  comfort: 'Thermal Comfort',
  solar: 'PLTS',
  carbon: 'Karbon',
  daylight: 'Daylight',
};

function formatRelativeTime(ms: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 20) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} hr lalu`;
}

function DeviceIcon({ type, className = 'w-4 h-4' }: { type: DeviceCategory; className?: string }) {
  if (type === 'Mobile') return <Smartphone className={className} />;
  if (type === 'Tablet') return <Tablet className={className} />;
  return <Monitor className={className} />;
}

export const OwnerModal: React.FC<OwnerModalProps> = ({
  open,
  initialTab = 'monitor',
  isVerifiedAdmin,
  adminUid,
  profile,
  activeSessions,
  blockedUsers,
  visitorAnalytics,
  calculatorSubmissions = [],
  activityAuditLogs = [],
  onClose,
  onSave,
  onKickSession,
  onRemoveStaleSession,
  onBlockUser,
  onUnblockUser,
  onDeleteSubmission,
  onDeleteAuditLog,
  onLoadAuditConfig,
  onNotify,
}) => {
  const [tab, setTab] = useState<OwnerModalTab>(initialTab);
  const [brand, setBrand] = useState(profile.brand);
  const [heroTitle, setHeroTitle] = useState(profile.heroTitle);
  const [educationLine, setEducationLine] = useState(profile.educationLine);
  const [bioText, setBioText] = useState(profile.bioText);
  const [portraitUrl, setPortraitUrl] = useState(profile.portraitUrl);
  const [heroBgUrl, setHeroBgUrl] = useState(profile.heroBgUrl);
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const { resolveImage, hasOverride, imagesSettled, setCustomImageDirect, resetImageSlot } = useCustomImages();

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [blockingSession, setBlockingSession] = useState<ActiveSessionRecord | null>(null);
  const [blockReason, setBlockReason] = useState('Akses dibatasi oleh administrator.');
  const [nowTick, setNowTick] = useState(() => Date.now());

  const resolvedPortraitUrl = resolveImage(
    'home-architect-portrait',
    profile.portraitUrl || DEFAULT_PORTRAIT_URL
  );
  const resolvedHeroBgUrl = resolveImage(
    'home-hero-banner',
    profile.heroBgUrl || ''
  );

  // Master Database, Activity Audit & Google Apps Script Sync State
  const [dbSubView, setDbSubView] = useState<'audit' | 'submissions'>('audit');
  const [subSearch, setSubSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModuleFilter, setAuditModuleFilter] = useState<'ALL' | AuditCalcType>('ALL');
  const [masterSheetUrl, setMasterSheetUrl] = useState('');
  const [savedMasterSheetUrl, setSavedMasterSheetUrl] = useState('');
  const [syncCfgLoaded, setSyncCfgLoaded] = useState(false);
  const [copiedMasterUrl, setCopiedMasterUrl] = useState(false);
  const masterUrlDirtyRef = React.useRef(false);
  const [autoMirror, setAutoMirror] = useState(false);
  const [savingSyncCfg, setSavingSyncCfg] = useState(false);
  const [pushingMaster, setPushingMaster] = useState(false);
  const [pushingAuditLogs, setPushingAuditLogs] = useState(false);
  const [showMasterCode, setShowMasterCode] = useState(false);
  const [copiedMasterCode, setCopiedMasterCode] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const mirroredAuditIdsRef = React.useRef<Set<string>>(new Set());

  const masterScriptCode = useMemo(() => generateMasterAdminAppsScriptCode(), []);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setBrand(profile.brand);
      setHeroTitle(profile.heroTitle);
      setEducationLine(profile.educationLine);
      setBioText(profile.bioText);
      setPortraitUrl(profile.portraitUrl);
      setHeroBgUrl(profile.heroBgUrl);
      setBlockingSession(null);
      setNowTick(Date.now());
    }
  }, [open, initialTab, profile, isVerifiedAdmin]);

  // Load Apps Script sync config: show the device cache instantly, then keep
  // retrying the Firestore read until it succeeds (quota/offline safe), so a
  // stored URL never appears lost and an empty field is never saved over it.
  useEffect(() => {
    if (!open || !isVerifiedAdmin) return;
    let cancelled = false;
    let retryTimer: number | undefined;
    let inFlight = false;
    let loadDone = false;
    masterUrlDirtyRef.current = false;
    setSyncCfgLoaded(false);
    const deviceCached = getDeviceCachedAdminSyncConfig();
    if (deviceCached) {
      setMasterSheetUrl(deviceCached.appsScriptUrl);
      setSavedMasterSheetUrl(deviceCached.appsScriptUrl);
      setAutoMirror(deviceCached.autoMirrorEnabled);
    }
    const attempt = async (delayMs: number) => {
      if (cancelled || inFlight || loadDone) return;
      inFlight = true;
      const { config, loaded } = await loadAdminSyncConfigWithStatus(true);
      inFlight = false;
      if (cancelled) return;
      if (loaded) {
        loadDone = true;
        setSyncCfgLoaded(true);
        setSavedMasterSheetUrl(config.appsScriptUrl);
        if (!masterUrlDirtyRef.current) {
          setMasterSheetUrl(config.appsScriptUrl);
          setAutoMirror(config.autoMirrorEnabled);
        }
        return;
      }
      if (config.appsScriptUrl && !masterUrlDirtyRef.current) {
        setMasterSheetUrl(config.appsScriptUrl);
        setSavedMasterSheetUrl(config.appsScriptUrl);
        setAutoMirror(config.autoMirrorEnabled);
      }
      retryTimer = window.setTimeout(() => void attempt(Math.min(delayMs * 2, 300_000)), delayMs);
    };
    void attempt(15_000);
    const retryNow = () => {
      if (document.visibilityState === 'visible') void attempt(15_000);
    };
    document.addEventListener('visibilitychange', retryNow);
    window.addEventListener('online', retryNow);
    window.addEventListener('focus', retryNow);
    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      document.removeEventListener('visibilitychange', retryNow);
      window.removeEventListener('online', retryNow);
      window.removeEventListener('focus', retryNow);
    };
  }, [open, isVerifiedAdmin]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 10_000);
    return () => window.clearInterval(id);
  }, [open]);

  const blockedUidSet = useMemo(() => new Set(blockedUsers.map((b) => b.uid)), [blockedUsers]);

  const onlineSessions = useMemo(
    () => activeSessions.filter((s) => isSessionCurrentlyOnline(s, nowTick)),
    [activeSessions, nowTick]
  );

  const onlineUniqueUsersCount = useMemo(
    () => new Set(onlineSessions.map((s) => s.uid)).size,
    [onlineSessions]
  );

  const uniqueSubmittersCount = useMemo(
    () => new Set(calculatorSubmissions.map((s) => s.userEmail || s.userId)).size,
    [calculatorSubmissions]
  );

  const filteredSubmissions = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    if (!q) return calculatorSubmissions;
    return calculatorSubmissions.filter(
      (s) =>
        s.userName.toLowerCase().includes(q) ||
        s.userEmail.toLowerCase().includes(q) ||
        s.projectName.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.calcType.toLowerCase().includes(q) ||
        s.deviceLabel.toLowerCase().includes(q)
    );
  }, [calculatorSubmissions, subSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return activityAuditLogs.filter((log) => {
      if (auditModuleFilter !== 'ALL' && log.calcType !== auditModuleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        log.userName.toLowerCase().includes(q) ||
        log.userEmail.toLowerCase().includes(q) ||
        log.city.toLowerCase().includes(q) ||
        log.typologyName.toLowerCase().includes(q) ||
        log.calcType.toLowerCase().includes(q) ||
        log.actionType.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        log.deviceLabel.toLowerCase().includes(q)
      );
    });
  }, [activityAuditLogs, auditSearch, auditModuleFilter]);

  // Admin-session automatic background mirror of new activity audit logs to Google Sheets when enabled
  useEffect(() => {
    if (!isVerifiedAdmin || !autoMirror || !masterSheetUrl.trim() || activityAuditLogs.length === 0) {
      return;
    }
    if (mirroredAuditIdsRef.current.size === 0) {
      activityAuditLogs.forEach((l) => mirroredAuditIdsRef.current.add(l.logId));
      return;
    }
    const unsynced = activityAuditLogs.filter((l) => !mirroredAuditIdsRef.current.has(l.logId));
    if (unsynced.length === 0) return;
    unsynced.forEach((l) => mirroredAuditIdsRef.current.add(l.logId));
    void pushAuditLogsToAdminSheet(masterSheetUrl, unsynced).catch(() => undefined);
  }, [isVerifiedAdmin, autoMirror, masterSheetUrl, activityAuditLogs]);

  // Mirror login-session history to the access database spreadsheet
  // (tab Sesi_Login) while the admin panel is open, at most every 2 minutes.
  const lastSessionsPushRef = React.useRef(0);
  useEffect(() => {
    if (!open || !isVerifiedAdmin || !autoMirror || !masterSheetUrl.trim()) return;
    if (activeSessions.length === 0) return;
    const now = Date.now();
    if (now - lastSessionsPushRef.current < 120_000) return;
    lastSessionsPushRef.current = now;
    void pushAccessSessionsToAdminSheet(masterSheetUrl, activeSessions).catch(() => undefined);
  }, [open, isVerifiedAdmin, autoMirror, masterSheetUrl, activeSessions]);

  const actionBadgeLabel = (action: AuditActionType): string => {
    switch (action) {
      case 'CALC_UPDATE':
        return 'Perhitungan';
      case 'COMPARE_AB':
        return 'Bandingkan A/B';
      case 'EXPORT_PDF':
        return 'Ekspor PDF';
      case 'EXPORT_EXCEL':
        return 'Ekspor Excel';
      case 'EXPORT_CSV':
        return 'Ekspor CSV';
      case 'SAVE_PROJECT':
        return 'Simpan Proyek';
      default:
        return action;
    }
  };

  if (!open) return null;

  const handleDirectSlotUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    slotId: 'home-architect-portrait' | 'home-hero-banner',
    label: string
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isVerifiedAdmin) return;
    setUploadingSlot(slotId);
    try {
      const compressedDataUrl = await compressImageFileForFirestore(file);
      await setCustomImageDirect(slotId, compressedDataUrl, label);
    } catch (err) {
      onNotify?.(
        'Gagal Mengunggah Foto',
        err instanceof Error ? err.message : 'Pastikan berkas berupa JPG/PNG/WebP yang valid.'
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVerifiedAdmin) return;
    setSaving(true);
    try {
      const cleanPortrait = portraitUrl.trim();
      const cleanHeroBg = heroBgUrl.trim();

      // If admin pasted a valid HTTPS URL in the text input, sync it into customImages slot too
      if (cleanPortrait.startsWith('https://')) {
        await setCustomImageDirect(
          'home-architect-portrait',
          cleanPortrait,
          'Foto Profil Beranda'
        );
      }
      if (cleanHeroBg.startsWith('https://')) {
        await setCustomImageDirect(
          'home-hero-banner',
          cleanHeroBg,
          'Foto Latar Belakang Beranda'
        );
      }

      await onSave(
        {
          brand: brand.trim() || profile.brand,
          heroTitle: heroTitle.trim() || profile.heroTitle,
          educationLine: educationLine.trim() || profile.educationLine,
          bioText: bioText.trim() || profile.bioText,
          portraitUrl: cleanPortrait.startsWith('https://')
            ? cleanPortrait.slice(0, 500)
            : DEFAULT_PORTRAIT_URL,
          heroBgUrl: cleanHeroBg.startsWith('https://')
            ? cleanHeroBg.slice(0, 500)
            : '',
        },
        true
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      onClick={onClose}
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-md p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="ios-glass-modal w-[96vw] sm:w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] font-mono-data uppercase tracking-wider text-[#1E5643] dark:text-[#34D399]">
              Panel Kendali Administrator
            </p>
            <h2
              id="owner-modal-title"
              className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-tight"
            >
              Monitor Pengunjung &amp; Pengaturan Portofolio
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel administrator"
            className="w-9 h-9 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 flex items-center justify-center text-[#515C55] dark:text-[#C5D0C9] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isVerifiedAdmin ? (
          <div className="p-8 text-center space-y-3">
            <span className="w-12 h-12 rounded-2xl bg-[#B85D38]/12 text-[#B85D38] dark:text-[#F09A79] inline-flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </span>
            <h3 className="font-serif-display text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              Akses Khusus Administrator
            </h3>
            <p className="text-sm text-[#515C55] dark:text-[#A4B0A9] max-w-md mx-auto leading-relaxed">
              Hanya akun pemilik terverifikasi · <span className="font-mono-data">jimmyjuan0305@gmail.com</span> yang dapat mengubah isi portofolio, memantau sesi pengguna aktif, atau mengelola pemblokiran akses.
            </p>
          </div>
        ) : (
          <>
            {/* Segmented Tab Switcher */}
            <div className="px-6 pt-4 pb-2 shrink-0 overflow-x-auto">
              <div className="inline-flex p-1 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setTab('monitor')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                    tab === 'monitor'
                      ? 'bg-white dark:bg-[#1E2924] text-[#1E5643] dark:text-[#34D399] shadow-sm'
                      : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Monitor Pengunjung &amp; Login</span>
                  <span className="font-mono-data px-1.5 py-0.5 rounded-full text-[10px] bg-[#1E5643]/12 dark:bg-[#34D399]/18 text-[#1E5643] dark:text-[#34D399]">
                    {onlineSessions.length} aktif
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('database')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                    tab === 'database'
                      ? 'bg-white dark:bg-[#1E2924] text-[#1E5643] dark:text-[#34D399] shadow-sm'
                      : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                  }`}
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Arsip &amp; Log Aktivitas</span>
                  <span className="font-mono-data px-1.5 py-0.5 rounded-full text-[10px] bg-[#1E5643]/12 dark:bg-[#34D399]/18 text-[#1E5643] dark:text-[#34D399]">
                    {activityAuditLogs.length + calculatorSubmissions.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                    tab === 'profile'
                      ? 'bg-white dark:bg-[#1E2924] text-[#1E5643] dark:text-[#34D399] shadow-sm'
                      : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                  }`}
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Edit Profil &amp; Beranda</span>
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
              {tab === 'monitor' ? (
                <>
                  {/* 4 Live KPI Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="rounded-2xl p-4 bg-white/70 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        <span>Total Pengunjung</span>
                        <Users className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                      </div>
                      <p className="font-mono-data text-2xl font-bold text-[#171B18] dark:text-[#EEF1EF]">
                        {visitorAnalytics.totalVisitors.toLocaleString('id-ID')}
                      </p>
                      <p className="text-[10.5px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                        {visitorAnalytics.byDevice.Desktop} PC · {visitorAnalytics.byDevice.Mobile} HP · {visitorAnalytics.byDevice.Tablet} Tab
                      </p>
                    </div>

                    <div className="rounded-2xl p-4 bg-white/70 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        <span>Aktif Sekarang</span>
                        <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                      </div>
                      <p className="font-mono-data text-2xl font-bold text-[#1E5643] dark:text-[#34D399]">
                        {visitorAnalytics.activeVisitorsNow}
                      </p>
                      <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                        Pengunjung online
                      </p>
                    </div>

                    <div className="rounded-2xl p-4 bg-white/70 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        <span>Sedang Login</span>
                        <Laptop className="w-3.5 h-3.5 text-[#0E7490] dark:text-[#38BDF8]" />
                      </div>
                      <p className="font-mono-data text-2xl font-bold text-[#171B18] dark:text-[#EEF1EF]">
                        {onlineUniqueUsersCount}
                        <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93] ml-1.5">
                          {onlineSessions.length} sesi
                        </span>
                      </p>
                      <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                        Akun terautentikasi aktif
                      </p>
                    </div>

                    <div className="rounded-2xl p-4 bg-white/70 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        <span>Akun Diblokir</span>
                        <ShieldAlert className="w-3.5 h-3.5 text-[#B85D38] dark:text-[#F09A79]" />
                      </div>
                      <p className="font-mono-data text-2xl font-bold text-[#B85D38] dark:text-[#F09A79]">
                        {blockedUsers.length}
                      </p>
                      <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                        Ditolak otomatis oleh sistem
                      </p>
                    </div>
                  </div>

                  {/* Unified Foto Profil & Latar Belakang Beranda Quick Upload (100% Synced with Home & Cloud) */}
                  <div className="rounded-2xl p-4 bg-white/75 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF] flex items-center gap-2">
                          <ImagePlus className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                          <span>Foto Profil &amp; Latar Belakang Beranda</span>
                        </h3>
                        <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                          Unggah langsung di sini atau dari halaman Beranda — tersimpan permanen ke Cloud Firestore dan otomatis tampil di seluruh perangkat.
                        </p>
                      </div>
                      <span className="text-[10.5px] font-mono-data text-[#1E5643] dark:text-[#34D399]">
                        Sinkron Real-Time · Cloud Publik
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Profile Portrait Card */}
                      <div className="rounded-xl p-3 bg-[#F7F5F0]/80 dark:bg-[#0D110F]/70 border border-black/8 dark:border-white/10 flex items-center gap-3.5">
                        <div className="w-16 h-20 rounded-xl overflow-hidden border border-[#E4DFD5] dark:border-white/15 bg-[#1B2520] shrink-0">
                          <LoadingImage
                            src={resolvedPortraitUrl}
                            alt="Pratinjau foto profil beranda"
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-2">
                          <div>
                            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                              Foto Profil Arsitek
                            </p>
                            <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                              {hasOverride('home-architect-portrait')
                                ? 'Foto kustom tersimpan di Cloud'
                                : 'Menggunakan foto bawaan studio'}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="px-2.5 py-1.5 rounded-lg bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                              <UploadCloud className="w-3.5 h-3.5" />
                              <span>
                                {uploadingSlot === 'home-architect-portrait'
                                  ? 'Mengunggah...'
                                  : 'Upload Foto'}
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/avif"
                                disabled={uploadingSlot !== null}
                                className="hidden"
                                onChange={(e) =>
                                  void handleDirectSlotUpload(
                                    e,
                                    'home-architect-portrait',
                                    'Foto Profil Beranda'
                                  )
                                }
                              />
                            </label>
                            {hasOverride('home-architect-portrait') && (
                              <button
                                type="button"
                                disabled={uploadingSlot !== null}
                                onClick={() =>
                                  void resetImageSlot(
                                    'home-architect-portrait',
                                    'Foto Profil Beranda'
                                  )
                                }
                                className="px-2 py-1.5 rounded-lg border border-[#B85D38]/35 text-[#B85D38] dark:text-[#F09A79] hover:bg-[#B85D38]/10 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Hero Background Card */}
                      <div className="rounded-xl p-3 bg-[#F7F5F0]/80 dark:bg-[#0D110F]/70 border border-black/8 dark:border-white/10 flex items-center gap-3.5">
                        <div className="w-24 h-20 rounded-xl overflow-hidden border border-[#E4DFD5] dark:border-white/15 bg-[#1B2520] shrink-0">
                          <LoadingImage
                            src={resolvedHeroBgUrl}
                            pending={!imagesSettled}
                            alt="Pratinjau foto latar belakang beranda"
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-2">
                          <div>
                            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                              Foto Latar Belakang Beranda
                            </p>
                            <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                              {hasOverride('home-hero-banner')
                                ? 'Latar kustom tersimpan di Cloud'
                                : 'Menggunakan latar tropis bawaan'}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="px-2.5 py-1.5 rounded-lg bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                              <UploadCloud className="w-3.5 h-3.5" />
                              <span>
                                {uploadingSlot === 'home-hero-banner'
                                  ? 'Mengunggah...'
                                  : 'Upload Latar'}
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/avif"
                                disabled={uploadingSlot !== null}
                                className="hidden"
                                onChange={(e) =>
                                  void handleDirectSlotUpload(
                                    e,
                                    'home-hero-banner',
                                    'Foto Latar Belakang Beranda'
                                  )
                                }
                              />
                            </label>
                            {hasOverride('home-hero-banner') && (
                              <button
                                type="button"
                                disabled={uploadingSlot !== null}
                                onClick={() =>
                                  void resetImageSlot(
                                    'home-hero-banner',
                                    'Foto Latar Belakang Beranda'
                                  )
                                }
                                className="px-2 py-1.5 rounded-lg border border-[#B85D38]/35 text-[#B85D38] dark:text-[#F09A79] hover:bg-[#B85D38]/10 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Inline Block Confirmation Bar */}
                  {blockingSession && (
                    <div className="rounded-2xl p-4 bg-[#B85D38]/10 border border-[#B85D38]/35 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-[#9E4A2A] dark:text-[#F09A79]">
                            Konfirmasi Blokir Pengguna: {blockingSession.displayName} · {blockingSession.email}
                          </p>
                          <p className="text-[11px] text-[#515C55] dark:text-[#C5D0C9] mt-0.5">
                            Pengguna akan langsung dikeluarkan dari seluruh perangkatnya dan tidak dapat masuk atau mengekspor laporan hingga Anda membuka blokir.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setBlockingSession(null)}
                          className="text-[#647068] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <input
                          type="text"
                          value={blockReason}
                          maxLength={200}
                          onChange={(e) => setBlockReason(e.target.value)}
                          placeholder="Alasan pemblokiran"
                          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F] border border-[#B85D38]/35 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                        />
                        <button
                          type="button"
                          disabled={busyKey === `block-${blockingSession.uid}`}
                          onClick={() =>
                            void runAction(`block-${blockingSession.uid}`, async () => {
                              await onBlockUser(blockingSession, blockReason);
                              setBlockingSession(null);
                            })
                          }
                          className="px-4 py-2 rounded-xl bg-[#B85D38] hover:bg-[#9E4A2A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Konfirmasi Blokir &amp; Keluarkan</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Active Logged-In Users & Devices */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        Pengguna Login &amp; Deteksi Perangkat · {activeSessions.length} sesi tercatat
                      </h3>
                      <span className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        Diperbarui real-time · Klik Keluarkan untuk mengakhiri sesi seketika
                      </span>
                    </div>

                    {activeSessions.length === 0 ? (
                      <div className="rounded-2xl p-6 text-center bg-white/60 dark:bg-white/5 border border-black/8 dark:border-white/10 text-xs text-[#647068] dark:text-[#8E9B93]">
                        Belum ada sesi login aktif lainnya saat ini.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {activeSessions.map((ses) => {
                          const isOnline = isSessionCurrentlyOnline(ses, nowTick);
                          const isSelf = Boolean(adminUid && ses.uid === adminUid);
                          const isAlreadyBlocked = blockedUidSet.has(ses.uid);

                          return (
                            <div
                              key={ses.sessionId}
                              className="rounded-2xl p-3.5 sm:p-4 bg-white/75 dark:bg-white/5 border border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <span
                                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                    isOnline
                                      ? 'bg-[#1E5643]/12 dark:bg-[#34D399]/15 text-[#1E5643] dark:text-[#34D399]'
                                      : 'bg-black/5 dark:bg-white/8 text-[#647068] dark:text-[#8E9B93]'
                                  }`}
                                >
                                  <DeviceIcon type={ses.deviceType} className="w-4 h-4" />
                                </span>
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                                      {ses.displayName}
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                        ses.forceLogout
                                          ? 'bg-[#B85D38]/15 text-[#9E4A2A] dark:text-[#F09A79]'
                                          : isOnline
                                          ? 'bg-[#10B981]/15 text-[#1E5643] dark:text-[#6EE7B7]'
                                          : 'bg-black/6 dark:bg-white/10 text-[#647068] dark:text-[#96A39B]'
                                      }`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full ${
                                          ses.forceLogout
                                            ? 'bg-[#B85D38]'
                                            : isOnline
                                            ? 'bg-[#10B981]'
                                            : 'bg-[#8E9B93]'
                                        }`}
                                      />
                                      {ses.forceLogout
                                        ? 'Dikeluarkan'
                                        : isOnline
                                        ? 'Online'
                                        : 'Tidak Aktif'}
                                    </span>
                                    {isSelf && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#1E5643] text-white dark:bg-[#34D399] dark:text-[#0B1411]">
                                        Admin
                                      </span>
                                    )}
                                    {ses.isOwnSession && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#0E7490]/15 text-[#0E7490] dark:text-[#38BDF8]">
                                        Sesi ini
                                      </span>
                                    )}
                                    {isAlreadyBlocked && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#B85D38] text-white">
                                        Diblokir
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] font-mono-data text-[#515C55] dark:text-[#A4B0A9] truncate">
                                    {ses.email}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                                    <span className="font-medium text-[#171B18] dark:text-[#D5DDD8]">
                                      {ses.deviceLabel}
                                    </span>
                                    <span>·</span>
                                    <span>
                                      Halaman:{' '}
                                      <strong className="font-medium text-[#1E5643] dark:text-[#34D399]">
                                        {PAGE_LABEL_MAP[ses.activePage] || ses.activePage}
                                      </strong>
                                    </span>
                                    <span>·</span>
                                    <span className="font-mono-data">
                                      {formatRelativeTime(ses.lastSeenAtMs, nowTick)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Admin Kick / Block Actions */}
                              <div className="flex items-center gap-2 shrink-0">
                                {!isSelf && !ses.forceLogout && (
                                  <button
                                    type="button"
                                    disabled={busyKey === `kick-${ses.sessionId}`}
                                    onClick={() =>
                                      void runAction(`kick-${ses.sessionId}`, () =>
                                        onKickSession(ses)
                                      )
                                    }
                                    className="px-3 py-1.5 rounded-xl border border-[#D8D5CD] dark:border-white/15 bg-white/80 dark:bg-white/8 hover:border-[#B85D38] hover:text-[#B85D38] dark:hover:text-[#F09A79] text-[11px] font-semibold text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <LogOut className="w-3.5 h-3.5" />
                                    <span>Keluarkan</span>
                                  </button>
                                )}

                                {!isSelf && !isAlreadyBlocked && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBlockingSession(ses);
                                      setBlockReason('Akses dibatasi oleh administrator.');
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-[#B85D38]/12 hover:bg-[#B85D38] text-[#9E4A2A] dark:text-[#F09A79] hover:text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Blokir</span>
                                  </button>
                                )}

                                {(!isOnline || ses.forceLogout) && (
                                  <button
                                    type="button"
                                    disabled={busyKey === `del-${ses.sessionId}`}
                                    onClick={() =>
                                      void runAction(`del-${ses.sessionId}`, () =>
                                        onRemoveStaleSession(ses.sessionId)
                                      )
                                    }
                                    title="Hapus catatan sesi lama"
                                    className="p-1.5 rounded-lg text-[#647068] hover:text-[#B85D38] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Recent Visitors Device Telemetry Strip */}
                  {visitorAnalytics.recentVisitors.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        Pengunjung Terbaru
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {visitorAnalytics.recentVisitors.map((v) => {
                          const activeNow = isVisitorCurrentlyActive(v, nowTick);
                          return (
                            <div
                              key={v.visitorId}
                              className="rounded-xl px-3.5 py-2.5 bg-white/65 dark:bg-white/5 border border-black/8 dark:border-white/10 flex items-center gap-2.5"
                            >
                              <DeviceIcon
                                type={v.deviceType}
                                className={`w-4 h-4 shrink-0 ${
                                  activeNow
                                    ? 'text-[#1E5643] dark:text-[#34D399]'
                                    : 'text-[#647068] dark:text-[#8E9B93]'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] truncate">
                                  {v.deviceLabel}
                                </p>
                                <p className="text-[10px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                                  {activeNow ? '● Online · ' : ''}
                                  {formatRelativeTime(v.lastSeenAtMs, nowTick)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Blocked Users List */}
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      Daftar Akun Diblokir · {blockedUsers.length}
                    </h3>
                    {blockedUsers.length === 0 ? (
                      <div className="rounded-2xl p-4 bg-white/60 dark:bg-white/5 border border-black/8 dark:border-white/10 text-xs text-[#647068] dark:text-[#8E9B93] flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                        <span>Tidak ada pengguna yang diblokir saat ini.</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {blockedUsers.map((b) => (
                          <div
                            key={b.uid}
                            className="rounded-2xl p-3.5 bg-[#B85D38]/8 border border-[#B85D38]/25 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                                {b.displayName}{' '}
                                <span className="font-mono-data font-normal text-[#647068] dark:text-[#96A39B]">
                                  {b.email}
                                </span>
                              </p>
                              <p className="text-[11px] text-[#9E4A2A] dark:text-[#F09A79] mt-0.5">
                                Alasan: {b.reason}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={busyKey === `unblock-${b.uid}`}
                              onClick={() =>
                                void runAction(`unblock-${b.uid}`, () => onUnblockUser(b))
                              }
                              className="px-3.5 py-1.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Buka Blokir</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : tab === 'database' ? (
                /* Centralized Visitor Activity Audit Log, Project Archive & Google Apps Script Bridge */
                <div className="space-y-5">
                  {/* Top KPI Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="rounded-2xl p-4 bg-white/75 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-1">
                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Log Aktivitas Pengunjung</p>
                      <p className="font-mono-data text-2xl font-bold text-[#1E5643] dark:text-[#34D399]">
                        {activityAuditLogs.length}
                      </p>
                      <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                        Audit senyap publik &amp; login · 8 modul
                      </p>
                    </div>
                    <div className="rounded-2xl p-4 bg-white/75 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-1">
                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Arsip Proyek Tersimpan</p>
                      <p className="font-mono-data text-2xl font-bold text-[#171B18] dark:text-[#EEF1EF]">
                        {calculatorSubmissions.length}
                      </p>
                      <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                        Proyek tersimpan oleh {uniqueSubmittersCount} akun unik
                      </p>
                    </div>
                    <div className="rounded-2xl p-4 bg-white/75 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-1">
                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Aktivitas Ekspor</p>
                      <p className="font-mono-data text-2xl font-bold text-[#171B18] dark:text-[#EEF1EF]">
                        {
                          activityAuditLogs.filter(
                            (l) =>
                              l.actionType === 'EXPORT_PDF' ||
                              l.actionType === 'EXPORT_EXCEL' ||
                              l.actionType === 'EXPORT_CSV'
                          ).length
                        }
                      </p>
                      <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                        Total ekspor PDF, Excel &amp; CSV
                      </p>
                    </div>
                    <div className="rounded-2xl p-4 bg-white/75 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-1">
                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Auto-Sync Google Sheets</p>
                      <p
                        className={`font-mono-data text-lg font-bold mt-1 ${
                          autoMirror && masterSheetUrl
                            ? 'text-[#1E5643] dark:text-[#34D399]'
                            : 'text-[#B85D38] dark:text-[#F09A79]'
                        }`}
                      >
                        {autoMirror && masterSheetUrl ? 'AKTIF' : 'BELUM AKTIF'}
                      </p>
                      <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                        Cermin otomatis khusus sesi Admin
                      </p>
                    </div>
                  </div>

                  {/* Master Excel File Download & Google Apps Script Setup Card */}
                  <div className="rounded-2xl p-4 sm:p-5 bg-[#EDF6F2]/85 dark:bg-[#12221B]/85 border border-[#C6E1D5] dark:border-[#244739] space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 max-w-xl">
                        <h3 className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF] flex items-center gap-2">
                          <FileSpreadsheet className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                          <span>Arsip Master Excel &amp; Jembatan Google Apps Script</span>
                        </h3>
                        <p className="text-xs text-[#424D46] dark:text-[#B4C0B9] leading-relaxed">
                          Terkonsolidasi khusus di Panel Admin. Unduh Excel Master atau hubungkan <code className="font-mono-data">Code.gs</code> Web App untuk menyinkronkan arsip desain dan tab <strong>Log_Aktivitas_Pengunjung</strong> langsung ke Google Sheets Anda.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const fileName = await exportAdminMasterExcelXlsx(calculatorSubmissions, null);
                          onNotify?.(
                            'File Excel Master Diunduh',
                            `${fileName} siap dibuka di Microsoft Excel atau diunggah ke Google Sheets + Apps Script.`
                          );
                        }}
                        className="px-4 py-2.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm cursor-pointer whitespace-nowrap"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>Unduh File Excel Master</span>
                      </button>
                    </div>

                    {/* Apps Script URL + Auto-Mirror Form */}
                    <div className="space-y-3 pt-2 border-t border-[#C6E1D5]/80 dark:border-[#244739]">
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
                        <div className="lg:col-span-7">
                          <label
                            htmlFor="admin-master-apps-script-url"
                            className="block text-[11px] font-medium text-[#424D46] dark:text-[#A4B0A9] mb-1"
                          >
                            URL Web App Google Apps Script Master Anda
                          </label>
                          <div className="flex items-start gap-2">
                            <textarea
                              id="admin-master-apps-script-url"
                              value={masterSheetUrl}
                              onChange={(e) => {
                                masterUrlDirtyRef.current = true;
                                setMasterSheetUrl(e.target.value);
                              }}
                              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                              rows={2}
                              dir="ltr"
                              autoComplete="off"
                              autoCapitalize="off"
                              spellCheck={false}
                              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#C6E1D5] dark:border-[#244739] bg-white dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF] break-all resize-none"
                            />
                            <button
                              type="button"
                              disabled={!masterSheetUrl.trim()}
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(masterSheetUrl.trim());
                                  setCopiedMasterUrl(true);
                                  setTimeout(() => setCopiedMasterUrl(false), 2200);
                                } catch {
                                  const el = document.getElementById(
                                    'admin-master-apps-script-url'
                                  ) as HTMLTextAreaElement | null;
                                  el?.focus();
                                  el?.select();
                                }
                              }}
                              className="shrink-0 px-3 py-2 rounded-xl border border-[#1E5643]/30 dark:border-[#34D399]/30 bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#1E5643] dark:text-[#6EE7B7] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {copiedMasterUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{copiedMasterUrl ? 'Tersalin!' : 'Salin'}</span>
                            </button>
                          </div>
                          <p className="mt-1.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                            {savedMasterSheetUrl
                              ? `URL tersimpan · ${savedMasterSheetUrl.length} karakter${masterSheetUrl.trim() !== savedMasterSheetUrl ? ' · ada perubahan belum disimpan' : ''}`
                              : syncCfgLoaded
                                ? 'Belum ada URL tersimpan.'
                                : 'Memuat URL tersimpan…'}
                          </p>
                        </div>
                        <div className="lg:col-span-5 flex flex-wrap items-end gap-2 lg:pt-5">
                          <button
                            type="button"
                            disabled={savingSyncCfg}
                            onClick={async () => {
                              const trimmedUrl = masterSheetUrl.trim();
                              let allowClear = false;
                              if (!trimmedUrl && savedMasterSheetUrl) {
                                allowClear = window.confirm(
                                  'Kolom URL kosong. Yakin ingin menghapus URL Apps Script yang tersimpan? Sinkronisasi ke Sheets akan berhenti.'
                                );
                                if (!allowClear) return;
                              } else if (!trimmedUrl && !syncCfgLoaded) {
                                setSyncFeedback(
                                  'URL tersimpan belum berhasil dimuat, penyimpanan kosong ditolak agar tidak menimpa data di cloud. Tunggu sebentar lalu coba lagi.'
                                );
                                return;
                              }
                              setSavingSyncCfg(true);
                              setSyncFeedback(null);
                              try {
                                const saved = await saveAdminSyncConfig(masterSheetUrl, autoMirror, {
                                  allowClear,
                                });
                                masterUrlDirtyRef.current = false;
                                setSyncCfgLoaded(true);
                                setSavedMasterSheetUrl(saved.appsScriptUrl);
                                setMasterSheetUrl(saved.appsScriptUrl);
                                setAutoMirror(saved.autoMirrorEnabled);
                                setSyncFeedback('Pengaturan Google Apps Script Master tersimpan khusus Admin.');
                                onNotify?.(
                                  'Pengaturan Sync Disimpan',
                                  saved.autoMirrorEnabled
                                    ? 'Sinkronisasi otomatis ke Google Sheets Anda kini aktif.'
                                    : 'Pengaturan URL tersimpan.'
                                );
                              } catch (err) {
                                const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.';
                                setSyncFeedback(msg);
                                onNotify?.('Gagal Menyimpan', msg);
                              } finally {
                                setSavingSyncCfg(false);
                              }
                            }}
                            className="flex-1 px-3.5 py-2 rounded-xl bg-[#171B18] hover:bg-[#2A332E] dark:bg-[#EEF1EF] dark:text-[#0D110F] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            {savingSyncCfg ? 'Menyimpan...' : 'Simpan Pengaturan'}
                          </button>
                          <button
                            type="button"
                            disabled={pushingMaster || !masterSheetUrl.trim()}
                            onClick={async () => {
                              setPushingMaster(true);
                              setSyncFeedback(null);
                              try {
                                const res = await pushAllSubmissionsToAdminSheet(
                                  masterSheetUrl,
                                  calculatorSubmissions
                                );
                                let extra = '';
                                if (activityAuditLogs.length > 0) {
                                  const auditRes = await pushAuditLogsToAdminSheet(
                                    masterSheetUrl,
                                    activityAuditLogs
                                  );
                                  extra += ` ${auditRes.message}`;
                                }
                                if (activeSessions.length > 0) {
                                  const sesRes = await pushAccessSessionsToAdminSheet(
                                    masterSheetUrl,
                                    activeSessions
                                  );
                                  extra += ` ${sesRes.message}`;
                                }
                                setSyncFeedback(res.message + extra);
                                onNotify?.('Sinkronisasi Sheets Berhasil', res.message + extra);
                              } catch (err) {
                                const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi ke Sheets.';
                                setSyncFeedback(msg);
                                onNotify?.('Gagal Sinkron', msg);
                              } finally {
                                setPushingMaster(false);
                              }
                            }}
                            className="flex-1 px-3.5 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <CloudUpload className="w-3.5 h-3.5" />
                            <span>{pushingMaster ? 'Mengirim...' : 'Kirim Arsip ke Sheets'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-[#171B18] dark:text-[#EEF1EF] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoMirror}
                            onChange={(e) => setAutoMirror(e.target.checked)}
                            className="rounded border-[#1E5643] text-[#1E5643] focus:ring-[#1E5643]"
                          />
                          <span>Sinkron otomatis log aktivitas &amp; arsip desain ke Google Sheets</span>
                        </label>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(masterScriptCode);
                                setCopiedMasterCode(true);
                                onNotify?.('Code.gs Disalin', 'Kode Master Apps Script siap ditempel ke Google Sheets.');
                                setTimeout(() => setCopiedMasterCode(false), 2200);
                              } catch {
                                setShowMasterCode(true);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#1E5643]/30 dark:border-[#34D399]/30 bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#1E5643] dark:text-[#6EE7B7] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedMasterCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedMasterCode ? 'Tersalin!' : 'Salin Code.gs Master'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const blob = new Blob([masterScriptCode], { type: 'text/javascript;charset=utf-8' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = 'Master_Database_GreenBuildingLab_Code.gs';
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                              URL.revokeObjectURL(url);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Unduh Code.gs</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowMasterCode((v) => !v)}
                            className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Code2 className="w-3.5 h-3.5" />
                            <span>{showMasterCode ? 'Tutup Kode' : 'Lihat Code.gs'}</span>
                          </button>
                        </div>
                      </div>

                      {syncFeedback && (
                        <p className="text-[11px] font-mono-data text-[#1E5643] dark:text-[#6EE7B7] bg-white/80 dark:bg-[#0D110F]/80 px-3 py-2 rounded-lg border border-[#C6E1D5] dark:border-[#244739]">
                          {syncFeedback}
                        </p>
                      )}

                      {showMasterCode && (
                        <div className="rounded-xl border border-[#24302A] bg-[#0F1412] p-3.5 overflow-x-auto max-h-64">
                          <pre className="text-[11px] font-mono-data text-[#D8E5DD] leading-relaxed whitespace-pre">
                            {masterScriptCode}
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sub-View Switcher: Real-Time Visitor Audit Log vs Saved Project Submissions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-black/5 dark:bg-white/6 border border-black/8 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => setDbSubView('audit')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          dbSubView === 'audit'
                            ? 'bg-[#1E5643] text-white dark:bg-[#34D399] dark:text-[#0B1411]'
                            : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                        }`}
                      >
                        Log Aktivitas Real-Time · {activityAuditLogs.length}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDbSubView('submissions')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          dbSubView === 'submissions'
                            ? 'bg-[#1E5643] text-white dark:bg-[#34D399] dark:text-[#0B1411]'
                            : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                        }`}
                      >
                        Arsip Desain Tersimpan · {calculatorSubmissions.length}
                      </button>
                    </div>

                    {dbSubView === 'audit' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={filteredAuditLogs.length === 0}
                          onClick={() => {
                            const f = exportActivityAuditLogsToCsv(filteredAuditLogs);
                            onNotify?.('CSV Log Diunduh', `Berkas ${f} berhasil diekspor.`);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#1E5643]/30 dark:border-[#34D399]/30 bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#1E5643] dark:text-[#6EE7B7] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Ekspor CSV</span>
                        </button>
                        <button
                          type="button"
                          disabled={filteredAuditLogs.length === 0}
                          onClick={async () => {
                            const f = await exportActivityAuditLogsToExcelXlsx(filteredAuditLogs);
                            onNotify?.('Excel Log Diunduh', `Berkas ${f} berhasil diekspor.`);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Ekspor Excel</span>
                        </button>
                        {masterSheetUrl.trim() && (
                          <button
                            type="button"
                            disabled={pushingAuditLogs || filteredAuditLogs.length === 0}
                            onClick={async () => {
                              setPushingAuditLogs(true);
                              try {
                                const res = await pushAuditLogsToAdminSheet(
                                  masterSheetUrl,
                                  filteredAuditLogs
                                );
                                setSyncFeedback(res.message);
                                onNotify?.('Log Terkirim ke Sheets', res.message);
                              } catch (err) {
                                const msg =
                                  err instanceof Error ? err.message : 'Gagal mengirim log ke Sheets.';
                                setSyncFeedback(msg);
                                onNotify?.('Gagal Sinkron Log', msg);
                              } finally {
                                setPushingAuditLogs(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#1E5643] hover:bg-[#164233] text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <CloudUpload className="w-3.5 h-3.5" />
                            <span>{pushingAuditLogs ? 'Mengirim...' : 'Kirim Log ke Sheets'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {dbSubView === 'audit' ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'ALL', label: 'Semua' },
                              { id: 'OTTV', label: 'OTTV' },
                              { id: 'RTTV', label: 'RTTV' },
                              { id: 'IKE', label: 'IKE' },
                              { id: 'COMFORT', label: 'Termal' },
                              { id: 'SOLAR', label: 'PLTS' },
                              { id: 'CARBON', label: 'Karbon' },
                              { id: 'DAYLIGHT', label: 'Daylight' },
                              { id: 'RAB', label: 'RAB' },
                            ] as const
                          ).map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => setAuditModuleFilter(chip.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                                auditModuleFilter === chip.id
                                  ? 'bg-[#1E5643] text-white dark:bg-[#34D399] dark:text-[#0B1411]'
                                  : 'bg-white/75 dark:bg-white/6 border border-black/8 dark:border-white/10 text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1E5643]/50'
                              }`}
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>
                        <div className="relative w-full sm:w-64">
                          <Search className="w-3.5 h-3.5 text-[#647068] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="search"
                            value={auditSearch}
                            onChange={(e) => setAuditSearch(e.target.value)}
                            placeholder="Cari pengunjung, kota, aksi..."
                            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-black/10 dark:border-white/12 bg-white/85 dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                          />
                        </div>
                      </div>

                      {filteredAuditLogs.length === 0 ? (
                        <div className="rounded-2xl p-6 text-center bg-white/60 dark:bg-white/5 border border-dashed border-black/12 dark:border-white/12 text-xs text-[#647068] dark:text-[#8E9B93]">
                          Belum ada aktivitas terekam pada filter ini. Setiap simulasi perhitungan, perbandingan Desain A/B, atau ekspor PDF/Excel pengunjung akan masuk otomatis di sini secara senyap.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-2xl border border-black/8 dark:border-white/10">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-black/4 dark:bg-white/6 text-[10px] font-mono-data uppercase tracking-wider text-[#515C55] dark:text-[#96A39B]">
                                <th className="py-2.5 px-3">Pengunjung &amp; Sesi</th>
                                <th className="py-2.5 px-3">Modul &amp; Aksi</th>
                                <th className="py-2.5 px-3">Parameter Bangunan</th>
                                <th className="py-2.5 px-3 text-right">Metrik Utama</th>
                                <th className="py-2.5 px-3 text-right">Aksi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/6 dark:divide-white/8 bg-white/75 dark:bg-white/4">
                              {filteredAuditLogs.map((log) => {
                                const canReload =
                                  Boolean(onLoadAuditConfig) &&
                                  (log.calcType === 'OTTV' ||
                                    log.calcType === 'RTTV' ||
                                    log.calcType === 'IKE' ||
                                    log.calcType === 'RAB');
                                return (
                                  <tr key={log.logId} className="hover:bg-black/3 dark:hover:bg-white/6">
                                    <td className="py-2.5 px-3">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                                          {log.userName}
                                        </span>
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono-data font-semibold ${
                                            log.sessionStatus === 'admin'
                                              ? 'bg-emerald-900/15 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-300'
                                              : log.sessionStatus === 'authenticated'
                                              ? 'bg-sky-900/12 text-sky-800 dark:bg-sky-400/20 dark:text-sky-300'
                                              : 'bg-black/6 text-[#515C55] dark:bg-white/10 dark:text-[#A4B0A9]'
                                          }`}
                                        >
                                          {log.sessionStatus === 'admin'
                                            ? 'Admin'
                                            : log.sessionStatus === 'authenticated'
                                            ? 'Login'
                                            : 'Tamu Publik'}
                                        </span>
                                      </div>
                                      {log.userEmail && (
                                        <div className="text-[10.5px] font-mono-data text-[#515C55] dark:text-[#A4B0A9]">
                                          {log.userEmail}
                                        </div>
                                      )}
                                      <div className="text-[10px] text-[#647068] dark:text-[#8E9B93]">
                                        {log.deviceLabel} · {log.createdAtIso.slice(0, 16).replace('T', ' ')}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="px-1.5 py-0.5 rounded bg-[#1E5643]/12 dark:bg-[#34D399]/18 text-[#1E5643] dark:text-[#6EE7B7] font-mono-data text-[10px] font-semibold">
                                          {log.calcType}
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[10px] font-medium text-[#171B18] dark:text-[#EEF1EF]">
                                          {actionBadgeLabel(log.actionType)}
                                        </span>
                                      </div>
                                      <div className="text-[10.5px] text-[#647068] dark:text-[#8E9B93] mt-0.5 line-clamp-2 max-w-[260px]">
                                        {log.summary}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-[#424D46] dark:text-[#B4C0B9]">
                                      <div className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                                        {log.city}
                                      </div>
                                      <div className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                                        {log.typologyName}
                                        {log.areaM2 > 0 ? ` · ${log.areaM2.toLocaleString('id-ID')} m²` : ''}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono-data tabular-nums">
                                      <div className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                                        {log.metricLabel}
                                      </div>
                                      <span
                                        className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9.5px] font-semibold ${
                                          log.pass
                                            ? 'bg-[#EDF6F2] dark:bg-[#152821] text-[#1E5643] dark:text-[#6EE7B7]'
                                            : 'bg-[#FDF0EB] dark:bg-[#2A1913] text-[#B85D38] dark:text-[#F09A79]'
                                        }`}
                                      >
                                        {log.pass ? 'MEMENUHI' : 'OPTIMASI'}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-right">
                                      <div className="inline-flex items-center gap-1.5">
                                        {canReload && (
                                          <button
                                            type="button"
                                            onClick={() => onLoadAuditConfig?.(log)}
                                            title="Muat konfigurasi pengunjung ini langsung ke kalkulator"
                                            className="px-2.5 py-1.5 rounded-lg border border-[#1E5643]/35 dark:border-[#34D399]/35 bg-[#EDF6F2] dark:bg-[#152821] hover:bg-[#1E5643] hover:text-white dark:hover:bg-[#34D399] dark:hover:text-[#0B1411] text-[#1E5643] dark:text-[#6EE7B7] text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                          >
                                            <FolderOpen className="w-3 h-3" />
                                            <span>Muat Audit</span>
                                          </button>
                                        )}
                                        {onDeleteAuditLog && (
                                          <button
                                            type="button"
                                            disabled={busyKey === `delaud-${log.logId}`}
                                            onClick={() =>
                                              void runAction(`delaud-${log.logId}`, () =>
                                                onDeleteAuditLog(log.logId)
                                              )
                                            }
                                            aria-label={`Hapus log ${log.logId}`}
                                            className="p-1.5 rounded-lg text-[#647068] hover:text-[#B85D38] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Saved User Calculator Submissions Table */
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          Arsip Desain Tersimpan · {filteredSubmissions.length}
                        </h3>
                        <div className="relative w-full sm:w-64">
                          <Search className="w-3.5 h-3.5 text-[#647068] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="search"
                            value={subSearch}
                            onChange={(e) => setSubSearch(e.target.value)}
                            placeholder="Cari nama, email, proyek, kota..."
                            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-black/10 dark:border-white/12 bg-white/85 dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                          />
                        </div>
                      </div>

                      {filteredSubmissions.length === 0 ? (
                        <div className="rounded-2xl p-6 text-center bg-white/60 dark:bg-white/5 border border-dashed border-black/12 dark:border-white/12 text-xs text-[#647068] dark:text-[#8E9B93]">
                          Belum ada arsip proyek yang tersimpan. Setiap pengguna login yang menyimpan OTTV, RTTV, IKE, Termal, atau RAB akan tercatat otomatis di sini.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-2xl border border-black/8 dark:border-white/10">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-black/4 dark:bg-white/6 text-[10px] font-mono-data uppercase tracking-wider text-[#515C55] dark:text-[#96A39B]">
                                <th className="py-2.5 px-3">Pengguna &amp; Perangkat</th>
                                <th className="py-2.5 px-3">Modul &amp; Proyek</th>
                                <th className="py-2.5 px-3 text-right">Hasil / Target</th>
                                <th className="py-2.5 px-3 text-center">Status</th>
                                <th className="py-2.5 px-3 text-right">Aksi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/6 dark:divide-white/8 bg-white/75 dark:bg-white/4">
                              {filteredSubmissions.map((sub) => {
                                const canReloadSub =
                                  Boolean(onLoadAuditConfig) &&
                                  (sub.calcType === 'OTTV' ||
                                    sub.calcType === 'RTTV' ||
                                    sub.calcType === 'IKE' ||
                                    sub.calcType === 'RAB');
                                return (
                                  <tr key={sub.id} className="hover:bg-black/3 dark:hover:bg-white/6">
                                    <td className="py-2.5 px-3">
                                      <div className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                                        {sub.userName}
                                      </div>
                                      <div className="text-[10.5px] font-mono-data text-[#515C55] dark:text-[#A4B0A9]">
                                        {sub.userEmail}
                                      </div>
                                      <div className="text-[10px] text-[#647068] dark:text-[#8E9B93]">
                                        {sub.deviceLabel} · {sub.createdAtIso.slice(0, 16).replace('T', ' ')}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <div className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded bg-[#1E5643]/12 dark:bg-[#34D399]/18 text-[#1E5643] dark:text-[#6EE7B7] font-mono-data text-[10px] font-semibold">
                                          {sub.calcType}
                                        </span>
                                        <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                                          {sub.projectName}
                                        </span>
                                      </div>
                                      <div className="text-[10.5px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
                                        {sub.city} · {sub.typologyName} · {sub.totalAreaM2.toFixed(0)} m²
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono-data tabular-nums">
                                      <div className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                                        {sub.primaryMetric.toFixed(2)}
                                      </div>
                                      <div className="text-[10px] text-[#647068] dark:text-[#8E9B93]">
                                        Target ≤ {sub.targetMetric.toFixed(1)}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-center">
                                      <span
                                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-mono-data font-semibold ${
                                          sub.pass
                                            ? 'bg-[#EDF6F2] dark:bg-[#152821] text-[#1E5643] dark:text-[#6EE7B7]'
                                            : 'bg-[#FDF0EB] dark:bg-[#2A1913] text-[#B85D38] dark:text-[#F09A79]'
                                        }`}
                                      >
                                        {sub.pass ? 'MEMENUHI' : 'MELEBIHI'}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-right">
                                      <div className="inline-flex items-center gap-1.5">
                                        {canReloadSub && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onLoadAuditConfig?.({
                                                logId: sub.id,
                                                visitorId: 'vis_submission',
                                                sessionStatus: 'authenticated',
                                                userId: sub.userId,
                                                userName: sub.userName,
                                                userEmail: sub.userEmail,
                                                actionType: 'SAVE_PROJECT',
                                                calcType: sub.calcType,
                                                city: sub.city,
                                                typologyName: sub.typologyName,
                                                areaM2: sub.totalAreaM2,
                                                primaryMetric: sub.primaryMetric,
                                                metricLabel: `${sub.calcType} ${sub.primaryMetric.toFixed(2)}`,
                                                pass: sub.pass,
                                                summary: sub.summary,
                                                parametersPayload: sub.facadesPayload,
                                                deviceType: 'Desktop',
                                                os: 'Web',
                                                browser: 'Browser',
                                                deviceLabel: sub.deviceLabel,
                                                createdAtIso: sub.createdAtIso,
                                              })
                                            }
                                            title="Muat arsip proyek ini langsung ke kalkulator"
                                            className="px-2.5 py-1.5 rounded-lg border border-[#1E5643]/35 dark:border-[#34D399]/35 bg-[#EDF6F2] dark:bg-[#152821] hover:bg-[#1E5643] hover:text-white dark:hover:bg-[#34D399] dark:hover:text-[#0B1411] text-[#1E5643] dark:text-[#6EE7B7] text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                          >
                                            <FolderOpen className="w-3 h-3" />
                                            <span>Muat Audit</span>
                                          </button>
                                        )}
                                        {onDeleteSubmission && (
                                          <button
                                            type="button"
                                            disabled={busyKey === `delsub-${sub.id}`}
                                            onClick={() =>
                                              void runAction(`delsub-${sub.id}`, () =>
                                                onDeleteSubmission(sub.id)
                                              )
                                            }
                                            aria-label={`Hapus submisi ${sub.projectName}`}
                                            className="p-1.5 rounded-lg text-[#647068] hover:text-[#B85D38] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* Profile & Homepage Editor Tab */
                <form onSubmit={handleSubmitProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="own-brand"
                        className="block text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1"
                      >
                        Nama header
                      </label>
                      <input
                        id="own-brand"
                        type="text"
                        maxLength={120}
                        value={brand}
                        onChange={(e) => setBrand(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-[#0D110F]/80 border border-black/10 dark:border-white/12 text-sm text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="own-edu"
                        className="block text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1"
                      >
                        Latar pendidikan
                      </label>
                      <input
                        id="own-edu"
                        type="text"
                        maxLength={200}
                        value={educationLine}
                        onChange={(e) => setEducationLine(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-[#0D110F]/80 border border-black/10 dark:border-white/12 text-sm text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="own-title"
                      className="block text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1"
                    >
                      Tajuk utama beranda
                    </label>
                    <input
                      id="own-title"
                      type="text"
                      maxLength={160}
                      value={heroTitle}
                      onChange={(e) => setHeroTitle(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-[#0D110F]/80 border border-black/10 dark:border-white/12 text-sm text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="own-bio"
                      className="block text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1"
                    >
                      Latar belakang profesional
                    </label>
                    <textarea
                      id="own-bio"
                      rows={5}
                      maxLength={3000}
                      value={bioText}
                      onChange={(e) => setBioText(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-[#0D110F]/80 border border-black/10 dark:border-white/12 text-sm text-[#171B18] dark:text-[#EEF1EF] leading-relaxed"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="rounded-2xl p-3.5 bg-white/70 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-2.5">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-16 rounded-xl overflow-hidden border border-[#E4DFD5] dark:border-white/15 bg-[#1B2520] shrink-0">
                          <LoadingImage
                            src={resolvedPortraitUrl}
                            alt="Pratinjau foto profil"
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <label
                            htmlFor="own-portrait-url"
                            className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]"
                          >
                            Foto Profil Beranda
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="px-2.5 py-1.5 rounded-lg bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                              <UploadCloud className="w-3.5 h-3.5" />
                              <span>
                                {uploadingSlot === 'home-architect-portrait'
                                  ? 'Mengunggah...'
                                  : 'Upload Foto'}
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/avif"
                                disabled={uploadingSlot !== null}
                                className="hidden"
                                onChange={(e) =>
                                  void handleDirectSlotUpload(
                                    e,
                                    'home-architect-portrait',
                                    'Foto Profil Beranda'
                                  )
                                }
                              />
                            </label>
                            {hasOverride('home-architect-portrait') && (
                              <button
                                type="button"
                                onClick={() =>
                                  void resetImageSlot(
                                    'home-architect-portrait',
                                    'Foto Profil Beranda'
                                  )
                                }
                                className="px-2 py-1.5 rounded-lg border border-[#B85D38]/35 text-[#B85D38] dark:text-[#F09A79] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                      <input
                        id="own-portrait-url"
                        type="url"
                        value={portraitUrl.startsWith('https://') ? portraitUrl : ''}
                        onChange={(e) => setPortraitUrl(e.target.value)}
                        placeholder="Atau tempel URL HTTPS foto..."
                        className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-[#0D110F]/80 border border-black/10 dark:border-white/12 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>

                    <div className="rounded-2xl p-3.5 bg-white/70 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-2.5">
                      <div className="flex items-center gap-3">
                        <div className="w-20 h-16 rounded-xl overflow-hidden border border-[#E4DFD5] dark:border-white/15 bg-[#1B2520] shrink-0">
                          <LoadingImage
                            src={resolvedHeroBgUrl}
                            pending={!imagesSettled}
                            alt="Pratinjau foto latar beranda"
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <label
                            htmlFor="own-bg-url"
                            className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]"
                          >
                            Foto Latar Belakang Beranda
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="px-2.5 py-1.5 rounded-lg bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                              <UploadCloud className="w-3.5 h-3.5" />
                              <span>
                                {uploadingSlot === 'home-hero-banner'
                                  ? 'Mengunggah...'
                                  : 'Upload Latar'}
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/avif"
                                disabled={uploadingSlot !== null}
                                className="hidden"
                                onChange={(e) =>
                                  void handleDirectSlotUpload(
                                    e,
                                    'home-hero-banner',
                                    'Foto Latar Belakang Beranda'
                                  )
                                }
                              />
                            </label>
                            {hasOverride('home-hero-banner') && (
                              <button
                                type="button"
                                onClick={() =>
                                  void resetImageSlot(
                                    'home-hero-banner',
                                    'Foto Latar Belakang Beranda'
                                  )
                                }
                                className="px-2 py-1.5 rounded-lg border border-[#B85D38]/35 text-[#B85D38] dark:text-[#F09A79] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                      <input
                        id="own-bg-url"
                        type="url"
                        value={heroBgUrl.startsWith('https://') ? heroBgUrl : ''}
                        onChange={(e) => setHeroBgUrl(e.target.value)}
                        placeholder="Atau tempel URL HTTPS latar belakang..."
                        className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-[#0D110F]/80 border border-black/10 dark:border-white/12 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-black/8 dark:border-white/10 flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl border border-black/12 dark:border-white/15 text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-5 py-2.5 rounded-full bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#041A12] text-xs font-medium shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {saving ? 'Menyimpan...' : 'Simpan Permanen ke Cloud'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
};
