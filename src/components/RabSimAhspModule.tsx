import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Building2,
  Calculator,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Database,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Hammer,
  ImagePlus,
  Info,
  Layers,
  Leaf,
  Lock,
  LogIn,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Thermometer,
  Trash2,
  TrendingUp,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { GlassyLiquidTabs, type GlassyTabItem } from './GlassyLiquidTabs';
import { CurtainReveal } from './CurtainReveal';
import { handleGlassSpecularMove, type CurtainDirection } from '../utils/curtainReveal';
import { ImageLoadingSkeleton, LoadingImage } from './LoadingImage';

const RabCostDonutChartPanel = lazy(() => import('./RabCostDonutChartPanel'));
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeAhspBreakdown,
  DEFAULT_RAB_FLOORS,
  formatIdr,
  getAhspComponentPrice,
  getCitiesForProvince,
  getCityAhspById,
  getDivisionById,
  getHsbPerM2,
  getHsdUnitPrice,
  getHsdVendorInfo,
  HSB_PROTOTYPES,
  HSD_CATALOG,
  HSPK_ITEMS,
  INDONESIA_CITY_AHSP_LIST,
  INDONESIA_ISLAND_GROUPS,
  RAB_CONCRETE_SUBGROUPS,
  RAB_DIVISIONS,
  RAB_REGION_LIST,
  RAB_REGIONS,
  resolveConcreteSubGroup,
  resolveDivisionForItem,
  type HsbPrototypeItem,
  type HsdCatalogItem,
  type HsdCategory,
  type HspkWorkItem,
  type IndonesiaIslandGroup,
  type RabCityAhspProfile,
  type RabConcreteSubGroup,
  type RabDivisionId,
  type RabRegionKey,
} from '../data/rabAhspData';
import {
  computeProjectTkdnSummary,
  exportOfficial9SheetRabExcel,
  exportProject13DivisionsExcel,
  exportRabAuditExcelXlsx,
  type AhspOverrideAuditEntry,
  type RabBoqLineItem,
  type RabProjectMasterData,
} from '../utils/rabExcelExport';
import {
  buildDefaultDivisionSchedule,
  createBlankDailyReport,
  type DailyFieldReportRecord,
  type DivisionScheduleWindow,
} from '../types/rabFieldOps';
import {
  APPS_SCRIPT_WEBHOOK_URL,
  logCalculatorSubmissionToAdminDb,
  syncToGoogleSheets,
  type CalculatorSubmissionRecord,
  type GoogleSheetAuditEventType,
} from '../utils/ottvSync';
import {
  recordSilentActivityAudit,
  type ActivityAuditLogRecord,
} from '../utils/silentAuditLog';
import type { ActiveSessionRecord, BlockedUserRecord } from '../utils/sessionPresence';
import {
  buildGreenBuildingEnvelopeBoq,
  createDefaultEnvelopeRabSync,
  mapSniCityToRabRegion,
  type EnvelopeRabSyncData,
} from '../utils/envelopeRabSync';
import { AdminImageEditTrigger, useCustomImages } from './AdminEditableImage';
const RabKurvaSModule = lazy(() =>
  import('./RabKurvaSModule').then((m) => ({ default: m.RabKurvaSModule }))
);
const RabDailyReportModule = lazy(() =>
  import('./RabDailyReportModule').then((m) => ({ default: m.RabDailyReportModule }))
);
const RabExecutivePdfModal = lazy(() =>
  import('./RabExecutivePdfModal').then((m) => ({ default: m.RabExecutivePdfModal }))
);

type RabSubModule =
  | 'hsb'
  | 'hspk'
  | 'hsd'
  | 'rab_green'
  | 'rab_blank'
  | 'kurva_s'
  | 'daily_report'
  | 'admin';

export interface RabActivityLog {
  id: string;
  eventType: GoogleSheetAuditEventType;
  timestamp: string;
  userEmail: string;
  summary: string;
  syncedToSheet: boolean;
}

interface RabSimAhspModuleProps {
  userUid: string | null;
  userEmail: string | null;
  userName: string | null;
  userPhotoUrl?: string | null;
  isSignedIn: boolean;
  isVerifiedAdmin: boolean;
  activeSessions: ActiveSessionRecord[];
  blockedUsers: BlockedUserRecord[];
  calculatorSubmissions: CalculatorSubmissionRecord[];
  envelopeRabSync?: EnvelopeRabSyncData | null;
  preferredSubTab?:
    | 'hsb'
    | 'hspk'
    | 'hsd'
    | 'rab_green'
    | 'rab_blank'
    | 'kurva_s'
    | 'daily_report'
    | null;
  onClearPreferredSubTab?: () => void;
  onNavigateToLab?: (mod: 'ottv' | 'rttv') => void;
  onOpenAuth: () => void;
  onRequireAuthForExport: (label: string) => boolean;
  onBlockUser: (session: ActiveSessionRecord, reason: string) => Promise<void>;
  onUnblockUser: (blocked: BlockedUserRecord) => Promise<void>;
  onOpenOwnerModal: () => void;
  onNotify: (title: string, msg: string) => void;
  pendingAuditLoad?: ActivityAuditLogRecord | null;
  onConsumeAuditLoad?: () => void;
}

export const GOOGLE_CLIENT_ID =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_CLIENT_ID
    ? String(import.meta.env.VITE_GOOGLE_CLIENT_ID)
    : 'FIREBASE_GOOGLE_AUTH_CONFIGURED';

function evaluateBoqAudit(
  items: RabBoqLineItem[],
  buildingAreaM2: number,
  prototype: HsbPrototypeItem,
  region: RabRegionKey,
  cityProfile?: RabCityAhspProfile,
  floorList: string[] = DEFAULT_RAB_FLOORS
) {
  let subtotalHps = 0;
  let subtotalContract = 0;
  let subtotalAudit = 0;
  let markupFlagCount = 0;

  const normalizedLines = items.map((line) => {
    const resolvedDiv = resolveDivisionForItem({
      division: line.division,
      category: line.category,
      name: line.name,
    });
    const normalizedFloor = line.floor?.trim() || resolvedDiv.defaultFloor || 'Lantai 1';
    const concreteSubGroup =
      resolvedDiv.id === 'div-4'
        ? resolveConcreteSubGroup({
            concreteSubGroup: line.concreteSubGroup,
            name: line.name,
          })
        : undefined;

    const totalHps = line.volumeHps * line.unitPriceHps;
    const totalContract = line.volumeHps * line.contractUnitPrice;
    const totalAudit = line.auditPhysicalVolume * line.contractUnitPrice;
    const markupPct =
      line.unitPriceHps > 0
        ? ((line.contractUnitPrice - line.unitPriceHps) / line.unitPriceHps) * 100
        : 0;
    const isMarkupFlag = markupPct > 10;
    if (isMarkupFlag) markupFlagCount++;

    subtotalHps += totalHps;
    subtotalContract += totalContract;
    subtotalAudit += totalAudit;

    return {
      ...line,
      division: resolvedDiv.id,
      category: resolvedDiv.label,
      concreteSubGroup,
      floor: normalizedFloor,
      totalHps,
      totalContract,
      totalAudit,
      markupPct,
      isMarkupFlag,
      contractVsAuditDiff: totalContract - totalAudit,
    };
  });

  const evaluatedLines = normalizedLines.map((line) => ({
    ...line,
    weightPctHps: subtotalHps > 0 ? (line.totalHps / subtotalHps) * 100 : 0,
    weightPctContract: subtotalContract > 0 ? (line.totalContract / subtotalContract) * 100 : 0,
  }));

  // Strict 13-Division Summary (Divisi I to XIII)
  const divisionSummaries = RAB_DIVISIONS.map((divMeta) => {
    const matched = evaluatedLines.filter((l) => l.division === divMeta.id);
    const divSubHps = matched.reduce((s, l) => s + l.totalHps, 0);
    const divSubContract = matched.reduce((s, l) => s + l.totalContract, 0);
    return {
      division: divMeta,
      itemCount: matched.length,
      subtotalHps: divSubHps,
      subtotalContract: divSubContract,
      weightPctHps: subtotalHps > 0 ? (divSubHps / subtotalHps) * 100 : 0,
      weightPctContract: subtotalContract > 0 ? (divSubContract / subtotalContract) * 100 : 0,
    };
  });

  // Per-Floor Summary (Pondasi, Lantai 1, Lantai 2, Lantai Atap, Halaman, + custom floors)
  const allFloors = Array.from(
    new Set([...floorList, ...evaluatedLines.map((l) => l.floor)])
  );
  const floorSummaries = allFloors.map((fl) => {
    const matched = evaluatedLines.filter((l) => l.floor === fl);
    const flSubHps = matched.reduce((s, l) => s + l.totalHps, 0);
    const flSubContract = matched.reduce((s, l) => s + l.totalContract, 0);
    return {
      floor: fl,
      itemCount: matched.length,
      subtotalHps: flSubHps,
      subtotalContract: flSubContract,
      weightPctHps: subtotalHps > 0 ? (flSubHps / subtotalHps) * 100 : 0,
      weightPctContract: subtotalContract > 0 ? (flSubContract / subtotalContract) * 100 : 0,
    };
  });

  const ppnHps = subtotalHps * 0.11;
  const grandHps = subtotalHps + ppnHps;
  const roundedGrandHps = Math.round(grandHps / 1000) * 1000;
  const grandContract = subtotalContract * 1.11;
  const grandAudit = subtotalAudit * 1.11;
  const safeArea = Math.max(1, buildingAreaM2);
  const costPerM2Hps = grandHps / safeArea;
  const costPerM2Contract = grandContract / safeArea;
  const costPerM2Audit = grandAudit / safeArea;
  const hsbCeiling = getHsbPerM2(prototype, region, cityProfile);
  const isOverHsbgn = costPerM2Contract > hsbCeiling;
  const hsbDeltaPct = ((costPerM2Contract - hsbCeiling) / hsbCeiling) * 100;

  return {
    evaluatedLines,
    divisionSummaries,
    floorSummaries,
    subtotalHps,
    ppnHps,
    subtotalContract,
    subtotalAudit,
    grandHps,
    roundedGrandHps,
    grandContract,
    grandAudit,
    costPerM2Hps,
    costPerM2Contract,
    costPerM2Audit,
    hsbCeiling,
    isOverHsbgn,
    hsbDeltaPct,
    markupFlagCount,
    auditSavingOrFinding: grandContract - grandAudit,
  };
}

export const RabSimAhspModule: React.FC<RabSimAhspModuleProps> = ({
  userUid,
  userEmail,
  userName,
  userPhotoUrl,
  isSignedIn,
  isVerifiedAdmin,
  activeSessions,
  blockedUsers,
  calculatorSubmissions,
  envelopeRabSync,
  preferredSubTab = null,
  onClearPreferredSubTab,
  onNavigateToLab,
  onOpenAuth,
  onRequireAuthForExport,
  onBlockUser,
  onUnblockUser,
  onOpenOwnerModal,
  onNotify,
  pendingAuditLoad = null,
  onConsumeAuditLoad,
}) => {
  const { resolveImage, isAdmin, imagesSettled } = useCustomImages();
  const activeEnvelopeSync = useMemo(
    () => envelopeRabSync || createDefaultEnvelopeRabSync(),
    [envelopeRabSync]
  );

  const [subTab, setSubTab] = useState<RabSubModule>(() => preferredSubTab || 'rab_blank');
  const [rabCurtainDir, setRabCurtainDir] = useState<CurtainDirection>('center');
  const [region, setRegion] = useState<RabRegionKey>('dki_jakarta');
  const [cityId, setCityId] = useState<string>('kota-jakarta-pusat');
  const [islandFilter, setIslandFilter] = useState<'Semua' | IndonesiaIslandGroup>('Semua');
  const [overheadPct, setOverheadPct] = useState<number>(10);
  const [showAuditMode, setShowAuditMode] = useState<boolean>(false);
  const [showMasterDrawer, setShowMasterDrawer] = useState<boolean>(false);

  // Sheet M (Master Data Proyek & Kontrak)
  const [masterData, setMasterData] = useState<
    Omit<RabProjectMasterData, 'namaPekerjaan' | 'kabupaten' | 'provinsi' | 'overheadPct'>
  >({
    tahunAnggaran: '2026',
    ppk: '',
    nipPpk: '',
    pelaksana: '',
    noSuratPerjanjian: '',
    paketPekerjaan: '',
    tanggalKontrak: '',
    noSpk: '',
    pengawas: '',
  });

  const provinceCities = useMemo(() => getCitiesForProvince(region), [region]);
  const activeCityProfile = useMemo(() => getCityAhspById(cityId, region), [cityId, region]);

  // Quick-add search & inline Back Up Volume (Sheet V: P x L x T)
  const [quickHspkSearch, setQuickHspkSearch] = useState<string>('');
  const [useDimCalc, setUseDimCalc] = useState<boolean>(false);
  const [dimP, setDimP] = useState<number>(0);
  const [dimL, setDimL] = useState<number>(0);
  const [dimT, setDimT] = useState<number>(0);
  const [dimJml, setDimJml] = useState<number>(1);
  const [dimDeduct, setDimDeduct] = useState<number>(0);
  const [dimNote, setDimNote] = useState<string>('');
  const [editingVolRowId, setEditingVolRowId] = useState<string | null>(null);

  useEffect(() => {
    if (preferredSubTab) {
      setSubTab(preferredSubTab);
      onClearPreferredSubTab?.();
    }
  }, [preferredSubTab, onClearPreferredSubTab]);

  const signedUser = useMemo(() => {
    if (isSignedIn && userEmail) {
      return {
        name: userName || userEmail.split('@')[0],
        email: userEmail,
        photoUrl: userPhotoUrl || null,
      };
    }
    return null;
  }, [isSignedIn, userEmail, userName, userPhotoUrl]);

  // Modul 1: HSB Modal & Quick Calc
  const [selectedHsb, setSelectedHsb] = useState<HsbPrototypeItem | null>(null);
  const [hsbModalArea, setHsbModalArea] = useState<number>(1200);
  const [hsbModalFloors, setHsbModalFloors] = useState<number>(4);

  // Modul 2: HSPK Search, Filter, Modal Analisa AHSP & Coefficient Override Lock
  const [hspkSearch, setHspkSearch] = useState('');
  const [hspkCategory, setHspkCategory] = useState<string>('Semua');
  const [selectedHspk, setSelectedHspk] = useState<HspkWorkItem | null>(null);
  const [coefOverrides, setCoefOverrides] = useState<Record<string, number>>({});
  const [unlockEditMode, setUnlockEditMode] = useState(false);
  const [draftCoefs, setDraftCoefs] = useState<Record<string, string>>({});
  const [justificationText, setJustificationText] = useState('');
  const [overrideLogs, setOverrideLogs] = useState<AhspOverrideAuditEntry[]>([]);

  // Modul 3: HSD Catalog Search, Category & Vendor Detail Modal
  const [hsdSearch, setHsdSearch] = useState('');
  const [hsdCategory, setHsdCategory] = useState<'Semua' | HsdCategory>('Semua');
  const [selectedHsd, setSelectedHsd] = useState<HsdCatalogItem | null>(null);

  // Modul 4: RAB GREEN BUILDING (AUTO-SYNC OTTV & RTTV — TERPISAH)
  const [gbProjectName, setGbProjectName] = useState(
    () => `RAB Selubung Green Building — ${activeEnvelopeSync.city}`
  );
  const [gbPrototypeId, setGbPrototypeId] = useState<string>('hsb-green-lab');
  const [gbBuildingArea, setGbBuildingArea] = useState<number>(() =>
    Math.max(100, Math.round(activeEnvelopeSync.totalFacadeAreaM2 + activeEnvelopeSync.totalRoofAreaM2))
  );
  const [gbFloorCount, setGbFloorCount] = useState<number>(3);
  const [gbAutoSync, setGbAutoSync] = useState<boolean>(true);
  const [gbBoqItems, setGbBoqItems] = useState<RabBoqLineItem[]>(() =>
    buildGreenBuildingEnvelopeBoq(
      activeEnvelopeSync,
      'dki_jakarta',
      undefined,
      getCityAhspById('kota-jakarta-pusat', 'dki_jakarta'),
      10
    )
  );
  const [gbAddHspkId, setGbAddHspkId] = useState<string>('hspk-gb-01');
  const [gbAddVol, setGbAddVol] = useState<number>(50);
  const [gbAddFloor, setGbAddFloor] = useState<string>('Lantai 1');
  const [gbFloorFilter, setGbFloorFilter] = useState<string>('Semua');
  const [savingGbRab, setSavingGbRab] = useState(false);

  // Modul 5: RAB KOSONGAN DARI AWAL (MULAI 0 ITEM — TERPISAH 100%)
  const [blankProjectName, setBlankProjectName] = useState('');
  const [blankPrototypeId, setBlankPrototypeId] = useState<string>(HSB_PROTOTYPES[0].id);
  const [blankBuildingArea, setBlankBuildingArea] = useState<number>(200);
  const [blankFloorCount, setBlankFloorCount] = useState<number>(2);
  const [blankBoqItems, setBlankBoqItems] = useState<RabBoqLineItem[]>([]);
  const [blankAddHspkId, setBlankAddHspkId] = useState<string>(HSPK_ITEMS[4].id);
  const [blankAddVol, setBlankAddVol] = useState<number>(30);
  const [showManualRowForm, setShowManualRowForm] = useState<boolean>(false);
  const [manualCode, setManualCode] = useState('MNL.01');
  const [manualName, setManualName] = useState('');
  const [manualDivision, setManualDivision] = useState<RabDivisionId>('div-13');
  const [manualConcreteSub, setManualConcreteSub] = useState<RabConcreteSubGroup>('Kolom');
  const [manualUnit, setManualUnit] = useState('m²');
  const [manualVol, setManualVol] = useState<number>(10);
  const [manualHpsPrice, setManualHpsPrice] = useState<number>(250000);
  const [manualContractPrice, setManualContractPrice] = useState<number>(255000);
  const [savingBlankRab, setSavingBlankRab] = useState(false);

  // Pemisahan Per Lantai + Pengelompokan 13 Divisi WBS
  const [floors, setFloors] = useState<string[]>(() => [...DEFAULT_RAB_FLOORS]);
  const [selectedAddFloor, setSelectedAddFloor] = useState<string>('Lantai 1');
  const [activeFloorFilter, setActiveFloorFilter] = useState<string>('Semua');
  const [showAddFloorInput, setShowAddFloorInput] = useState<boolean>(false);
  const [newFloorName, setNewFloorName] = useState<string>('');
  const [quickDivisionFilter, setQuickDivisionFilter] = useState<'Semua' | RabDivisionId>('Semua');
  const [groupViewMode, setGroupViewMode] = useState<'division' | 'floor'>('division');
  const [collapsedDivisions, setCollapsedDivisions] = useState<Record<string, boolean>>({});

  // Jadwal Kurva S & Laporan Harian Lapangan (Terintegrasi Real-Time)
  const [kurvaTotalWeeks, setKurvaTotalWeeks] = useState<number>(16);
  const [scheduleWindows, setScheduleWindows] = useState<
    Record<RabDivisionId, DivisionScheduleWindow>
  >(() => buildDefaultDivisionSchedule(16));
  const [dailyReports, setDailyReports] = useState<DailyFieldReportRecord[]>(() => [
    createBlankDailyReport(new Date().toISOString().slice(0, 10), 1, 1),
  ]);
  const [fieldOpsSource, setFieldOpsSource] = useState<'blank' | 'green'>('blank');

  const handleChangeKurvaWeeks = (nextWeeks: number) => {
    const clamped = Math.max(4, Math.min(52, Math.round(nextWeeks) || 16));
    setKurvaTotalWeeks(clamped);
    setScheduleWindows(buildDefaultDivisionSchedule(clamped));
  };

  const handleAddFloor = () => {
    const clean = newFloorName.trim();
    if (!clean) return;
    if (floors.some((f) => f.toLowerCase() === clean.toLowerCase())) {
      onNotify('Lantai Sudah Ada', `"${clean}" sudah tersedia pada daftar lantai/zona.`);
      setSelectedAddFloor(
        floors.find((f) => f.toLowerCase() === clean.toLowerCase()) || clean
      );
      setNewFloorName('');
      setShowAddFloorInput(false);
      return;
    }
    setFloors((prev) => [...prev, clean]);
    setSelectedAddFloor(clean);
    setNewFloorName('');
    setShowAddFloorInput(false);
    onNotify('Lantai Ditambahkan', `"${clean}" ditambahkan dan siap dipilih untuk item pekerjaan.`);
  };

  // Auto-refresh Green Building RAB whenever live OTTV/RTTV or city/overhead/overrides change (if auto-sync active)
  useEffect(() => {
    if (!gbAutoSync) return;
    setGbBoqItems(
      buildGreenBuildingEnvelopeBoq(
        activeEnvelopeSync,
        region,
        coefOverrides,
        activeCityProfile,
        overheadPct
      )
    );
    setGbBuildingArea(
      Math.max(100, Math.round(activeEnvelopeSync.totalFacadeAreaM2 + activeEnvelopeSync.totalRoofAreaM2))
    );
  }, [activeEnvelopeSync, region, activeCityProfile, overheadPct, coefOverrides, gbAutoSync]);

  // Background Webhook & Activity Audit Log
  const [webhookUrlOverride, setWebhookUrlOverride] = useState<string>(APPS_SCRIPT_WEBHOOK_URL);
  const [activityLogs, setActivityLogs] = useState<RabActivityLog[]>(() => [
    {
      id: 'log-init',
      eventType: 'SAVE_RAB',
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      userEmail: 'system@sim-ahsp.id',
      summary:
        'Dataset acuan nasional Permen PUPR 8/2023 & SE DJBK 47/2026 (38 Provinsi & 65+ Kota/Kabupaten Indonesia) dimuat.',
      syncedToSheet: false,
    },
  ]);

  const activeRegionMeta = RAB_REGIONS[region];
  const gbPrototype =
    HSB_PROTOTYPES.find((p) => p.id === gbPrototypeId) || HSB_PROTOTYPES[4] || HSB_PROTOTYPES[0];
  const blankPrototype =
    HSB_PROTOTYPES.find((p) => p.id === blankPrototypeId) || HSB_PROTOTYPES[0];

  const groupedRegions = useMemo(() => {
    const groups =
      islandFilter === 'Semua' ? INDONESIA_ISLAND_GROUPS : ([islandFilter] as IndonesiaIslandGroup[]);
    return groups.map((island) => ({
      island,
      provinces: RAB_REGION_LIST.filter((r) => r.island === island),
    }));
  }, [islandFilter]);

  const quickFilteredHspk = useMemo(() => {
    const q = quickHspkSearch.trim().toLowerCase();
    return HSPK_ITEMS.filter((h) => {
      const matchDiv = quickDivisionFilter === 'Semua' || h.division === quickDivisionFilter;
      const matchQ =
        !q ||
        h.code.toLowerCase().includes(q) ||
        h.name.toLowerCase().includes(q) ||
        h.category.toLowerCase().includes(q) ||
        (h.concreteSubGroup || '').toLowerCase().includes(q);
      return matchDiv && matchQ;
    });
  }, [quickHspkSearch, quickDivisionFilter]);

  const computedDimVolume = useMemo(() => {
    const hasDims = dimP > 0 || dimL > 0 || dimT > 0;
    if (!hasDims) return Math.max(0.1, blankAddVol);
    const p = dimP > 0 ? dimP : 1;
    const l = dimL > 0 ? dimL : 1;
    const t = dimT > 0 ? dimT : 1;
    const jml = Math.max(1, dimJml || 1);
    const ded = Math.max(0, dimDeduct || 0);
    return Number(Math.max(0.1, p * l * t * jml - ded).toFixed(3));
  }, [dimP, dimL, dimT, dimJml, dimDeduct, blankAddVol]);

  const recordAuditEvent = async (
    eventType: GoogleSheetAuditEventType,
    summary: string,
    payload: Record<string, unknown>
  ) => {
    const res = await syncToGoogleSheets(eventType, payload, webhookUrlOverride);
    const entry: RabActivityLog = {
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      eventType,
      timestamp: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      userEmail: signedUser?.email || 'tamu@sim-ahsp.id',
      summary,
      syncedToSheet: res.dispatched,
    };
    setActivityLogs((prev) => [entry, ...prev].slice(0, 40));
  };

  const repriceLinesForLocation = (
    lines: RabBoqLineItem[],
    nextRegion: RabRegionKey,
    nextCity: RabCityAhspProfile,
    nextOverhead: number
  ): RabBoqLineItem[] =>
    lines.map((line) => {
      const hspk = HSPK_ITEMS.find((h) => h.id === line.hspkId);
      if (!hspk) return line;
      const nextCalc = computeAhspBreakdown(hspk, nextRegion, coefOverrides, nextCity, nextOverhead);
      const ratio = line.unitPriceHps > 0 ? line.contractUnitPrice / line.unitPriceHps : 1.02;
      return {
        ...line,
        unitPriceHps: nextCalc.hargaSatuanPekerjaan,
        contractUnitPrice: Math.round(nextCalc.hargaSatuanPekerjaan * ratio),
      };
    });

  const handleSwitchRegion = (nextRegion: RabRegionKey) => {
    const defaultCity = getCitiesForProvince(nextRegion)[0];
    setRegion(nextRegion);
    setCityId(defaultCity.id);
    if (!gbAutoSync) {
      setGbBoqItems((prev) => repriceLinesForLocation(prev, nextRegion, defaultCity, overheadPct));
    }
    setBlankBoqItems((prev) => repriceLinesForLocation(prev, nextRegion, defaultCity, overheadPct));
  };

  const handleSwitchCity = (nextCityId: string) => {
    const found =
      INDONESIA_CITY_AHSP_LIST.find((c) => c.id === nextCityId) ||
      getCitiesForProvince(region)[0];
    setRegion(found.regionKey);
    setCityId(found.id);
    if (!gbAutoSync) {
      setGbBoqItems((prev) => repriceLinesForLocation(prev, found.regionKey, found, overheadPct));
    }
    setBlankBoqItems((prev) => repriceLinesForLocation(prev, found.regionKey, found, overheadPct));
  };

  const handleChangeOverhead = (nextOv: number) => {
    const clean = Math.max(0, Math.min(25, nextOv));
    setOverheadPct(clean);
    if (!gbAutoSync) {
      setGbBoqItems((prev) => repriceLinesForLocation(prev, region, activeCityProfile, clean));
    }
    setBlankBoqItems((prev) => repriceLinesForLocation(prev, region, activeCityProfile, clean));
  };

  // Filtered HSPK list (ordered by 13 Divisions)
  const hspkCategories = useMemo(
    () => ['Semua', ...RAB_DIVISIONS.map((d) => d.label)],
    []
  );

  const filteredHspk = useMemo(() => {
    const q = hspkSearch.trim().toLowerCase();
    return HSPK_ITEMS.filter((item) => {
      const matchCat = hspkCategory === 'Semua' || item.category === hspkCategory;
      const matchQ =
        !q ||
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.concreteSubGroup || '').toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [hspkSearch, hspkCategory]);

  // Filtered HSD catalog
  const filteredHsd = useMemo(() => {
    const q = hsdSearch.trim().toLowerCase();
    return HSD_CATALOG.filter((item) => {
      const vendor = getHsdVendorInfo(item, region, activeCityProfile);
      const matchCat = hsdCategory === 'Semua' || item.category === hsdCategory;
      const matchQ =
        !q ||
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.sniSpec.toLowerCase().includes(q) ||
        vendor.name.toLowerCase().includes(q) ||
        vendor.district.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [hsdSearch, hsdCategory, region, activeCityProfile]);

  // Open HSPK AHSP Modal
  const openHspkModal = (item: HspkWorkItem) => {
    setSelectedHspk(item);
    setUnlockEditMode(false);
    setJustificationText('');
    const drafts: Record<string, string> = {};
    item.components.forEach((c) => {
      const k = `${item.id}:${c.id}`;
      drafts[k] = String(k in coefOverrides ? coefOverrides[k] : c.coef);
    });
    setDraftCoefs(drafts);
  };

  // Save AHSP Coefficient Override (REQUIRES Technical Justification!)
  const handleSaveAhspOverride = () => {
    if (!selectedHspk) return;
    if (justificationText.trim().length < 10) {
      onNotify(
        'Justifikasi Teknis Wajib Diisi',
        'Sesuai SE Dirjen Bina Konstruksi No. 47/SE/DK/2026, perubahan koefisien AHSP wajib menyertakan alasan teknis minimal 10 karakter.'
      );
      return;
    }

    const nextOverrides = { ...coefOverrides };
    const newEntries: AhspOverrideAuditEntry[] = [];
    const nowIso = new Date().toISOString();

    selectedHspk.components.forEach((comp) => {
      const k = `${selectedHspk.id}:${comp.id}`;
      const oldVal = k in coefOverrides ? coefOverrides[k] : comp.coef;
      const parsed = Number(draftCoefs[k]);
      if (Number.isFinite(parsed) && parsed > 0 && Math.abs(parsed - oldVal) > 0.00001) {
        nextOverrides[k] = Number(parsed.toFixed(4));
        newEntries.push({
          id: `ovr_${Date.now()}_${comp.id}`,
          timestampIso: nowIso,
          userEmail: signedUser?.email || 'tamu@sim-ahsp.id',
          hspkCode: selectedHspk.code,
          hspkName: selectedHspk.name,
          componentCode: comp.code,
          componentName: comp.name,
          oldCoef: oldVal,
          newCoef: Number(parsed.toFixed(4)),
          justification: justificationText.trim(),
        });
      }
    });

    if (newEntries.length === 0) {
      onNotify('Tidak Ada Perubahan', 'Ubah minimal satu nilai koefisien sebelum menyimpan override.');
      return;
    }

    setCoefOverrides(nextOverrides);
    setOverrideLogs((prev) => [...newEntries, ...prev]);

    const updatedCalc = computeAhspBreakdown(
      selectedHspk,
      region,
      nextOverrides,
      activeCityProfile,
      overheadPct
    );
    const applyPriceUpdate = (prev: RabBoqLineItem[]) =>
      prev.map((line) =>
        line.hspkId === selectedHspk.id
          ? { ...line, unitPriceHps: updatedCalc.hargaSatuanPekerjaan }
          : line
      );
    setGbBoqItems(applyPriceUpdate);
    setBlankBoqItems(applyPriceUpdate);

    void recordAuditEvent(
      'OVERRIDE_KOEFISIEN',
      `Override ${newEntries.length} koefisien pada ${selectedHspk.code} (${selectedHspk.name.slice(0, 32)}...) — "${justificationText.trim()}"`,
      {
        hspkCode: selectedHspk.code,
        region,
        city: activeCityProfile.city,
        province: activeRegionMeta.province,
        changes: newEntries,
        userEmail: signedUser?.email || 'tamu@sim-ahsp.id',
      }
    );

    setUnlockEditMode(false);
    setJustificationText('');
    onNotify(
      'Override Koefisien AHSP Tercatat',
      `Harga satuan ${selectedHspk.code} (${activeCityProfile.city}) diperbarui menjadi ${formatIdr(updatedCalc.hargaSatuanPekerjaan)}/${selectedHspk.unit}.`
    );
  };

  // Add HSPK item into target RAB workspace ('green' or 'blank') with optional Sheet V dimensions & Floor
  const handleAddHspkToBoq = (
    hspk: HspkWorkItem,
    volume = 30,
    target: 'green' | 'blank' = 'blank',
    dimBackup?: {
      volLength?: number;
      volWidth?: number;
      volHeight?: number;
      volCount?: number;
      volDeduction?: number;
      volSketchNote?: string;
    },
    floorOverride?: string
  ) => {
    const calc = computeAhspBreakdown(hspk, region, coefOverrides, activeCityProfile, overheadPct);
    const cleanVol = Number(Math.max(0.1, volume).toFixed(3));
    const divMeta = getDivisionById(hspk.division);
    const assignedFloor =
      floorOverride || (target === 'blank' ? selectedAddFloor : divMeta.defaultFloor);
    const nextItem: RabBoqLineItem = {
      id: `boq_${target}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      hspkId: hspk.id,
      code: hspk.code,
      name: hspk.name,
      spec: hspk.components.find((c) => c.group === 'B_BAHAN')?.sniSpec || 'Sesuai SNI & RKS',
      category: divMeta.label,
      division: hspk.division,
      concreteSubGroup: hspk.concreteSubGroup,
      floor: assignedFloor,
      unit: hspk.unit,
      volumeHps: cleanVol,
      unitPriceHps: calc.hargaSatuanPekerjaan,
      contractUnitPrice: Math.round(calc.hargaSatuanPekerjaan * 1.02),
      auditPhysicalVolume: cleanVol,
      ...(dimBackup || {}),
    };
    if (target === 'green') {
      setGbAutoSync(false);
      setGbBoqItems((prev) => [...prev, nextItem]);
      onNotify(
        'Ditambahkan ke Estimasi Biaya Selubung',
        `${hspk.code} (${cleanVol} ${hspk.unit} · ${assignedFloor}) masuk ke BoQ.`
      );
    } else {
      setBlankBoqItems((prev) => [...prev, nextItem]);
      onNotify(
        'Pekerjaan Ditambahkan ke RAB',
        `${hspk.code} (${cleanVol} ${hspk.unit} · ${assignedFloor} · ${divMeta.shortName}) masuk ke RAB.`
      );
    }
  };

  // Load 1-Click Complete 13-Division + 5 Beton Sub-Groups Sample Package across Floors
  const handleLoadSample13Divisions = () => {
    const blueprint: { id: string; vol: number; floor: string }[] = [
      // Divisi I: Persiapan
      { id: 'hspk-01', vol: 64, floor: 'Pondasi' },
      { id: 'hspk-21', vol: 1, floor: 'Halaman' },
      // Divisi II: Tanah
      { id: 'hspk-02', vol: 48, floor: 'Pondasi' },
      { id: 'hspk-03', vol: 14, floor: 'Pondasi' },
      { id: 'hspk-22', vol: 18, floor: 'Pondasi' },
      // Divisi III: Pondasi
      { id: 'hspk-04', vol: 26, floor: 'Pondasi' },
      { id: 'hspk-23', vol: 16, floor: 'Pondasi' },
      // Divisi IV: Beton — 5 Sub-Kelompok Lengkap (Pelat/Plat, Lantai, Kolom, Balok, Tangga)
      { id: 'hspk-25', vol: 10.5, floor: 'Lantai 1' }, // IV.B Lantai (Lantai Kerja / Rabat)
      { id: 'hspk-05', vol: 14.4, floor: 'Lantai 1' }, // IV.C Kolom Lt 1
      { id: 'hspk-06', vol: 1850, floor: 'Lantai 1' }, // IV.C Pembesian Kolom
      { id: 'hspk-07', vol: 120, floor: 'Lantai 1' }, // IV.C Bekisting Kolom
      { id: 'hspk-26', vol: 12.8, floor: 'Lantai 2' }, // IV.D Balok
      { id: 'hspk-24', vol: 16.5, floor: 'Lantai 2' }, // IV.A Pelat / Plat Lantai
      { id: 'hspk-27', vol: 4.8, floor: 'Lantai 1' }, // IV.E Tangga & Bordes
      { id: 'hspk-05', vol: 11.2, floor: 'Lantai 2' }, // IV.C Kolom Lt 2
      // Divisi V: Dinding
      { id: 'hspk-09', vol: 185, floor: 'Lantai 1' },
      { id: 'hspk-10', vol: 340, floor: 'Lantai 1' },
      { id: 'hspk-09', vol: 160, floor: 'Lantai 2' },
      { id: 'hspk-11', vol: 310, floor: 'Lantai 2' },
      // Divisi VI: Atap
      { id: 'hspk-15', vol: 145, floor: 'Lantai Atap' },
      { id: 'hspk-17', vol: 65, floor: 'Lantai Atap' },
      // Divisi VII: Plafond
      { id: 'hspk-13', vol: 115, floor: 'Lantai 1' },
      { id: 'hspk-13', vol: 115, floor: 'Lantai 2' },
      // Divisi VIII: Plumbing
      { id: 'hspk-18', vol: 84, floor: 'Lantai 1' },
      { id: 'hspk-28', vol: 4, floor: 'Lantai 2' },
      // Divisi IX: Elektrikal
      { id: 'hspk-19', vol: 28, floor: 'Lantai 1' },
      { id: 'hspk-19', vol: 24, floor: 'Lantai 2' },
      { id: 'hspk-29', vol: 2, floor: 'Lantai 1' },
      // Divisi X: Pengecatan
      { id: 'hspk-16', vol: 340, floor: 'Lantai 1' },
      { id: 'hspk-30', vol: 210, floor: 'Lantai 2' },
      // Divisi XI: Fasad
      { id: 'hspk-14', vol: 42, floor: 'Lantai 1' },
      { id: 'hspk-gb-01', vol: 36, floor: 'Lantai 2' },
      // Divisi XII: Halaman
      { id: 'hspk-31', vol: 95, floor: 'Halaman' },
      { id: 'hspk-32', vol: 44, floor: 'Halaman' },
      // Divisi XIII: Finishing
      { id: 'hspk-12', vol: 115, floor: 'Lantai 1' },
      { id: 'hspk-12', vol: 110, floor: 'Lantai 2' },
      { id: 'hspk-33', vol: 12, floor: 'Lantai 1' },
    ];

    const built: RabBoqLineItem[] = [];
    blueprint.forEach((entry, idx) => {
      const hspk = HSPK_ITEMS.find((h) => h.id === entry.id);
      if (!hspk) return;
      const calc = computeAhspBreakdown(hspk, region, coefOverrides, activeCityProfile, overheadPct);
      const divMeta = getDivisionById(hspk.division);
      built.push({
        id: `boq_sample_${idx}_${Date.now()}`,
        hspkId: hspk.id,
        code: hspk.code,
        name: hspk.name,
        spec: hspk.components.find((c) => c.group === 'B_BAHAN')?.sniSpec || 'Sesuai SNI & RKS',
        category: divMeta.label,
        division: hspk.division,
        concreteSubGroup: hspk.concreteSubGroup,
        floor: entry.floor,
        unit: hspk.unit,
        volumeHps: entry.vol,
        unitPriceHps: calc.hargaSatuanPekerjaan,
        contractUnitPrice: Math.round(calc.hargaSatuanPekerjaan * 1.02),
        auditPhysicalVolume: entry.vol,
      });
    });

    setBlankBoqItems(built);
    if (!blankProjectName.trim()) {
      setBlankProjectName(`Pembangunan Gedung 2 Lantai — ${activeCityProfile.city}`);
    }
    setActiveFloorFilter('Semua');
    setFieldOpsSource('blank');
    onNotify(
      'Paket Contoh Pekerjaan Dimuat',
      `${built.length} item pekerjaan lengkap Kelompok I–XIII, 5 Sub-Beton, & 5 Lantai/Zona siap dihitung dan dipantau di Kurva S.`
    );
  };

  // Compress & attach user-uploaded photo/sketch (PNG/JPG/WebP) to a specific RAB item for Section V PDF
  const handleUploadItemSketch = (
    targetList: 'blank' | 'green',
    itemId: string,
    file: File | undefined
  ) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      onNotify('Format Tidak Didukung', 'Unggah gambar berformat PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('Ukuran File Terlalu Besar', 'Maksimal ukuran foto atau sketsa adalah 5 MB.');
      return;
    }

    const applyImage = (dataUrl: string) => {
      if (targetList === 'blank') {
        setBlankBoqItems((prev) =>
          prev.map((it) =>
            it.id === itemId
              ? { ...it, customSketchImage: dataUrl, volSketchImageDataUrl: dataUrl }
              : it
          )
        );
      } else {
        setGbAutoSync(false);
        setGbBoqItems((prev) =>
          prev.map((it) =>
            it.id === itemId
              ? { ...it, customSketchImage: dataUrl, volSketchImageDataUrl: dataUrl }
              : it
          )
        );
      }
    };

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 720;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            applyImage(rawUrl);
            return;
          }
          const isPng = file.type === 'image/png';
          if (!isPng) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(img, 0, 0, w, h);
          const outUrl = isPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.86);
          applyImage(outUrl);
        } catch {
          applyImage(rawUrl);
        }
      };
      img.onerror = () => applyImage(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleClearItemSketch = (targetList: 'blank' | 'green', itemId: string) => {
    if (targetList === 'blank') {
      setBlankBoqItems((prev) =>
        prev.map((it) =>
          it.id === itemId
            ? { ...it, customSketchImage: undefined, volSketchImageDataUrl: undefined }
            : it
        )
      );
    } else {
      setGbAutoSync(false);
      setGbBoqItems((prev) =>
        prev.map((it) =>
          it.id === itemId
            ? { ...it, customSketchImage: undefined, volSketchImageDataUrl: undefined }
            : it
        )
      );
    }
  };

  // Add custom manual row into RAB Kosongan (Dari Awal)
  const handleAddManualBlankRow = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = manualName.trim();
    if (!cleanName) {
      onNotify('Uraian Wajib Diisi', 'Masukkan uraian pekerjaan sebelum menambahkan baris manual.');
      return;
    }
    const safeVol = Math.max(0.1, Number(manualVol) || 1);
    const safeHps = Math.max(0, Number(manualHpsPrice) || 0);
    const safeContract = Math.max(0, Number(manualContractPrice) || safeHps);
    const divMeta = getDivisionById(manualDivision);
    const nextItem: RabBoqLineItem = {
      id: `boq_manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      hspkId: 'manual-custom',
      code: manualCode.trim() || `MNL.${blankBoqItems.length + 1}`,
      name: cleanName,
      spec: 'Spesifikasi Kustom Proyek',
      category: divMeta.label,
      division: manualDivision,
      concreteSubGroup: manualDivision === 'div-4' ? manualConcreteSub : undefined,
      floor: selectedAddFloor,
      unit: manualUnit.trim() || 'm²',
      volumeHps: safeVol,
      unitPriceHps: safeHps,
      contractUnitPrice: safeContract,
      auditPhysicalVolume: safeVol,
    };
    setBlankBoqItems((prev) => [...prev, nextItem]);
    setManualName('');
    setManualCode(`MNL.${String(blankBoqItems.length + 2).padStart(2, '0')}`);
    onNotify(
      'Baris Manual Ditambahkan',
      `"${cleanName}" (${safeVol} ${nextItem.unit} · ${selectedAddFloor} · ${divMeta.shortName}) masuk ke RAB.`
    );
  };

  const handleResyncGreenFromLab = () => {
    setGbAutoSync(true);
    setGbBoqItems(
      buildGreenBuildingEnvelopeBoq(
        activeEnvelopeSync,
        region,
        coefOverrides,
        activeCityProfile,
        overheadPct
      )
    );
    setGbBuildingArea(
      Math.max(100, Math.round(activeEnvelopeSync.totalFacadeAreaM2 + activeEnvelopeSync.totalRoofAreaM2))
    );
    setGbProjectName(`RAB Selubung Green Building — ${activeEnvelopeSync.city}`);
    onNotify(
      'Disinkronkan dari OTTV & RTTV',
      `BoQ Selubung Green Building diperbarui otomatis (${activeCityProfile.city} · OTTV ${activeEnvelopeSync.ottvValue.toFixed(
        1
      )} W/m²).`
    );
  };

  // Independent 3-stage audit computations & Live TKDN estimates (strict 13-Division + Per-Floor)
  const gbRabAudit = useMemo(
    () => evaluateBoqAudit(gbBoqItems, gbBuildingArea, gbPrototype, region, activeCityProfile, floors),
    [gbBoqItems, gbBuildingArea, gbPrototype, region, activeCityProfile, floors]
  );

  const blankRabAudit = useMemo(
    () =>
      evaluateBoqAudit(blankBoqItems, blankBuildingArea, blankPrototype, region, activeCityProfile, floors),
    [blankBoqItems, blankBuildingArea, blankPrototype, region, activeCityProfile, floors]
  );

  const gbTkdnSummary = useMemo(
    () =>
      computeProjectTkdnSummary({
        items: gbBoqItems,
        region,
        cityProfile: activeCityProfile,
        coefOverrides,
      }),
    [gbBoqItems, region, activeCityProfile, coefOverrides]
  );

  const blankTkdnSummary = useMemo(
    () =>
      computeProjectTkdnSummary({
        items: blankBoqItems,
        region,
        cityProfile: activeCityProfile,
        coefOverrides,
      }),
    [blankBoqItems, region, activeCityProfile, coefOverrides]
  );

  const gbEnvelopeBreakdownChart = useMemo(() => {
    let wallTotal = 0;
    let glassTotal = 0;
    let shadingTotal = 0;
    let roofTotal = 0;
    let skylightTotal = 0;
    let otherTotal = 0;

    gbRabAudit.evaluatedLines.forEach((l) => {
      const n = l.name.toLowerCase();
      if (n.includes('skylight')) skylightTotal += l.totalContract;
      else if (n.includes('atap') || n.includes('rttv') || n.includes('waterproofing'))
        roofTotal += l.totalContract;
      else if (n.includes('peneduh') || n.includes('louver') || n.includes('shading'))
        shadingTotal += l.totalContract;
      else if (n.includes('kaca') || n.includes('glazing') || n.includes('stopray'))
        glassTotal += l.totalContract;
      else if (
        n.includes('dinding') ||
        n.includes('plester') ||
        n.includes('cat') ||
        n.includes('aac')
      )
        wallTotal += l.totalContract;
      else otherTotal += l.totalContract;
    });

    const rows = [
      { elemen: 'Dinding & Insulasi', BiayaJuta: Number((wallTotal / 1_000_000).toFixed(2)) },
      { elemen: 'Kaca Low-E', BiayaJuta: Number((glassTotal / 1_000_000).toFixed(2)) },
      { elemen: 'Peneduh / Louver', BiayaJuta: Number((shadingTotal / 1_000_000).toFixed(2)) },
      { elemen: 'Atap & Insulasi', BiayaJuta: Number((roofTotal / 1_000_000).toFixed(2)) },
      { elemen: 'Skylight Low-E', BiayaJuta: Number((skylightTotal / 1_000_000).toFixed(2)) },
    ];
    if (otherTotal > 0) {
      rows.push({ elemen: 'Item Tambahan', BiayaJuta: Number((otherTotal / 1_000_000).toFixed(2)) });
    }
    return rows.filter((r) => r.BiayaJuta > 0);
  }, [gbRabAudit.evaluatedLines]);

  const blankStageChartData = useMemo(
    () => [
      {
        tahap: 'HPS Standar',
        NilaiMiliar: Number((blankRabAudit.grandHps / 1_000_000_000).toFixed(3)),
        BiayaPerM2Juta: Number((blankRabAudit.costPerM2Hps / 1_000_000).toFixed(2)),
      },
      {
        tahap: 'Nilai Kontrak',
        NilaiMiliar: Number((blankRabAudit.grandContract / 1_000_000_000).toFixed(3)),
        BiayaPerM2Juta: Number((blankRabAudit.costPerM2Contract / 1_000_000).toFixed(2)),
      },
      {
        tahap: 'Audit Fisik',
        NilaiMiliar: Number((blankRabAudit.grandAudit / 1_000_000_000).toFixed(3)),
        BiayaPerM2Juta: Number((blankRabAudit.costPerM2Audit / 1_000_000).toFixed(2)),
      },
    ],
    [blankRabAudit]
  );

  // Unified Save Handler parameterized by workspace ('green' vs 'blank')
  const handleSaveWorkspaceRab = async (mode: 'green' | 'blank') => {
    const isGreen = mode === 'green';
    const items = isGreen ? gbBoqItems : blankBoqItems;
    const audit = isGreen ? gbRabAudit : blankRabAudit;
    const proto = isGreen ? gbPrototype : blankPrototype;
    const area = isGreen ? gbBuildingArea : blankBuildingArea;
    const floors = isGreen ? gbFloorCount : blankFloorCount;
    const pName =
      (isGreen ? gbProjectName : blankProjectName).trim() ||
      (isGreen ? 'Estimasi Biaya Selubung' : 'RAB Kosongan Manual');

    if (items.length === 0) {
      onNotify(
        'BoQ Masih Kosong',
        'Tambahkan minimal satu item pekerjaan sebelum menyimpan RAB.'
      );
      return;
    }

    if (isGreen) setSavingGbRab(true);
    else setSavingBlankRab(true);

    try {
      const modeTag = isGreen ? 'RAB GREEN BUILDING (OTTV/RTTV)' : 'RAB KOSONGAN (MANUAL)';
      const summary = `[${modeTag}] ${formatIdr(audit.grandContract)} (${formatIdr(
        audit.costPerM2Contract
      )}/m² · ${floors} Lt) · ${items.length} item`;

      if (isSignedIn && userUid) {
        await logCalculatorSubmissionToAdminDb({
          userId: userUid,
          userEmail: userEmail || 'pengguna@greenbuildinglab.id',
          userName: userName || 'Pengguna RAB',
          calcType: 'RAB',
          projectName: pName,
          city: `${activeRegionMeta.province} (${activeRegionMeta.label})`,
          typologyName: isGreen ? `Green Envelope · ${activeEnvelopeSync.typologyName}` : proto.name,
          primaryMetric: Math.round(audit.grandContract),
          targetMetric: Math.round(audit.hsbCeiling * area),
          pass: !audit.isOverHsbgn && audit.markupFlagCount === 0,
          activeFacadesCount: isGreen ? activeEnvelopeSync.activeFacadesCount : 0,
          totalAreaM2: area,
          summary,
          facadesPayload: JSON.stringify({
            rabMode: mode,
            region,
            province: activeRegionMeta.province,
            ikk: activeRegionMeta.ikk,
            prototypeCode: proto.code,
            buildingAreaM2: area,
            floors,
            grandHps: Math.round(audit.grandHps),
            grandContract: Math.round(audit.grandContract),
            grandAudit: Math.round(audit.grandAudit),
            markupFlagCount: audit.markupFlagCount,
            boqCount: items.length,
            ...(isGreen
              ? {
                  ottvValue: activeEnvelopeSync.ottvValue,
                  rttvValue: activeEnvelopeSync.rttvValue,
                  facadeAreaM2: activeEnvelopeSync.totalFacadeAreaM2,
                  roofAreaM2: activeEnvelopeSync.totalRoofAreaM2,
                }
              : {}),
          }),
        });
      }

      void recordSilentActivityAudit({
        actionType: 'SAVE_PROJECT',
        calcType: 'RAB',
        city: activeCityProfile.city,
        typologyName: `${isGreen ? 'RAB Selubung Hijau' : 'RAB Gedung'} · ${proto.name}`,
        areaM2: area,
        primaryMetric: Math.round(audit.grandHps),
        metricLabel: formatIdr(Math.round(audit.grandHps)),
        pass: !audit.isOverHsbgn && audit.markupFlagCount === 0,
        summary: `${pName} · ${formatIdr(Math.round(audit.grandHps))} · ${items.length} item`,
        parameters: {
          rabMode: mode,
          projectName: pName,
          region,
          cityId,
          buildingAreaM2: area,
          floors,
          grandHps: Math.round(audit.grandHps),
          boqCount: items.length,
        },
      });

      await recordAuditEvent('SAVE_RAB', `${pName} · ${summary}`, {
        rabMode: mode,
        projectName: pName,
        province: activeRegionMeta.province,
        region: activeRegionMeta.label,
        ikk: activeRegionMeta.ikk,
        prototype: proto.name,
        buildingAreaM2: area,
        floors,
        grandHps: Math.round(audit.grandHps),
        grandContract: Math.round(audit.grandContract),
        grandAudit: Math.round(audit.grandAudit),
        boqCount: items.length,
        userEmail: signedUser?.email || 'tamu@sim-ahsp.id',
      });

      onNotify(
        isGreen ? 'Estimasi Biaya Selubung Tersimpan' : 'RAB Konstruksi Tersimpan',
        isSignedIn
          ? 'Proyek RAB berhasil disimpan ke arsip akun Anda.'
          : 'Tersimpan di arsip lokal sesi ini. Masuk akun untuk sinkronisasi permanen.'
      );
    } finally {
      if (isGreen) setSavingGbRab(false);
      else setSavingBlankRab(false);
    }
  };

  // Export OFFICIAL 9-SHEET TEMPLATE EXCEL (M, V, D UBA, A, AnT, DA, R UBA, TKDN, RAB)
  const handleExportOfficial9Sheet = async (mode: 'green' | 'blank') => {
    const isGreen = mode === 'green';
    const items = isGreen ? gbBoqItems : blankBoqItems;
    if (items.length === 0) {
      onNotify(
        'Daftar Pekerjaan Masih Kosong',
        'Tambahkan minimal satu pekerjaan sebelum mengekspor template Excel 9 Sheet.'
      );
      return;
    }
    if (!onRequireAuthForExport('Template RAB Excel 9 Sheet (.xlsx)')) {
      return;
    }
    const pName =
      (isGreen ? gbProjectName : blankProjectName).trim() ||
      (isGreen ? `Estimasi Biaya Selubung — ${activeCityProfile.city}` : `RAB Konstruksi Gedung — ${activeCityProfile.city}`);

    const fileName = await exportOfficial9SheetRabExcel({
      master: {
        ...masterData,
        namaPekerjaan: pName,
        kabupaten: activeCityProfile.city,
        provinsi: activeCityProfile.province,
        overheadPct,
      },
      region,
      cityProfile: activeCityProfile,
      items,
      coefOverrides,
    });
    const audit = isGreen ? gbRabAudit : blankRabAudit;
    const areaM2 = isGreen ? gbBuildingArea : blankBuildingArea;
    void recordSilentActivityAudit({
      actionType: 'EXPORT_EXCEL',
      calcType: 'RAB',
      city: activeCityProfile.city,
      typologyName: isGreen ? 'RAB Selubung Hijau' : 'RAB Konstruksi',
      areaM2,
      primaryMetric: Math.round(audit.grandHps),
      metricLabel: formatIdr(Math.round(audit.grandHps)),
      pass: !audit.isOverHsbgn,
      summary: `Ekspor Excel 10-Sheet · ${pName}`,
      parameters: {
        rabMode: mode,
        projectName: pName,
        region,
        cityId,
        buildingAreaM2: areaM2,
        grandHps: Math.round(audit.grandHps),
        boqCount: items.length,
      },
    });
    onNotify(
      'Template RAB 10 Sheet Diunduh',
      `File ${fileName} berhasil diekspor lengkap 10 sheet berumus aktif · acuan AHSP ${activeCityProfile.city}.`
    );
  };

  const [exportMenuOpen, setExportMenuOpen] = useState<'green' | 'blank' | null>(null);
  const [pdfStudioMode, setPdfStudioMode] = useState<'green' | 'blank' | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exportMenuOpen]);

  // Ekspor Proyek: Laporan Detail 13 Divisi per Lantai (.xlsx & .pdf)
  const handleExportProject13Divisions = async (
    mode: 'green' | 'blank',
    format: 'xlsx' | 'pdf'
  ) => {
    setExportMenuOpen(null);
    const isGreen = mode === 'green';
    const items = isGreen ? gbBoqItems : blankBoqItems;
    const audit = isGreen ? gbRabAudit : blankRabAudit;
    const areaM2 = isGreen ? gbBuildingArea : blankBuildingArea;

    if (items.length === 0) {
      onNotify(
        'Daftar Pekerjaan Masih Kosong',
        'Tambahkan minimal satu pekerjaan sebelum menggunakan Ekspor Proyek.'
      );
      return;
    }

    if (format === 'xlsx') {
      if (!onRequireAuthForExport('Ekspor Proyek Pekerjaan per Lantai (.xlsx)')) {
        return;
      }
      const pName =
        (isGreen ? gbProjectName : blankProjectName).trim() ||
        (isGreen
          ? `Estimasi Biaya Selubung — ${activeCityProfile.city}`
          : `RAB Proyek Gedung — ${activeCityProfile.city}`);

      const fileName = await exportProject13DivisionsExcel({
        master: {
          ...masterData,
          namaPekerjaan: pName,
          kabupaten: activeCityProfile.city,
          provinsi: activeCityProfile.province,
          overheadPct,
        },
        region,
        cityProfile: activeCityProfile,
        floors: floors,
        items,
      });
      void recordSilentActivityAudit({
        actionType: 'EXPORT_EXCEL',
        calcType: 'RAB',
        city: activeCityProfile.city,
        typologyName: isGreen ? 'RAB Selubung Hijau' : 'RAB Konstruksi',
        areaM2,
        primaryMetric: Math.round(audit.grandHps),
        metricLabel: formatIdr(Math.round(audit.grandHps)),
        pass: !audit.isOverHsbgn,
        summary: `Ekspor Excel Divisi per Lantai · ${pName}`,
        parameters: {
          rabMode: mode,
          projectName: pName,
          region,
          cityId,
          buildingAreaM2: areaM2,
          grandHps: Math.round(audit.grandHps),
          boqCount: items.length,
        },
      });
      onNotify(
        'Ekspor Proyek Excel Berhasil',
        `File ${fileName} berisi Ringkasan Proyek, Matriks Pekerjaan × Lantai, Detail Pekerjaan, dan lembar terpisah tiap lantai.`
      );
      return;
    }

    // PDF format (.pdf) — Open 10-Section Executive PDF Studio (M..REKAP LANTAI + 4 Vector SVG Charts + Kop Logo + WIB + Signature Toggle)
    void recordSilentActivityAudit({
      actionType: 'EXPORT_PDF',
      calcType: 'RAB',
      city: activeCityProfile.city,
      typologyName: isGreen ? 'RAB Selubung Hijau' : 'RAB Konstruksi',
      areaM2,
      primaryMetric: Math.round(audit.grandHps),
      metricLabel: formatIdr(Math.round(audit.grandHps)),
      pass: !audit.isOverHsbgn,
      summary: `Buka Studio Ekspor PDF RAB · ${activeCityProfile.city} · ${formatIdr(Math.round(audit.grandHps))}`,
      parameters: {
        rabMode: mode,
        projectName: (isGreen ? gbProjectName : blankProjectName).trim(),
        region,
        cityId,
        buildingAreaM2: areaM2,
        grandHps: Math.round(audit.grandHps),
        boqCount: items.length,
      },
    });
    setPdfStudioMode(mode);
  };

  // Export Audit 3-Stage comparison Excel (gated by Google Sign-In)
  const handleExportWorkspaceExcel = async (mode: 'green' | 'blank') => {
    const isGreen = mode === 'green';
    const items = isGreen ? gbBoqItems : blankBoqItems;
    if (items.length === 0) {
      onNotify(
        'BoQ Masih Kosong',
        'Tambahkan minimal satu item pekerjaan sebelum mengekspor ke Excel.'
      );
      return;
    }
    if (!onRequireAuthForExport('Workbook Excel Audit 3 Tahap (.xlsx)')) {
      return;
    }
    const pName =
      (isGreen ? gbProjectName : blankProjectName).trim() ||
      (isGreen ? 'Estimasi Biaya Selubung' : 'RAB Kosongan Manual');
    const fileName = await exportRabAuditExcelXlsx({
      projectName: pName,
      region,
      cityProfile: activeCityProfile,
      prototype: isGreen ? gbPrototype : blankPrototype,
      buildingAreaM2: isGreen ? gbBuildingArea : blankBuildingArea,
      items,
      coefOverrides,
      overrideLogs,
      auditorName: signedUser?.name || 'Quantity Surveyor',
    });
    const audit = isGreen ? gbRabAudit : blankRabAudit;
    const areaM2 = isGreen ? gbBuildingArea : blankBuildingArea;
    void recordSilentActivityAudit({
      actionType: 'EXPORT_EXCEL',
      calcType: 'RAB',
      city: activeCityProfile.city,
      typologyName: isGreen ? 'RAB Selubung Hijau' : 'RAB Konstruksi',
      areaM2,
      primaryMetric: Math.round(audit.grandHps),
      metricLabel: formatIdr(Math.round(audit.grandHps)),
      pass: !audit.isOverHsbgn,
      summary: `Ekspor Excel Audit 3 Tahap · ${pName}`,
      parameters: {
        rabMode: mode,
        projectName: pName,
        region,
        cityId,
        buildingAreaM2: areaM2,
        grandHps: Math.round(audit.grandHps),
        boqCount: items.length,
      },
    });
    onNotify(
      'Excel Audit 3 Tahap Diunduh',
      `File ${fileName} berisi komparasi HPS vs Kontrak vs Audit Fisik & Log Override AHSP · ${activeCityProfile.city}.`
    );
  };

  // Silent background audit logging when RAB region, area, or BoQ totals change (debounced, skips initial mount)
  const rabAuditInitRef = React.useRef(false);
  useEffect(() => {
    if (!rabAuditInitRef.current) {
      rabAuditInitRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      const isGreenTab = subTab === 'rab_green';
      const audit = isGreenTab ? gbRabAudit : blankRabAudit;
      const areaM2 = isGreenTab ? gbBuildingArea : blankBuildingArea;
      const itemsCount = isGreenTab ? gbBoqItems.length : blankBoqItems.length;
      const pName = (isGreenTab ? gbProjectName : blankProjectName).trim() || 'Estimasi RAB';
      void recordSilentActivityAudit({
        actionType: 'CALC_UPDATE',
        calcType: 'RAB',
        city: activeCityProfile.city,
        typologyName: isGreenTab ? 'RAB Selubung Hijau' : 'RAB Konstruksi',
        areaM2,
        primaryMetric: Math.round(audit.grandHps),
        metricLabel: formatIdr(Math.round(audit.grandHps)),
        pass: !audit.isOverHsbgn,
        summary: `${pName} · ${activeCityProfile.city} · ${formatIdr(Math.round(audit.grandHps))} · ${itemsCount} item`,
        parameters: {
          rabMode: isGreenTab ? 'green' : 'blank',
          projectName: pName,
          region,
          cityId,
          buildingAreaM2: areaM2,
          grandHps: Math.round(audit.grandHps),
          boqCount: itemsCount,
        },
      });
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [
    subTab,
    region,
    cityId,
    activeCityProfile.city,
    gbBuildingArea,
    blankBuildingArea,
    gbBoqItems.length,
    blankBoqItems.length,
    gbRabAudit.grandHps,
    gbRabAudit.isOverHsbgn,
    blankRabAudit.grandHps,
    blankRabAudit.isOverHsbgn,
    gbProjectName,
    blankProjectName,
  ]);

  // Admin audit reload for RAB logs
  useEffect(() => {
    if (!isVerifiedAdmin || !pendingAuditLoad || pendingAuditLoad.calcType !== 'RAB') return;
    try {
      const parsed = pendingAuditLoad.parametersPayload
        ? JSON.parse(pendingAuditLoad.parametersPayload)
        : {};
      if (typeof parsed.region === 'string' && parsed.region in RAB_REGIONS) {
        const nextReg = parsed.region as RabRegionKey;
        setRegion(nextReg);
        if (typeof parsed.cityId === 'string') {
          setCityId(parsed.cityId);
        } else {
          const defCity = getCitiesForProvince(nextReg)[0];
          if (defCity) setCityId(defCity.id);
        }
      }
      const isGreen = parsed.rabMode === 'green';
      setSubTab(isGreen ? 'rab_green' : 'rab_blank');
      if (typeof parsed.buildingAreaM2 === 'number' && parsed.buildingAreaM2 > 0) {
        if (isGreen) setGbBuildingArea(parsed.buildingAreaM2);
        else setBlankBuildingArea(parsed.buildingAreaM2);
      }
      if (typeof parsed.projectName === 'string' && parsed.projectName.trim()) {
        if (isGreen) setGbProjectName(parsed.projectName.trim());
        else setBlankProjectName(parsed.projectName.trim());
      }
      onNotify(
        'Konfigurasi Audit RAB Dimuat',
        `Parameter RAB dari ${pendingAuditLoad.userName} · ${pendingAuditLoad.city} berhasil diterapkan.`
      );
    } catch {
      onNotify('Gagal Memuat Audit RAB', 'Format parameter RAB tidak dapat dibaca.');
    } finally {
      onConsumeAuditLoad?.();
    }
  }, [isVerifiedAdmin, pendingAuditLoad, onConsumeAuditLoad, onNotify]);

  const rabSubmissionsCount = useMemo(
    () => calculatorSubmissions.filter((s) => s.calcType === 'RAB').length,
    [calculatorSubmissions]
  );

  // HSB Modal 5-category computation
  const hsbModalBreakdown = useMemo(() => {
    if (!selectedHsb) return null;
    const rate = getHsbPerM2(selectedHsb, region, activeCityProfile);
    const total = Math.max(10, hsbModalArea) * rate;
    const cats = [
      { key: 'Site Work (Persiapan & Tanah)', pct: selectedHsb.weights.siteWorkPct },
      { key: 'Struktur Utama & Pondasi', pct: selectedHsb.weights.strukturPct },
      { key: 'Arsitektur & Fasad', pct: selectedHsb.weights.arsitekturPct },
      { key: 'Plumbing & Sanitasi', pct: selectedHsb.weights.plumbingPct },
      { key: 'Mekanikal & Elektrikal (ME)', pct: selectedHsb.weights.mePct },
    ].map((c) => ({
      name: c.key,
      short: c.key.split(' ')[0],
      pct: c.pct,
      biaya: Math.round((total * c.pct) / 100),
      biayaJuta: Number((((total * c.pct) / 100) / 1_000_000).toFixed(1)),
    }));
    return { rate, total, cats };
  }, [selectedHsb, region, activeCityProfile, hsbModalArea]);

  // Benchmark regions for HSD comparison modal
  const hsdCompareRegions = useMemo<RabRegionKey[]>(() => {
    const base: RabRegionKey[] = [region, 'dki_jakarta', 'jawa_tengah', 'kalimantan_timur'];
    return Array.from(new Set(base)).slice(0, 4);
  }, [region]);

  // Benchmark cities for AHSP comparison inside Modal 2
  const ahspCompareCities = useMemo<RabCityAhspProfile[]>(() => {
    const ids = [
      activeCityProfile.id,
      'kota-jakarta-pusat',
      'kota-semarang',
      'kota-surabaya',
      'ikn-nusantara',
      'kota-jayapura',
    ];
    const unique: RabCityAhspProfile[] = [];
    for (const id of ids) {
      const found = INDONESIA_CITY_AHSP_LIST.find((c) => c.id === id);
      if (found && !unique.some((u) => u.id === found.id)) {
        unique.push(found);
      }
      if (unique.length >= 4) break;
    }
    return unique;
  }, [activeCityProfile]);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 overflow-x-hidden box-border">
    <section className="rab-ios-mesh-stage w-full rounded-[32px] p-4 sm:p-6 lg:p-8 border border-[#E4DFD5]/90 dark:border-white/12 shadow-[0_20px_54px_rgba(23,27,24,0.08)] overflow-x-hidden box-border">
      {/* Subtle Editorial Tropical ambient orbs behind iOS glass panels */}
      <div
        aria-hidden="true"
        className="rab-ambient-orb absolute -top-24 -left-16 w-80 h-80 rounded-full bg-[#1E5643]/16 dark:bg-[#34D399]/16 blur-3xl pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="rab-ambient-orb-delayed absolute top-1/3 -right-20 w-96 h-96 rounded-full bg-[#C89B54]/16 dark:bg-[#C89B54]/12 blur-3xl pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="rab-ambient-orb absolute -bottom-24 left-1/3 w-96 h-96 rounded-full bg-[#B85D38]/14 dark:bg-[#B85D38]/14 blur-3xl pointer-events-none"
      />

      <div className="relative z-10 space-y-6 w-full min-w-0">
        {/* =================================================================
            TOP HEADER PANEL — UNIFIED EDITORIAL TROPICAL iOS GLASS BAR
           ================================================================= */}
        <div className="rab-glass-panel w-full min-w-0 rounded-3xl p-5 sm:p-6 space-y-5 overflow-hidden box-border">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-data text-[#1E5643] dark:text-[#34D399]">
                <span>SIM-AHSP &amp; AUDIT GEDUNG NASIONAL</span>
                <span aria-hidden="true">·</span>
                <span>Permen PUPR No. 8/2023 Lampiran B</span>
                <span aria-hidden="true">·</span>
                <span>SE DJBK No. 47/SE/DK/2026</span>
              </div>
              <h1 className="font-serif-display text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#171B18] dark:text-[#EEF1EF] tracking-tight leading-tight break-words">
                Portal Estimasi RAB, Analisa AHSP &amp; Audit Konstruksi Gedung
              </h1>
              <p className="text-sm text-[#424D46] dark:text-[#B9C4BD] leading-relaxed">
                Sistem terpadu Quantity Surveying &amp; Audit Kewajaran biaya bangunan gedung untuk{' '}
                <strong>seluruh 38 Provinsi di Indonesia</strong> berbasis Indeks Kemahalan Konstruksi.
              </p>
            </div>

            {/* Single Google Auth Indicator + Nationwide 38-Province Picker */}
            <div className="lg:col-span-5 min-w-0 flex flex-col lg:items-end gap-2.5 w-full">
              {/* Google Auth Status (Single Google Sign-In Only — NO Demo Mode) */}
              <div className="flex flex-wrap items-center lg:justify-end gap-2 w-full min-w-0">
                {signedUser ? (
                  <div className="px-3 py-1.5 rounded-2xl bg-white/80 dark:bg-[#141A17]/80 border border-[#E4DFD5] dark:border-white/15 inline-flex items-center gap-2.5 text-xs max-w-full min-w-0">
                    {signedUser.photoUrl ? (
                      <LoadingImage
                        src={signedUser.photoUrl}
                        alt={signedUser.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] font-semibold flex items-center justify-center text-[11px] shrink-0">
                        {signedUser.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="leading-tight min-w-0">
                      <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate max-w-[180px]">
                        {signedUser.name}
                      </p>
                      <p className="font-mono-data text-[10px] text-[#647068] dark:text-[#8E9B93] truncate max-w-[180px]">
                        {signedUser.email}
                      </p>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="px-4 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Masuk 1× dengan Google</span>
                  </button>
                )}
              </div>

              {/* 38-Province & 65+ City/Kabupaten AHSP Selector */}
              <div className="flex flex-wrap items-center lg:justify-end gap-2 w-full min-w-0">
                <select
                  aria-label="Filter wilayah pulau Indonesia"
                  value={islandFilter}
                  onChange={(e) => {
                    const nextIsland = e.target.value as 'Semua' | IndonesiaIslandGroup;
                    setIslandFilter(nextIsland);
                    if (nextIsland !== 'Semua') {
                      const firstInIsland = RAB_REGION_LIST.find((r) => r.island === nextIsland);
                      if (firstInIsland && activeRegionMeta.island !== nextIsland) {
                        handleSwitchRegion(firstInIsland.key);
                      }
                    }
                  }}
                  className="px-2.5 py-2 rounded-xl bg-white/85 dark:bg-[#141A17]/85 border border-[#E4DFD5] dark:border-white/15 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] cursor-pointer max-w-full min-w-0"
                >
                  <option value="Semua">Seluruh Indonesia</option>
                  {INDONESIA_ISLAND_GROUPS.map((island) => (
                    <option key={island} value={island}>
                      {island}
                    </option>
                  ))}
                </select>

                <div className="relative flex-1 sm:flex-initial min-w-0 max-w-full">
                  <MapPin className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    aria-label="Pilih provinsi acuan harga konstruksi"
                    value={region}
                    onChange={(e) => handleSwitchRegion(e.target.value as RabRegionKey)}
                    className="w-full sm:w-48 pl-8 pr-2.5 py-2 rounded-xl bg-white/90 dark:bg-[#141A17]/90 border border-[#D8D5CD] dark:border-white/15 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] cursor-pointer max-w-full"
                  >
                    {groupedRegions.map((grp) => (
                      <optgroup key={grp.island} label={grp.island}>
                        {grp.provinces.map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.province}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <select
                  aria-label="Pilih kota atau kabupaten acuan AHSP"
                  value={activeCityProfile.id}
                  onChange={(e) => handleSwitchCity(e.target.value)}
                  className="flex-1 sm:flex-initial sm:w-52 px-3 py-2 rounded-xl bg-white/95 dark:bg-[#141A17]/95 border border-[#1E5643]/45 dark:border-[#34D399]/45 text-xs font-bold text-[#1E5643] dark:text-[#34D399] cursor-pointer max-w-full min-w-0"
                >
                  {provinceCities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.city} · IKK {c.ikk.toFixed(2)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Wrapped Multi-Row Glassy Pill Module Navigation Tabs (100% Visible, Zero Clipping) */}
          <div className="w-full min-w-0 space-y-3 pt-3 border-t border-[#10B981]/20 dark:border-[#34D399]/18">
            {(() => {
              const rabTabItems: GlassyTabItem<RabSubModule>[] = [
                { id: 'rab_blank', label: '1. Rencana Anggaran Biaya', icon: FilePlus2 },
                { id: 'kurva_s', label: '2. Kurva S', icon: TrendingUp },
                { id: 'daily_report', label: '3. Laporan Harian', icon: ClipboardList },
                { id: 'rab_green', label: '4. Estimasi Biaya Selubung', icon: Leaf },
                { id: 'hspk', label: '5. Daftar AHSP', icon: Hammer },
                { id: 'hsd', label: '6. Harga Upah, Bahan & Alat', icon: Package },
                { id: 'hsb', label: '7. Acuan HSB / m²', icon: Building2 },
                ...(isVerifiedAdmin
                  ? [{ id: 'admin' as const, label: 'Admin Panel', icon: ShieldCheck }]
                  : []),
              ];
              return (
                <GlassyLiquidTabs
                  items={rabTabItems}
                  activeId={subTab}
                  layoutGroupId="rab-sub-liquid-tabs"
                  ariaLabel="Modul SIM-AHSP & Audit Gedung"
                  size="sm"
                  wrap
                  onSelect={(id, dir) => {
                    setRabCurtainDir(dir);
                    setSubTab(id);
                  }}
                />
              );
            })()}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-data text-[#424D46] dark:text-[#B9C4BD]">
              <span className="font-semibold text-[#10B981] dark:text-[#34D399]">
                {activeCityProfile.ahspSource}
              </span>
              <span aria-hidden="true">·</span>
              <span>Upah ×{activeCityProfile.wageIndex.toFixed(2)}</span>
              <span>Bahan ×{activeCityProfile.materialIndex.toFixed(2)}</span>
              <span>Alat ×{activeCityProfile.equipmentIndex.toFixed(2)}</span>
              <span>IKK {activeCityProfile.ikk.toFixed(3)}</span>
            </div>
          </div>
        </div>

        {/* =================================================================
            DIRECTIONAL CURTAIN REVEAL WRAPPER FOR ACTIVE RAB SUB-MODULE
           ================================================================= */}
        <CurtainReveal key={subTab} direction={rabCurtainDir}>
        {/* =================================================================
            MODUL 1: HSB & HITUNG CEPAT M² (8 PROTOTIPE UMUM + TABLE + MODAL)
           ================================================================= */}
        {subTab === 'hsb' && (
          <div className="space-y-6">
            {/* 8 General Prototype 2-Column Horizontal Frosted Glass Cards Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {HSB_PROTOTYPES.map((proto, protoIdx) => {
                const unitRate = getHsbPerM2(proto, region, activeCityProfile);
                const estDefault = unitRate * proto.defaultAreaM2;
                const imgSlot = `rab-hsb-${proto.id}`;
                const imgUrl = resolveImage(imgSlot, proto.imageUrl);
                return (
                  <CurtainReveal
                    key={proto.id}
                    direction={rabCurtainDir}
                    delayMs={Math.min(protoIdx * 35, 315)}
                  >
                  <article
                    role="button"
                    tabIndex={0}
                    onMouseMove={handleGlassSpecularMove}
                    onClick={() => {
                      setSelectedHsb(proto);
                      setHsbModalArea(proto.defaultAreaM2);
                      setHsbModalFloors(proto.floorsDefault);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedHsb(proto);
                        setHsbModalArea(proto.defaultAreaM2);
                        setHsbModalFloors(proto.floorsDefault);
                      }
                    }}
                    className="group ios-glass-card glass-specular-sweep rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch cursor-pointer transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/60"
                  >
                    {/* Left Column: photo only when a real photo was input */}
                    {(imgUrl || isAdmin || !imagesSettled) && (
                    <div className="sm:col-span-5 min-h-[200px] sm:min-h-[215px]">
                      <div className="relative overflow-hidden rounded-xl w-full h-full bg-slate-200/70 dark:bg-slate-800/70">
                        {imgUrl && (
                        <LoadingImage
                          src={imgUrl}
                          alt={proto.name}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                        />
                        )}
                        {!imgUrl && !imagesSettled && (
                          <ImageLoadingSkeleton label="Memuat gambar..." showLabel />
                        )}

                        {/* Top-Left Prototype Code Badge (z-20) */}
                        <div className="absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-slate-900/78 border border-white/25 text-[11px] font-mono-data text-white pointer-events-none">
                          {proto.code}
                        </div>

                        {/* Top-Right Admin Image Import Button (z-20, separated from bottom pill) */}
                        <AdminImageEditTrigger
                          slotId={imgSlot}
                          label={`HSB ${proto.name}`}
                          defaultUrl={proto.imageUrl}
                          position="top-right"
                          compact
                        />

                        {/* Authentic iOS Frosted Hover Scrim + Floating Glass Pill (Strictly Clipped) */}
                        <div className="ios-img-hover-scrim absolute inset-0 z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-end justify-center p-3">
                          <span className="ios-frosted-pill px-3.5 py-1.5 rounded-full text-[11px] font-semibold tracking-wide whitespace-nowrap">
                            Lihat Rincian &amp; Hitung Cepat →
                          </span>
                        </div>
                      </div>
                    </div>
                    )}

                    {/* Right Column: Cleanly Isolated Building Details & HSBGN Pricing */}
                    <div className={`${imgUrl || isAdmin ? 'sm:col-span-7' : 'sm:col-span-12'} flex flex-col justify-between py-1 pr-1 space-y-3 min-w-0`}>
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-[#1E5643] dark:text-[#38BDF8] truncate">
                          {proto.klasifikasi} · {proto.specHighlight}
                        </p>
                        <h3 className="font-serif-display text-xl font-semibold text-slate-900 dark:text-slate-100 leading-snug group-hover:text-blue-700 dark:group-hover:text-sky-300 transition-colors">
                          {proto.name}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                          {proto.summary}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-300/60 dark:border-white/10 flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            Plafon HSBGN · {activeRegionMeta.province}
                          </p>
                          <p className="font-mono-data text-base font-bold text-[#1E5643] dark:text-[#34D399]">
                            {formatIdr(unitRate)}
                            <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                              {' '}
                              /m²
                            </span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            Acuan {proto.defaultAreaM2.toLocaleString('id-ID')} m²
                          </p>
                          <p className="font-mono-data text-xs font-semibold text-slate-900 dark:text-slate-100">
                            Rp {(estDefault / 1_000_000_000).toFixed(2)} M
                          </p>
                        </div>
                      </div>
                    </div>
                  </article>
                  </CurtainReveal>
                );
              })}
            </div>

            {/* Comparative HSBGN Reference Table (Active Province vs National Baseline) */}
            <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif-display text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Tabel Komparasi HSBGN: {activeRegionMeta.province} vs Acuan Nasional
                  </h2>
                  <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                    Klik baris prototipe untuk membuka simulasi Hitung Cepat 5 Kategori Pekerjaan
                  </p>
                </div>
                <span className="font-mono-data text-xs text-[#1E5643] dark:text-[#34D399]">
                  IKK {activeRegionMeta.province}: {activeRegionMeta.ikk.toFixed(3)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#D8D5CD] dark:border-white/15 text-[#515C55] dark:text-[#96A39B]">
                      <th className="py-2.5 pr-3 font-semibold">Kode</th>
                      <th className="py-2.5 px-3 font-semibold">Tipologi Bangunan Gedung</th>
                      <th className="py-2.5 px-3 font-semibold">Klasifikasi</th>
                      <th className="py-2.5 px-3 font-semibold text-right">
                        {activeRegionMeta.province}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Acuan IKK 1.00</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4DFD5]/70 dark:divide-white/10">
                    {HSB_PROTOTYPES.map((proto) => (
                      <tr
                        key={proto.id}
                        onClick={() => {
                          setSelectedHsb(proto);
                          setHsbModalArea(proto.defaultAreaM2);
                          setHsbModalFloors(proto.floorsDefault);
                        }}
                        className="hover:bg-[#1E5643]/8 dark:hover:bg-[#34D399]/10 transition-colors cursor-pointer"
                      >
                        <td className="py-3 pr-3 font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                          {proto.code}
                        </td>
                        <td className="py-3 px-3 font-medium text-[#171B18] dark:text-[#EEF1EF]">
                          {proto.name}
                        </td>
                        <td className="py-3 px-3 text-[#515C55] dark:text-[#96A39B]">
                          {proto.klasifikasi}
                        </td>
                        <td className="py-3 px-3 font-mono-data text-right font-semibold text-[#1E5643] dark:text-[#34D399]">
                          {formatIdr(getHsbPerM2(proto, region, activeCityProfile))}
                        </td>
                        <td className="py-3 px-3 font-mono-data text-right font-medium text-[#424D46] dark:text-[#B9C4BD]">
                          {formatIdr(proto.baseHsbPerM2)}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <span className="text-[#1E5643] dark:text-[#34D399] font-semibold inline-flex items-center gap-1">
                            <span>Hitung Cepat</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================
            MODUL 2: HSPK & MODAL ANALISA AHSP RESMI (20 ITEM)
           ================================================================= */}
        {subTab === 'hspk' && (
          <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-serif-display text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Daftar AHSP &amp; Harga Satuan — {activeCityProfile.city} · {filteredHspk.length} Item
                </h2>
                <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                  Harga satuan otomatis mengikuti indeks <strong>{activeCityProfile.city}</strong> · Upah ×{activeCityProfile.wageIndex.toFixed(2)} · Bahan ×{activeCityProfile.materialIndex.toFixed(2)} · Alat ×{activeCityProfile.equipmentIndex.toFixed(2)} · Overhead {overheadPct}%. Klik baris untuk rincian AHSP &amp; perbandingan antar kota.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#647068] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={hspkSearch}
                    onChange={(e) => setHspkSearch(e.target.value)}
                    placeholder="Cari kode A.4.1 atau uraian..."
                    className="pl-8 pr-3 py-2 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF] w-60"
                  />
                </div>
                <select
                  value={hspkCategory}
                  onChange={(e) => setHspkCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                >
                  {hspkCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D8D5CD] dark:border-white/15 text-[#515C55] dark:text-[#96A39B]">
                    <th className="py-2.5 pr-3 font-semibold">Kode AHSP</th>
                    <th className="py-2.5 px-3 font-semibold">Uraian Pekerjaan Gedung</th>
                    <th className="py-2.5 px-3 font-semibold">Kategori</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Sat</th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      Harga Satuan · {activeCityProfile.city}
                    </th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4DFD5]/70 dark:divide-white/10">
                  {filteredHspk.map((item) => {
                    const calc = computeAhspBreakdown(
                      item,
                      region,
                      coefOverrides,
                      activeCityProfile,
                      overheadPct
                    );
                    const hasOverride = item.components.some(
                      (c) => `${item.id}:${c.id}` in coefOverrides
                    );
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-[#1E5643]/8 dark:hover:bg-[#34D399]/10 transition-colors"
                      >
                        <td className="py-3 pr-3 font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399] whitespace-nowrap">
                          {item.code}
                          {hasOverride && (
                            <span className="block text-[10px] text-[#B85D38] dark:text-[#F09A79]">
                              Override Terdokumentasi
                            </span>
                          )}
                        </td>
                        <td
                          onClick={() => openHspkModal(item)}
                          className="py-3 px-3 font-medium text-[#171B18] dark:text-[#EEF1EF] cursor-pointer hover:text-[#1E5643] dark:hover:text-[#34D399]"
                        >
                          {item.name}
                        </td>
                        <td className="py-3 px-3 text-[#515C55] dark:text-[#96A39B] whitespace-nowrap">
                          <span>{item.category}</span>
                          {item.concreteSubGroup && (
                            <span className="block text-[10px] font-mono-data text-[#1E5643] dark:text-[#34D399]">
                              Sub-Beton: {item.concreteSubGroup}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono-data text-center text-[#424D46] dark:text-[#B9C4BD]">
                          {item.unit}
                        </td>
                        <td className="py-3 px-3 font-mono-data text-right font-bold text-[#171B18] dark:text-[#EEF1EF] whitespace-nowrap">
                          {formatIdr(calc.hargaSatuanPekerjaan)}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openHspkModal(item)}
                              className="px-2.5 py-1.5 rounded-lg bg-white/85 dark:bg-[#141A17]/85 border border-[#D8D5CD] dark:border-white/15 hover:border-[#1E5643] dark:hover:border-[#34D399] text-[#1E5643] dark:text-[#34D399] font-semibold transition-colors cursor-pointer"
                            >
                              Analisa AHSP
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddHspkToBoq(item, 50, 'blank')}
                              title="Tambahkan ke RAB Kosongan"
                              className="px-2.5 py-1.5 rounded-lg bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>RAB Kosongan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddHspkToBoq(item, 50, 'green')}
                              title="Tambahkan ke Estimasi Biaya Selubung"
                              className="px-2 py-1.5 rounded-lg border border-[#1E5643]/35 dark:border-[#34D399]/35 bg-[#EDF5F1] dark:bg-[#152821] hover:bg-[#1E5643] hover:text-white text-[#1E5643] dark:text-[#34D399] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Leaf className="w-3 h-3" />
                              <span>GB</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =================================================================
            MODUL 3: KATALOG HSD & SURVEI REGIONAL (GLASS SHEEN PRODUCT CARDS)
           ================================================================= */}
        {subTab === 'hsd' && (
          <div className="space-y-5">
            <div className="rab-glass-panel rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['Semua', 'Bahan', 'Upah', 'Peralatan'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setHsdCategory(cat)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      hsdCategory === cat
                        ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] shadow-sm'
                        : 'bg-white/70 dark:bg-[#0D110F]/60 text-[#424D46] dark:text-[#B9C4BD] hover:bg-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#647068] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={hsdSearch}
                  onChange={(e) => setHsdSearch(e.target.value)}
                  placeholder="Cari material SNI, upah, atau vendor..."
                  className="pl-8 pr-3 py-2 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF] w-64"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
              {filteredHsd.map((item) => {
                const vendor = getHsdVendorInfo(item, region, activeCityProfile);
                const price = getHsdUnitPrice(item.basePrice, region, item.category, activeCityProfile);
                const imgSlot = `rab-hsd-${item.code}`;
                const imgUrl = resolveImage(imgSlot, item.imageUrl);
                return (
                  <article
                    key={item.code}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedHsd(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedHsd(item);
                      }
                    }}
                    className="group ios-glass-card rounded-2xl p-3.5 flex flex-col cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:border-blue-400/70 hover:shadow-[0_14px_36px_rgba(37,99,235,0.16)]"
                  >
                    {(imgUrl || isAdmin || !imagesSettled) && (
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-200/70 dark:bg-slate-800/70">
                      {imgUrl && (
                      <LoadingImage
                        src={imgUrl}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                      />
                      )}

                      <div className="absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-slate-900/78 border border-white/25 text-[11px] font-mono-data text-white pointer-events-none">
                        {item.code} · {item.category}
                      </div>

                      <AdminImageEditTrigger
                        slotId={imgSlot}
                        label={`HSD ${item.name}`}
                        defaultUrl={item.imageUrl}
                        position="top-right"
                        compact
                      />

                      {/* Authentic iOS Frosted Hover Scrim + Floating Glass Pill */}
                      <div className="ios-img-hover-scrim absolute inset-0 z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-end justify-center p-3">
                        <span className="ios-frosted-pill px-3.5 py-1.5 rounded-full text-[11px] font-semibold tracking-wide whitespace-nowrap">
                          Lihat Spesifikasi &amp; Survei →
                        </span>
                      </div>
                    </div>
                    )}

                    <div className="pt-3.5 px-1 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1">
                        <p className="text-[11px] font-mono-data text-[#1E5643] dark:text-[#34D399] truncate">
                          {item.sniSpec}
                        </p>
                        <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug group-hover:text-[#1E5643] dark:group-hover:text-[#34D399] transition-colors">
                          {item.name}
                        </h3>
                        <p className="text-[11px] text-[#515C55] dark:text-[#96A39B] line-clamp-2">
                          Pasokan: <strong>{vendor.name}</strong>
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-[#E4DFD5]/80 dark:border-white/10 flex items-end justify-between gap-2">
                        <div>
                          <p className="text-[10px] text-[#647068] dark:text-[#8E9B93]">
                            Survei {vendor.surveyDate}
                          </p>
                          <p className="font-mono-data text-base font-bold text-[#1E5643] dark:text-[#34D399]">
                            {formatIdr(price)}
                            <span className="text-[11px] font-normal text-[#647068] dark:text-[#8E9B93]">
                              {' '}
                              /{item.unit}
                            </span>
                          </p>
                        </div>
                        <span className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93] truncate max-w-[130px]">
                          {activeCityProfile.city}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* =================================================================
            MODUL 4: RAB GREEN BUILDING (AUTO-SYNC DARI KALKULATOR OTTV & RTTV)
           ================================================================= */}
        {subTab === 'rab_green' && (
          <div className="space-y-6">
            {/* Live OTTV & RTTV Telemetry Sync Banner */}
            <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-5 border border-[#1E5643]/30 dark:border-[#34D399]/30">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-data text-[#1E5643] dark:text-[#34D399]">
                    <Leaf className="w-3.5 h-3.5" />
                    <span>MODUL KHUSUS GREEN BUILDING · AUTO-SYNC OTTV &amp; RTTV</span>
                  </div>
                  <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    RAB Material Selubung Bangunan Efisien Energi
                  </h2>
                  <p className="text-xs sm:text-sm text-[#424D46] dark:text-[#B9C4BD] leading-relaxed">
                    Volume &amp; spesifikasi material selubung terisi otomatis dari kalkulator <strong>OTTV &amp; RTTV</strong> Anda. Terpisah sepenuhnya dari tab RAB Kosongan.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResyncGreenFromLab}
                    className="px-3.5 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sinkron Ulang OTTV &amp; RTTV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const mapped = mapSniCityToRabRegion(activeEnvelopeSync.city);
                      handleSwitchRegion(mapped);
                      onNotify(
                        'Provinsi Disesuaikan',
                        `Indeks IKK RAB disesuaikan ke ${RAB_REGIONS[mapped].province} mengikuti kota acuan SNI · ${activeEnvelopeSync.city}.`
                      );
                    }}
                    className="px-3 py-2 rounded-xl border border-[#1E5643]/35 dark:border-[#34D399]/35 bg-white/80 dark:bg-[#141A17]/80 text-[#1E5643] dark:text-[#34D399] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Samakan IKK · {activeEnvelopeSync.city}</span>
                  </button>
                  {onNavigateToLab && (
                    <>
                      <button
                        type="button"
                        onClick={() => onNavigateToLab('ottv')}
                        className="px-3 py-2 rounded-xl border border-[#D8D5CD] dark:border-white/15 bg-white/75 dark:bg-[#0D110F]/75 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1E5643] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Thermometer className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                        <span>Edit OTTV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateToLab('rttv')}
                        className="px-3 py-2 rounded-xl border border-[#D8D5CD] dark:border-white/15 bg-white/75 dark:bg-[#0D110F]/75 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1E5643] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                        <span>Edit RTTV</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* 6 Live Envelope Telemetry Tiles from OTTV & RTTV */}
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
                <div className="rounded-2xl p-3.5 bg-white/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12">
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">OTTV Tersinkron</p>
                  <p
                    className={`font-mono-data text-lg font-bold mt-0.5 ${
                      activeEnvelopeSync.ottvPass
                        ? 'text-[#1E5643] dark:text-[#34D399]'
                        : 'text-[#B85D38] dark:text-[#F09A79]'
                    }`}
                  >
                    {activeEnvelopeSync.ottvValue.toFixed(1)} W/m²
                  </p>
                  <p className="text-[10px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
                    Target ≤ {activeEnvelopeSync.ottvTarget.toFixed(0)} ·{' '}
                    {activeEnvelopeSync.ottvPass ? 'LULUS' : 'MELEBIHI'}
                  </p>
                </div>

                <div className="rounded-2xl p-3.5 bg-white/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12">
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">RTTV Tersinkron</p>
                  <p
                    className={`font-mono-data text-lg font-bold mt-0.5 ${
                      activeEnvelopeSync.rttvPass
                        ? 'text-[#1E5643] dark:text-[#34D399]'
                        : 'text-[#B85D38] dark:text-[#F09A79]'
                    }`}
                  >
                    {activeEnvelopeSync.rttvValue.toFixed(1)} W/m²
                  </p>
                  <p className="text-[10px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
                    Target ≤ {activeEnvelopeSync.rttvTarget.toFixed(0)} ·{' '}
                    {activeEnvelopeSync.rttvPass ? 'LULUS' : 'MELEBIHI'}
                  </p>
                </div>

                <div className="rounded-2xl p-3.5 bg-white/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12">
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">Dinding Opak</p>
                  <p className="font-mono-data text-lg font-bold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
                    {activeEnvelopeSync.totalWallOpaqueAreaM2.toLocaleString('id-ID')} m²
                  </p>
                  <p className="text-[10px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
                    Uw {activeEnvelopeSync.avgWallUValue.toFixed(2)} · α {activeEnvelopeSync.avgWallAlpha.toFixed(2)}
                  </p>
                </div>

                <div className="rounded-2xl p-3.5 bg-white/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12">
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">Kaca &amp; WWR</p>
                  <p className="font-mono-data text-lg font-bold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
                    {activeEnvelopeSync.totalGlazingAreaM2.toLocaleString('id-ID')} m²
                  </p>
                  <p className="text-[10px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
                    WWR {activeEnvelopeSync.avgWwrPct.toFixed(1)}% · SHGC {activeEnvelopeSync.avgGlassShgc.toFixed(2)}
                  </p>
                </div>

                <div className="rounded-2xl p-3.5 bg-white/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12">
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">Peneduh Eksternal</p>
                  <p className="font-mono-data text-lg font-bold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
                    {activeEnvelopeSync.hasExternalShading
                      ? `${activeEnvelopeSync.shadingAreaM2.toLocaleString('id-ID')} m²`
                      : '0 m²'}
                  </p>
                  <p className="text-[10px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
                    SCeff {activeEnvelopeSync.avgShadingScEff.toFixed(2)}
                  </p>
                </div>

                <div className="rounded-2xl p-3.5 bg-white/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12">
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">Atap &amp; Skylight</p>
                  <p className="font-mono-data text-lg font-bold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
                    {activeEnvelopeSync.totalRoofAreaM2.toLocaleString('id-ID')} m²
                  </p>
                  <p className="text-[10px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
                    Skylight {activeEnvelopeSync.skylightAreaM2.toFixed(0)} m² · Ur {activeEnvelopeSync.roofUValue.toFixed(2)}
                  </p>
                </div>
              </div>

              {/* Project Meta & Actions for Green Building RAB */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-end pt-3 border-t border-[#E4DFD5]/80 dark:border-white/10">
                <div className="lg:col-span-5">
                  <label className="block text-xs font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1.5">
                    Nama Paket Estimasi Biaya Selubung
                  </label>
                  <input
                    type="text"
                    value={gbProjectName}
                    onChange={(e) => setGbProjectName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-xs sm:text-sm text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </div>
                <div className="lg:col-span-3">
                  <label className="block text-xs font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1.5">
                    Overhead &amp; Profit
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[0, 10, 15].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleChangeOverhead(pct)}
                        className={`flex-1 py-2.5 rounded-xl text-xs font-mono-data font-semibold border transition-colors cursor-pointer ${
                          overheadPct === pct
                            ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] border-transparent'
                            : 'bg-white/80 dark:bg-[#0D110F]/80 border-[#D8D5CD] dark:border-white/15 text-[#424D46] dark:text-[#B9C4BD]'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
                <div className="lg:col-span-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMasterDrawer((v) => !v)}
                    className="px-3 py-2.5 rounded-xl border border-[#D8D5CD] dark:border-white/15 bg-white/80 dark:bg-[#141A17]/80 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                    <span>Data Sheet M</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingGbRab}
                    onClick={() => void handleSaveWorkspaceRab('green')}
                    className="px-3 py-2.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingGbRab ? 'Menyimpan...' : 'Simpan'}</span>
                  </button>
                  <div className="relative flex-1 min-w-[150px]">
                    <button
                      type="button"
                      onClick={() =>
                        setExportMenuOpen((cur) => (cur === 'green' ? null : 'green'))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#B85D38] hover:bg-[#9E4A2A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Ekspor Proyek</span>
                      <ChevronDown className="w-3.5 h-3.5 opacity-85" />
                    </button>
                    {exportMenuOpen === 'green' && (
                      <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white dark:bg-[#131916] border border-[#D8D5CD] dark:border-white/15 shadow-xl p-1.5 z-40 space-y-1">
                        <button
                          type="button"
                          onClick={() => handleExportProject13Divisions('green', 'xlsx')}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#1E5643]/10 dark:hover:bg-[#34D399]/10 flex items-start gap-2.5 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-4 h-4 text-[#1E5643] dark:text-[#34D399] mt-0.5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] flex items-center gap-1">
                              <span>Laporan Pekerjaan per Lantai</span>
                              {!isSignedIn && <Lock className="w-3 h-3 opacity-60" />}
                            </p>
                            <p className="text-[10.5px] text-[#515C55] dark:text-[#96A39B]">
                              Ringkasan, Matriks Pekerjaan × Lantai &amp; sheet tiap lantai
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportProject13Divisions('green', 'pdf')}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#B85D38]/10 flex items-start gap-2.5 cursor-pointer"
                        >
                          <FileText className="w-4 h-4 text-[#B85D38] mt-0.5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                              Dokumen RAB Lengkap
                            </p>
                            <p className="text-[10.5px] text-[#515C55] dark:text-[#96A39B]">
                              Format cetak A4 10 bagian dengan grafik &amp; pengesahan
                            </p>
                          </div>
                        </button>
                        <div className="border-t border-[#E4DFD5] dark:border-white/10 my-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(null);
                            handleExportOfficial9Sheet('green');
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#1E5643]/10 dark:hover:bg-[#34D399]/10 flex items-start gap-2.5 cursor-pointer"
                        >
                          <Download className="w-4 h-4 text-[#515C55] dark:text-[#96A39B] mt-0.5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] flex items-center gap-1">
                              <span>Template Resmi RAB 10 Sheet</span>
                              {!isSignedIn && <Lock className="w-3 h-3 opacity-60" />}
                            </p>
                            <p className="text-[10.5px] text-[#515C55] dark:text-[#96A39B]">
                              M · V · D UBA · A · AnT · DA · R UBA · TKDN · RAB
                            </p>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Collapsible Sheet M Master Data Editor */}
              {showMasterDrawer && (
                <div className="rounded-2xl p-4 bg-white/75 dark:bg-[#0D110F]/75 border border-[#1E5643]/25 dark:border-[#34D399]/25 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                      Tahun Anggaran
                    </label>
                    <input
                      type="text"
                      value={masterData.tahunAnggaran}
                      onChange={(e) => setMasterData((m) => ({ ...m, tahunAnggaran: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 font-mono-data"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                      PPK / Pemilik Proyek
                    </label>
                    <input
                      type="text"
                      value={masterData.ppk}
                      onChange={(e) => setMasterData((m) => ({ ...m, ppk: e.target.value }))}
                      placeholder="Nama PPK / Pemilik"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                      Pelaksana / Kontraktor
                    </label>
                    <input
                      type="text"
                      value={masterData.pelaksana}
                      onChange={(e) => setMasterData((m) => ({ ...m, pelaksana: e.target.value }))}
                      placeholder="PT / CV Pelaksana"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                      Pengawas / Konsultan
                    </label>
                    <input
                      type="text"
                      value={masterData.pengawas}
                      onChange={(e) => setMasterData((m) => ({ ...m, pengawas: e.target.value }))}
                      placeholder="Konsultan MK / Pengawas"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 4-Card Summary Strip (Subtotal, PPN, Dibulatkan, TKDN) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <div className="rab-glass-panel rounded-2xl p-4">
                <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">Jumlah Pekerjaan Selubung</p>
                <p className="font-mono-data text-lg font-bold text-[#171B18] dark:text-[#EEF1EF] mt-1">
                  {formatIdr(gbRabAudit.subtotalHps)}
                </p>
                <p className="text-[10.5px] font-mono-data text-[#647068] mt-0.5">
                  AHSP {activeCityProfile.city} · Ov {overheadPct}%
                </p>
              </div>
              <div className="rab-glass-panel rounded-2xl p-4">
                <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">PPN 11%</p>
                <p className="font-mono-data text-lg font-bold text-[#424D46] dark:text-[#B9C4BD] mt-1">
                  {formatIdr(gbRabAudit.ppnHps)}
                </p>
                <p className="text-[10.5px] font-mono-data text-[#647068] mt-0.5">
                  Sesuai Sheet RAB
                </p>
              </div>
              <div className="rab-glass-panel rounded-2xl p-4 border border-[#1E5643]/30 dark:border-[#34D399]/30">
                <p className="text-[11px] text-[#1E5643] dark:text-[#34D399] font-semibold">
                  Total + PPN
                </p>
                <p className="font-mono-data text-xl font-bold text-[#1E5643] dark:text-[#34D399] mt-1">
                  {formatIdr(gbRabAudit.roundedGrandHps)}
                </p>
                <p className="text-[10.5px] font-mono-data text-[#515C55] dark:text-[#96A39B] mt-0.5">
                  {formatIdr(gbRabAudit.costPerM2Hps)}/m² selubung
                </p>
              </div>
              <div className="rab-glass-panel rounded-2xl p-4">
                <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">Estimasi TKDN</p>
                <p className="font-mono-data text-xl font-bold text-[#B85D38] dark:text-[#F09A79] mt-1">
                  {gbTkdnSummary.tkdnPct.toFixed(1)}%
                </p>
                <p className="text-[10.5px] font-mono-data text-[#647068] mt-0.5">
                  KDN {formatIdr(gbTkdnSummary.totalKdn)}
                </p>
              </div>
            </div>

            {/* Optional Breakdown BarChart */}
            {gbEnvelopeBreakdownChart.length > 0 && (
              <div className="rab-glass-panel rounded-3xl p-5 flex flex-col justify-between">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      Komposisi Biaya Material Selubung Hijau · {activeCityProfile.city}
                    </h3>
                    <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                      Distribusi biaya per elemen selubung dalam Juta Rupiah {gbAutoSync ? 'Sinkronisasi OTTV/RTTV Otomatis' : 'Diedit Manual'}
                    </p>
                  </div>
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={gbEnvelopeBreakdownChart} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,112,104,0.28)" />
                      <XAxis dataKey="elemen" tick={{ fontSize: 11, fill: '#515C55' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#515C55' }} />
                      <Tooltip
                        formatter={(val) => [`Rp ${val ?? 0} Juta`, 'Estimasi Biaya']}
                        contentStyle={{ borderRadius: 12, borderColor: '#E4DFD5', fontSize: 12 }}
                      />
                      <Bar dataKey="BiayaJuta" name="Biaya Elemen" fill="#1E5643" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Per-Floor Cost Summary & Filter for Green Building RAB */}
            <div className="rab-glass-panel rounded-3xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                    <span>Rekapitulasi Biaya per Lantai</span>
                  </h3>
                  <p className="text-[11.5px] text-[#515C55] dark:text-[#96A39B]">
                    Klik lantai untuk menyaring daftar pekerjaan selubung per zona lantai.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGbFloorFilter('Semua')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    gbFloorFilter === 'Semua'
                      ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                      : 'bg-white/80 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-[#424D46] dark:text-[#B9C4BD]'
                  }`}
                >
                  Semua Lantai
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {gbRabAudit.floorSummaries.map((fs) => {
                  const sub = showAuditMode ? fs.subtotalContract : fs.subtotalHps;
                  const pct = showAuditMode ? fs.weightPctContract : fs.weightPctHps;
                  const isSelected = gbFloorFilter === fs.floor;
                  return (
                    <button
                      key={`gb-fl-${fs.floor}`}
                      type="button"
                      onClick={() => setGbFloorFilter(isSelected ? 'Semua' : fs.floor)}
                      className={`text-left rounded-2xl p-3 border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#1E5643]/12 dark:bg-[#34D399]/16 border-[#1E5643] dark:border-[#34D399] shadow-sm'
                          : 'bg-white/75 dark:bg-[#0D110F]/65 border-[#E4DFD5] dark:border-white/12 hover:border-[#1E5643]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[#171B18] dark:text-[#EEF1EF] truncate">
                          {fs.floor}
                        </span>
                        <span className="font-mono-data text-[10.5px] font-semibold text-[#1E5643] dark:text-[#34D399]">
                          {pct.toFixed(1)}%
                        </span>
                      </div>
                      <p className="font-mono-data text-sm font-bold text-[#171B18] dark:text-[#EEF1EF] mt-1 tabular-nums">
                        {formatIdr(sub)}
                      </p>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-[#E4DFD5]/80 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#1E5643] dark:bg-[#34D399] transition-all"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <p className="text-[10px] font-mono-data text-[#647068] dark:text-[#8E9B93] mt-1">
                        {fs.itemCount} item pekerjaan
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Green Building Envelope BoQ Interactive Table (Grouped by 13 Divisions) */}
            <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Daftar Pekerjaan Selubung Green Building
                    {gbFloorFilter !== 'Semua' ? ` · Filter: ${gbFloorFilter}` : ''}
                  </h3>
                  <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                    Dikelompokkan otomatis per kelompok pekerjaan lengkap dengan subtotal &amp; bobot, acuan AHSP <strong>{activeCityProfile.city}</strong>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={gbAddHspkId}
                    onChange={(e) => setGbAddHspkId(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF] max-w-[240px]"
                  >
                    {HSPK_ITEMS.map((h) => {
                      const p = computeAhspBreakdown(h, region, coefOverrides, activeCityProfile, overheadPct);
                      return (
                        <option key={h.id} value={h.id}>
                          {h.code} — {h.name.slice(0, 34)} · {formatIdr(p.hargaSatuanPekerjaan)}/{h.unit}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    aria-label="Pilih lantai untuk item Green Building"
                    value={gbAddFloor}
                    onChange={(e) => setGbAddFloor(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]"
                  >
                    {floors.map((fl) => (
                      <option key={fl} value={fl}>
                        {fl}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={gbAddVol}
                    onChange={(e) => setGbAddVol(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 px-2.5 py-2 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const found = HSPK_ITEMS.find((h) => h.id === gbAddHspkId);
                      if (found) handleAddHspkToBoq(found, gbAddVol, 'green', undefined, gbAddFloor);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAuditMode((v) => !v)}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      showAuditMode
                        ? 'bg-[#B85D38] text-white border-[#B85D38]'
                        : 'bg-white/75 dark:bg-[#0D110F]/75 border-[#D8D5CD] dark:border-white/15 text-[#424D46] dark:text-[#B9C4BD]'
                    }`}
                  >
                    {showAuditMode ? 'Audit 3 Tahap: AKTIF' : 'Mode Audit'}
                  </button>
                </div>
              </div>

              {(() => {
                const gbGrandSub = showAuditMode
                  ? gbRabAudit.subtotalContract
                  : gbRabAudit.subtotalHps;
                const visibleGbLines = gbRabAudit.evaluatedLines.filter(
                  (l) => gbFloorFilter === 'Semua' || l.floor === gbFloorFilter
                );
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#D8D5CD] dark:border-white/15 text-[#515C55] dark:text-[#96A39B]">
                          <th className="py-2.5 pr-2 font-semibold w-14">No</th>
                          <th className="py-2.5 px-2 font-semibold">Uraian Pekerjaan &amp; Kode AHSP</th>
                          <th className="py-2.5 px-2 font-semibold">Lantai</th>
                          <th className="py-2.5 px-2 font-semibold text-right">Volume</th>
                          <th className="py-2.5 px-2 font-semibold text-center">Sat</th>
                          <th className="py-2.5 px-2 font-semibold text-right">
                            Harga Satuan · {activeCityProfile.city}
                          </th>
                          {showAuditMode && (
                            <>
                              <th className="py-2.5 px-2 font-semibold text-right">H.Sat Kontrak</th>
                              <th className="py-2.5 px-2 font-semibold text-right">Deviasi</th>
                              <th className="py-2.5 px-2 font-semibold text-right">Vol Audit</th>
                            </>
                          )}
                          <th className="py-2.5 px-2 font-semibold text-right">Jumlah Harga</th>
                          <th className="py-2.5 px-2 font-semibold text-right">Bobot</th>
                          <th className="py-2.5 pl-2 font-semibold text-right">Hapus</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4DFD5]/70 dark:divide-white/10">
                        {visibleGbLines.length === 0 ? (
                          <tr>
                            <td
                              colSpan={showAuditMode ? 12 : 9}
                              className="py-8 text-center text-xs text-[#647068]"
                            >
                              Tidak ada item Green Building pada lantai <strong>{gbFloorFilter}</strong>.
                            </td>
                          </tr>
                        ) : (
                          RAB_DIVISIONS.map((divMeta) => {
                            const divLines = visibleGbLines.filter((l) => l.division === divMeta.id);
                            if (divLines.length === 0) return null;
                            const divSub = divLines.reduce(
                              (s, l) => s + (showAuditMode ? l.totalContract : l.totalHps),
                              0
                            );
                            const divPct = gbGrandSub > 0 ? (divSub / gbGrandSub) * 100 : 0;
                            return (
                              <React.Fragment key={`gb-div-${divMeta.id}`}>
                                <tr className="bg-[#1E5643]/10 dark:bg-[#34D399]/12">
                                  <td
                                    colSpan={showAuditMode ? 9 : 6}
                                    className="py-2 px-3 font-bold text-xs text-[#113126] dark:text-[#C5F2DE] uppercase tracking-wide"
                                  >
                                    {divMeta.label} · {divLines.length} item
                                  </td>
                                  <td className="py-2 px-2 font-mono-data text-right font-bold text-[#113126] dark:text-[#C5F2DE] tabular-nums whitespace-nowrap">
                                    {formatIdr(divSub)}
                                  </td>
                                  <td className="py-2 px-2 font-mono-data text-right font-bold text-[#1E5643] dark:text-[#34D399] tabular-nums whitespace-nowrap">
                                    {divPct.toFixed(2)}%
                                  </td>
                                  <td />
                                </tr>
                                {divLines.map((line, idx) => {
                                  const hspkRef = HSPK_ITEMS.find((h) => h.id === line.hspkId);
                                  const amt = showAuditMode ? line.totalContract : line.totalHps;
                                  const wt = showAuditMode
                                    ? line.weightPctContract
                                    : line.weightPctHps;
                                  return (
                                    <tr
                                      key={line.id}
                                      className={
                                        showAuditMode && line.isMarkupFlag
                                          ? 'bg-[#B85D38]/10 hover:bg-[#B85D38]/16'
                                          : 'hover:bg-[#1E5643]/8 dark:hover:bg-[#34D399]/10'
                                      }
                                    >
                                      <td className="py-2.5 pr-2 font-mono-data text-[#647068] whitespace-nowrap">
                                        {divMeta.roman}.{idx + 1}
                                      </td>
                                      <td className="py-2.5 px-2 text-[#171B18] dark:text-[#EEF1EF] min-w-[230px]">
                                        <p className="font-medium leading-snug">{line.name}</p>
                                        <div className="flex flex-wrap items-center gap-2 mt-1">
                                          {hspkRef ? (
                                            <button
                                              type="button"
                                              onClick={() => openHspkModal(hspkRef)}
                                              className="font-mono-data text-[10.5px] font-semibold text-[#1E5643] dark:text-[#34D399] hover:underline cursor-pointer"
                                            >
                                              {line.code} · Lihat AHSP →
                                            </button>
                                          ) : (
                                            <span className="font-mono-data text-[10.5px] text-[#647068]">
                                              {line.code}
                                            </span>
                                          )}

                                          {/* Inline Per-Item Foto / Sketsa Upload (Synced to PDF Section V) */}
                                          {(line.customSketchImage || line.volSketchImageDataUrl) ? (
                                            <div className="inline-flex items-center gap-1.5 pl-1 pr-1.5 py-0.5 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-500/30">
                                              <LoadingImage
                                                src={line.customSketchImage || line.volSketchImageDataUrl}
                                                alt={`Foto ${line.name}`}
                                                className="w-7 h-5 object-contain rounded bg-white border border-slate-200"
                                              />
                                              <label className="text-[10px] font-medium text-[#064E3B] dark:text-[#34D399] hover:underline cursor-pointer">
                                                Ganti
                                                <input
                                                  type="file"
                                                  accept="image/png,image/jpeg,image/webp"
                                                  className="hidden"
                                                  onChange={(e) => {
                                                    const f = e.target.files?.[0];
                                                    e.target.value = '';
                                                    handleUploadItemSketch('green', line.id, f);
                                                  }}
                                                />
                                              </label>
                                              <button
                                                type="button"
                                                onClick={() => handleClearItemSketch('green', line.id)}
                                                aria-label={`Hapus foto / sketsa ${line.name}`}
                                                title="Hapus foto / sketsa"
                                                className="w-4 h-4 rounded-full hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-300 inline-flex items-center justify-center cursor-pointer text-xs leading-none"
                                              >
                                                ×
                                              </button>
                                            </div>
                                          ) : (
                                            <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-dashed border-[#1E5643]/35 dark:border-[#34D399]/35 bg-white/75 dark:bg-[#0D110F]/75 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-[10px] font-medium text-[#1E5643] dark:text-[#34D399] cursor-pointer transition-colors">
                                              <ImagePlus className="w-3 h-3 shrink-0" />
                                              <span>+ Foto / Sketsa</span>
                                              <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp"
                                                className="hidden"
                                                onChange={(e) => {
                                                  const f = e.target.files?.[0];
                                                  e.target.value = '';
                                                  handleUploadItemSketch('green', line.id, f);
                                                }}
                                              />
                                            </label>
                                          )}
                                        </div>
                                      </td>
                                      <td className="py-2.5 px-2 whitespace-nowrap">
                                        <select
                                          aria-label={`Pilih lantai untuk ${line.name}`}
                                          value={line.floor}
                                          onChange={(e) => {
                                            const nextFl = e.target.value;
                                            setGbAutoSync(false);
                                            setGbBoqItems((prev) =>
                                              prev.map((it) =>
                                                it.id === line.id ? { ...it, floor: nextFl } : it
                                              )
                                            );
                                          }}
                                          className="px-2 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 text-[11px]"
                                        >
                                          {Array.from(new Set([...floors, line.floor])).map((fl) => (
                                            <option key={fl} value={fl}>
                                              {fl}
                                            </option>
                                          ))}
                                        </select>
                                      </td>
                                      <td className="py-2.5 px-2 text-right">
                                        <input
                                          type="number"
                                          min={0}
                                          step="0.5"
                                          value={line.volumeHps}
                                          onChange={(e) => {
                                            const v = Math.max(0, Number(e.target.value) || 0);
                                            setGbAutoSync(false);
                                            setGbBoqItems((prev) =>
                                              prev.map((it) =>
                                                it.id === line.id
                                                  ? { ...it, volumeHps: v, auditPhysicalVolume: v }
                                                  : it
                                              )
                                            );
                                          }}
                                          className="w-20 px-2 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-right"
                                        />
                                      </td>
                                      <td className="py-2.5 px-2 font-mono-data text-center text-[#515C55] dark:text-[#96A39B]">
                                        {line.unit}
                                      </td>
                                      <td className="py-2.5 px-2 font-mono-data text-right text-[#424D46] dark:text-[#B9C4BD] whitespace-nowrap tabular-nums">
                                        {formatIdr(line.unitPriceHps)}
                                      </td>
                                      {showAuditMode && (
                                        <>
                                          <td className="py-2.5 px-2 text-right">
                                            <input
                                              type="number"
                                              min={0}
                                              step={5000}
                                              value={line.contractUnitPrice}
                                              onChange={(e) => {
                                                const v = Math.max(0, Number(e.target.value) || 0);
                                                setGbAutoSync(false);
                                                setGbBoqItems((prev) =>
                                                  prev.map((it) =>
                                                    it.id === line.id
                                                      ? { ...it, contractUnitPrice: v }
                                                      : it
                                                  )
                                                );
                                              }}
                                              className={`w-28 px-2 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border font-mono-data text-right ${
                                                line.isMarkupFlag
                                                  ? 'border-[#B85D38] text-[#B85D38] dark:text-[#F09A79] font-bold'
                                                  : 'border-[#D8D5CD] dark:border-white/15'
                                              }`}
                                            />
                                          </td>
                                          <td className="py-2.5 px-2 font-mono-data text-right whitespace-nowrap">
                                            <span
                                              className={`font-semibold ${
                                                line.isMarkupFlag
                                                  ? 'text-[#B85D38] dark:text-[#F09A79]'
                                                  : 'text-[#1E5643] dark:text-[#34D399]'
                                              }`}
                                            >
                                              {line.markupPct >= 0
                                                ? `+${line.markupPct.toFixed(1)}%`
                                                : `${line.markupPct.toFixed(1)}%`}
                                            </span>
                                          </td>
                                          <td className="py-2.5 px-2 text-right">
                                            <input
                                              type="number"
                                              min={0}
                                              step="0.5"
                                              value={line.auditPhysicalVolume}
                                              onChange={(e) => {
                                                const v = Math.max(0, Number(e.target.value) || 0);
                                                setGbAutoSync(false);
                                                setGbBoqItems((prev) =>
                                                  prev.map((it) =>
                                                    it.id === line.id
                                                      ? { ...it, auditPhysicalVolume: v }
                                                      : it
                                                  )
                                                );
                                              }}
                                              className="w-20 px-2 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-right"
                                            />
                                          </td>
                                        </>
                                      )}
                                      <td className="py-2.5 px-2 font-mono-data text-right font-semibold text-[#171B18] dark:text-[#EEF1EF] whitespace-nowrap tabular-nums">
                                        {formatIdr(amt)}
                                      </td>
                                      <td className="py-2.5 px-2 font-mono-data text-right text-[#1E5643] dark:text-[#34D399] whitespace-nowrap tabular-nums">
                                        {wt.toFixed(2)}%
                                      </td>
                                      <td className="py-2.5 pl-2 text-right">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setGbAutoSync(false);
                                            setGbBoqItems((prev) =>
                                              prev.filter((it) => it.id !== line.id)
                                            );
                                          }}
                                          aria-label="Hapus item BoQ Green Building"
                                          className="p-1.5 rounded-lg text-[#647068] hover:text-[#B85D38] hover:bg-[#B85D38]/10 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </React.Fragment>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* =================================================================
        {/* =================================================================
            MODUL 5: PENYUSUN RAB SIMPEL & EKSPOR TEMPLATE EXCEL 9 SHEET
           ================================================================= */}
        {subTab === 'rab_blank' && (() => {
          const selectedQuickHspk =
            quickFilteredHspk.find((h) => h.id === blankAddHspkId) ||
            quickFilteredHspk[0] ||
            HSPK_ITEMS[0];
          const selectedQuickPrice = selectedQuickHspk
            ? computeAhspBreakdown(
                selectedQuickHspk,
                region,
                coefOverrides,
                activeCityProfile,
                overheadPct
              ).hargaSatuanPekerjaan
            : 0;
          const activeQuickVol = useDimCalc ? computedDimVolume : blankAddVol;
          const quickEstTotal = activeQuickVol * selectedQuickPrice;

          return (
            <div className="space-y-5">
              {/* 1. Compact Project Header + Overhead % + Data Sheet M + Export 9 Sheet */}
              <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono-data text-[#1E5643] dark:text-[#34D399]">
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Penyusunan RAB AHSP {activeCityProfile.city}</span>
                    </div>
                    <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      Rencana Anggaran Biaya
                    </h2>
                    <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                      Pekerjaan otomatis dikelompokkan ke <strong>13 Kelompok Pekerjaan</strong> &amp; dipisahkan per lantai, lalu diekspor ke format 10 sheet · <strong>M · V · D UBA · A · AnT · DA · R UBA · TKDN · RAB · REKAP LANTAI</strong> berumus aktif.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSubTab('kurva_s')}
                      className="px-3 py-2 rounded-xl border border-[#1E5643]/30 dark:border-[#34D399]/30 bg-[#EDF5F1]/85 dark:bg-[#14251E]/85 text-[#1E5643] dark:text-[#34D399] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#1E5643] hover:text-white transition-colors"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Kurva S</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMasterDrawer((v) => !v)}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        showMasterDrawer
                          ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] border-transparent'
                          : 'bg-white/80 dark:bg-[#141A17]/80 border-[#D8D5CD] dark:border-white/15 text-[#171B18] dark:text-[#EEF1EF]'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Data Proyek</span>
                      {showMasterDrawer ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {blankBoqItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setBlankBoqItems([]);
                          setActiveFloorFilter('Semua');
                          onNotify('RAB Dikosongkan', 'Seluruh pekerjaan telah dihapus kembali ke 0 item.');
                        }}
                        className="px-3 py-2 rounded-xl border border-[#B85D38]/40 text-[#B85D38] dark:text-[#F09A79] hover:bg-[#B85D38]/10 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Single clean row: Nama Pekerjaan + Overhead % + Save + Export 10 Sheet */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-5">
                    <label className="block text-xs font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                      Nama Pekerjaan / Proyek
                    </label>
                    <input
                      type="text"
                      value={blankProjectName}
                      onChange={(e) => setBlankProjectName(e.target.value)}
                      placeholder={`Contoh: Pembangunan Gedung Kantor — ${activeCityProfile.city}`}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-xs sm:text-sm text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div className="lg:col-span-3">
                    <label className="block text-xs font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                      Overhead &amp; Profit
                    </label>
                    <div className="flex items-center gap-1.5">
                      {[0, 10, 15].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => handleChangeOverhead(pct)}
                          className={`flex-1 py-2.5 rounded-xl text-xs font-mono-data font-semibold border transition-colors cursor-pointer ${
                            overheadPct === pct
                              ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] border-transparent'
                              : 'bg-white/80 dark:bg-[#0D110F]/80 border-[#D8D5CD] dark:border-white/15 text-[#424D46] dark:text-[#B9C4BD]'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="lg:col-span-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={savingBlankRab}
                      onClick={() => void handleSaveWorkspaceRab('blank')}
                      className="px-3.5 py-2.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingBlankRab ? 'Menyimpan...' : 'Simpan'}</span>
                    </button>
                    <div className="relative flex-1 min-w-[165px]">
                      <button
                        type="button"
                        onClick={() =>
                          setExportMenuOpen((cur) => (cur === 'blank' ? null : 'blank'))
                        }
                        className="w-full px-4 py-2.5 rounded-xl bg-[#B85D38] hover:bg-[#9E4A2A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Ekspor Proyek</span>
                        <ChevronDown className="w-3.5 h-3.5 opacity-85" />
                      </button>
                      {exportMenuOpen === 'blank' && (
                        <div className="absolute right-0 mt-2 w-76 rounded-2xl bg-white dark:bg-[#131916] border border-[#D8D5CD] dark:border-white/15 shadow-xl p-1.5 z-40 space-y-1">
                          <button
                            type="button"
                            onClick={() => handleExportProject13Divisions('blank', 'xlsx')}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#1E5643]/10 dark:hover:bg-[#34D399]/10 flex items-start gap-2.5 cursor-pointer"
                          >
                            <FileSpreadsheet className="w-4 h-4 text-[#1E5643] dark:text-[#34D399] mt-0.5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] flex items-center gap-1">
                                <span>Laporan Pekerjaan per Lantai</span>
                                {!isSignedIn && <Lock className="w-3 h-3 opacity-60" />}
                              </p>
                              <p className="text-[10.5px] text-[#515C55] dark:text-[#96A39B]">
                                Ringkasan, Matriks Pekerjaan × Lantai &amp; sheet tiap lantai
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportProject13Divisions('blank', 'pdf')}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#B85D38]/10 flex items-start gap-2.5 cursor-pointer"
                          >
                            <FileText className="w-4 h-4 text-[#B85D38] mt-0.5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                                Dokumen RAB Lengkap
                              </p>
                              <p className="text-[10.5px] text-[#515C55] dark:text-[#96A39B]">
                                Format cetak A4 10 bagian dengan grafik &amp; pengesahan
                              </p>
                            </div>
                          </button>
                          <div className="border-t border-[#E4DFD5] dark:border-white/10 my-1" />
                          <button
                            type="button"
                            onClick={() => {
                              setExportMenuOpen(null);
                              handleExportOfficial9Sheet('blank');
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#1E5643]/10 dark:hover:bg-[#34D399]/10 flex items-start gap-2.5 cursor-pointer"
                          >
                            <Download className="w-4 h-4 text-[#515C55] dark:text-[#96A39B] mt-0.5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] flex items-center gap-1">
                                <span>Template Resmi RAB 10 Sheet</span>
                                {!isSignedIn && <Lock className="w-3 h-3 opacity-60" />}
                              </p>
                              <p className="text-[10.5px] text-[#515C55] dark:text-[#96A39B]">
                                M · V · D UBA · A · AnT · DA · R UBA · TKDN · RAB
                              </p>
                            </div>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Collapsible Sheet M Master Data Form */}
                {showMasterDrawer && (
                  <div className="rounded-2xl p-4 bg-white/75 dark:bg-[#0D110F]/75 border border-[#1E5643]/25 dark:border-[#34D399]/25 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#1E5643] dark:text-[#34D399]">
                        Identitas Master Proyek
                      </p>
                      <span className="text-[11px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
                        Lokasi: {activeCityProfile.city}, {activeCityProfile.province}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                          Tahun Anggaran
                        </label>
                        <input
                          type="text"
                          value={masterData.tahunAnggaran}
                          onChange={(e) => setMasterData((m) => ({ ...m, tahunAnggaran: e.target.value }))}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 font-mono-data"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                          PPK / Pemilik Proyek
                        </label>
                        <input
                          type="text"
                          value={masterData.ppk}
                          onChange={(e) => setMasterData((m) => ({ ...m, ppk: e.target.value }))}
                          placeholder="Nama PPK / Pemilik"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                          NIP PPK
                        </label>
                        <input
                          type="text"
                          value={masterData.nipPpk}
                          onChange={(e) => setMasterData((m) => ({ ...m, nipPpk: e.target.value }))}
                          placeholder="Opsional"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 font-mono-data"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                          Pelaksana / Kontraktor
                        </label>
                        <input
                          type="text"
                          value={masterData.pelaksana}
                          onChange={(e) => setMasterData((m) => ({ ...m, pelaksana: e.target.value }))}
                          placeholder="PT / CV Pelaksana"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                          Paket Pekerjaan
                        </label>
                        <input
                          type="text"
                          value={masterData.paketPekerjaan}
                          onChange={(e) => setMasterData((m) => ({ ...m, paketPekerjaan: e.target.value }))}
                          placeholder="Nama paket pekerjaan"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                          No. Surat Perjanjian / Kontrak
                        </label>
                        <input
                          type="text"
                          value={masterData.noSuratPerjanjian}
                          onChange={(e) =>
                            setMasterData((m) => ({ ...m, noSuratPerjanjian: e.target.value }))
                          }
                          placeholder="Nomor kontrak"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                          Tanggal Kontrak
                        </label>
                        <input
                          type="text"
                          value={masterData.tanggalKontrak}
                          onChange={(e) => setMasterData((m) => ({ ...m, tanggalKontrak: e.target.value }))}
                          placeholder="Contoh: 12 Mei 2026"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                          Pengawas / Konsultan
                        </label>
                        <input
                          type="text"
                          value={masterData.pengawas}
                          onChange={(e) => setMasterData((m) => ({ ...m, pengawas: e.target.value }))}
                          placeholder="Konsultan Pengawas / MK"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Super-Simple Quick-Add Pekerjaan + Inline Back Up Volume (P x L x T) */}
              <div className="rab-glass-panel rounded-3xl p-5 space-y-3.5 border border-[#1E5643]/25 dark:border-[#34D399]/25">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif-display text-lg sm:text-xl font-semibold tracking-wide text-[#171B18] dark:text-[#EEF1EF]">
                      TAMBAH PEKERJAAN
                    </h3>
                    <p className="text-[11.5px] text-[#515C55] dark:text-[#96A39B]">
                      Pilih kelompok pekerjaan, lantai, dan uraian pekerjaan sesuai AHSP <strong>{activeCityProfile.city}</strong>, lalu ketik volume langsung atau hitung lewat dimensi <strong>P × L × T</strong> .
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setUseDimCalc((v) => !v)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        useDimCalc
                          ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] border-transparent'
                          : 'bg-white/80 dark:bg-[#0D110F]/80 border-[#D8D5CD] dark:border-white/15 text-[#171B18] dark:text-[#EEF1EF]'
                      }`}
                    >
                      <Ruler className="w-3.5 h-3.5" />
                      <span>Hitung P×L×T</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowManualRowForm((v) => !v)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        showManualRowForm
                          ? 'bg-[#B85D38] text-white border-[#B85D38]'
                          : 'border-[#B85D38]/40 bg-[#FDF0EB] dark:bg-[#2A1913] text-[#9E4A2A] dark:text-[#F09A79]'
                      }`}
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>Item Manual</span>
                    </button>
                  </div>
                </div>

                {/* Row 1: Filter Kelompok Pekerjaan + Pilihan Lantai + Tambah Lantai */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
                  <div className="lg:col-span-5">
                    <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                      Filter Kelompok Pekerjaan
                    </label>
                    <select
                      value={quickDivisionFilter}
                      onChange={(e) =>
                        setQuickDivisionFilter(e.target.value as 'Semua' | RabDivisionId)
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                    >
                      <option value="Semua">Semua Kelompok Pekerjaan · {HSPK_ITEMS.length} Item AHSP</option>
                      {RAB_DIVISIONS.map((div) => {
                        const count = HSPK_ITEMS.filter((h) => h.division === div.id).length;
                        return (
                          <option key={div.id} value={div.id}>
                            {div.label} · {count} item
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="lg:col-span-4">
                    <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                      Lantai / Zona Penempatan
                    </label>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={selectedAddFloor}
                        onChange={(e) => setSelectedAddFloor(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]"
                      >
                        {floors.map((fl) => (
                          <option key={fl} value={fl}>
                            {fl}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setShowAddFloorInput((v) => !v)}
                        className="px-2.5 py-2 rounded-xl border border-[#1E5643]/35 dark:border-[#34D399]/35 bg-[#EDF5F1] dark:bg-[#14251E] text-[#1E5643] dark:text-[#34D399] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer hover:bg-[#1E5643] hover:text-white transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Lantai</span>
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                      Cari Cepat Pekerjaan
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#647068] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={quickHspkSearch}
                        onChange={(e) => setQuickHspkSearch(e.target.value)}
                        placeholder="Ketik: pelat, kolom, balok, pipa..."
                        className="w-full pl-8 pr-3 py-2 rounded-xl bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>
                  </div>
                </div>

                {/* Inline + Tambah Lantai Creator */}
                {showAddFloorInput && (
                  <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[#EDF5F1]/80 dark:bg-[#13221C]/80 border border-[#1E5643]/30 dark:border-[#34D399]/30">
                    <Layers className="w-4 h-4 text-[#1E5643] dark:text-[#34D399] shrink-0" />
                    <input
                      type="text"
                      value={newFloorName}
                      onChange={(e) => setNewFloorName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddFloor();
                        }
                      }}
                      placeholder="Nama lantai baru"
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                    />
                    <button
                      type="button"
                      onClick={handleAddFloor}
                      className="px-3 py-1.5 rounded-lg bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] text-xs font-semibold cursor-pointer"
                    >
                      Simpan Lantai
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddFloorInput(false);
                        setNewFloorName('');
                      }}
                      className="p-1.5 rounded-lg text-[#515C55] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Tutup tambah lantai"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Row 2: Pilih Item AHSP + Volume + Tambah */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
                  <div className="lg:col-span-8">
                    <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                      Pilih Pekerjaan AHSP · {quickFilteredHspk.length} tersedia
                    </label>
                    <select
                      value={selectedQuickHspk?.id || ''}
                      onChange={(e) => setBlankAddHspkId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                    >
                      {quickFilteredHspk.map((h) => {
                        const calc = computeAhspBreakdown(
                          h,
                          region,
                          coefOverrides,
                          activeCityProfile,
                          overheadPct
                        );
                        const subTag = h.concreteSubGroup ? ` [${h.concreteSubGroup}]` : '';
                        return (
                          <option key={h.id} value={h.id}>
                            {h.code}{subTag} — {h.name.slice(0, 56)} · {formatIdr(calc.hargaSatuanPekerjaan)}/{h.unit}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                      Volume · {selectedQuickHspk?.unit || 'm²'}
                    </label>
                    <input
                      type="number"
                      min={0.1}
                      step="0.5"
                      disabled={useDimCalc}
                      value={useDimCalc ? computedDimVolume : blankAddVol}
                      onChange={(e) => setBlankAddVol(Math.max(0.1, Number(e.target.value) || 0.1))}
                      className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] disabled:opacity-75"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!selectedQuickHspk) return;
                        const hasDims = useDimCalc && (dimP > 0 || dimL > 0 || dimT > 0);
                        handleAddHspkToBoq(
                          selectedQuickHspk,
                          activeQuickVol,
                          'blank',
                          hasDims
                            ? {
                                volLength: dimP,
                                volWidth: dimL,
                                volHeight: dimT,
                                volCount: Math.max(1, dimJml),
                                volDeduction: Math.max(0, dimDeduct),
                                volSketchNote: dimNote.trim() || undefined,
                              }
                            : undefined,
                          selectedAddFloor
                        );
                      }}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah ke {selectedAddFloor}</span>
                    </button>
                  </div>
                </div>

                {/* Live Price Preview Bar */}
                {selectedQuickHspk && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/60 dark:bg-[#0D110F]/55 border border-[#E4DFD5]/80 dark:border-white/10 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2 text-[#424D46] dark:text-[#B9C4BD]">
                      <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                        {selectedQuickHspk.code}
                      </span>
                      <span>
                        {selectedQuickHspk.category}
                        {selectedQuickHspk.concreteSubGroup
                          ? ` (${selectedQuickHspk.concreteSubGroup})`
                          : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Harga Satuan {activeCityProfile.city}:{' '}
                        <strong className="font-mono-data text-[#171B18] dark:text-[#EEF1EF]">
                          {formatIdr(selectedQuickPrice)} / {selectedQuickHspk.unit}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => openHspkModal(selectedQuickHspk)}
                        className="text-[#1E5643] dark:text-[#34D399] font-semibold underline cursor-pointer"
                      >
                        Intip Analisa AHSP &amp; Bandingkan Kota
                      </button>
                    </div>
                    <span className="font-mono-data font-bold text-[#1E5643] dark:text-[#34D399]">
                      Subtotal Item: {formatIdr(quickEstTotal)}
                    </span>
                  </div>
                )}

                {/* Collapsible P x L x T Back Up Volume Calculator (Feeds Sheet V) */}
                {useDimCalc && (
                  <div className="rounded-2xl p-3.5 bg-[#EDF5F1]/85 dark:bg-[#11221B]/80 border border-[#1E5643]/30 dark:border-[#34D399]/30 grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end text-xs">
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-[10px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                        Panjang P
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={dimP}
                        onChange={(e) => setDimP(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-white/15 font-mono-data"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-[10px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                        Lebar L
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={dimL}
                        onChange={(e) => setDimL(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-white/15 font-mono-data"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-[10px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                        Tinggi/Tebal T
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={dimT}
                        onChange={(e) => setDimT(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-white/15 font-mono-data"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-1">
                      <label className="block text-[10px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                        Jml
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={dimJml}
                        onChange={(e) => setDimJml(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-white/15 font-mono-data"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-[10px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                        Pengurang
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={dimDeduct}
                        onChange={(e) => setDimDeduct(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-white/15 font-mono-data"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-3">
                      <label className="block text-[10px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                        Catatan / Sketsa
                      </label>
                      <input
                        type="text"
                        value={dimNote}
                        onChange={(e) => setDimNote(e.target.value)}
                        placeholder="Misal: Dinding As A-B Lt.1"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-white/15"
                      />
                    </div>
                  </div>
                )}

                {/* Collapsible Manual Custom Row Builder (with 13-Division, Beton Sub-Group & Floor) */}
                {showManualRowForm && (
                  <form
                    onSubmit={handleAddManualBlankRow}
                    className="rounded-2xl p-4 bg-[#F7F5F0]/90 dark:bg-[#0D110F]/80 border border-[#B85D38]/35 grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="col-span-2 sm:col-span-5">
                      <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                        Kelompok Pekerjaan
                      </label>
                      <select
                        value={manualDivision}
                        onChange={(e) => setManualDivision(e.target.value as RabDivisionId)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 text-xs"
                      >
                        {RAB_DIVISIONS.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {manualDivision === 'div-4' ? (
                      <div className="col-span-2 sm:col-span-4">
                        <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                          Sub-Kelompok Beton
                        </label>
                        <select
                          value={manualConcreteSub}
                          onChange={(e) =>
                            setManualConcreteSub(e.target.value as RabConcreteSubGroup)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 text-xs"
                        >
                          {RAB_CONCRETE_SUBGROUPS.map((sg) => (
                            <option key={sg.id} value={sg.id}>
                              {sg.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                    <div
                      className={
                        manualDivision === 'div-4'
                          ? 'col-span-2 sm:col-span-3'
                          : 'col-span-2 sm:col-span-7'
                      }
                    >
                      <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                        Lantai / Zona
                      </label>
                      <select
                        value={selectedAddFloor}
                        onChange={(e) => setSelectedAddFloor(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 text-xs"
                      >
                        {floors.map((fl) => (
                          <option key={fl} value={fl}>
                            {fl}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                        Kode Item
                      </label>
                      <input
                        type="text"
                        value={manualCode}
                        onChange={(e) => setManualCode(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-4">
                      <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                        Uraian Pekerjaan Manual
                      </label>
                      <input
                        type="text"
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder="Contoh: Pemasangan Pintu Kayu Solid + Kusen"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 text-xs"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-1">
                      <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                        Satuan
                      </label>
                      <input
                        type="text"
                        value={manualUnit}
                        onChange={(e) => setManualUnit(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-1">
                      <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                        Volume
                      </label>
                      <input
                        type="number"
                        min={0.1}
                        step="0.5"
                        value={manualVol}
                        onChange={(e) => setManualVol(Math.max(0.1, Number(e.target.value) || 1))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                        Harga Satuan
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={manualHpsPrice}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          setManualHpsPrice(v);
                          setManualContractPrice(v);
                        }}
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-2 flex gap-1.5">
                      <button
                        type="submit"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#B85D38] hover:bg-[#9E4A2A] text-white text-xs font-semibold cursor-pointer"
                      >
                        + Tambah
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* 2B. Kartu Rekapitulasi Biaya per Lantai + Filter Lantai (Always Visible) */}
              {(() => {
                return (
                  <div className="rab-glass-panel rounded-3xl p-5 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF] flex items-center gap-2">
                          <Layers className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                          <span>Rekapitulasi Biaya per Lantai &amp; Zona</span>
                        </h3>
                        <p className="text-[11.5px] text-[#515C55] dark:text-[#96A39B]">
                          Klik kartu lantai untuk memfilter tampilan BoQ di bawah · Tersinkron otomatis ke Sheet <strong>REKAP LANTAI</strong> saat ekspor Excel.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setActiveFloorFilter('Semua')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                            activeFloorFilter === 'Semua'
                              ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                              : 'bg-white/80 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-[#424D46] dark:text-[#B9C4BD]'
                          }`}
                        >
                          Semua Lantai
                        </button>
                        <div className="inline-flex rounded-xl p-0.5 bg-white/75 dark:bg-[#0D110F]/75 border border-[#D8D5CD] dark:border-white/15 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setGroupViewMode('division')}
                            className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                              groupViewMode === 'division'
                                ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                                : 'text-[#515C55] dark:text-[#96A39B]'
                            }`}
                          >
                            Kelompok Pekerjaan
                          </button>
                          <button
                            type="button"
                            onClick={() => setGroupViewMode('floor')}
                            className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                              groupViewMode === 'floor'
                                ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                                : 'text-[#515C55] dark:text-[#96A39B]'
                            }`}
                          >
                            Per Lantai
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                      {blankRabAudit.floorSummaries.map((fs) => {
                        const sub = showAuditMode ? fs.subtotalContract : fs.subtotalHps;
                        const pct = showAuditMode ? fs.weightPctContract : fs.weightPctHps;
                        const isSelected = activeFloorFilter === fs.floor;
                        return (
                          <button
                            key={fs.floor}
                            type="button"
                            onClick={() =>
                              setActiveFloorFilter(isSelected ? 'Semua' : fs.floor)
                            }
                            className={`text-left rounded-2xl p-3 border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#1E5643]/12 dark:bg-[#34D399]/16 border-[#1E5643] dark:border-[#34D399] shadow-sm'
                                : 'bg-white/75 dark:bg-[#0D110F]/65 border-[#E4DFD5] dark:border-white/12 hover:border-[#1E5643]/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-[#171B18] dark:text-[#EEF1EF] truncate">
                                {fs.floor}
                              </span>
                              <span className="font-mono-data text-[10.5px] font-semibold text-[#1E5643] dark:text-[#34D399]">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                            <p className="font-mono-data text-sm font-bold text-[#171B18] dark:text-[#EEF1EF] mt-1 tabular-nums">
                              {formatIdr(sub)}
                            </p>
                            <div className="mt-2 h-1.5 w-full rounded-full bg-[#E4DFD5]/80 dark:bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#1E5643] dark:bg-[#34D399] transition-all"
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                            <p className="text-[10px] font-mono-data text-[#647068] dark:text-[#8E9B93] mt-1">
                              {fs.itemCount} item pekerjaan
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* 3. 13-Division + 5 Beton Sub-Group BoQ Table (with Per-Floor Filter & Mode Audit) */}
              <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      Daftar Pekerjaan RAB
                      {activeFloorFilter !== 'Semua' ? ` · Filter: ${activeFloorFilter}` : ''}
                    </h3>
                    <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                      Otomatis menghitung subtotal &amp; bobot per kelompok pekerjaan, memisahkan 5 sub-kelompok Pekerjaan Beton, serta mengubah lantai dan foto/sketsa langsung per baris.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAuditMode((v) => !v)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        showAuditMode
                          ? 'bg-[#B85D38] text-white border-[#B85D38]'
                          : 'bg-white/80 dark:bg-[#0D110F]/80 border-[#D8D5CD] dark:border-white/15 text-[#424D46] dark:text-[#B9C4BD]'
                      }`}
                    >
                      {showAuditMode ? 'Mode Audit 3 Tahap: AKTIF' : 'Aktifkan Mode Audit'}
                    </button>
                    {showAuditMode && blankBoqItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleExportWorkspaceExcel('blank')}
                        className="px-3 py-1.5 rounded-xl border border-[#1E5643]/40 text-[#1E5643] dark:text-[#34D399] bg-white/80 dark:bg-[#0D110F]/80 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>Excel Audit 3 Tahap</span>
                      </button>
                    )}
                  </div>
                </div>

                {blankBoqItems.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-[#D8D5CD] dark:border-white/15 p-8 text-center space-y-4 bg-white/45 dark:bg-[#0D110F]/45">
                    <div className="w-12 h-12 rounded-2xl bg-[#1E5643]/12 dark:bg-[#34D399]/15 text-[#1E5643] dark:text-[#34D399] mx-auto flex items-center justify-center">
                      <FilePlus2 className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 max-w-lg mx-auto">
                      <h4 className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        Mulai Susun RAB Pekerjaan dari Nol
                      </h4>
                      <p className="text-xs text-[#515C55] dark:text-[#96A39B] leading-relaxed">
                        Pilih kelompok pekerjaan, lantai, dan item pada bagian <strong>TAMBAH PEKERJAAN</strong> di atas. Seluruh rincian <strong>Pekerjaan</strong>, <strong>Rekap per Lantai</strong>, <strong>Kurva S</strong>, dan <strong>Laporan Harian</strong> otomatis terhubung sesuai kota <strong>{activeCityProfile.city}</strong>.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={handleLoadSample13Divisions}
                        className="px-4 py-2.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-2 shadow-sm cursor-pointer transition-colors"
                      >
                        <Layers className="w-4 h-4" />
                        <span>Muat Paket Contoh Pekerjaan + 5 Sub-Beton</span>
                      </button>
                    </div>
                  </div>
                ) : (() => {
                  const grandSubtotal = showAuditMode
                    ? blankRabAudit.subtotalContract
                    : blankRabAudit.subtotalHps;
                  const visibleLines = blankRabAudit.evaluatedLines.filter(
                    (l) =>
                      activeFloorFilter === 'Semua' ||
                      (l.floor || 'Lantai 1') === activeFloorFilter
                  );
                  const colCount = showAuditMode ? 12 : 9;

                  const renderBoqItemRow = (
                    line: (typeof blankRabAudit.evaluatedLines)[number],
                    rowNum: string
                  ) => {
                    const hspkRef = HSPK_ITEMS.find((h) => h.id === line.hspkId);
                    const isEditingDims = editingVolRowId === line.id;
                    const hasDims =
                      (line.volLength ?? 0) > 0 ||
                      (line.volWidth ?? 0) > 0 ||
                      (line.volHeight ?? 0) > 0;
                    const lineAmount = showAuditMode ? line.totalContract : line.totalHps;
                    const lineWeightPct = grandSubtotal > 0 ? (lineAmount / grandSubtotal) * 100 : 0;

                    return (
                      <React.Fragment key={line.id}>
                        <tr
                          className={
                            showAuditMode && line.isMarkupFlag
                              ? 'bg-[#B85D38]/10 hover:bg-[#B85D38]/16'
                              : 'hover:bg-[#1E5643]/8 dark:hover:bg-[#34D399]/10'
                          }
                        >
                          <td className="py-2.5 pr-2 font-mono-data text-[#647068] whitespace-nowrap">
                            {rowNum}
                          </td>
                          <td className="py-2.5 px-2 text-[#171B18] dark:text-[#EEF1EF] min-w-[230px]">
                            <p className="font-medium leading-snug">{line.name}</p>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              {hspkRef ? (
                                <button
                                  type="button"
                                  onClick={() => openHspkModal(hspkRef)}
                                  className="font-mono-data text-[10.5px] font-semibold text-[#1E5643] dark:text-[#34D399] hover:underline cursor-pointer"
                                >
                                  {line.code} · Lihat AHSP →
                                </button>
                              ) : (
                                <span className="font-mono-data text-[10.5px] text-[#647068]">
                                  {line.code}</span>
                              )}
                              {hasDims && (
                                <span className="text-[10px] font-mono-data text-[#1E5643] dark:text-[#34D399]">
                                  · Sheet V: {line.volLength || 1}×{line.volWidth || 1}
                                  {(line.volHeight ?? 0) > 0 ? `×${line.volHeight}` : ''}
                                </span>
                              )}

                              {/* Inline Per-Item Foto / Sketsa Upload (Synced to Section V PDF) */}
                              {(line.customSketchImage || line.volSketchImageDataUrl) ? (
                                <div className="inline-flex items-center gap-1.5 pl-1 pr-1.5 py-0.5 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-500/30">
                                  <LoadingImage
                                    src={line.customSketchImage || line.volSketchImageDataUrl}
                                    alt={`Foto ${line.name}`}
                                    className="w-7 h-5 object-contain rounded bg-white border border-slate-200"
                                  />
                                  <label className="text-[10px] font-medium text-[#064E3B] dark:text-[#34D399] hover:underline cursor-pointer">
                                    Ganti
                                    <input
                                      type="file"
                                      accept="image/png,image/jpeg,image/webp"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        e.target.value = '';
                                        handleUploadItemSketch('blank', line.id, f);
                                      }}
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleClearItemSketch('blank', line.id)}
                                    aria-label={`Hapus foto / sketsa ${line.name}`}
                                    title="Hapus foto / sketsa"
                                    className="w-4 h-4 rounded-full hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-300 inline-flex items-center justify-center cursor-pointer text-xs leading-none"
                                  >
                                    ×
                                  </button>
                                </div>
                              ) : (
                                <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-dashed border-[#1E5643]/35 dark:border-[#34D399]/35 bg-white/75 dark:bg-[#0D110F]/75 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-[10px] font-medium text-[#1E5643] dark:text-[#34D399] cursor-pointer transition-colors">
                                  <ImagePlus className="w-3 h-3 shrink-0" />
                                  <span>+ Foto / Sketsa</span>
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      handleUploadItemSketch('blank', line.id, f);
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            <select
                              aria-label={`Pilih lantai untuk ${line.name}`}
                              value={line.floor || 'Lantai 1'}
                              onChange={(e) => {
                                const nextFl = e.target.value;
                                setBlankBoqItems((prev) =>
                                  prev.map((it) =>
                                    it.id === line.id ? { ...it, floor: nextFl } : it
                                  )
                                );
                              }}
                              className="px-2 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF]"
                            >
                              {Array.from(new Set([...floors, line.floor || 'Lantai 1'])).map(
                                (fl) => (
                                  <option key={fl} value={fl}>
                                    {fl}
                                  </option>
                                )
                              )}
                            </select>
                          </td>
                          <td className="py-2.5 px-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                step="0.5"
                                value={line.volumeHps}
                                onChange={(e) => {
                                  const v = Math.max(0, Number(e.target.value) || 0);
                                  setBlankBoqItems((prev) =>
                                    prev.map((it) =>
                                      it.id === line.id
                                        ? { ...it, volumeHps: v, auditPhysicalVolume: v }
                                        : it
                                    )
                                  );
                                }}
                                className="w-20 px-2 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-right"
                              />
                              <button
                                type="button"
                                title="Hitung Back Up Volume P×L×T"
                                onClick={() =>
                                  setEditingVolRowId(isEditingDims ? null : line.id)
                                }
                                className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                                  isEditingDims || hasDims
                                    ? 'bg-[#1E5643]/15 border-[#1E5643]/40 text-[#1E5643] dark:text-[#34D399]'
                                    : 'border-[#D8D5CD] dark:border-white/15 text-[#647068] hover:text-[#1E5643]'
                                }`}
                              >
                                <Ruler className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-mono-data text-center text-[#515C55] dark:text-[#96A39B]">
                            {line.unit}
                          </td>
                          <td className="py-2.5 px-2 font-mono-data text-right text-[#424D46] dark:text-[#B9C4BD] whitespace-nowrap tabular-nums">
                            {formatIdr(line.unitPriceHps)}
                          </td>
                          {showAuditMode && (
                            <>
                              <td className="py-2.5 px-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  step={5000}
                                  value={line.contractUnitPrice}
                                  onChange={(e) => {
                                    const v = Math.max(0, Number(e.target.value) || 0);
                                    setBlankBoqItems((prev) =>
                                      prev.map((it) =>
                                        it.id === line.id ? { ...it, contractUnitPrice: v } : it
                                      )
                                    );
                                  }}
                                  className={`w-28 px-2 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border font-mono-data text-right ${
                                    line.isMarkupFlag
                                      ? 'border-[#B85D38] text-[#B85D38] dark:text-[#F09A79] font-bold'
                                      : 'border-[#D8D5CD] dark:border-white/15'
                                  }`}
                                />
                              </td>
                              <td className="py-2.5 px-2 font-mono-data text-right whitespace-nowrap">
                                <span
                                  className={`font-semibold ${
                                    line.isMarkupFlag
                                      ? 'text-[#B85D38] dark:text-[#F09A79]'
                                      : 'text-[#1E5643] dark:text-[#34D399]'
                                  }`}
                                >
                                  {line.markupPct >= 0
                                    ? `+${line.markupPct.toFixed(1)}%`
                                    : `${line.markupPct.toFixed(1)}%`}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  value={line.auditPhysicalVolume}
                                  onChange={(e) => {
                                    const v = Math.max(0, Number(e.target.value) || 0);
                                    setBlankBoqItems((prev) =>
                                      prev.map((it) =>
                                        it.id === line.id
                                          ? { ...it, auditPhysicalVolume: v }
                                          : it
                                      )
                                    );
                                  }}
                                  className="w-20 px-2 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-right"
                                />
                              </td>
                            </>
                          )}
                          <td className="py-2.5 px-2 font-mono-data text-right font-semibold text-[#171B18] dark:text-[#EEF1EF] whitespace-nowrap tabular-nums">
                            {formatIdr(lineAmount)}
                          </td>
                          <td className="py-2.5 px-2 font-mono-data text-right text-[#1E5643] dark:text-[#34D399] whitespace-nowrap tabular-nums">
                            {lineWeightPct.toFixed(2)}%
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setBlankBoqItems((prev) =>
                                  prev.filter((it) => it.id !== line.id)
                                )
                              }
                              aria-label="Hapus item RAB"
                              className="p-1.5 rounded-lg text-[#647068] hover:text-[#B85D38] hover:bg-[#B85D38]/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>

                        {/* Inline Sheet V Dimension Editor Row */}
                        {isEditingDims && (
                          <tr className="bg-[#EDF5F1]/75 dark:bg-[#102019]/75">
                            <td colSpan={colCount} className="p-3">
                              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end text-[11px]">
                                {(
                                  [
                                    { key: 'volLength', label: 'P (m)' },
                                    { key: 'volWidth', label: 'L (m)' },
                                    { key: 'volHeight', label: 'T (m)' },
                                    { key: 'volCount', label: 'Jml' },
                                    { key: 'volDeduction', label: 'Pengurang' },
                                  ] as const
                                ).map((fld) => (
                                  <div key={fld.key} className="col-span-1 sm:col-span-2">
                                    <label className="block text-[10px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-0.5">
                                      {fld.label}
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.1"
                                      value={line[fld.key] ?? (fld.key === 'volCount' ? 1 : 0)}
                                      onChange={(e) => {
                                        const val = Math.max(0, Number(e.target.value) || 0);
                                        setBlankBoqItems((prev) =>
                                          prev.map((it) => {
                                            if (it.id !== line.id) return it;
                                            const updated = { ...it, [fld.key]: val };
                                            const p = updated.volLength || 0;
                                            const l = updated.volWidth || 0;
                                            const t = updated.volHeight || 0;
                                            const j = Math.max(1, updated.volCount || 1);
                                            const d = Math.max(0, updated.volDeduction || 0);
                                            if (p > 0 || l > 0 || t > 0) {
                                              const vol = Number(
                                                Math.max(
                                                  0,
                                                  (p > 0 ? p : 1) *
                                                    (l > 0 ? l : 1) *
                                                    (t > 0 ? t : 1) *
                                                    j -
                                                    d
                                                ).toFixed(3)
                                              );
                                              updated.volumeHps = vol;
                                              updated.auditPhysicalVolume = vol;
                                            }
                                            return updated;
                                          })
                                        );
                                      }}
                                      className="w-full px-2 py-1 rounded-lg bg-white dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-white/15 font-mono-data"
                                    />
                                  </div>
                                ))}
                                <div className="col-span-2 sm:col-span-2">
                                  <label className="block text-[10px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-0.5">
                                    Catatan Sheet V
                                  </label>
                                  <input
                                    type="text"
                                    value={line.volSketchNote || ''}
                                    onChange={(e) => {
                                      const note = e.target.value;
                                      setBlankBoqItems((prev) =>
                                        prev.map((it) =>
                                          it.id === line.id ? { ...it, volSketchNote: note } : it
                                        )
                                      );
                                    }}
                                    placeholder="As / Zona"
                                    className="w-full px-2 py-1 rounded-lg bg-white dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-white/15"
                                  />
                                </div>
                                <div className="col-span-2 sm:col-span-7 flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#1E5643]/15 dark:border-white/10">
                                  <div className="flex items-center gap-2">
                                    {(line.customSketchImage || line.volSketchImageDataUrl) ? (
                                      <LoadingImage
                                        src={line.customSketchImage || line.volSketchImageDataUrl}
                                        alt={`Sketsa ${line.name}`}
                                        className="w-12 h-8 object-contain rounded border border-[#D8D5CD] bg-white"
                                      />
                                    ) : null}
                                    <span className="text-[10px] text-[#515C55] dark:text-[#A4B0A9]">
                                      {(line.customSketchImage || line.volSketchImageDataUrl)
                                        ? 'Foto / sketsa terpasang pada Bagian V (PDF)'
                                        : 'Diagram dimensi otomatis aktif di Bagian V PDF (opsional: unggah foto / sketsa)'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <label className="px-2.5 py-1 rounded-lg border border-[#1E5643]/30 dark:border-[#34D399]/30 bg-white dark:bg-[#0D110F] text-[#1E5643] dark:text-[#34D399] text-[10px] font-semibold cursor-pointer hover:bg-[#1E5643]/5 inline-flex items-center gap-1">
                                      <ImagePlus className="w-3 h-3" />
                                      <span>
                                        {(line.customSketchImage || line.volSketchImageDataUrl)
                                          ? 'Ganti Foto / Sketsa'
                                          : '+ Foto / Sketsa'}
                                      </span>
                                      <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        className="hidden"
                                        onChange={(e) => {
                                          const f = e.target.files?.[0];
                                          e.target.value = '';
                                          handleUploadItemSketch('blank', line.id, f);
                                        }}
                                      />
                                    </label>
                                    {(line.customSketchImage || line.volSketchImageDataUrl) && (
                                      <button
                                        type="button"
                                        onClick={() => handleClearItemSketch('blank', line.id)}
                                        className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-[10px] font-semibold cursor-pointer"
                                      >
                                        × Hapus
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  };

                  const renderDivisionBlock = (
                    divMeta: (typeof RAB_DIVISIONS)[number],
                    divLines: typeof visibleLines,
                    collapseKey: string
                  ) => {
                    const isCollapsed = Boolean(collapsedDivisions[collapseKey]);
                    const divSubtotal = divLines.reduce(
                      (s, l) => s + (showAuditMode ? l.totalContract : l.totalHps),
                      0
                    );
                    const divWeightPct =
                      grandSubtotal > 0 ? (divSubtotal / grandSubtotal) * 100 : 0;

                    return (
                      <React.Fragment key={collapseKey}>
                        <tr
                          onClick={() =>
                            setCollapsedDivisions((prev) => ({
                              ...prev,
                              [collapseKey]: !prev[collapseKey],
                            }))
                          }
                          className="bg-[#1E5643]/10 dark:bg-[#34D399]/12 cursor-pointer hover:bg-[#1E5643]/16 dark:hover:bg-[#34D399]/18 transition-colors"
                        >
                          <td colSpan={showAuditMode ? 9 : 6} className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              {isCollapsed ? (
                                <ChevronDown className="w-4 h-4 text-[#1E5643] dark:text-[#34D399] shrink-0" />
                              ) : (
                                <ChevronUp className="w-4 h-4 text-[#1E5643] dark:text-[#34D399] shrink-0" />
                              )}
                              <span className="font-bold text-xs text-[#113126] dark:text-[#C5F2DE] uppercase tracking-wide">
                                {divMeta.label}
                              </span>
                              <span className="font-mono-data text-[10.5px] text-[#515C55] dark:text-[#96A39B]">
                                {divLines.length} item
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-mono-data text-right font-bold text-[#113126] dark:text-[#C5F2DE] whitespace-nowrap tabular-nums">
                            {formatIdr(divSubtotal)}
                          </td>
                          <td className="py-2.5 px-2 font-mono-data text-right font-bold text-[#1E5643] dark:text-[#34D399] whitespace-nowrap tabular-nums">
                            {divWeightPct.toFixed(2)}%
                          </td>
                          <td className="py-2.5 pl-2" />
                        </tr>

                        {!isCollapsed &&
                          (divMeta.id === 'div-4'
                            ? RAB_CONCRETE_SUBGROUPS.map((sg) => {
                                const sgLines = divLines.filter(
                                  (l) =>
                                    resolveConcreteSubGroup({
                                      concreteSubGroup: l.concreteSubGroup,
                                      name: l.name,
                                    }) === sg.id
                                );
                                if (sgLines.length === 0) return null;
                                const sgSub = sgLines.reduce(
                                  (s, l) => s + (showAuditMode ? l.totalContract : l.totalHps),
                                  0
                                );
                                const sgPct = grandSubtotal > 0 ? (sgSub / grandSubtotal) * 100 : 0;
                                return (
                                  <React.Fragment key={`${collapseKey}-${sg.id}`}>
                                    <tr className="bg-[#EDF5F1]/90 dark:bg-[#14251E]/85">
                                      <td
                                        colSpan={showAuditMode ? 9 : 6}
                                        className="py-1.5 pl-8 pr-3 text-[11px] font-semibold text-[#1E5643] dark:text-[#34D399]"
                                      >
                                        {sg.label} · {sgLines.length} item
                                      </td>
                                      <td className="py-1.5 px-2 font-mono-data text-right text-[11px] font-semibold text-[#1E5643] dark:text-[#34D399] whitespace-nowrap tabular-nums">
                                        {formatIdr(sgSub)}
                                      </td>
                                      <td className="py-1.5 px-2 font-mono-data text-right text-[11px] font-semibold text-[#1E5643] dark:text-[#34D399] whitespace-nowrap tabular-nums">
                                        {sgPct.toFixed(2)}%
                                      </td>
                                      <td />
                                    </tr>
                                    {sgLines.map((line, i) =>
                                      renderBoqItemRow(line, `${sg.code}.${i + 1}`)
                                    )}
                                  </React.Fragment>
                                );
                              })
                            : divLines.map((line, i) =>
                                renderBoqItemRow(line, `${divMeta.roman}.${i + 1}`)
                              ))}
                      </React.Fragment>
                    );
                  };

                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#D8D5CD] dark:border-white/15 text-[#515C55] dark:text-[#96A39B]">
                            <th className="py-2.5 pr-2 font-semibold w-14">No</th>
                            <th className="py-2.5 px-2 font-semibold">Uraian Pekerjaan &amp; Kode AHSP</th>
                            <th className="py-2.5 px-2 font-semibold">Lantai</th>
                            <th className="py-2.5 px-2 font-semibold text-right">Volume</th>
                            <th className="py-2.5 px-2 font-semibold text-center">Sat</th>
                            <th className="py-2.5 px-2 font-semibold text-right">
                              Harga Satuan · {activeCityProfile.city}
                            </th>
                            {showAuditMode && (
                              <>
                                <th className="py-2.5 px-2 font-semibold text-right">H.Sat Kontrak</th>
                                <th className="py-2.5 px-2 font-semibold text-right">Deviasi</th>
                                <th className="py-2.5 px-2 font-semibold text-right">Vol Audit</th>
                              </>
                            )}
                            <th className="py-2.5 px-2 font-semibold text-right">Jumlah Harga</th>
                            <th className="py-2.5 px-2 font-semibold text-right">Bobot</th>
                            <th className="py-2.5 pl-2 font-semibold text-right">Hapus</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E4DFD5]/70 dark:divide-white/10">
                          {visibleLines.length === 0 ? (
                            <tr>
                              <td
                                colSpan={colCount}
                                className="py-8 text-center text-xs text-[#647068]"
                              >
                                Belum ada item pekerjaan pada lantai <strong>{activeFloorFilter}</strong>. Pilih lantai lain atau tambahkan item baru di atas.
                              </td>
                            </tr>
                          ) : groupViewMode === 'division' ? (
                            RAB_DIVISIONS.map((divMeta) => {
                              const divLines = visibleLines.filter(
                                (l) =>
                                  resolveDivisionForItem({
                                    division: l.division,
                                    category: l.category,
                                    name: l.name,
                                  }).id === divMeta.id
                              );
                              if (divLines.length === 0) return null;
                              return renderDivisionBlock(divMeta, divLines, `wbs-${divMeta.id}`);
                            })
                          ) : (
                            Array.from(
                              new Set([
                                ...floors,
                                ...visibleLines.map((l) => l.floor || 'Lantai 1'),
                              ])
                            ).map((fl) => {
                              const flLines = visibleLines.filter(
                                (l) => (l.floor || 'Lantai 1') === fl
                              );
                              if (flLines.length === 0) return null;
                              const flSub = flLines.reduce(
                                (s, l) => s + (showAuditMode ? l.totalContract : l.totalHps),
                                0
                              );
                              const flPct = grandSubtotal > 0 ? (flSub / grandSubtotal) * 100 : 0;
                              return (
                                <React.Fragment key={`floor-group-${fl}`}>
                                  <tr className="bg-[#171B18]/8 dark:bg-white/10">
                                    <td
                                      colSpan={showAuditMode ? 9 : 6}
                                      className="py-2.5 px-3 font-bold text-xs text-[#171B18] dark:text-[#EEF1EF] uppercase tracking-wide"
                                    >
                                      ZONA / LANTAI: {fl} · {flLines.length} item
                                    </td>
                                    <td className="py-2.5 px-2 font-mono-data text-right font-bold text-[#171B18] dark:text-[#EEF1EF] whitespace-nowrap tabular-nums">
                                      {formatIdr(flSub)}
                                    </td>
                                    <td className="py-2.5 px-2 font-mono-data text-right font-bold text-[#1E5643] dark:text-[#34D399] whitespace-nowrap tabular-nums">
                                      {flPct.toFixed(2)}%
                                    </td>
                                    <td />
                                  </tr>
                                  {RAB_DIVISIONS.map((divMeta) => {
                                    const divLines = flLines.filter(
                                      (l) =>
                                        resolveDivisionForItem({
                                          division: l.division,
                                          category: l.category,
                                          name: l.name,
                                        }).id === divMeta.id
                                    );
                                    if (divLines.length === 0) return null;
                                    return renderDivisionBlock(
                                      divMeta,
                                      divLines,
                                      `fl-${fl}-${divMeta.id}`
                                    );
                                  })}
                                </React.Fragment>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>

              {/* 3B. Rekapitulasi 13 Divisi (Persiapan hingga Finishing — Always Visible & Dynamic) */}
              {(() => {
                const grandSub = showAuditMode
                  ? blankRabAudit.subtotalContract
                  : blankRabAudit.subtotalHps;
                const divRows = blankRabAudit.divisionSummaries.map((ds) => ({
                  divMeta: ds.division,
                  count: ds.itemCount,
                  subtotal: showAuditMode ? ds.subtotalContract : ds.subtotalHps,
                  weight: showAuditMode ? ds.weightPctContract : ds.weightPctHps,
                }));

                return (
                  <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif-display text-lg sm:text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          Rekapitulasi Kelompok Pekerjaan
                        </h3>
                        <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                          Ringkasan otomatis subtotal biaya dan persentase bobot tiap kelompok pekerjaan yang terhubung langsung ke perhitungan <strong>Kurva S</strong>.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSubTab('kurva_s')}
                        className="px-3 py-1.5 rounded-xl bg-[#1E5643]/10 dark:bg-[#34D399]/14 border border-[#1E5643]/30 dark:border-[#34D399]/30 text-[#1E5643] dark:text-[#34D399] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#1E5643] hover:text-white transition-colors"
                      >
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>Lihat Kurva S</span>
                      </button>
                    </div>
                    {/* Recharts Donut Visualization Panel (Lazy-Loaded for Mobile Speed) */}
                    <Suspense
                      fallback={
                        <div className="h-[220px] rounded-2xl border border-[#E4DFD5] dark:border-white/10 bg-white/50 dark:bg-[#0D110F]/40 flex items-center justify-center text-xs text-[#647068]">
                          Memuat grafik komposisi biaya...
                        </div>
                      }
                    >
                      <RabCostDonutChartPanel
                        groups={divRows.map(({ divMeta, count, subtotal, weight }) => ({
                          id: divMeta.id,
                          code: divMeta.roman,
                          label: divMeta.label,
                          itemCount: count,
                          subtotal,
                          weightPct: weight,
                        }))}
                        grandSubtotal={grandSub}
                        modeLabel={showAuditMode ? 'Nilai Kontrak' : 'Estimasi HPS'}
                      />
                    </Suspense>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#D8D5CD] dark:border-white/15 text-[#515C55] dark:text-[#96A39B]">
                            <th className="py-2 pr-2 font-semibold w-14">Kode</th>
                            <th className="py-2 px-2 font-semibold">Uraian Kelompok Pekerjaan</th>
                            <th className="py-2 px-2 font-semibold text-right">Subtotal Biaya</th>
                            <th className="py-2 pl-2 font-semibold text-right w-36">Bobot</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E4DFD5]/70 dark:divide-white/10">
                          {divRows.map(({ divMeta, subtotal, weight }) => (
                            <tr
                              key={divMeta.id}
                              className={
                                subtotal > 0
                                  ? 'hover:bg-[#1E5643]/6 dark:hover:bg-[#34D399]/8'
                                  : 'opacity-55'
                              }
                            >
                              <td className="py-2 pr-2 font-mono-data font-bold text-[#1E5643] dark:text-[#34D399]">
                                {divMeta.roman}
                              </td>
                              <td className="py-2 px-2 font-medium text-[#171B18] dark:text-[#EEF1EF]">
                                {divMeta.label}
                              </td>
                              <td className="py-2 px-2 font-mono-data text-right font-semibold text-[#171B18] dark:text-[#EEF1EF] tabular-nums whitespace-nowrap">
                                {formatIdr(subtotal)}
                              </td>
                              <td className="py-2 pl-2">
                                <div className="flex items-center justify-end gap-2">
                                  <div className="hidden sm:block w-16 h-1.5 rounded-full bg-[#E4DFD5]/80 dark:bg-white/10 overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-[#1E5643] dark:bg-[#34D399]"
                                      style={{ width: `${Math.min(100, weight)}%` }}
                                    />
                                  </div>
                                  <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399] tabular-nums w-12 text-right">
                                    {weight.toFixed(2)}%
                                  </span>
                                </div>
                              </td>
                            </tr>
                          ))}
                          <tr className="bg-[#1E5643]/10 dark:bg-[#34D399]/12 font-bold">
                            <td colSpan={2} className="py-2.5 px-2 text-[#113126] dark:text-[#C5F2DE]">
                              TOTAL REKAPITULASI KELOMPOK PEKERJAAN
                            </td>
                            <td className="py-2.5 px-2 font-mono-data text-right text-[#113126] dark:text-[#C5F2DE] tabular-nums whitespace-nowrap">
                              {formatIdr(grandSub)}
                            </td>
                            <td className="py-2.5 pl-2 font-mono-data text-right text-[#1E5643] dark:text-[#34D399] tabular-nums">
                              {grandSub > 0 ? '100.00%' : '0.00%'}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* 4. Clean 4-Metric Summary + 10-Sheet Export Strip */}
              <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  <div className="rounded-2xl p-4 bg-white/75 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12">
                    <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">Jumlah Pekerjaan</p>
                    <p className="font-mono-data text-lg font-bold text-[#171B18] dark:text-[#EEF1EF] mt-1">
                      {formatIdr(blankRabAudit.subtotalHps)}
                    </p>
                    <p className="text-[10.5px] font-mono-data text-[#647068] mt-0.5">
                      {blankBoqItems.length} item · Overhead {overheadPct}%
                    </p>
                  </div>
                  <div className="rounded-2xl p-4 bg-white/75 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12">
                    <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">PPN 11%</p>
                    <p className="font-mono-data text-lg font-bold text-[#424D46] dark:text-[#B9C4BD] mt-1">
                      {formatIdr(blankRabAudit.ppnHps)}
                    </p>
                    <p className="text-[10.5px] font-mono-data text-[#647068] mt-0.5">
                      Otomatis di Sheet RAB
                    </p>
                  </div>
                  <div className="rounded-2xl p-4 bg-[#1E5643]/10 dark:bg-[#34D399]/12 border border-[#1E5643]/30 dark:border-[#34D399]/30">
                    <p className="text-[11px] font-semibold text-[#1E5643] dark:text-[#34D399]">
                      TOTAL RAB + PPN
                    </p>
                    <p className="font-mono-data text-xl font-bold text-[#1E5643] dark:text-[#34D399] mt-1">
                      {formatIdr(blankRabAudit.roundedGrandHps)}
                    </p>
                    <p className="text-[10.5px] font-mono-data text-[#515C55] dark:text-[#96A39B] mt-0.5">
                      Acuan AHSP {activeCityProfile.city}
                    </p>
                  </div>
                  <div className="rounded-2xl p-4 bg-white/75 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12">
                    <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">Estimasi TKDN</p>
                    <p className="font-mono-data text-xl font-bold text-[#B85D38] dark:text-[#F09A79] mt-1">
                      {blankTkdnSummary.tkdnPct.toFixed(1)}%
                    </p>
                    <p className="text-[10.5px] font-mono-data text-[#647068] mt-0.5">
                      KDN {formatIdr(blankTkdnSummary.totalKdn)}
                    </p>
                  </div>
                </div>

                {/* 10-Sheet Excel Template Blueprint Bar + Primary Export Action */}
                <div className="pt-3 border-t border-[#E4DFD5]/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD]">
                      Susunan 10 Bagian Dokumen RAB:
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono-data text-[#1E5643] dark:text-[#34D399]">
                      {[
                        'M',
                        'V',
                        'D UBA',
                        'A',
                        'AnT',
                        'DA',
                        'R UBA',
                        'TKDN',
                        'RAB',
                        'REKAP LANTAI',
                      ].map((sh) => (
                        <span
                          key={sh}
                          className="px-2 py-0.5 rounded-md bg-white/85 dark:bg-[#0D110F]/80 border border-[#1E5643]/25 dark:border-[#34D399]/25 font-semibold"
                        >
                          {sh}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportProject13Divisions('blank', 'pdf')}
                      className="px-4 py-2.5 rounded-xl bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-4 h-4 text-[#34D399]" />
                      <span>Ekspor PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportOfficial9Sheet('blank')}
                      className="px-5 py-2.5 rounded-xl bg-[#B85D38] hover:bg-[#9E4A2A] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      <span>Unduh Template RAB 10 Sheet</span>
                      {!isSignedIn && <Lock className="w-3.5 h-3.5 opacity-80" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Optional Audit 3-Stage Analytics Section (Only visible when Audit Mode is ON) */}
              {showAuditMode && (
                <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-5 border border-[#B85D38]/30">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                    <div className="lg:col-span-6">
                      <label className="block text-xs font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1.5">
                        Acuan Plafon HSBGN · {activeCityProfile.city}
                      </label>
                      <select
                        value={blankPrototypeId}
                        onChange={(e) => setBlankPrototypeId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      >
                        {HSB_PROTOTYPES.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — {formatIdr(getHsbPerM2(p, region, activeCityProfile))}/m²
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="lg:col-span-3">
                      <label className="block text-xs font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1.5">
                        Luas Bangunan
                      </label>
                      <input
                        type="number"
                        min={10}
                        value={blankBuildingArea}
                        onChange={(e) => setBlankBuildingArea(Math.max(10, Number(e.target.value) || 10))}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-sm"
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <label className="block text-xs font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1.5">
                        Jumlah Lantai
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={blankFloorCount}
                        onChange={(e) => setBlankFloorCount(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-sm"
                      />
                    </div>
                  </div>

                  {blankBoqItems.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <div
                        className={`rounded-2xl p-4 border flex items-start gap-3 ${
                          blankRabAudit.isOverHsbgn
                            ? 'bg-[#B85D38]/14 border-[#B85D38]/45 text-[#4A1F10] dark:text-[#FFD6C6]'
                            : 'bg-[#1E5643]/12 border-[#1E5643]/35 text-[#113126] dark:text-[#C5F2DE]'
                        }`}
                      >
                        {blankRabAudit.isOverHsbgn ? (
                          <AlertTriangle className="w-5 h-5 text-[#B85D38] shrink-0 mt-0.5" />
                        ) : (
                          <CheckCircle2 className="w-5 h-5 text-[#1E5643] shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-0.5 text-xs">
                          <p className="font-bold">
                            {blankRabAudit.isOverHsbgn
                              ? `RED FLAG HSBGN: +${blankRabAudit.hsbDeltaPct.toFixed(1)}% di atas plafon`
                              : `KEWAJARAN HSBGN TERPENUHI (${blankRabAudit.hsbDeltaPct.toFixed(1)}% vs Plafon)`}
                          </p>
                          <p className="font-mono-data">
                            Kontrak: {formatIdr(blankRabAudit.costPerM2Contract)}/m² vs Plafon:{' '}
                            {formatIdr(blankRabAudit.hsbCeiling)}/m²
                          </p>
                        </div>
                      </div>
                      <div
                        className={`rounded-2xl p-4 border flex items-start gap-3 ${
                          blankRabAudit.markupFlagCount > 0
                            ? 'bg-amber-500/15 border-amber-500/45 text-amber-950 dark:text-amber-100'
                            : 'bg-[#1E5643]/12 border-[#1E5643]/35 text-[#113126] dark:text-[#C5F2DE]'
                        }`}
                      >
                        {blankRabAudit.markupFlagCount > 0 ? (
                          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                        ) : (
                          <ShieldCheck className="w-5 h-5 text-[#1E5643] shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-0.5 text-xs">
                          <p className="font-bold">
                            {blankRabAudit.markupFlagCount > 0
                              ? `DETEKSI MARK-UP: ${blankRabAudit.markupFlagCount} Item > 10% dari HPS`
                              : 'HARGA SATUAN WAJAR (Tidak ada mark-up > 10%)'}
                          </p>
                          <p className="font-mono-data">
                            Selisih Kontrak vs Audit Fisik: {formatIdr(blankRabAudit.auditSavingOrFinding)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={blankStageChartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,112,104,0.28)" />
                        <XAxis dataKey="tahap" tick={{ fontSize: 11, fill: '#515C55' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#515C55' }} />
                        <Tooltip
                          formatter={(val, name) => [
                            name === 'NilaiMiliar' ? `Rp ${val ?? 0} Miliar` : `Rp ${val ?? 0} Juta/m²`,
                            name === 'NilaiMiliar' ? 'Total Proyek' : 'Biaya per m²',
                          ]}
                          contentStyle={{ borderRadius: 12, borderColor: '#E4DFD5', fontSize: 12 }}
                        />
                        <Legend />
                        <Bar dataKey="NilaiMiliar" name="Total Proyek" fill="#1E5643" radius={[8, 8, 0, 0]} />
                        <Bar dataKey="BiayaPerM2Juta" name="Biaya/m²" fill="#B85D38" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* =================================================================
            MODUL 6: JADWAL & KURVA S INTERAKTIF (BOBOT OTOMATIS + DEVIASI)
           ================================================================= */}
        {subTab === 'kurva_s' && (() => {
          const activeItems = fieldOpsSource === 'green' ? gbBoqItems : blankBoqItems;
          const activeProjName =
            fieldOpsSource === 'green'
              ? gbProjectName.trim() || `RAB Selubung Green Building — ${activeCityProfile.city}`
              : blankProjectName.trim() || `Proyek Konstruksi Gedung — ${activeCityProfile.city}`;

          return (
            <div className="space-y-4">
              <div className="rab-glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[#424D46] dark:text-[#B9C4BD]">
                  <TrendingUp className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                  <span>Sumber Data BoQ Kurva S:</span>
                </div>
                <div className="inline-flex rounded-xl p-0.5 bg-white/80 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15">
                  <button
                    type="button"
                    onClick={() => setFieldOpsSource('blank')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      fieldOpsSource === 'blank'
                        ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    RAB Utama Pekerjaan · {blankBoqItems.length} item
                  </button>
                  <button
                    type="button"
                    onClick={() => setFieldOpsSource('green')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      fieldOpsSource === 'green'
                        ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    Estimasi Biaya Selubung · {gbBoqItems.length} item
                  </button>
                </div>
              </div>

              <Suspense
                fallback={
                  <div className="rab-glass-panel rounded-2xl p-6 text-center text-xs text-[#647068] dark:text-[#8E9B93]">
                    Memuat jadwal Kurva S &amp; Gantt Chart...
                  </div>
                }
              >
                <RabKurvaSModule
                  projectName={activeProjName}
                  cityLabel={`${activeCityProfile.city}, ${activeCityProfile.province}`}
                  items={activeItems}
                  sourceLabel={
                    fieldOpsSource === 'green' ? 'Estimasi Biaya Selubung' : 'RAB Utama Pekerjaan'
                  }
                  totalWeeks={kurvaTotalWeeks}
                  onChangeTotalWeeks={handleChangeKurvaWeeks}
                  scheduleWindows={scheduleWindows}
                  onChangeScheduleWindows={setScheduleWindows}
                  dailyReports={dailyReports}
                  isSignedIn={isSignedIn}
                  onRequireAuthForExport={onRequireAuthForExport}
                  onGoToDailyReport={() => setSubTab('daily_report')}
                  onLoadSample13Divisions={
                    fieldOpsSource === 'blank' ? handleLoadSample13Divisions : undefined
                  }
                  onNotify={onNotify}
                />
              </Suspense>
            </div>
          );
        })()}

        {/* =================================================================
            MODUL 7: LAPORAN HARIAN LAPANGAN (TERINTEGRASI KURVA S REALISASI)
           ================================================================= */}
        {subTab === 'daily_report' && (() => {
          const activeItems = fieldOpsSource === 'green' ? gbBoqItems : blankBoqItems;
          const activeProjName =
            fieldOpsSource === 'green'
              ? gbProjectName.trim() || `RAB Selubung Green Building — ${activeCityProfile.city}`
              : blankProjectName.trim() || `Proyek Konstruksi Gedung — ${activeCityProfile.city}`;

          return (
            <div className="space-y-4">
              <div className="rab-glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[#424D46] dark:text-[#B9C4BD]">
                  <ClipboardList className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                  <span>Target BoQ Progres Harian:</span>
                </div>
                <div className="inline-flex rounded-xl p-0.5 bg-white/80 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15">
                  <button
                    type="button"
                    onClick={() => setFieldOpsSource('blank')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      fieldOpsSource === 'blank'
                        ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    RAB Utama Pekerjaan · {blankBoqItems.length} item
                  </button>
                  <button
                    type="button"
                    onClick={() => setFieldOpsSource('green')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      fieldOpsSource === 'green'
                        ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    Estimasi Biaya Selubung · {gbBoqItems.length} item
                  </button>
                </div>
              </div>

              <Suspense
                fallback={
                  <div className="rab-glass-panel rounded-2xl p-6 text-center text-xs text-[#647068] dark:text-[#8E9B93]">
                    Memuat modul Laporan Harian Lapangan...
                  </div>
                }
              >
                <RabDailyReportModule
                  projectName={activeProjName}
                  cityLabel={`${activeCityProfile.city}, ${activeCityProfile.province}`}
                  items={activeItems}
                  floors={floors}
                  totalWeeks={kurvaTotalWeeks}
                  dailyReports={dailyReports}
                  onChangeDailyReports={setDailyReports}
                  isSignedIn={isSignedIn}
                  onRequireAuthForExport={onRequireAuthForExport}
                  onGoToKurvaS={() => setSubTab('kurva_s')}
                  onLoadSample13Divisions={
                    fieldOpsSource === 'blank' ? handleLoadSample13Divisions : undefined
                  }
                  onNotify={onNotify}
                />
              </Suspense>
            </div>
          );
        })()}

        {/* =================================================================
            TAB 5 (ADMIN ONLY): ADMIN PANEL & DATABASE USER
           ================================================================= */}
        {subTab === 'admin' && isVerifiedAdmin && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="rab-glass-panel rounded-2xl p-4">
                <p className="text-xs text-[#515C55] dark:text-[#96A39B]">Akun Sesi Tercatat</p>
                <p className="font-mono-data text-2xl font-bold text-[#1E5643] dark:text-[#34D399] mt-1">
                  {activeSessions.length}
                </p>
              </div>
              <div className="rab-glass-panel rounded-2xl p-4">
                <p className="text-xs text-[#515C55] dark:text-[#96A39B]">Proyek RAB Tersimpan</p>
                <p className="font-mono-data text-2xl font-bold text-[#171B18] dark:text-[#EEF1EF] mt-1">
                  {rabSubmissionsCount}
                </p>
              </div>
              <div className="rab-glass-panel rounded-2xl p-4">
                <p className="text-xs text-[#515C55] dark:text-[#96A39B]">Override Koefisien AHSP</p>
                <p className="font-mono-data text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">
                  {overrideLogs.length}
                </p>
              </div>
              <div className="rab-glass-panel rounded-2xl p-4">
                <p className="text-xs text-[#515C55] dark:text-[#96A39B]">Akun Diblokir</p>
                <p className="font-mono-data text-2xl font-bold text-[#B85D38] dark:text-[#F09A79] mt-1">
                  {blockedUsers.length}
                </p>
              </div>
            </div>

            {/* Webhook Apps Script URL Control */}
            <div className="rab-glass-panel rounded-3xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                  <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Sinkronisasi Latar Belakang Google Sheets
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onOpenOwnerModal}
                  className="px-3 py-1.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:text-[#0B1411] text-white text-xs font-semibold cursor-pointer"
                >
                  Buka Pengaturan Master Admin
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="url"
                  value={webhookUrlOverride}
                  onChange={(e) => setWebhookUrlOverride(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec (otomatis mewarisi Master Sync Admin bila kosong)"
                  className="flex-1 min-w-[260px] px-3.5 py-2 rounded-xl bg-white/85 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-xs font-mono-data"
                />
                <button
                  type="button"
                  onClick={() =>
                    void recordAuditEvent('USER_LOGIN', 'Tes ping sinkronisasi Google Sheets oleh Admin', {
                      test: true,
                      googleClientId: GOOGLE_CLIENT_ID,
                    }).then(() =>
                      onNotify('Ping Webhook Dikirim', 'Event uji dikirim asinkron ke Google Apps Script.')
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-[#171B18] dark:bg-[#EEF1EF] text-white dark:text-[#171B18] text-xs font-semibold cursor-pointer"
                >
                  Tes Sync Sheets
                </button>
              </div>
            </div>

            {/* Accounts & Blocklist Control */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rab-glass-panel rounded-3xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                  <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Daftar Akun Google &amp; Cabut Akses
                  </h3>
                </div>
                {activeSessions.length === 0 ? (
                  <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                    Belum ada sesi pengguna aktif selain Anda.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {activeSessions.map((sess) => {
                      const isSelf = sess.uid === userUid;
                      const isBlocked = blockedUsers.some((b) => b.uid === sess.uid);
                      return (
                        <div
                          key={sess.sessionId}
                          className="p-3 rounded-2xl bg-white/80 dark:bg-[#0D110F]/65 border border-[#E4DFD5] dark:border-white/12 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                              {sess.displayName} {isSelf ? '(Admin)' : ''}
                            </p>
                            <p className="font-mono-data text-[11px] text-[#647068] truncate">
                              {sess.email} · {sess.deviceLabel}
                            </p>
                          </div>
                          {!isSelf && !isBlocked && (
                            <button
                              type="button"
                              onClick={() =>
                                void onBlockUser(sess, 'Akses dicabut melalui Panel Admin SIM-AHSP.')
                              }
                              className="px-2.5 py-1.5 rounded-xl bg-[#B85D38] hover:bg-[#9E4A2A] text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Ban className="w-3 h-3" />
                              <span>Cabut Akses</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {blockedUsers.length > 0 && (
                  <div className="pt-3 border-t border-[#E4DFD5] dark:border-white/10 space-y-2">
                    <p className="text-xs font-semibold text-[#B85D38] dark:text-[#F09A79]">
                      Akun Diblokir · {blockedUsers.length}
                    </p>
                    {blockedUsers.map((b) => (
                      <div
                        key={b.uid}
                        className="p-2.5 rounded-xl bg-[#B85D38]/10 border border-[#B85D38]/30 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate font-mono-data">{b.email}</span>
                        <button
                          type="button"
                          onClick={() => void onUnblockUser(b)}
                          className="px-2.5 py-1 rounded-lg bg-[#1E5643] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Pulihkan
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Global Audit Activity Log */}
              <div className="rab-glass-panel rounded-3xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                  <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Log Aktivitas Global
                  </h3>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {activityLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 rounded-2xl bg-white/80 dark:bg-[#0D110F]/65 border border-[#E4DFD5] dark:border-white/12 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono-data text-[11px]">
                        <span className="font-bold text-[#1E5643] dark:text-[#34D399]">
                          {log.eventType}
                        </span>
                        <span className="text-[#647068]">
                          {log.timestamp} · {log.syncedToSheet ? 'Sheets OK' : 'Lokal/Firestore'}
                        </span>
                      </div>
                      <p className="text-[#39433D] dark:text-[#C5D0C9]">{log.summary}</p>
                      <p className="text-[10px] font-mono-data text-[#647068]">{log.userEmail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
        </CurtainReveal>
      </div>

      {/* ===================================================================
          MODAL 1: DETAIL PROTOTIPE HSB & HITUNG CEPAT 5 KATEGORI
         =================================================================== */}
      {selectedHsb && hsbModalBreakdown && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D110F]/72 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedHsb(null)}
        >
          <div
            className="ios-glass-modal rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-5 sm:p-7 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono-data text-[#1E5643] dark:text-[#34D399]">
                  {selectedHsb.code} · {selectedHsb.klasifikasi} · {activeCityProfile.city}, {activeCityProfile.province}
                </p>
                <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {selectedHsb.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHsb(null)}
                className="w-9 h-9 rounded-full bg-[#ECEAE3] dark:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              {(resolveImage(`rab-hsb-${selectedHsb.id}`, selectedHsb.imageUrl) || isAdmin || !imagesSettled) && (
              <div className="relative md:col-span-5 aspect-[4/3] rounded-xl overflow-hidden bg-slate-200/70 dark:bg-slate-800/70">
                {resolveImage(`rab-hsb-${selectedHsb.id}`, selectedHsb.imageUrl) && (
                <LoadingImage
                  src={resolveImage(`rab-hsb-${selectedHsb.id}`, selectedHsb.imageUrl)}
                  alt={selectedHsb.name}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                )}
                {!resolveImage(`rab-hsb-${selectedHsb.id}`, selectedHsb.imageUrl) && !imagesSettled && (
                  <ImageLoadingSkeleton label="Memuat gambar..." showLabel />
                )}
                <AdminImageEditTrigger
                  slotId={`rab-hsb-${selectedHsb.id}`}
                  label={`HSB ${selectedHsb.name}`}
                  defaultUrl={selectedHsb.imageUrl}
                  position="top-right"
                  compact
                />
              </div>
              )}
              <div className={`${resolveImage(`rab-hsb-${selectedHsb.id}`, selectedHsb.imageUrl) || isAdmin ? 'md:col-span-7' : 'md:col-span-12'} space-y-3`}>
                <p className="text-xs text-[#515C55] dark:text-[#A4B0A9] leading-relaxed">
                  {selectedHsb.summary}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                      Luas Total Bangunan
                    </label>
                    <input
                      type="number"
                      min={20}
                      value={hsbModalArea}
                      onChange={(e) => setHsbModalArea(Math.max(20, Number(e.target.value) || 20))}
                      className="w-full px-3 py-2 rounded-xl border border-[#D8D5CD] dark:border-white/20 bg-white dark:bg-[#0D110F] font-mono-data text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                      Jumlah Lantai Rencana
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={hsbModalFloors}
                      onChange={(e) => setHsbModalFloors(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 rounded-xl border border-[#D8D5CD] dark:border-white/20 bg-white dark:bg-[#0D110F] font-mono-data text-sm"
                    />
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#1E5643]/10 dark:bg-[#34D399]/12 border border-[#1E5643]/25 dark:border-[#34D399]/30 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
                      Total Estimasi Cepat HSBGN · {hsbModalFloors} Lantai · {activeCityProfile.city}
                    </p>
                    <p className="font-mono-data text-xl font-bold text-[#1E5643] dark:text-[#34D399]">
                      {formatIdr(hsbModalBreakdown.total)}
                    </p>
                  </div>
                  <span className="font-mono-data text-xs text-[#515C55] dark:text-[#A4B0A9]">
                    {formatIdr(hsbModalBreakdown.rate)}/m²
                  </span>
                </div>
              </div>
            </div>

            {/* 5 Category Breakdown */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#424D46] dark:text-[#B9C4BD]">
                Rincian 5 Kategori Pekerjaan Utama
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                {hsbModalBreakdown.cats.map((c) => (
                  <div
                    key={c.name}
                    className="p-3 rounded-2xl bg-white/80 dark:bg-[#141A17]/80 border border-[#E4DFD5] dark:border-white/10 space-y-1"
                  >
                    <p className="text-[11px] font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug">
                      {c.name}
                    </p>
                    <p className="font-mono-data text-xs font-bold text-[#1E5643] dark:text-[#34D399]">
                      {formatIdr(c.biaya)}
                    </p>
                    <p className="font-mono-data text-[10px] text-[#647068]">Bobot {c.pct}%</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-[#E4DFD5] dark:border-white/10">
              <button
                type="button"
                onClick={() => setSelectedHsb(null)}
                className="px-4 py-2 rounded-xl border border-[#D8D5CD] dark:border-white/20 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  setBlankPrototypeId(selectedHsb.id);
                  setBlankBuildingArea(hsbModalArea);
                  setBlankFloorCount(hsbModalFloors);
                  if (!blankProjectName.trim()) {
                    setBlankProjectName(`Estimasi ${selectedHsb.name} · ${hsbModalArea} m²`);
                  }
                  setSelectedHsb(null);
                  setSubTab('rab_blank');
                  onNotify(
                    'Plafon HSBGN Diterapkan ke RAB Kosongan',
                    `Acuan ${selectedHsb.code} · ${hsbModalArea} m² · ${hsbModalFloors} Lantai aktif di RAB Kosongan.`
                  );
                }}
                className="px-4 py-2 rounded-xl border border-[#1E5643]/35 dark:border-[#34D399]/35 text-[#1E5643] dark:text-[#34D399] hover:bg-[#1E5643]/10 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Acuan RAB Kosongan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGbPrototypeId(selectedHsb.id);
                  setGbBuildingArea(hsbModalArea);
                  setGbFloorCount(hsbModalFloors);
                  setGbProjectName(`Estimasi Biaya Selubung — ${selectedHsb.name} · ${hsbModalArea} m²`);
                  setSelectedHsb(null);
                  setSubTab('rab_green');
                  onNotify(
                    'Plafon HSBGN Diterapkan ke Estimasi Biaya',
                    `Acuan ${selectedHsb.code} · ${hsbModalArea} m² · ${hsbModalFloors} Lantai aktif di Estimasi Biaya Selubung.`
                  );
                }}
                className="px-4 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:text-[#0B1411] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Leaf className="w-3.5 h-3.5" />
                <span>Acuan Estimasi Biaya</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL 2: RINCIAN ANALISA AHSP RESMI (A, B, C, D, E, F + LOCK)
         =================================================================== */}
      {selectedHspk &&
        (() => {
          const activeBreakdown = computeAhspBreakdown(
            selectedHspk,
            region,
            coefOverrides,
            activeCityProfile,
            overheadPct
          );
          const groupA = selectedHspk.components.filter((c) => c.group === 'A_TENAGA');
          const groupB = selectedHspk.components.filter((c) => c.group === 'B_BAHAN');
          const groupC = selectedHspk.components.filter((c) => c.group === 'C_PERALATAN');

          const renderSection = (title: string, rows: typeof groupA, subtotal: number) => (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#171B18] dark:text-[#EEF1EF] bg-[#ECEAE3]/80 dark:bg-[#1A231E] px-3 py-2 rounded-xl">
                <span>{title}</span>
                <span className="font-mono-data">{formatIdr(subtotal)}</span>
              </div>
              {rows.length === 0 ? (
                <p className="text-[11px] text-[#647068] px-3 py-1">
                  Tidak ada komponen pada kelompok ini.
                </p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[11px] text-[#647068] border-b border-[#E4DFD5] dark:border-white/10">
                      <th className="py-1.5 text-left">Kode</th>
                      <th className="py-1.5 text-left">Uraian &amp; Spesifikasi SNI</th>
                      <th className="py-1.5 text-center">Sat</th>
                      <th className="py-1.5 text-right">Koefisien</th>
                      <th className="py-1.5 text-right">Harga Satuan</th>
                      <th className="py-1.5 text-right">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE3] dark:divide-white/5">
                    {rows.map((comp) => {
                      const k = `${selectedHspk.id}:${comp.id}`;
                      const curCoef = k in coefOverrides ? coefOverrides[k] : comp.coef;
                      const price = getAhspComponentPrice(comp, region, activeCityProfile);
                      return (
                        <tr key={comp.id}>
                          <td className="py-2 font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                            {comp.code}
                          </td>
                          <td className="py-2 pr-2">
                            <p className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                              {comp.name}
                            </p>
                            <p className="text-[10px] text-[#647068]">{comp.sniSpec}</p>
                          </td>
                          <td className="py-2 text-center font-mono-data">{comp.unit}</td>
                          <td className="py-2 text-right font-mono-data">
                            {unlockEditMode ? (
                              <input
                                type="number"
                                step="0.005"
                                min="0.001"
                                value={draftCoefs[k] ?? String(curCoef)}
                                onChange={(e) =>
                                  setDraftCoefs((prev) => ({ ...prev, [k]: e.target.value }))
                                }
                                className="w-20 px-2 py-1 rounded-lg border border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-right font-mono-data"
                              />
                            ) : (
                              curCoef
                            )}
                          </td>
                          <td className="py-2 text-right font-mono-data">{formatIdr(price)}</td>
                          <td className="py-2 text-right font-mono-data font-semibold">
                            {formatIdr(curCoef * price)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          );

          return (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D110F]/72 p-3 sm:p-5"
              role="dialog"
              aria-modal="true"
              onClick={() => setSelectedHspk(null)}
            >
              <div
                className="ios-glass-modal rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-5 sm:p-7 space-y-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono-data text-[#1E5643] dark:text-[#34D399]">
                      Analisa AHSP Resmi · {selectedHspk.code} · {activeCityProfile.city}, {activeCityProfile.province} · IKK {activeCityProfile.ikk.toFixed(2)}
                    </p>
                    <h2 className="font-serif-display text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {selectedHspk.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedHspk(null)}
                    className="w-9 h-9 rounded-full bg-[#ECEAE3] dark:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Lock / Unlock Coefficient Controls */}
                <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200">
                    {unlockEditMode ? (
                      <Unlock className="w-4 h-4 text-amber-700 shrink-0" />
                    ) : (
                      <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                    )}
                    <span>
                      {unlockEditMode
                        ? 'Mode Override Aktif — Wajib mengisi Justifikasi Teknis agar perubahan tercatat di jejak audit.'
                        : 'Koefisien terkunci sesuai Permen PUPR No. 8 Tahun 2023.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUnlockEditMode((v) => !v)}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                  >
                    {unlockEditMode ? 'Batal Override' : 'Buka Kunci Koefisien'}
                  </button>
                </div>

                {renderSection('A. TENAGA KERJA (Kode L)', groupA, activeBreakdown.subtotalTenaga)}
                {renderSection('B. BAHAN & SPESIFIKASI SNI (Kode M)', groupB, activeBreakdown.subtotalBahan)}
                {renderSection('C. PERALATAN (Kode E)', groupC, activeBreakdown.subtotalPeralatan)}

                {/* D, E, F Summary */}
                <div className="rounded-2xl bg-[#1E5643]/10 dark:bg-[#34D399]/12 border border-[#1E5643]/25 dark:border-[#34D399]/30 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span>D. Jumlah Harga Tenaga, Bahan &amp; Peralatan</span>
                    <span className="font-mono-data font-semibold">
                      {formatIdr(activeBreakdown.jumlahABC)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      E. Biaya Umum &amp; Keuntungan / Overhead &amp; Profit · {overheadPct}%
                    </span>
                    <span className="font-mono-data font-semibold">
                      {formatIdr(activeBreakdown.overheadProfit)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#1E5643]/25 flex justify-between text-sm font-bold text-[#1E5643] dark:text-[#34D399]">
                    <span>F. Harga Satuan Pekerjaan / {selectedHspk.unit}</span>
                    <span className="font-mono-data">
                      {formatIdr(activeBreakdown.hargaSatuanPekerjaan)}
                    </span>
                  </div>
                </div>

                {/* 4-City AHSP Benchmark Comparison (Click to Switch City) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#424D46] dark:text-[#B9C4BD]">
                      Perbandingan Harga Satuan AHSP Antar Kota
                    </p>
                    <span className="text-[10.5px] font-mono-data text-[#647068]">
                      Overhead {overheadPct}%
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {ahspCompareCities.map((cityItem) => {
                      const cmpBreakdown = computeAhspBreakdown(
                        selectedHspk,
                        cityItem.regionKey,
                        coefOverrides,
                        cityItem,
                        overheadPct
                      );
                      const isCurrent = cityItem.id === activeCityProfile.id;
                      return (
                        <button
                          key={cityItem.id}
                          type="button"
                          onClick={() => handleSwitchCity(cityItem.id)}
                          className={`text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                            isCurrent
                              ? 'bg-[#1E5643]/12 dark:bg-[#34D399]/14 border-[#1E5643]/45 dark:border-[#34D399]/45 shadow-sm'
                              : 'bg-white/75 dark:bg-[#141A17]/75 border-[#E4DFD5] dark:border-white/10 hover:border-[#1E5643]/35'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                              {cityItem.city}
                            </p>
                            {isCurrent && (
                              <span className="text-[9.5px] font-mono-data font-bold text-[#1E5643] dark:text-[#34D399]">
                                AKTIF
                              </span>
                            )}
                          </div>
                          <p className="font-mono-data text-sm font-bold text-[#1E5643] dark:text-[#34D399] mt-1">
                            {formatIdr(cmpBreakdown.hargaSatuanPekerjaan)}
                          </p>
                          <p className="text-[10px] font-mono-data text-[#647068] mt-0.5">
                            IKK {cityItem.ikk.toFixed(2)} · Upah ×{cityItem.wageIndex.toFixed(2)} · Bahan ×{cityItem.materialIndex.toFixed(2)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {unlockEditMode && (
                  <div className="space-y-2 p-4 rounded-2xl bg-[#F7F5F0] dark:bg-[#141A17] border border-amber-500/40">
                    <label className="block text-xs font-bold text-[#171B18] dark:text-[#EEF1EF]">
                      Justifikasi Teknis Perubahan Koefisien
                    </label>
                    <textarea
                      rows={2}
                      value={justificationText}
                      onChange={(e) => setJustificationText(e.target.value)}
                      placeholder="Contoh: Penyesuaian produktivitas tenaga kerja pada area kerja terbatas sesuai metode kerja lapangan."
                      className="w-full px-3 py-2 rounded-xl border border-[#D8D5CD] dark:border-white/20 bg-white dark:bg-[#0D110F] text-xs"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveAhspOverride}
                        className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Simpan Override &amp; Catat Audit
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedHspk(null)}
                    className="px-4 py-2 rounded-xl border border-[#D8D5CD] dark:border-white/20 text-xs font-semibold cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleAddHspkToBoq(selectedHspk, 50, 'green');
                      setSelectedHspk(null);
                      setSubTab('rab_green');
                    }}
                    className="px-3.5 py-2 rounded-xl border border-[#1E5643]/40 bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#34D399] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Leaf className="w-3.5 h-3.5" />
                    <span>+ Estimasi Biaya Selubung</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleAddHspkToBoq(selectedHspk, 50, 'blank');
                      setSelectedHspk(null);
                      setSubTab('rab_blank');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:text-[#0B1411] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>+ RAB Kosongan</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ===================================================================
          MODAL 3: DETAIL SPESIFIKASI & KOMPARASI REGIONAL HSD
         =================================================================== */}
      {selectedHsd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D110F]/72 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedHsd(null)}
        >
          <div
            className="ios-glass-modal rounded-3xl w-full max-w-2xl p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono-data text-[#1E5643] dark:text-[#34D399]">
                  {selectedHsd.code} · {selectedHsd.category} · {selectedHsd.sniSpec}
                </p>
                <h2 className="font-serif-display text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {selectedHsd.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHsd(null)}
                className="w-9 h-9 rounded-full bg-[#ECEAE3] dark:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(resolveImage(`rab-hsd-${selectedHsd.code}`, selectedHsd.imageUrl) || isAdmin || !imagesSettled) && (
            <div className="relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-slate-200/70 dark:bg-slate-800/70">
              {resolveImage(`rab-hsd-${selectedHsd.code}`, selectedHsd.imageUrl) && (
              <LoadingImage
                src={resolveImage(`rab-hsd-${selectedHsd.code}`, selectedHsd.imageUrl)}
                alt={selectedHsd.name}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              )}
              {!resolveImage(`rab-hsd-${selectedHsd.code}`, selectedHsd.imageUrl) && !imagesSettled && (
                <ImageLoadingSkeleton label="Memuat gambar..." showLabel />
              )}
              <AdminImageEditTrigger
                slotId={`rab-hsd-${selectedHsd.code}`}
                label={`HSD ${selectedHsd.name}`}
                defaultUrl={selectedHsd.imageUrl}
                position="top-right"
                compact
              />
            </div>
            )}

            <p className="text-xs text-[#515C55] dark:text-[#A4B0A9] leading-relaxed">
              {selectedHsd.notes}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {hsdCompareRegions.map((rk) => {
                const cmpCity =
                  rk === region ? activeCityProfile : getCitiesForProvince(rk)[0];
                const vInfo = getHsdVendorInfo(selectedHsd, rk, cmpCity);
                const rPrice = getHsdUnitPrice(
                  selectedHsd.basePrice,
                  rk,
                  selectedHsd.category,
                  cmpCity
                );
                return (
                  <div
                    key={rk}
                    className={`p-3.5 rounded-2xl border ${
                      region === rk
                        ? 'bg-[#1E5643]/10 dark:bg-[#34D399]/12 border-[#1E5643]/40 dark:border-[#34D399]/40'
                        : 'bg-[#F7F5F0]/80 dark:bg-[#141A17]/80 border-[#E4DFD5] dark:border-white/10'
                    }`}
                  >
                    <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {cmpCity ? `${cmpCity.city}` : RAB_REGIONS[rk].province}{' '}
                      <span className="font-mono-data text-[10px] text-[#647068]">
                        IKK {(cmpCity ? cmpCity.ikk : RAB_REGIONS[rk].ikk).toFixed(2)}
                      </span>
                    </p>
                    <p className="text-[10.5px] text-[#647068]">{RAB_REGIONS[rk].province}</p>
                    <p className="font-mono-data text-lg font-bold text-[#1E5643] dark:text-[#34D399] mt-0.5">
                      {formatIdr(rPrice)} / {selectedHsd.unit}
                    </p>
                    <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9] mt-1">
                      {vInfo.name} · {vInfo.district}
                    </p>
                    <p className="text-[10px] font-mono-data text-[#647068]">
                      Survei: {vInfo.surveyDate}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedHsd(null)}
                className="px-4 py-2 rounded-xl bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Lazy-Loaded Executive 10-Section RAB PDF Studio Modal */}
      {pdfStudioMode && (
        <Suspense fallback={<div className="fixed inset-0 z-[120]"><ImageLoadingSkeleton label="Memuat studio PDF RAB..." showLabel /></div>}>
          <RabExecutivePdfModal
            open
            onClose={() => setPdfStudioMode(null)}
            master={{
              ...masterData,
              namaPekerjaan:
                (pdfStudioMode === 'green' ? gbProjectName : blankProjectName).trim() ||
                (pdfStudioMode === 'green'
                  ? `Estimasi Biaya Selubung — ${activeCityProfile.city}`
                  : `RAB Konstruksi Gedung — ${activeCityProfile.city}`),
              kabupaten: activeCityProfile.city,
              provinsi: activeCityProfile.province,
              overheadPct,
            }}
            region={region}
            cityProfile={activeCityProfile}
            items={pdfStudioMode === 'green' ? gbBoqItems : blankBoqItems}
            coefOverrides={coefOverrides}
            floors={floors}
            buildingAreaM2={pdfStudioMode === 'green' ? gbBuildingArea : blankBuildingArea}
            workspaceLabel={
              pdfStudioMode === 'green'
                ? 'Estimasi Biaya Selubung'
                : 'RAB Konstruksi Gedung'
            }
            onNotify={onNotify}
          />
        </Suspense>
      )}
    </section>
    </div>
  );
};
