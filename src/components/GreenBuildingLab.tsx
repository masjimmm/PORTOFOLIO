import { ImageLoadingSkeleton } from './LoadingImage';
import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  Aperture,
  BookmarkPlus,
  Building2,
  Calculator,
  CloudUpload,
  Compass,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Layers,
  Leaf,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Ruler,
  Shirt,
  Sun,
  Thermometer,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import ExportMenu from './ExportMenu';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DIRECTIONS,
  GLASS_SPECS,
  IKE_CRITERIA,
  IKE_LOAD_DATABASE,
  SHADING_OPTIONS,
  SNI_CITIES,
  SNI_ENVELOPE_TYPOLOGIES,
  SNI_TABEL_1,
  SNI_TABEL_2,
  SNI_TABEL_3,
  SNI_TABEL_4_RUP,
  SNI_TABEL_5,
  SNI_TABEL_6,
  type EnvelopeTypologyKey,
  type IkeTypeKey,
  type SniCity,
} from '../data/sniData';
import type { ClimateScenario } from '../utils/climateScenarios';
import { type PdfReportData } from '../utils/exportPdfReport';
import {
  fromDisplayArea,
  fromDisplayEf,
  fromDisplayFlux,
  fromDisplayMass,
  fromDisplayThickness,
  fromDisplayU,
  getUnitLabels,
  roundNum,
  toDisplayArea,
  toDisplayCo2Ton,
  toDisplayDeltaT,
  toDisplayEf,
  toDisplayFlux,
  toDisplayIke,
  toDisplayK,
  toDisplayMass,
  toDisplayR,
  toDisplayTemp,
  toDisplayThickness,
  toDisplayU,
  type UnitSystem,
} from '../utils/units';
import {
  loadCustomMaterials,
  MATERIAL_DATABASE,
  saveCustomMaterials,
  type GlassMaterialItem,
  type MaterialDbItem,
  type WallMaterialItem,
} from '../data/materialDatabase';
import type { SavedSnapshot } from './AccountModal';
import type { OttvEnvelopeSyncData } from './DaylightAutonomyModule';
import {
  DesignComparisonPanel,
  type IkeCompareEntry,
  type OttvCompareEntry,
  type RttvCompareEntry,
} from './DesignComparisonPanel';
import { EnvelopePrintReport } from './EnvelopePrintReport';
import { FormulaInsightTooltip } from './FormulaInsightTooltip';
import { IkeBenchmarkBarChart, type IkeChartPeriod } from './IkeBenchmarkBarChart';
import { IkeBenchmarkTable } from './IkeBenchmarkTable';
import { IkePrintReport } from './IkePrintReport';
import { IkeRetrofitSimulator } from './IkeRetrofitSimulator';
import { IkeSeasonalProjectionChart } from './IkeSeasonalProjectionChart';
import { OttvMaterialQuickPicker } from './OttvMaterialQuickPicker';
import { OttvRightInsightsPanel } from './OttvRightInsightsPanel';
import { PortfolioStatsPanel } from './PortfolioStatsPanel';
import type { SiteThermalImpact } from './SiteClimateComparisonView';
import type { SiteClimateSummary } from './SiteClimatePanel';
import { OttvDatabasePanel } from './OttvDatabasePanel';
import type { Facade3DShadingSyncPayload } from './FacadeShading3D';
import {
  exportOttvDatabaseToExcelXlsx,
  type OttvActiveExportSnapshot,
  type OttvDatabaseRecord,
} from '../utils/ottvDatabase';
import { exportOttvToCsv, ottvDataExport } from '../utils/ottvSync';
import {
  recordSilentActivityAudit,
  type ActivityAuditLogRecord,
} from '../utils/silentAuditLog';
import type { PassiveShadingSyncData } from '../utils/solarPvCalc';
import {
  saveLatestEnvelopeRabSync,
  type EnvelopeRabSyncData,
} from '../utils/envelopeRabSync';
import { GlassyLiquidTabs } from './GlassyLiquidTabs';
import type { CurtainDirection } from '../utils/curtainReveal';

const MATERIAL_DRAG_MIME = 'application/x-gbl-material';

const DaylightAutonomyModule = lazy(() =>
  import('./DaylightAutonomyModule').then((m) => ({ default: m.DaylightAutonomyModule }))
);
const EmbodiedCarbonModule = lazy(() =>
  import('./EmbodiedCarbonModule').then((m) => ({ default: m.EmbodiedCarbonModule }))
);
const SolarPvPotentialModule = lazy(() =>
  import('./SolarPvPotentialModule').then((m) => ({ default: m.SolarPvPotentialModule }))
);
const ThermalComfortModule = lazy(() =>
  import('./ThermalComfortModule').then((m) => ({ default: m.ThermalComfortModule }))
);
const SiteClimatePanel = lazy(() =>
  import('./SiteClimatePanel').then((m) => ({ default: m.SiteClimatePanel }))
);
const MaterialDatabasePanel = lazy(() =>
  import('./MaterialDatabasePanel').then((m) => ({ default: m.MaterialDatabasePanel }))
);
const LabTourOverlay = lazy(() =>
  import('./LabTourOverlay').then((m) => ({ default: m.LabTourOverlay }))
);
const PdfExportModal = lazy(() =>
  import('./PdfExportModal').then((m) => ({ default: m.PdfExportModal }))
);

const LabSubmoduleFallback: React.FC<{ label?: string }> = ({ label = 'Memuat modul...' }) => (
  <div className="ios-glass-card relative min-h-[220px] overflow-hidden rounded-2xl">
    <ImageLoadingSkeleton label={label} showLabel />
  </div>
);

export type LabModule = 'ottv' | 'rttv' | 'ike' | 'comfort' | 'solar' | 'carbon' | 'daylight';
export type DirectionKey = keyof Omit<SniCity, 'city' | 'roof'>;

const MODULE_ORDER: LabModule[] = ['ottv', 'rttv', 'ike', 'comfort', 'solar', 'carbon', 'daylight'];

const MODULE_SLIDE_VARIANTS = {
  enter: (dir: CurtainDirection) => ({
    opacity: 0,
    x: dir === 'left' ? -14 : dir === 'right' ? 14 : 0,
    y: dir === 'center' ? 6 : 0,
  }),
  center: {
    opacity: 1,
    x: 0,
    y: 0,
  },
  exit: () => ({
    opacity: 0,
  }),
};

export interface ActiveSummaryEntry {
  summary: string;
  detail: string;
  city?: string;
  typologyName?: string;
  primaryMetric?: number;
  targetMetric?: number;
  pass?: boolean;
  activeFacadesCount?: number;
  totalAreaM2?: number;
  facadesPayload?: string;
}

export interface ActiveSummaries {
  OTTV: ActiveSummaryEntry;
  RTTV: ActiveSummaryEntry;
  IKE: ActiveSummaryEntry;
}

interface GreenBuildingLabProps {
  activeModule: LabModule;
  curtainDirection?: CurtainDirection;
  onChangeModule: (mod: LabModule, dir?: CurtainDirection) => void;
  onSummariesChange: (summaries: ActiveSummaries) => void;
  onRequestSave: (type: 'OTTV' | 'RTTV' | 'IKE') => void;
  snapshots: SavedSnapshot[];
  isSignedIn: boolean;
  onRequireAuthForExport?: (exportLabel: string) => boolean;
  onOpenSnapshots: () => void;
  userName?: string;
  userEmail?: string | null;
  onNotify?: (title: string, msg: string) => void;
  syncedSiteClimate?: SiteClimateSummary | null;
  onSiteClimateSync?: (climate: SiteClimateSummary) => void;
  climateScenarios?: ClimateScenario[];
  activeClimateScenarioId?: string | null;
  onSelectClimateScenarioId?: (scenarioId: string | null) => void;
  onSeedDefaultScenarios?: () => void;
  passiveShadingSync?: PassiveShadingSyncData | null;
  synced3dShading?: Facade3DShadingSyncPayload | null;
  userUid?: string | null;
  isVerifiedUser?: boolean;
  isAdmin?: boolean;
  pendingAuditLoad?: ActivityAuditLogRecord | null;
  onConsumeAuditLoad?: () => void;
  onEnvelopeSyncChange?: (payload: EnvelopeRabSyncData) => void;
  onOpenGreenRab?: () => void;
}

interface WallLayer {
  matIdx: number; // >= 0 for SNI_TABEL_5, -1 for custom/imported wall layer
  thickMm: number;
  customName?: string;
  customK?: number;
  customDensity?: number;
}

interface CustomFacadeGlass {
  id: string;
  name: string;
  uf: number;
  sck: number;
  lt: number;
  sfPct: number;
  extra?: string;
}

interface FacadeConfig {
  areaM2: number;
  wwrPct: number;
  glassIdx: number;
  customGlass?: CustomFacadeGlass | null;
  shadingIdx: number;
  customSceff?: number | null;
  customShadingLabel?: string | null;
  frameMatIdx: number;
  framePct: number;
  wallMatIdx: number;
  paintIdx: number;
  hasSri: boolean;
  rupIdx: number;
  rruIdx: number;
  wallLayers: WallLayer[];
}

interface CustomIkeItem {
  cat: 'equip' | 'util';
  name: string;
  qty: number;
  watt: number;
  hours: number;
  days: number;
  kwh: number;
}

const FRAME_SHORT_NAMES = ['Frameless', 'Aluminium', 'Kayu', 'Vinil'];

function createDefaultFacade(overrides?: Partial<FacadeConfig>): FacadeConfig {
  return {
    areaM2: 120,
    wwrPct: 30,
    glassIdx: 17, // Stopray Vision 40T
    shadingIdx: 3, // Egg-crate / selubung sekunder
    frameMatIdx: 1, // Aluminium
    framePct: 10,
    wallMatIdx: 2, // Beton ringan
    paintIdx: 6, // Putih semikilap
    hasSri: true,
    rupIdx: 0,
    rruIdx: 0,
    wallLayers: [
      { matIdx: 3, thickMm: 15 },
      { matIdx: 1, thickMm: 100 },
      { matIdx: 3, thickMm: 15 },
    ],
    ...overrides,
  };
}

const DEFAULT_PRIMARY_DIRS: DirectionKey[] = ['N', 'E', 'S', 'W'];

function createInitialFacades(): Record<DirectionKey, FacadeConfig> {
  return {
    N: createDefaultFacade({ areaM2: 120, frameMatIdx: 1, framePct: 10, wwrPct: 32 }),
    NE: createDefaultFacade({ areaM2: 0, frameMatIdx: 1, framePct: 10, wwrPct: 28 }),
    E: createDefaultFacade({ areaM2: 120, frameMatIdx: 1, framePct: 12, wwrPct: 26, shadingIdx: 3 }),
    SE: createDefaultFacade({ areaM2: 0, frameMatIdx: 2, framePct: 10, wwrPct: 30 }),
    S: createDefaultFacade({ areaM2: 120, frameMatIdx: 2, framePct: 10, wwrPct: 34, shadingIdx: 2 }),
    SW: createDefaultFacade({ areaM2: 0, frameMatIdx: 3, framePct: 10, wwrPct: 24, shadingIdx: 4 }),
    W: createDefaultFacade({ areaM2: 120, frameMatIdx: 3, framePct: 12, wwrPct: 22, shadingIdx: 4 }),
    NW: createDefaultFacade({ areaM2: 0, frameMatIdx: 1, framePct: 10, wwrPct: 26, shadingIdx: 3 }),
  };
}

function cloneFacade(f: FacadeConfig): FacadeConfig {
  return {
    ...f,
    customGlass: f.customGlass ? { ...f.customGlass } : null,
    wallLayers: f.wallLayers.map((l) => ({ ...l })),
  };
}

export const GreenBuildingLab: React.FC<GreenBuildingLabProps> = ({
  activeModule,
  curtainDirection = 'center',
  onChangeModule,
  onSummariesChange,
  onRequestSave,
  snapshots,
  isSignedIn,
  onRequireAuthForExport,
  onOpenSnapshots,
  userName,
  onNotify,
  syncedSiteClimate = null,
  onSiteClimateSync,
  climateScenarios = [],
  activeClimateScenarioId = null,
  onSelectClimateScenarioId,
  onSeedDefaultScenarios,
  passiveShadingSync = null,
  synced3dShading = null,
  userUid = null,
  userEmail = null,
  isVerifiedUser = false,
  isAdmin = false,
  pendingAuditLoad = null,
  onConsumeAuditLoad,
  onEnvelopeSyncChange,
  onOpenGreenRab,
}) => {
  // ===== DIRECTIONAL CURTAIN REVEAL TRACKING =====
  const [syncingOttvDb, setSyncingOttvDb] = useState(false);
  const [labCurtainDir, setLabCurtainDir] = useState<CurtainDirection>(curtainDirection);
  const prevModuleIdxRef = React.useRef<number>(MODULE_ORDER.indexOf(activeModule));
  const currentModuleIdx = MODULE_ORDER.indexOf(activeModule);
  React.useEffect(() => {
    setLabCurtainDir(curtainDirection);
  }, [curtainDirection]);
  React.useEffect(() => {
    prevModuleIdxRef.current = currentModuleIdx;
  }, [activeModule, currentModuleIdx]);
  const slideDir: CurtainDirection = labCurtainDir;

  // ===== UNIT SYSTEM (METRIC SI <-> IMPERIAL IP) =====
  const unitSystem: UnitSystem = 'metric'; // Satuan metrik (SI) saja
  const [tourOpen, setTourOpen] = useState(false);
  const [showTech, setShowTech] = useState(false);
  // Panduan otomatis tampil sekali saat pertama masuk Lab. Setelah
  // selesai/dilewati tidak mengganggu reload berikutnya; tombol Panduan
  // tetap bisa membukanya lagi kapan pun.
  React.useEffect(() => {
    let seen = false;
    try {
      seen = window.localStorage.getItem('jj_lab_guide_seen_v1') === '1';
    } catch {
      seen = false;
    }
    if (seen) return;
    const t = window.setTimeout(() => setTourOpen(true), 650);
    return () => window.clearTimeout(t);
  }, []);
  const closeLabGuide = React.useCallback(() => {
    try {
      window.localStorage.setItem('jj_lab_guide_seen_v1', '1');
    } catch {
      // Penyimpanan tidak tersedia: panduan tetap bisa ditutup.
    }
    setTourOpen(false);
  }, []);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [ikeRetrofitSelectedIds, setIkeRetrofitSelectedIds] = useState<string[]>([
    'led-lighting',
    'hvac-optimization',
  ]);
  const [ikeRetrofitAdoptionPct, setIkeRetrofitAdoptionPct] = useState<number>(100);
  const [customMaterials, setCustomMaterials] = useState<MaterialDbItem[]>(() =>
    loadCustomMaterials()
  );

  const [draggingMaterial, setDraggingMaterial] = useState<MaterialDbItem | null>(null);
  const [dragOverZone, setDragOverZone] = useState<'ottv-glass' | 'ottv-wall' | 'rttv-roof' | null>(null);

  React.useEffect(() => {
    saveCustomMaterials(customMaterials);
  }, [customMaterials]);

  const allMaterials = useMemo(
    () => [...customMaterials, ...MATERIAL_DATABASE],
    [customMaterials]
  );
  const lbl = getUnitLabels(unitSystem);
  const fluxDec = unitSystem === 'metric' ? 1 : 2;

  // ===== BUILDING TYPOLOGY BASELINE TARGET (SNI 6389:2020 · SHARED OTTV & RTTV) =====
  const [envelopeTypology, setEnvelopeTypology] = useState<EnvelopeTypologyKey>('office');
  const activeTypology = useMemo(
    () =>
      SNI_ENVELOPE_TYPOLOGIES.find((t) => t.key === envelopeTypology) ||
      SNI_ENVELOPE_TYPOLOGIES[0],
    [envelopeTypology]
  );
  const ottvTargetSi = activeTypology.ottvTarget;
  const rttvTargetSi = activeTypology.rttvTarget;
  const rttvOpaqueTargetSi = activeTypology.rttvOpaqueTarget;
  const ottvTargetDisp = Number(toDisplayFlux(ottvTargetSi, unitSystem).toFixed(fluxDec));
  const rttvTargetDisp = Number(toDisplayFlux(rttvTargetSi, unitSystem).toFixed(fluxDec));
  const rttvOpaqueTargetDisp = Number(
    toDisplayFlux(rttvOpaqueTargetSi, unitSystem).toFixed(fluxDec)
  );

  const handleSelectEnvelopeTypology = (nextKey: EnvelopeTypologyKey) => {
    setEnvelopeTypology(nextKey);
    const nextSpec =
      SNI_ENVELOPE_TYPOLOGIES.find((t) => t.key === nextKey) || SNI_ENVELOPE_TYPOLOGIES[0];
    onNotify?.(
      `Tipologi: ${nextSpec.shortName}`,
      `Target baseline SNI 6389:2020 disesuaikan — OTTV ≤ ${toDisplayFlux(
        nextSpec.ottvTarget,
        unitSystem
      ).toFixed(fluxDec)} ${lbl.flux}, RTTV ≤ ${toDisplayFlux(
        nextSpec.rttvTarget,
        unitSystem
      ).toFixed(fluxDec)} ${lbl.flux} (atap masif ≤ ${toDisplayFlux(
        nextSpec.rttvOpaqueTarget,
        unitSystem
      ).toFixed(fluxDec)} ${lbl.flux}).`
    );
  };

  // ===== COMPARISON STATE (DESAIN A vs DESAIN B) =====
  const [ottvA, setOttvA] = useState<OttvCompareEntry | null>(null);
  const [ottvB, setOttvB] = useState<OttvCompareEntry | null>(null);
  const [rttvA, setRttvA] = useState<RttvCompareEntry | null>(null);
  const [rttvB, setRttvB] = useState<RttvCompareEntry | null>(null);
  const [ikeA, setIkeA] = useState<IkeCompareEntry | null>(null);
  const [ikeB, setIkeB] = useState<IkeCompareEntry | null>(null);

  // ===== OTTV STATE (1. SITE CITY + DYNAMIC ORIENTATION FACADES FOR POINTS 2–6) =====
  const [ottvCity, setOttvCity] = useState(() => syncedSiteClimate?.matchedSniCity || 'Semarang');
  const [siteClimate, setSiteClimate] = useState<SiteClimateSummary | null>(syncedSiteClimate);
  const [activeDirs, setActiveDirs] = useState<DirectionKey[]>(DEFAULT_PRIMARY_DIRS);
  const [selectedDir, setSelectedDir] = useState<DirectionKey>('N');
  const [facades, setFacades] = useState<Record<DirectionKey, FacadeConfig>>(createInitialFacades);
  const lastApplied3dRef = React.useRef<Facade3DShadingSyncPayload | null>(null);

  const activeFacade = facades[selectedDir];
  const activeDirMeta = DIRECTIONS.find((d) => d.key === selectedDir) || DIRECTIONS[0];
  const inactiveDirs = useMemo(
    () => DIRECTIONS.filter((d) => !activeDirs.includes(d.key)),
    [activeDirs]
  );

  const updateActiveFacade = (updater: (prev: FacadeConfig) => FacadeConfig) => {
    setFacades((prev) => ({
      ...prev,
      [selectedDir]: updater(prev[selectedDir]),
    }));
  };

  const handleAddDirection = (dirKey: DirectionKey) => {
    if (activeDirs.includes(dirKey)) {
      setSelectedDir(dirKey);
      return;
    }
    setActiveDirs((prev) => {
      const next = [...prev, dirKey];
      return DIRECTIONS.map((d) => d.key).filter((k) => next.includes(k));
    });
    setFacades((prev) => ({
      ...prev,
      [dirKey]: {
        ...prev[dirKey],
        areaM2: prev[dirKey].areaM2 > 0 ? prev[dirKey].areaM2 : 120,
      },
    }));
    setSelectedDir(dirKey);
    const meta = DIRECTIONS.find((d) => d.key === dirKey);
    onNotify?.(
      'Tampak Ditambahkan',
      `Orientasi ${meta?.name || dirKey} (${meta?.short || dirKey}) kini aktif dalam tabel, grafik, dan pembobotan OTTV.`
    );
  };

  const handleAddAllDiagonals = () => {
    const diagKeys: DirectionKey[] = ['NE', 'SE', 'SW', 'NW'];
    setActiveDirs(DIRECTIONS.map((d) => d.key));
    setFacades((prev) => {
      const next = { ...prev };
      diagKeys.forEach((k) => {
        if (next[k].areaM2 <= 0) {
          next[k] = { ...next[k], areaM2: 120 };
        }
      });
      return next;
    });
    onNotify?.(
      '8 Arah Mata Angin Aktif',
      '4 arah diagonal (TL, TGR, BD, BL) telah diaktifkan ke kalkulator OTTV.'
    );
  };

  const handleRemoveDirection = (dirKey: DirectionKey) => {
    if (activeDirs.length <= 1) {
      onNotify?.('Minimal 1 Tampak Aktif', 'Setidaknya satu orientasi fasad harus tetap aktif.');
      return;
    }
    const nextDirs = activeDirs.filter((k) => k !== dirKey);
    setActiveDirs(nextDirs);
    setFacades((prev) => ({
      ...prev,
      [dirKey]: { ...prev[dirKey], areaM2: 0 },
    }));
    if (selectedDir === dirKey) {
      setSelectedDir(nextDirs[0]);
    }
    const meta = DIRECTIONS.find((d) => d.key === dirKey);
    onNotify?.(
      'Tampak Dihapus',
      `Orientasi ${meta?.name || dirKey} dikeluarkan dari perhitungan OTTV total terbobot.`
    );
  };

  // Sync 3D Facade Shading Workbench parameters directly into OTTV
  React.useEffect(() => {
    if (!synced3dShading || lastApplied3dRef.current === synced3dShading) return;
    lastApplied3dRef.current = synced3dShading;
    const targetDir = synced3dShading.direction;
    setActiveDirs((prev) => {
      if (prev.includes(targetDir)) return prev;
      const merged = [...prev, targetDir];
      return DIRECTIONS.map((d) => d.key).filter((k) => merged.includes(k));
    });
    setFacades((prev) => ({
      ...prev,
      [targetDir]: {
        ...prev[targetDir],
        areaM2: prev[targetDir].areaM2 > 0 ? prev[targetDir].areaM2 : 120,
        shadingIdx: synced3dShading.shadingIdx,
        customSceff: synced3dShading.scEff,
        customShadingLabel: `3D Simulasi: ${synced3dShading.summaryLabel}`,
      },
    }));
    setSelectedDir(targetDir);
  }, [synced3dShading]);

  // ===== RTTV STATE (CANONICAL SI) =====
  const [rttvCity, setRttvCity] = useState(() => syncedSiteClimate?.matchedSniCity || 'Semarang');
  const [rttvAr, setRttvAr] = useState(950);
  const [rttvAs, setRttvAs] = useState(50);
  const [rttvAlpha, setRttvAlpha] = useState(0.5);
  const [rttvUr, setRttvUr] = useState(0.8);
  const [rttvWr, setRttvWr] = useState(250);
  const [rttvSf, setRttvSf] = useState(() => {
    const initialCity = syncedSiteClimate?.matchedSniCity || 'Semarang';
    return SNI_CITIES.find((c) => c.city === initialCity)?.roof ?? 434;
  });
  const [rttvUs, setRttvUs] = useState(2.8);
  const [rttvSc, setRttvSc] = useState(0.4);

  // Sync external geocoded site climate (e.g. from Passive Simulator Google Maps search)
  React.useEffect(() => {
    if (!syncedSiteClimate) return;
    setSiteClimate(syncedSiteClimate);
    setOttvCity(syncedSiteClimate.matchedSniCity);
    setRttvCity(syncedSiteClimate.matchedSniCity);
    const found = SNI_CITIES.find((c) => c.city === syncedSiteClimate.matchedSniCity);
    if (found) setRttvSf(found.roof);
  }, [syncedSiteClimate]);

  // ===== IKE STATE (CANONICAL SI) =====
  const [ikeType, setIkeType] = useState<IkeTypeKey>('office');
  const [ikeArea, setIkeArea] = useState(4200);
  const [ikeTariff, setIkeTariff] = useState(1445);
  const [ikeAc, setIkeAc] = useState(28500);
  const [ikeLight, setIkeLight] = useState(8400);
  const [ikeEquip, setIkeEquip] = useState(7200);
  const [ikeUtil, setIkeUtil] = useState(3900);
  const [ikeEf, setIkeEf] = useState(0.87);

  // IKE Load DB Builder
  const [dbCat, setDbCat] = useState<'equip' | 'util'>('equip');
  const [dbItemIdx, setDbItemIdx] = useState(0);
  const [dbQty, setDbQty] = useState(80);
  const [dbWatt, setDbWatt] = useState(180);
  const [dbHours, setDbHours] = useState(9);
  const [dbDays, setDbDays] = useState(22);
  const [customItems, setCustomItems] = useState<CustomIkeItem[]>([]);
  const [ikeBenchPeriod, setIkeBenchPeriod] = useState<IkeChartPeriod>('monthly');

  // Active Climate Scenario for OTTV stress-testing (null = standard SNI 6389:2020 baseline)
  const activeOttvScenario = useMemo(
    () =>
      activeClimateScenarioId
        ? climateScenarios.find((s) => s.id === activeClimateScenarioId) || null
        : null,
    [climateScenarios, activeClimateScenarioId]
  );

  // ===== OTTV PER-ORIENTATION CALCULATIONS (SNI 6389:2020 + OPTIONAL CLIMATE SCENARIO) =====
  const ottvCalc = useMemo(() => {
    const cityObj = SNI_CITIES.find((c) => c.city === ottvCity) || SNI_CITIES[0];
    const sfMult = activeOttvScenario ? activeOttvScenario.solarFactorMultiplier : 1.0;
    const deltaTGlass = activeOttvScenario ? activeOttvScenario.deltaTGlassK : 5.0;
    const tempShift = activeOttvScenario ? activeOttvScenario.tempDeltaC : 0;

    const rows = DIRECTIONS.map((dir) => {
      const cfg = facades[dir.key];
      const wwr = cfg.wwrPct / 100;
      const glass = cfg.customGlass
        ? {
            group: 'Katalog Kustom / Impor',
            name: cfg.customGlass.name,
            lt: cfg.customGlass.lt,
            sfPct: cfg.customGlass.sfPct,
            sck: cfg.customGlass.sck,
            uf: cfg.customGlass.uf,
            extra: cfg.customGlass.extra,
          }
        : GLASS_SPECS[cfg.glassIdx] || GLASS_SPECS[0];
      const baseShading = SHADING_OPTIONS[cfg.shadingIdx] || SHADING_OPTIONS[0];
      const shading =
        typeof cfg.customSceff === 'number' && cfg.customSceff > 0
          ? {
              name: cfg.customShadingLabel || `Simulasi 3D (SCeff ${cfg.customSceff.toFixed(2)})`,
              sceff: cfg.customSceff,
            }
          : baseShading;
      const frame = SNI_TABEL_3[cfg.frameMatIdx] || SNI_TABEL_3[0];
      const fPct = Math.min(40, Math.max(0, cfg.framePct));
      const ufSys = frame.frameless
        ? glass.uf
        : glass.uf * (1 - fPct / 100) + frame.u * (fPct / 100);

      const wallMat = SNI_TABEL_1[cfg.wallMatIdx] || SNI_TABEL_1[0];
      const paint = SNI_TABEL_2[cfg.paintIdx] || SNI_TABEL_2[0];
      const alphaEff =
        paint.alpha === null
          ? wallMat.alpha
          : cfg.hasSri
          ? paint.alpha
          : (wallMat.alpha + paint.alpha) / 2;

      const rup = (SNI_TABEL_4_RUP[cfg.rupIdx] || SNI_TABEL_4_RUP[0]).r;
      const rruObj = SNI_TABEL_6[cfg.rruIdx] || SNI_TABEL_6[0];

      let rTotal = 0.044 + rup + rruObj.r;
      let mass = 0;
      let totalThick = rruObj.gapMm;
      cfg.wallLayers.forEach((l) => {
        const baseMat = SNI_TABEL_5[l.matIdx] || SNI_TABEL_5[0];
        const kVal = l.matIdx === -1 && l.customK ? l.customK : baseMat.k;
        const densVal = l.matIdx === -1 && l.customDensity ? l.customDensity : baseMat.density;
        const t = Math.max(1, l.thickMm) / 1000;
        rTotal += t / kVal;
        mass += t * densVal;
        totalThick += Math.max(1, l.thickMm);
      });

      const uw = 1 / rTotal;
      const baseTdek = mass < 125 ? 15 : mass <= 195 ? 12 : 10;
      const tdek = Math.max(4, baseTdek + tempShift);
      const scTotal = glass.sck * shading.sceff;

      const baseSf = cityObj[dir.key];
      const sf = baseSf * sfMult;
      const cw = alphaEff * uw * (1 - wwr) * tdek;
      const cg = ufSys * wwr * deltaTGlass;
      const rg = scTotal * wwr * sf;
      const tot = cw + cg + rg;

      const baseTot =
        alphaEff * uw * (1 - wwr) * baseTdek + ufSys * wwr * 5 + scTotal * wwr * baseSf;

      return {
        ...dir,
        cfg,
        glass,
        shading,
        frame,
        frameShort: FRAME_SHORT_NAMES[cfg.frameMatIdx] || 'Kusen',
        ufSys,
        alphaEff,
        rTotal,
        uw,
        mass,
        tdek,
        totalThick,
        sf,
        cw,
        cg,
        rg,
        tot,
        baseTot,
        pass: tot <= ottvTargetSi,
      };
    });

    const enabledRows = rows.filter((r) => activeDirs.includes(r.key));
    const activeRows = enabledRows.filter((r) => r.cfg.areaM2 > 0);
    const totalAreaM2 = activeRows.reduce((s, r) => s + r.cfg.areaM2, 0);
    const fallbackRows = enabledRows.length > 0 ? enabledRows : rows;
    const avg =
      totalAreaM2 > 0
        ? activeRows.reduce((s, r) => s + r.tot * r.cfg.areaM2, 0) / totalAreaM2
        : fallbackRows.reduce((s, r) => s + r.tot, 0) / fallbackRows.length;
    const baseAvg =
      totalAreaM2 > 0
        ? activeRows.reduce((s, r) => s + r.baseTot * r.cfg.areaM2, 0) / totalAreaM2
        : fallbackRows.reduce((s, r) => s + r.baseTot, 0) / fallbackRows.length;

    const evalSet = activeRows.length > 0 ? activeRows : fallbackRows;
    const avgCw =
      totalAreaM2 > 0
        ? activeRows.reduce((s, r) => s + r.cw * r.cfg.areaM2, 0) / totalAreaM2
        : fallbackRows.reduce((s, r) => s + r.cw, 0) / fallbackRows.length;
    const avgCg =
      totalAreaM2 > 0
        ? activeRows.reduce((s, r) => s + r.cg * r.cfg.areaM2, 0) / totalAreaM2
        : fallbackRows.reduce((s, r) => s + r.cg, 0) / fallbackRows.length;
    const avgRg =
      totalAreaM2 > 0
        ? activeRows.reduce((s, r) => s + r.rg * r.cfg.areaM2, 0) / totalAreaM2
        : fallbackRows.reduce((s, r) => s + r.rg, 0) / fallbackRows.length;

    const sorted = evalSet.slice().sort((a, b) => b.tot - a.tot);
    const maxR = sorted[0];
    const minR = sorted[sorted.length - 1];
    const passCount = evalSet.filter((r) => r.pass).length;
    const activeRow = rows.find((r) => r.key === selectedDir) || fallbackRows[0];

    return {
      cityObj,
      rows: enabledRows,
      allRows: rows,
      activeRow,
      activeCount: evalSet.length,
      totalAreaM2,
      avg,
      baseAvg,
      avgCw,
      avgCg,
      avgRg,
      maxR,
      minR,
      passCount,
    };
  }, [ottvCity, facades, selectedDir, ottvTargetSi, activeOttvScenario, activeDirs]);

  // ===== RTTV CALCULATIONS (CANONICAL SI) =====
  const rttvCalc = useMemo(() => {
    const ar = Math.max(1, rttvAr);
    const as = Math.max(0, rttvAs);
    const tdeq = rttvWr < 50 ? 24 : rttvWr <= 230 ? 20 : 16;
    const ao = ar + as;
    const srr = (as / ao) * 100;
    const termOpaque = (rttvAlpha * ar * rttvUr * tdeq) / ao;
    const termCond = (as * rttvUs * 5) / ao;
    const termRad = (as * rttvSc * rttvSf) / ao;
    const total = termOpaque + termCond + termRad;
    const limit = as > 0 ? rttvTargetSi : rttvOpaqueTargetSi;
    const pass = total <= limit;

    const curvePts: { p: number; v: number }[] = [];
    for (let p = 0; p <= 30; p += 2) {
      const f = p / 100;
      curvePts.push({
        p,
        v: rttvAlpha * (1 - f) * rttvUr * tdeq + f * rttvUs * 5 + f * rttvSc * rttvSf,
      });
    }
    return { tdeq, srr, termOpaque, termCond, termRad, total, limit, pass, curvePts };
  }, [
    rttvAr,
    rttvAs,
    rttvAlpha,
    rttvUr,
    rttvWr,
    rttvSf,
    rttvUs,
    rttvSc,
    rttvTargetSi,
    rttvOpaqueTargetSi,
  ]);

  // Pure evaluator used by SiteClimatePanel side-by-side comparison mode to project base OTTV & RTTV for any SNI city
  const evaluateSiteImpact = React.useCallback(
    (targetCityName: string): SiteThermalImpact => {
      const cityObj = SNI_CITIES.find((c) => c.city === targetCityName) || SNI_CITIES[0];

      const rows = ottvCalc.rows.map((r) => {
        const sf = cityObj[r.key];
        const wwr = Math.min(1, Math.max(0, r.cfg.wwrPct / 100));
        const scTotal = r.glass.sck * r.shading.sceff;
        const rg = scTotal * wwr * sf;
        const tot = r.cw + r.cg + rg;
        return {
          name: r.name,
          areaM2: r.cfg.areaM2,
          sf,
          tot,
          pass: tot <= ottvTargetSi,
        };
      });

      const activeRows = rows.filter((r) => r.areaM2 > 0);
      const evalSet = activeRows.length > 0 ? activeRows : rows;
      const totalArea = activeRows.reduce((s, r) => s + r.areaM2, 0);
      const ottvAvgSi =
        totalArea > 0
          ? activeRows.reduce((s, r) => s + r.tot * r.areaM2, 0) / totalArea
          : rows.reduce((s, r) => s + r.tot, 0) / Math.max(1, rows.length);

      const peakRow = evalSet.reduce((best, cur) => (cur.tot > best.tot ? cur : best), evalSet[0]);
      const ottvPassCount = evalSet.filter((r) => r.pass).length;
      const sfAvgSi = rows.reduce((s, r) => s + r.sf, 0) / Math.max(1, rows.length);

      const ar = Math.max(1, rttvAr);
      const as = Math.max(0, rttvAs);
      const ao = ar + as;
      const tdeq = rttvWr < 50 ? 24 : rttvWr <= 230 ? 20 : 16;
      const roofSfSi = cityObj.roof;
      const rttvTotalSi =
        (rttvAlpha * ar * rttvUr * tdeq + as * rttvUs * 5 + as * rttvSc * roofSfSi) / ao;
      const rttvLimitSi = as > 0 ? rttvTargetSi : rttvOpaqueTargetSi;

      return {
        sniCity: cityObj.city,
        ottvAvgSi,
        ottvLimitSi: ottvTargetSi,
        ottvPeakDirName: peakRow?.name || 'Barat',
        ottvPeakSi: peakRow?.tot || ottvAvgSi,
        ottvPassCount,
        ottvActiveCount: evalSet.length,
        sfWestSi: cityObj.W,
        sfAvgSi,
        rttvTotalSi,
        rttvLimitSi,
        rttvPass: rttvTotalSi <= rttvLimitSi,
        roofSfSi,
      };
    },
    [
      ottvCalc.rows,
      ottvTargetSi,
      rttvTargetSi,
      rttvOpaqueTargetSi,
      rttvAr,
      rttvAs,
      rttvAlpha,
      rttvUr,
      rttvWr,
      rttvUs,
      rttvSc,
    ]
  );

  // ===== IKE CALCULATIONS (CANONICAL SI) =====
  const ikeCalc = useMemo(() => {
    const crit = IKE_CRITERIA.find((c) => c.key === ikeType) || IKE_CRITERIA[0];
    const area = Math.max(1, ikeArea);
    const totalKwh = Math.max(0, ikeAc) + Math.max(0, ikeLight) + Math.max(0, ikeEquip) + Math.max(0, ikeUtil);
    const ikeMonth = totalKwh / area;
    const ikeYear = ikeMonth * 12;
    const costYear = totalKwh * 12 * Math.max(1, ikeTariff);
    const co2Ton = (totalKwh * 12 * Math.max(0.05, ikeEf)) / 1000;

    let status = 'Boros';
    let tone: 'good' | 'info' | 'warn' | 'bad' = 'bad';
    if (ikeMonth <= crit.se) {
      status = 'Sangat Efisien';
      tone = 'good';
    } else if (ikeMonth <= crit.ef) {
      status = 'Efisien';
      tone = 'info';
    } else if (ikeMonth <= crit.ce) {
      status = 'Cukup Efisien';
      tone = 'warn';
    }

    const costLabel =
      costYear >= 1e9
        ? `Rp ${(costYear / 1e9).toFixed(2)} M`
        : `Rp ${Math.round(costYear / 1e6).toLocaleString('id-ID')} Jt`;

    return { crit, totalKwh, ikeMonth, ikeYear, costYear, costLabel, co2Ton, status, tone };
  }, [ikeType, ikeArea, ikeTariff, ikeAc, ikeLight, ikeEquip, ikeUtil, ikeEf]);

  // Sync live summaries upward for Cloud Snapshot saving & Admin Audit Database (debounced to prevent slider re-render storms)
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const curLbl = getUnitLabels(unitSystem);
      const fd = unitSystem === 'metric' ? 1 : 2;
      onSummariesChange({
        OTTV: {
          summary: `OTTV ${toDisplayFlux(ottvCalc.avg, unitSystem).toFixed(fd)} ${curLbl.flux}`,
          detail: `${activeTypology.shortName} · ${ottvCity} · ${ottvCalc.passCount}/${ottvCalc.activeCount} tampak lulus · ${
            ottvCalc.avg <= ottvTargetSi ? 'Lulus SNI' : 'Melebihi target SNI'
          }`,
          city: ottvCity,
          typologyName: activeTypology.name,
          primaryMetric: Number(ottvCalc.avg.toFixed(2)),
          targetMetric: Number(ottvTargetSi.toFixed(1)),
          pass: ottvCalc.avg <= ottvTargetSi,
          activeFacadesCount: ottvCalc.activeCount,
          totalAreaM2: Number(ottvCalc.totalAreaM2.toFixed(1)),
          facadesPayload: JSON.stringify({ activeDirs, facades }),
        },
        RTTV: {
          summary: `RTTV ${toDisplayFlux(rttvCalc.total, unitSystem).toFixed(fd)} ${curLbl.flux}`,
          detail: `${activeTypology.shortName} · ${rttvCity} · Rasio skylight ${rttvCalc.srr.toFixed(1)}% · ${
            rttvCalc.pass ? 'Lulus SNI' : 'Melebihi target'
          }`,
          city: rttvCity,
          typologyName: activeTypology.name,
          primaryMetric: Number(rttvCalc.total.toFixed(2)),
          targetMetric: Number(rttvCalc.limit.toFixed(1)),
          pass: rttvCalc.pass,
          activeFacadesCount: 1,
          totalAreaM2: Number((rttvAr + rttvAs).toFixed(1)),
          facadesPayload: JSON.stringify({ rttvAr, rttvAs, rttvAlpha, rttvUr, rttvUs, rttvSc, rttvSf }),
        },
        IKE: {
          summary: `IKE ${toDisplayIke(ikeCalc.ikeMonth, unitSystem).toFixed(2)} ${curLbl.ikeMonth}`,
          detail: `${ikeCalc.crit.name} · ${ikeCalc.status} · ${ikeCalc.costLabel}/thn`,
          city: siteClimate?.locationName || ottvCity,
          typologyName: ikeCalc.crit.name,
          primaryMetric: Number(ikeCalc.ikeMonth.toFixed(2)),
          targetMetric: Number(ikeCalc.crit.ef.toFixed(2)),
          pass: ikeCalc.ikeMonth <= ikeCalc.crit.ef,
          activeFacadesCount: 0,
          totalAreaM2: Number(ikeArea.toFixed(1)),
          facadesPayload: JSON.stringify({ ikeType, ikeArea, ikeAc, ikeLight, ikeEquip, ikeUtil, ikeTariff }),
        },
      });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [
    unitSystem,
    activeTypology.shortName,
    activeTypology.name,
    ottvTargetSi,
    ottvCalc.avg,
    ottvCalc.passCount,
    ottvCalc.activeCount,
    ottvCalc.totalAreaM2,
    ottvCity,
    activeDirs,
    facades,
    rttvCalc.total,
    rttvCalc.limit,
    rttvCalc.srr,
    rttvCalc.pass,
    rttvCity,
    rttvAr,
    rttvAs,
    rttvAlpha,
    rttvUr,
    rttvUs,
    rttvSc,
    rttvSf,
    ikeCalc.ikeMonth,
    ikeCalc.crit.name,
    ikeCalc.crit.ef,
    ikeCalc.status,
    ikeCalc.costLabel,
    ikeType,
    ikeArea,
    ikeAc,
    ikeLight,
    ikeEquip,
    ikeUtil,
    ikeTariff,
    siteClimate?.locationName,
    onSummariesChange,
  ]);

  // Emit live OTTV & RTTV Envelope Data for Automatic Green Building RAB Integration (debounced)
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const activeFacadeRows = ottvCalc.rows.filter((r) => r.cfg.areaM2 > 0);
      const evalRows = activeFacadeRows.length > 0 ? activeFacadeRows : ottvCalc.rows;

      let totalFacadeAreaM2 = 0;
      let totalWallOpaqueAreaM2 = 0;
      let totalGlazingAreaM2 = 0;
      let shadingAreaM2 = 0;
      let weightedGlassShgc = 0;
      let weightedGlassUf = 0;
      let weightedShadingScEff = 0;
      let weightedWallUw = 0;
      let weightedWallAlpha = 0;

      const facadeItems = evalRows.map((r) => {
        const area = Math.max(0, r.cfg.areaM2);
        const wwr = Math.min(1, Math.max(0, r.cfg.wwrPct / 100));
        const glassArea = area * wwr;
        const wallArea = area * (1 - wwr);
        const glassShgc = Number((r.glass.sck * 0.87).toFixed(2));

        totalFacadeAreaM2 += area;
        totalWallOpaqueAreaM2 += wallArea;
        totalGlazingAreaM2 += glassArea;

        // Estimate external shading surface area when shading device is active (SCeff < 0.95)
        if (r.shading.sceff < 0.95 && glassArea > 0) {
          const densityFactor = r.shading.sceff <= 0.5 ? 1.15 : r.shading.sceff <= 0.7 ? 0.85 : 0.6;
          shadingAreaM2 += glassArea * densityFactor;
        }

        weightedGlassShgc += glassShgc * Math.max(1, glassArea);
        weightedGlassUf += r.ufSys * Math.max(1, glassArea);
        weightedShadingScEff += r.shading.sceff * Math.max(1, glassArea);
        weightedWallUw += r.uw * Math.max(1, wallArea);
        weightedWallAlpha += r.alphaEff * Math.max(1, wallArea);

        return {
          dir: r.key,
          dirName: r.name,
          totalAreaM2: Number(area.toFixed(1)),
          wallAreaM2: Number(wallArea.toFixed(1)),
          glassAreaM2: Number(glassArea.toFixed(1)),
          wwrPct: r.cfg.wwrPct,
          glassName: r.glass.name,
          glassShgc,
          glassUf: Number(r.ufSys.toFixed(2)),
          shadingName: r.shading.name,
          shadingScEff: Number(r.shading.sceff.toFixed(2)),
          wallUw: Number(r.uw.toFixed(2)),
          ottv: Number(r.tot.toFixed(2)),
          pass: r.pass,
        };
      });

      const glassWeightDenom = Math.max(
        1,
        evalRows.reduce((s, r) => s + Math.max(1, r.cfg.areaM2 * (r.cfg.wwrPct / 100)), 0)
      );
      const wallWeightDenom = Math.max(
        1,
        evalRows.reduce((s, r) => s + Math.max(1, r.cfg.areaM2 * (1 - r.cfg.wwrPct / 100)), 0)
      );
      const dominantRow =
        evalRows.slice().sort((a, b) => b.cfg.areaM2 - a.cfg.areaM2)[0] || ottvCalc.activeRow;

      const payload: EnvelopeRabSyncData = {
        source: 'live-calculator',
        city: ottvCity,
        typologyName: activeTypology.name,
        ottvValue: Number(ottvCalc.avg.toFixed(2)),
        ottvTarget: Number(ottvTargetSi.toFixed(1)),
        ottvPass: ottvCalc.avg <= ottvTargetSi,
        rttvValue: Number(rttvCalc.total.toFixed(2)),
        rttvTarget: Number(rttvCalc.limit.toFixed(1)),
        rttvPass: rttvCalc.pass,
        activeFacadesCount: evalRows.length,
        totalFacadeAreaM2: Number(totalFacadeAreaM2.toFixed(1)),
        totalWallOpaqueAreaM2: Number(totalWallOpaqueAreaM2.toFixed(1)),
        totalGlazingAreaM2: Number(totalGlazingAreaM2.toFixed(1)),
        avgWwrPct:
          totalFacadeAreaM2 > 0
            ? Number(((totalGlazingAreaM2 / totalFacadeAreaM2) * 100).toFixed(1))
            : 0,
        dominantGlassName: dominantRow?.glass.name || 'Kaca Low-E',
        avgGlassShgc: Number((weightedGlassShgc / glassWeightDenom).toFixed(2)),
        avgGlassUValue: Number((weightedGlassUf / glassWeightDenom).toFixed(2)),
        dominantShadingName: dominantRow?.shading.name || 'Sirip Peneduh Eksternal',
        avgShadingScEff: Number((weightedShadingScEff / glassWeightDenom).toFixed(2)),
        hasExternalShading: shadingAreaM2 > 0.5,
        shadingAreaM2: Number(shadingAreaM2.toFixed(1)),
        avgWallUValue: Number((weightedWallUw / wallWeightDenom).toFixed(2)),
        avgWallAlpha: Number((weightedWallAlpha / wallWeightDenom).toFixed(2)),
        roofOpaqueAreaM2: Number(Math.max(0, rttvAr).toFixed(1)),
        skylightAreaM2: Number(Math.max(0, rttvAs).toFixed(1)),
        totalRoofAreaM2: Number(Math.max(0, rttvAr + rttvAs).toFixed(1)),
        roofUValue: Number(rttvUr.toFixed(2)),
        roofAlpha: Number(rttvAlpha.toFixed(2)),
        skylightUValue: Number(rttvUs.toFixed(2)),
        skylightSc: Number(rttvSc.toFixed(2)),
        facades: facadeItems,
        updatedAtIso: new Date().toISOString(),
      };

      saveLatestEnvelopeRabSync(payload);
      onEnvelopeSyncChange?.(payload);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    ottvCity,
    activeTypology.name,
    ottvCalc,
    ottvTargetSi,
    rttvCalc.total,
    rttvCalc.limit,
    rttvCalc.pass,
    rttvAr,
    rttvAs,
    rttvUr,
    rttvAlpha,
    rttvUs,
    rttvSc,
    onEnvelopeSyncChange,
  ]);

  // Glass options grouped
  const glassGroups = useMemo(() => {
    const groups: { label: string; items: { idx: number; name: string; uf: number; sck: number }[] }[] = [];
    GLASS_SPECS.forEach((g, idx) => {
      let grp = groups.find((x) => x.label === g.group);
      if (!grp) {
        grp = { label: g.group, items: [] };
        groups.push(grp);
      }
      grp.items.push({ idx, name: g.name, uf: g.uf, sck: g.sck });
    });
    return groups;
  }, []);

  const dbItemsForCurrent = IKE_LOAD_DATABASE[ikeType]?.[dbCat] || [];

  const handleSelectIkeType = (nextType: IkeTypeKey) => {
    setIkeType(nextType);
    setDbItemIdx(0);
    const first = IKE_LOAD_DATABASE[nextType]?.[dbCat]?.[0];
    if (first) {
      setDbQty(first.qty);
      setDbWatt(first.watt);
      setDbHours(first.hours);
      setDbDays(first.days);
    }
  };

  const handleSelectDbCat = (nextCat: 'equip' | 'util') => {
    setDbCat(nextCat);
    setDbItemIdx(0);
    const first = IKE_LOAD_DATABASE[ikeType]?.[nextCat]?.[0];
    if (first) {
      setDbQty(first.qty);
      setDbWatt(first.watt);
      setDbHours(first.hours);
      setDbDays(first.days);
    }
  };

  const handleSelectDbItem = (idx: number) => {
    setDbItemIdx(idx);
    const item = IKE_LOAD_DATABASE[ikeType]?.[dbCat]?.[idx];
    if (item) {
      setDbQty(item.qty);
      setDbWatt(item.watt);
      setDbHours(item.hours);
      setDbDays(item.days);
    }
  };

  const syncCustomItemsTotals = (nextList: CustomIkeItem[]) => {
    setCustomItems(nextList);
    if (nextList.length > 0) {
      const sumEquip = nextList.filter((x) => x.cat === 'equip').reduce((s, x) => s + x.kwh, 0);
      const sumUtil = nextList.filter((x) => x.cat === 'util').reduce((s, x) => s + x.kwh, 0);
      setIkeEquip(Math.round(sumEquip));
      setIkeUtil(Math.round(sumUtil));
    }
  };

  const handleAddCustomIkeItem = () => {
    const item = dbItemsForCurrent[dbItemIdx];
    if (!item) return;
    const kwh = (Math.max(1, dbQty) * Math.max(1, dbWatt) * Math.max(0.5, dbHours) * Math.max(1, dbDays)) / 1000;
    syncCustomItemsTotals([
      ...customItems,
      {
        cat: dbCat,
        name: item.name,
        qty: dbQty,
        watt: dbWatt,
        hours: dbHours,
        days: dbDays,
        kwh,
      },
    ]);
  };

  const handleLoadIkePreset = () => {
    const dbTyp = IKE_LOAD_DATABASE[ikeType];
    if (!dbTyp) return;
    const list: CustomIkeItem[] = [];
    (['equip', 'util'] as const).forEach((cat) => {
      dbTyp[cat].forEach((it) => {
        list.push({
          cat,
          ...it,
          kwh: (it.qty * it.watt * it.hours * it.days) / 1000,
        });
      });
    });
    syncCustomItemsTotals(list);
  };

  const handleCopyActiveFacadeToAll = () => {
    const source = facades[selectedDir];
    setFacades((prev) => {
      const next = { ...prev };
      activeDirs.forEach((key) => {
        next[key] = {
          ...cloneFacade(source),
          areaM2: prev[key].areaM2,
        };
      });
      return next;
    });
    onNotify?.(
      'Spesifikasi Disalin',
      `Parameter tampak ${activeDirMeta.name} (poin 2–6) diterapkan ke seluruh ${activeDirs.length} tampak aktif.`
    );
  };

  const handleApplyOttvPreset = () => {
    setActiveDirs(DEFAULT_PRIMARY_DIRS);
    setSelectedDir('N');
    setFacades(createInitialFacades());
    onNotify?.(
      'Preset Ideal Tropis',
      'Konfigurasi ideal 4 tampak utama (Utara, Timur, Selatan, Barat) telah diterapkan.'
    );
  };

  const serializeCurrentOttvFacades = React.useCallback(() => {
    return JSON.stringify({
      activeDirs,
      facades,
    });
  }, [activeDirs, facades]);

  const handleLoadOttvDatabaseRecord = React.useCallback(
    (record: OttvDatabaseRecord) => {
      try {
        if (record.city && SNI_CITIES.some((c) => c.city === record.city)) {
          setOttvCity(record.city);
        }
        if (
          record.typologyKey &&
          SNI_ENVELOPE_TYPOLOGIES.some((t) => t.key === record.typologyKey)
        ) {
          setEnvelopeTypology(record.typologyKey as EnvelopeTypologyKey);
        }
        if (record.facadesPayload && record.facadesPayload.startsWith('{')) {
          const parsed = JSON.parse(record.facadesPayload);
          if (Array.isArray(parsed?.activeDirs) && parsed.activeDirs.length > 0) {
            const validDirs = Array.from(
              new Set(
                parsed.activeDirs.filter((k: string) =>
                  DIRECTIONS.some((d) => d.key === k)
                )
              )
            ) as DirectionKey[];
            if (validDirs.length > 0) {
              setActiveDirs(validDirs);
              setSelectedDir(validDirs[0]);
            }
          }
          if (parsed?.facades && typeof parsed.facades === 'object') {
            setFacades((prev) => ({ ...prev, ...parsed.facades }));
          }
        }
        onNotify?.(
          'Proyek OTTV Dimuat',
          `"${record.projectName}" (${record.city} · ${record.ottvTotal.toFixed(2)} W/m²) berhasil dimuat ke kalkulator.`
        );
      } catch {
        onNotify?.('Gagal Memuat Proyek', 'Format arsip fasad tidak dapat dibaca.');
      }
    },
    [onNotify]
  );

  const ottvActiveExportSnapshot: OttvActiveExportSnapshot = useMemo(() => {
    const activeRows = ottvCalc.rows.filter((r) => r.cfg.areaM2 > 0);
    const evalRows = activeRows.length > 0 ? activeRows : ottvCalc.rows;
    const avgWwr =
      ottvCalc.totalAreaM2 > 0
        ? evalRows.reduce((s, r) => s + r.cfg.wwrPct * r.cfg.areaM2, 0) / ottvCalc.totalAreaM2
        : evalRows.reduce((s, r) => s + r.cfg.wwrPct, 0) / Math.max(1, evalRows.length);
    return {
      projectName: `Proyek ${activeTypology.shortName} ${ottvCity}`,
      city: ottvCity,
      typologyKey: envelopeTypology,
      typologyName: activeTypology.name,
      ottvTotal: ottvCalc.avg,
      ottvTarget: ottvTargetSi,
      pass: ottvCalc.avg <= ottvTargetSi,
      totalAreaM2: ottvCalc.totalAreaM2,
      avgWwrPct: avgWwr,
      cw: ottvCalc.avgCw,
      cg: ottvCalc.avgCg,
      rg: ottvCalc.avgRg,
      criticalDir: ottvCalc.maxR?.name || 'Barat',
      activeRows: evalRows.map((r) => ({
        key: r.key,
        code: r.short,
        name: r.name,
        areaM2: r.cfg.areaM2,
        wwrPct: r.cfg.wwrPct,
        alphaEff: r.alphaEff,
        uw: r.uw,
        tdek: r.tdek,
        ufSys: r.ufSys,
        sck: r.glass.sck,
        sceff: r.shading.sceff,
        scTotal: r.glass.sck * r.shading.sceff,
        sf: r.sf,
        cw: r.cw,
        cg: r.cg,
        rg: r.rg,
        tot: r.tot,
        pass: r.pass,
        glassName: r.glass.name,
        shadingLabel: r.shading.name,
      })),
    };
  }, [ottvCalc, activeTypology, ottvCity, envelopeTypology, ottvTargetSi]);

  const handleApplyClimateCity = React.useCallback(
    (city: string, climate?: SiteClimateSummary) => {
      setOttvCity(city);
      setRttvCity(city);
      const found = SNI_CITIES.find((c) => c.city === city);
      if (found) setRttvSf(found.roof);
      if (climate) {
        setSiteClimate(climate);
        onSiteClimateSync?.(climate);
        const curLbl = getUnitLabels(unitSystem);
        const tempStr = `${toDisplayTemp(climate.avgTempC, unitSystem).toFixed(1)} ${curLbl.temp}`;
        onNotify?.(
          'Lokasi & Iklim Tapak Diterapkan',
          `${climate.locationName} → Kota SNI ${city} · Suhu ${tempStr} · RH ${Math.round(
            climate.avgHumidityPct
          )}% diterapkan ke OTTV & RTTV.`
        );
      } else {
        onNotify?.('Kota SNI Disinkronkan', `Parameter lokasi OTTV & RTTV disesuaikan ke ${city}.`);
      }
    },
    [onNotify, onSiteClimateSync, unitSystem]
  );

  const pdfReportData: Omit<PdfReportData, 'branding'> = useMemo(() => {
    const act = ottvCalc.activeRow;
    return {
      generatedBy: userName || 'Jimmy Juan, S.Tr.T., IAI — Green Building Lab',
      unitSystem,
      siteClimate,
      ottv: {
        city: ottvCity,
        typologyName: activeTypology.name,
        limit: ottvTargetSi,
        activeFacadeName: act.name,
        totalAreaM2: ottvCalc.totalAreaM2,
        wwrPct: act.cfg.wwrPct,
        glassName: act.glass.name,
        shadingName: act.shading.name,
        alphaEff: act.alphaEff,
        uw: act.uw,
        ufSys: act.ufSys,
        tdek: act.tdek,
        mass: act.mass,
        totalThick: act.totalThick,
        avg: ottvCalc.avg,
        maxVal: ottvCalc.maxR.tot,
        maxDir: ottvCalc.maxR.name,
        minVal: ottvCalc.minR.tot,
        minDir: ottvCalc.minR.name,
        passCount: ottvCalc.passCount,
        activeCount: ottvCalc.activeCount,
        pass: ottvCalc.avg <= ottvTargetSi,
        rows: ottvCalc.rows.map((r) => ({
          name: r.name,
          short: r.short,
          areaM2: r.cfg.areaM2,
          wwrPct: r.cfg.wwrPct,
          frameShort: r.frameShort,
          sf: r.sf,
          cw: r.cw,
          cg: r.cg,
          rg: r.rg,
          tot: r.tot,
          pass: r.pass,
        })),
      },
      rttv: {
        city: rttvCity,
        ar: rttvAr,
        as: rttvAs,
        alpha: rttvAlpha,
        ur: rttvUr,
        us: rttvUs,
        sc: rttvSc,
        sf: rttvSf,
        tdeq: rttvCalc.tdeq,
        srr: rttvCalc.srr,
        termRad: rttvCalc.termRad,
        total: rttvCalc.total,
        limit: rttvCalc.limit,
        pass: rttvCalc.pass,
        curvePts: rttvCalc.curvePts,
      },
      ike: {
        typologyName: ikeCalc.crit.name,
        area: ikeArea,
        tariff: ikeTariff,
        ac: ikeAc,
        light: ikeLight,
        equip: ikeEquip,
        util: ikeUtil,
        totalKwh: ikeCalc.totalKwh,
        ikeMonth: ikeCalc.ikeMonth,
        ikeYear: ikeCalc.ikeYear,
        costLabel: ikeCalc.costLabel,
        co2Ton: ikeCalc.co2Ton,
        status: ikeCalc.status,
        criteria: {
          se: ikeCalc.crit.se,
          ef: ikeCalc.crit.ef,
          ce: ikeCalc.crit.ce,
        },
      },
    };
  }, [
    userName,
    unitSystem,
    siteClimate,
    activeTypology.name,
    ottvTargetSi,
    ottvCity,
    ottvCalc,
    rttvCity,
    rttvAr,
    rttvAs,
    rttvAlpha,
    rttvUr,
    rttvUs,
    rttvSc,
    rttvSf,
    rttvCalc,
    ikeCalc,
    ikeArea,
    ikeTariff,
    ikeAc,
    ikeLight,
    ikeEquip,
    ikeUtil,
  ]);

  // Silent background audit logging when OTTV / RTTV / IKE calculation parameters change (debounced, skips initial mount)
  const auditInitializedRef = React.useRef(false);
  React.useEffect(() => {
    if (!auditInitializedRef.current) {
      auditInitializedRef.current = true;
      return;
    }
    if (activeModule !== 'ottv' && activeModule !== 'rttv' && activeModule !== 'ike') {
      return;
    }
    const timer = window.setTimeout(() => {
      if (activeModule === 'ottv') {
        void recordSilentActivityAudit({
          actionType: 'CALC_UPDATE',
          calcType: 'OTTV',
          city: ottvCity,
          typologyName: activeTypology.name,
          areaM2: ottvCalc.totalAreaM2,
          primaryMetric: ottvCalc.avg,
          metricLabel: `OTTV ${ottvCalc.avg.toFixed(2)} W/m²`,
          pass: ottvCalc.avg <= ottvTargetSi,
          summary: `OTTV ${ottvCalc.avg.toFixed(2)} W/m² · Target ≤ ${ottvTargetSi.toFixed(1)} · ${ottvCalc.activeCount} tampak · Kritis ${ottvCalc.maxR?.name || '-'}`,
          parameters: { ottvCity, envelopeTypology, activeDirs, facades },
        });
      } else if (activeModule === 'rttv') {
        void recordSilentActivityAudit({
          actionType: 'CALC_UPDATE',
          calcType: 'RTTV',
          city: rttvCity,
          typologyName: activeTypology.name,
          areaM2: rttvAr + rttvAs,
          primaryMetric: rttvCalc.total,
          metricLabel: `RTTV ${rttvCalc.total.toFixed(2)} W/m²`,
          pass: rttvCalc.pass,
          summary: `RTTV ${rttvCalc.total.toFixed(2)} W/m² · SRR ${rttvCalc.srr.toFixed(1)}% · Target ≤ ${rttvCalc.limit.toFixed(1)}`,
          parameters: { rttvCity, rttvAr, rttvAs, rttvAlpha, rttvUr, rttvUs, rttvSc, rttvSf },
        });
      } else if (activeModule === 'ike') {
        void recordSilentActivityAudit({
          actionType: 'CALC_UPDATE',
          calcType: 'IKE',
          city: ottvCity,
          typologyName: ikeCalc.crit.name,
          areaM2: ikeArea,
          primaryMetric: ikeCalc.ikeMonth,
          metricLabel: `IKE ${ikeCalc.ikeMonth.toFixed(2)} kWh/m²/bln`,
          pass: ikeCalc.ikeMonth <= ikeCalc.crit.ef,
          summary: `IKE ${ikeCalc.ikeMonth.toFixed(2)} kWh/m²/bln · ${ikeCalc.totalKwh.toLocaleString('id-ID')} kWh/bln · ${ikeCalc.status}`,
          parameters: { ikeType, ikeArea, ikeTariff, ikeEf, ikeAc, ikeLight, ikeEquip, ikeUtil },
        });
      }
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [
    activeModule,
    ottvCity,
    envelopeTypology,
    activeDirs,
    facades,
    activeTypology.name,
    ottvCalc.totalAreaM2,
    ottvCalc.avg,
    ottvCalc.activeCount,
    ottvCalc.maxR,
    ottvTargetSi,
    rttvCity,
    rttvAr,
    rttvAs,
    rttvAlpha,
    rttvUr,
    rttvUs,
    rttvSc,
    rttvSf,
    rttvCalc.total,
    rttvCalc.srr,
    rttvCalc.limit,
    rttvCalc.pass,
    ikeType,
    ikeArea,
    ikeTariff,
    ikeEf,
    ikeAc,
    ikeLight,
    ikeEquip,
    ikeUtil,
    ikeCalc.crit.name,
    ikeCalc.crit.ef,
    ikeCalc.ikeMonth,
    ikeCalc.totalKwh,
    ikeCalc.status,
  ]);

  // Admin audit reload: apply parameters from a visitor audit log directly into live calculator
  React.useEffect(() => {
    if (!isAdmin || !pendingAuditLoad) return;
    if (
      pendingAuditLoad.calcType !== 'OTTV' &&
      pendingAuditLoad.calcType !== 'RTTV' &&
      pendingAuditLoad.calcType !== 'IKE'
    ) {
      return;
    }
    try {
      const parsed = pendingAuditLoad.parametersPayload
        ? JSON.parse(pendingAuditLoad.parametersPayload)
        : {};
      if (pendingAuditLoad.calcType === 'OTTV') {
        const city = typeof parsed.ottvCity === 'string' ? parsed.ottvCity : pendingAuditLoad.city;
        if (city && SNI_CITIES.some((c) => c.city === city)) {
          setOttvCity(city);
        }
        if (
          typeof parsed.envelopeTypology === 'string' &&
          SNI_ENVELOPE_TYPOLOGIES.some((t) => t.key === parsed.envelopeTypology)
        ) {
          setEnvelopeTypology(parsed.envelopeTypology as EnvelopeTypologyKey);
        }
        if (Array.isArray(parsed.activeDirs) && parsed.activeDirs.length > 0) {
          const validDirs = Array.from(
            new Set(parsed.activeDirs.filter((k: string) => DIRECTIONS.some((d) => d.key === k)))
          ) as DirectionKey[];
          if (validDirs.length > 0) {
            setActiveDirs(validDirs);
            setSelectedDir(validDirs[0]);
          }
        }
        if (parsed.facades && typeof parsed.facades === 'object') {
          setFacades((prev) => ({ ...prev, ...parsed.facades }));
        }
      } else if (pendingAuditLoad.calcType === 'RTTV') {
        const city = typeof parsed.rttvCity === 'string' ? parsed.rttvCity : pendingAuditLoad.city;
        if (city && SNI_CITIES.some((c) => c.city === city)) setRttvCity(city);
        if (typeof parsed.rttvAr === 'number') setRttvAr(parsed.rttvAr);
        if (typeof parsed.rttvAs === 'number') setRttvAs(parsed.rttvAs);
        if (typeof parsed.rttvAlpha === 'number') setRttvAlpha(parsed.rttvAlpha);
        if (typeof parsed.rttvUr === 'number') setRttvUr(parsed.rttvUr);
        if (typeof parsed.rttvUs === 'number') setRttvUs(parsed.rttvUs);
        if (typeof parsed.rttvSc === 'number') setRttvSc(parsed.rttvSc);
        if (typeof parsed.rttvSf === 'number') setRttvSf(parsed.rttvSf);
      } else if (pendingAuditLoad.calcType === 'IKE') {
        if (typeof parsed.ikeType === 'string') setIkeType(parsed.ikeType as IkeTypeKey);
        if (typeof parsed.ikeArea === 'number' && parsed.ikeArea > 0) setIkeArea(parsed.ikeArea);
        if (typeof parsed.ikeTariff === 'number' && parsed.ikeTariff > 0) setIkeTariff(parsed.ikeTariff);
        if (typeof parsed.ikeEf === 'number' && parsed.ikeEf > 0) setIkeEf(parsed.ikeEf);
        if (typeof parsed.ikeAc === 'number' && parsed.ikeAc >= 0) setIkeAc(parsed.ikeAc);
        if (typeof parsed.ikeLight === 'number' && parsed.ikeLight >= 0) setIkeLight(parsed.ikeLight);
        if (typeof parsed.ikeEquip === 'number' && parsed.ikeEquip >= 0) setIkeEquip(parsed.ikeEquip);
        if (typeof parsed.ikeUtil === 'number' && parsed.ikeUtil >= 0) setIkeUtil(parsed.ikeUtil);
      }
      onNotify?.(
        'Konfigurasi Audit Dimuat',
        `Parameter ${pendingAuditLoad.calcType} dari ${pendingAuditLoad.userName} · ${pendingAuditLoad.city} berhasil diterapkan ke kalkulator.`
      );
    } catch {
      onNotify?.('Gagal Memuat Audit', 'Format parameter log tidak lengkap untuk dimuat ulang.');
    } finally {
      onConsumeAuditLoad?.();
    }
  }, [isAdmin, pendingAuditLoad, onConsumeAuditLoad, onNotify]);

  const handlePdfExportSuccess = (fileName: string) => {
    const modMap: Record<LabModule, 'OTTV' | 'RTTV' | 'IKE' | 'COMFORT' | 'SOLAR' | 'CARBON' | 'DAYLIGHT'> = {
      ottv: 'OTTV',
      rttv: 'RTTV',
      ike: 'IKE',
      comfort: 'COMFORT',
      solar: 'SOLAR',
      carbon: 'CARBON',
      daylight: 'DAYLIGHT',
    };
    const modType = modMap[activeModule] || 'OTTV';
    void recordSilentActivityAudit({
      actionType: 'EXPORT_PDF',
      calcType: modType,
      city: modType === 'RTTV' ? rttvCity : ottvCity,
      typologyName: modType === 'IKE' ? ikeCalc.crit.name : activeTypology.name,
      areaM2:
        modType === 'RTTV'
          ? rttvAr + rttvAs
          : modType === 'IKE'
          ? ikeArea
          : ottvCalc.totalAreaM2,
      primaryMetric:
        modType === 'RTTV'
          ? rttvCalc.total
          : modType === 'IKE'
          ? ikeCalc.ikeMonth
          : ottvCalc.avg,
      metricLabel:
        modType === 'RTTV'
          ? `RTTV ${rttvCalc.total.toFixed(2)} W/m²`
          : modType === 'IKE'
          ? `IKE ${ikeCalc.ikeMonth.toFixed(2)} kWh/m²/bln`
          : `OTTV ${ottvCalc.avg.toFixed(2)} W/m²`,
      pass:
        modType === 'RTTV'
          ? rttvCalc.pass
          : modType === 'IKE'
          ? ikeCalc.ikeMonth <= ikeCalc.crit.ef
          : ottvCalc.avg <= ottvTargetSi,
      summary: `Ekspor PDF ${fileName} · ${modType}`,
      parameters:
        modType === 'OTTV'
          ? { ottvCity, envelopeTypology, activeDirs, facades }
          : modType === 'RTTV'
          ? { rttvCity, rttvAr, rttvAs, rttvAlpha, rttvUr, rttvUs, rttvSc, rttvSf }
          : { ikeType, ikeArea, ikeTariff, ikeEf, ikeAc, ikeLight, ikeEquip, ikeUtil },
    });
    onNotify?.(
      'Laporan PDF Diunduh',
      `Berkas ${fileName} berhasil dirender · ${lbl.systemName}.`
    );
  };

  const handlePrintLabReport = React.useCallback(() => {
    if (onRequireAuthForExport && !onRequireAuthForExport('Cetak Laporan PDF')) {
      return;
    }
    const modType = activeModule === 'rttv' ? 'RTTV' : activeModule === 'ike' ? 'IKE' : 'OTTV';
    void recordSilentActivityAudit({
      actionType: 'EXPORT_PDF',
      calcType: modType,
      city: modType === 'RTTV' ? rttvCity : ottvCity,
      typologyName: modType === 'IKE' ? ikeCalc.crit.name : activeTypology.name,
      areaM2:
        modType === 'RTTV'
          ? rttvAr + rttvAs
          : modType === 'IKE'
          ? ikeArea
          : ottvCalc.totalAreaM2,
      primaryMetric:
        modType === 'RTTV'
          ? rttvCalc.total
          : modType === 'IKE'
          ? ikeCalc.ikeMonth
          : ottvCalc.avg,
      metricLabel:
        modType === 'RTTV'
          ? `RTTV ${rttvCalc.total.toFixed(2)} W/m²`
          : modType === 'IKE'
          ? `IKE ${ikeCalc.ikeMonth.toFixed(2)} kWh/m²/bln`
          : `OTTV ${ottvCalc.avg.toFixed(2)} W/m²`,
      pass:
        modType === 'RTTV'
          ? rttvCalc.pass
          : modType === 'IKE'
          ? ikeCalc.ikeMonth <= ikeCalc.crit.ef
          : ottvCalc.avg <= ottvTargetSi,
      summary: `Cetak laporan PDF ${modType} · ${modType === 'RTTV' ? rttvCity : ottvCity}`,
      parameters:
        modType === 'OTTV'
          ? { ottvCity, envelopeTypology, activeDirs, facades }
          : modType === 'RTTV'
          ? { rttvCity, rttvAr, rttvAs, rttvAlpha, rttvUr, rttvUs, rttvSc, rttvSf }
          : { ikeType, ikeArea, ikeTariff, ikeEf, ikeAc, ikeLight, ikeEquip, ikeUtil },
    });
    document.body.classList.add('printing-lab-report');
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('printing-lab-report');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1500);
    }, 60);
  }, [
    onRequireAuthForExport,
    activeModule,
    rttvCity,
    ottvCity,
    ikeCalc,
    activeTypology.name,
    rttvAr,
    rttvAs,
    ikeArea,
    ottvCalc,
    rttvCalc,
    ottvTargetSi,
    envelopeTypology,
    activeDirs,
    facades,
    rttvAlpha,
    rttvUr,
    rttvUs,
    rttvSc,
    rttvSf,
    ikeType,
    ikeTariff,
    ikeEf,
    ikeAc,
    ikeLight,
    ikeEquip,
    ikeUtil,
  ]);

  const buildCurrentOttvEntry = (label: string): OttvCompareEntry => ({
    label,
    city: ottvCity,
    typologyName: activeTypology.shortName,
    limit: ottvTargetSi,
    wwrPct: ottvCalc.activeRow.cfg.wwrPct,
    glassName: `8 tampak (${ottvCalc.activeRow.glass.name})`,
    shadingName: ottvCalc.activeRow.shading.name,
    avg: ottvCalc.avg,
    maxVal: ottvCalc.maxR.tot,
    maxDir: ottvCalc.maxR.name,
    passCount: ottvCalc.passCount,
    activeCount: ottvCalc.activeCount,
    pass: ottvCalc.avg <= ottvTargetSi,
    directions: ottvCalc.rows.map((r) => ({ short: r.short, name: r.name, tot: r.tot })),
  });

  const buildCurrentRttvEntry = (label: string): RttvCompareEntry => ({
    label,
    city: rttvCity,
    srr: rttvCalc.srr,
    ur: rttvUr,
    sc: rttvSc,
    total: rttvCalc.total,
    limit: rttvCalc.limit,
    pass: rttvCalc.pass,
  });

  const buildCurrentIkeEntry = (label: string): IkeCompareEntry => ({
    label,
    typologyName: ikeCalc.crit.name,
    totalKwh: ikeCalc.totalKwh,
    ikeMonth: ikeCalc.ikeMonth,
    costYear: ikeCalc.costYear,
    costLabel: ikeCalc.costLabel,
    co2Ton: ikeCalc.co2Ton,
    status: ikeCalc.status,
    efLimit: ikeCalc.crit.ef,
  });

  const handleCaptureCompare = (slot: 'A' | 'B') => {
    if (activeModule === 'ottv') {
      const entry = buildCurrentOttvEntry(slot === 'A' ? 'Desain A' : 'Desain B');
      if (slot === 'A') setOttvA(entry);
      else setOttvB(entry);
      void recordSilentActivityAudit({
        actionType: 'COMPARE_AB',
        calcType: 'OTTV',
        city: ottvCity,
        typologyName: activeTypology.name,
        areaM2: ottvCalc.totalAreaM2,
        primaryMetric: ottvCalc.avg,
        metricLabel: `OTTV ${ottvCalc.avg.toFixed(2)} W/m²`,
        pass: ottvCalc.avg <= ottvTargetSi,
        summary: `Simpan Desain ${slot} OTTV · ${ottvCalc.avg.toFixed(2)} W/m²`,
        parameters: { slot, ottvCity, envelopeTypology, activeDirs, facades },
      });
    } else if (activeModule === 'rttv') {
      const entry = buildCurrentRttvEntry(slot === 'A' ? 'Desain A' : 'Desain B');
      if (slot === 'A') setRttvA(entry);
      else setRttvB(entry);
      void recordSilentActivityAudit({
        actionType: 'COMPARE_AB',
        calcType: 'RTTV',
        city: rttvCity,
        typologyName: activeTypology.name,
        areaM2: rttvAr + rttvAs,
        primaryMetric: rttvCalc.total,
        metricLabel: `RTTV ${rttvCalc.total.toFixed(2)} W/m²`,
        pass: rttvCalc.pass,
        summary: `Simpan Desain ${slot} RTTV · ${rttvCalc.total.toFixed(2)} W/m²`,
        parameters: { slot, rttvCity, rttvAr, rttvAs, rttvAlpha, rttvUr, rttvUs, rttvSc, rttvSf },
      });
    } else {
      const entry = buildCurrentIkeEntry(slot === 'A' ? 'Desain A' : 'Desain B');
      if (slot === 'A') setIkeA(entry);
      else setIkeB(entry);
      void recordSilentActivityAudit({
        actionType: 'COMPARE_AB',
        calcType: 'IKE',
        city: ottvCity,
        typologyName: ikeCalc.crit.name,
        areaM2: ikeArea,
        primaryMetric: ikeCalc.ikeMonth,
        metricLabel: `IKE ${ikeCalc.ikeMonth.toFixed(2)} kWh/m²/bln`,
        pass: ikeCalc.ikeMonth <= ikeCalc.crit.ef,
        summary: `Simpan Desain ${slot} IKE · ${ikeCalc.ikeMonth.toFixed(2)} kWh/m²/bln`,
        parameters: { slot, ikeType, ikeArea, ikeTariff, ikeEf, ikeAc, ikeLight, ikeEquip, ikeUtil },
      });
    }
    onNotify?.(
      `Desain ${slot} Tersimpan`,
      `Hasil ${activeModule.toUpperCase()} aktif telah direkam sebagai Desain ${slot}.`
    );
  };

  const handleLoadSampleComparison = () => {
    if (activeModule === 'ottv') {
      const cityObj = SNI_CITIES.find((c) => c.city === ottvCity) || SNI_CITIES[0];
      const baseDirs = DIRECTIONS.map((d) => {
        const sf = cityObj[d.key];
        const tot = 0.89 * 2.1 * 0.55 * 12 + 5.7 * 0.45 * 5 + 0.96 * 1.0 * 0.45 * sf;
        return { short: d.short, name: d.name, tot };
      });
      const baseAvg = baseDirs.reduce((s, r) => s + r.tot, 0) / baseDirs.length;
      const baseMax = baseDirs.slice().sort((a, b) => b.tot - a.tot)[0];
      setOttvA({
        label: 'Desain A',
        city: ottvCity,
        typologyName: activeTypology.shortName,
        limit: ottvTargetSi,
        wwrPct: 45,
        glassName: 'IndoFlot Clear (FL) 6 mm',
        shadingName: 'Tanpa peneduh luar (1,00)',
        avg: baseAvg,
        maxVal: baseMax.tot,
        maxDir: baseMax.name,
        passCount: baseDirs.filter((d) => d.tot <= ottvTargetSi).length,
        activeCount: 8,
        pass: baseAvg <= ottvTargetSi,
        directions: baseDirs,
      });
      setOttvB(buildCurrentOttvEntry('Desain B'));
    } else if (activeModule === 'rttv') {
      setRttvA({
        label: 'Desain A',
        city: rttvCity,
        srr: 12.0,
        ur: 1.4,
        sc: 0.78,
        total: 49.6,
        limit: rttvTargetSi,
        pass: 49.6 <= rttvTargetSi,
      });
      setRttvB(buildCurrentRttvEntry('Desain B'));
    } else {
      const baseKwh = Math.round(ikeCalc.totalKwh * 1.38);
      const baseMonth = baseKwh / Math.max(1, ikeArea);
      const baseCost = baseKwh * 12 * Math.max(1, ikeTariff);
      setIkeA({
        label: 'Desain A',
        typologyName: ikeCalc.crit.name,
        totalKwh: baseKwh,
        ikeMonth: baseMonth,
        costYear: baseCost,
        costLabel:
          baseCost >= 1e9
            ? `Rp ${(baseCost / 1e9).toFixed(2)} M`
            : `Rp ${Math.round(baseCost / 1e6).toLocaleString('id-ID')} Jt`,
        co2Ton: (baseKwh * 12 * ikeEf) / 1000,
        status: baseMonth > ikeCalc.crit.ce ? 'Boros' : 'Cukup Efisien',
        efLimit: ikeCalc.crit.ef,
      });
      setIkeB(buildCurrentIkeEntry('Desain B'));
    }
    onNotify?.(
      'Contoh Perbandingan Dimuat',
      'Desain A (baseline) dibandingkan dengan konfigurasi aktif Anda sebagai Desain B.'
    );
  };

  const handleClearComparison = () => {
    if (activeModule === 'ottv') {
      setOttvA(null);
      setOttvB(null);
    } else if (activeModule === 'rttv') {
      setRttvA(null);
      setRttvB(null);
    } else {
      setIkeA(null);
      setIkeB(null);
    }
  };

  // Wall SVG layout
  const wallLayerFills = ['#E5E7EB', '#F3F4F6', '#FDECE6', '#F4F3EE', '#F1F5F9', '#FEF3C7', '#E2E8F0'];

  // Active facades strictly with area > 0 contributing to OTTV charts & diagnostics
  const contributingOttvRows = useMemo(() => {
    const positive = ottvCalc.rows.filter((r) => r.cfg.areaM2 > 0);
    return positive.length > 0 ? positive : ottvCalc.rows;
  }, [ottvCalc.rows]);

  // Live OTTV Recharts Stacked Bar Data (strictly active facades with area > 0)
  const ottvStackedData = useMemo(
    () =>
      contributingOttvRows.map((r) => ({
        arah: r.short,
        nama: r.name,
        kusen: r.frameShort,
        wwr: r.cfg.wwrPct,
        dinding: Number(toDisplayFlux(r.cw, unitSystem).toFixed(fluxDec)),
        kondKaca: Number(toDisplayFlux(r.cg, unitSystem).toFixed(fluxDec)),
        radKaca: Number(toDisplayFlux(r.rg, unitSystem).toFixed(fluxDec)),
        total: Number(toDisplayFlux(r.tot, unitSystem).toFixed(fluxDec)),
      })),
    [contributingOttvRows, unitSystem, fluxDec]
  );

  const maxOttvChart = Math.max(
    ottvTargetDisp * 1.25,
    ...ottvStackedData.map((d) => d.total)
  );

  // RTTV Curve metrics
  const maxCurveV = Math.max(45, ...rttvCalc.curvePts.map((x) => x.v));
  const cPadL = 36;
  const cPadR = 20;
  const cPadT = 20;
  const cPadB = 30;
  const cW = 560 - cPadL - cPadR;
  const cH = 230 - cPadT - cPadB;
  const cX = (p: number) => cPadL + (p / 30) * cW;
  const cY = (v: number) => cPadT + cH - (v / maxCurveV) * cH;
  const curvePathD = rttvCalc.curvePts
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${cX(pt.p).toFixed(1)},${cY(pt.v).toFixed(1)}`)
    .join(' ');

  // IKE Donut & Seasonal Benchmark metrics
  const ikeParts = [
    { label: 'Tata udara (AC)', val: ikeAc, color: '#1F5C46' },
    { label: 'Pencahayaan', val: ikeLight, color: '#0E7490' },
    { label: 'Peralatan', val: ikeEquip, color: '#C98A2C' },
    { label: 'Utilitas', val: ikeUtil, color: '#9E4A2A' },
  ];
  const sumParts = Math.max(1, ikeCalc.totalKwh);
  const donutR = 62;
  const donutCirc = 2 * Math.PI * donutR;

  const benchMaxS = Math.max(ikeCalc.crit.ce * 1.3, ikeCalc.ikeMonth * 1.15);
  const benchBx = 30;
  const benchBw = 520;
  const benchXs = (v: number) => benchBx + (Math.min(benchMaxS, v) / benchMaxS) * benchBw;

  const activeRow = ottvCalc.activeRow;

  // ===== CUSTOM MATERIAL DATABASE CRUD & JSON COLLABORATION HANDLERS =====
  const handleAddCustomMaterial = (item: MaterialDbItem) => {
    setCustomMaterials((prev) => [item, ...prev]);
    onNotify?.(
      'Material Kustom Disimpan',
      `${item.name} ditambahkan ke basis data kustom dan siap diseret ke kalkulator atau diekspor sebagai JSON.`
    );
  };

  const handleRemoveCustomMaterial = (id: string) => {
    const target = customMaterials.find((m) => m.id === id);
    setCustomMaterials((prev) => prev.filter((m) => m.id !== id));
    if (target) {
      onNotify?.('Material Kustom Dihapus', `${target.name} dihapus dari katalog kustom lokal.`);
    }
  };

  const handleImportCustomMaterials = (
    incoming: MaterialDbItem[],
    meta?: { setName?: string; author?: string; skippedCount?: number }
  ) => {
    let addedCount = 0;
    let updatedCount = 0;

    setCustomMaterials((prev) => {
      const next = prev.slice();
      incoming.forEach((item) => {
        const existingIdx = next.findIndex(
          (m) =>
            m.id === item.id ||
            (m.category === item.category &&
              m.name.toLowerCase() === item.name.toLowerCase())
        );
        if (existingIdx >= 0) {
          next[existingIdx] = { ...item, id: next[existingIdx].id, isCustom: true };
          updatedCount += 1;
        } else {
          next.unshift({ ...item, isCustom: true });
          addedCount += 1;
        }
      });
      return next;
    });

    const sourceLabel = meta?.setName
      ? `"${meta.setName}"${meta.author ? ` (${meta.author})` : ''}`
      : 'berkas JSON';
    const detailParts: string[] = [];
    if (addedCount > 0) detailParts.push(`${addedCount} baru`);
    if (updatedCount > 0) detailParts.push(`${updatedCount} diperbarui`);
    if (meta?.skippedCount && meta.skippedCount > 0) {
      detailParts.push(`${meta.skippedCount} dilewati`);
    }

    onNotify?.(
      'Set Material Diimpor',
      `Berhasil memuat ${incoming.length} material dari ${sourceLabel} (${detailParts.join(', ')}).`
    );
  };

  // ===== MATERIAL DATABASE DRAG & DROP / APPLY HANDLERS =====
  const resolveDroppedMaterial = (e: React.DragEvent): MaterialDbItem | null => {
    const raw = e.dataTransfer.getData(MATERIAL_DRAG_MIME);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { id?: string };
        const found = allMaterials.find((m) => m.id === parsed.id);
        if (found) return found;
      } catch {
        // Fallback to dragging state below
      }
    }
    return draggingMaterial;
  };

  const handleApplyMaterialFromDb = (
    item: MaterialDbItem,
    targetZone?: 'ottv-glass' | 'ottv-wall' | 'rttv-roof'
  ) => {
    if (item.category === 'glass') {
      const applyToRttv = targetZone === 'rttv-roof' || (!targetZone && activeModule === 'rttv');
      if (applyToRttv) {
        setRttvUs(Number(item.uValue.toFixed(2)));
        setRttvSc(Number(item.sc.toFixed(2)));
        onNotify?.(
          'Skylight Diperbarui',
          `${item.name} diterapkan ke RTTV (Us ${toDisplayU(item.uValue, unitSystem).toFixed(2)} ${lbl.uVal}, SC ${item.sc.toFixed(2)}).`
        );
      } else {
        if (activeModule !== 'ottv') onChangeModule('ottv');
        if (typeof item.glassIdx === 'number' && !item.isCustom) {
          updateActiveFacade((prev) => ({
            ...prev,
            glassIdx: item.glassIdx!,
            customGlass: null,
          }));
        } else {
          updateActiveFacade((prev) => ({
            ...prev,
            customGlass: {
              id: item.id,
              name: item.name,
              uf: item.uValue,
              sck: item.sc,
              lt: item.vlt,
              sfPct: Math.round(item.sc * 87),
              extra: item.author
                ? `${item.subtitle} · Sumber: ${item.author}`
                : item.subtitle,
            },
          }));
        }
        onNotify?.(
          'Kaca Diterapkan',
          `${item.name} dipasang pada tampak ${activeDirMeta.name} (U ${toDisplayU(item.uValue, unitSystem).toFixed(2)} ${lbl.uVal}, SC ${item.sc.toFixed(2)}).`
        );
      }
      return;
    }

    if (item.category === 'wall') {
      if (activeModule !== 'ottv') onChangeModule('ottv');
      if (activeFacade.wallLayers.length >= 5) {
        onNotify?.(
          'Batas Lapisan Tercapai',
          `Tampak ${activeDirMeta.name} sudah memiliki 5 lapisan dinding. Hapus salah satu lapisan untuk menambahkan ${item.name}.`
        );
        return;
      }
      const nextLayer: WallLayer =
        typeof item.matIdx === 'number' && !item.isCustom
          ? { matIdx: item.matIdx, thickMm: item.defaultThickMm }
          : {
              matIdx: -1,
              thickMm: item.defaultThickMm,
              customName: item.name,
              customK: item.kValue,
              customDensity: item.density,
            };
      updateActiveFacade((prev) => ({
        ...prev,
        wallLayers: [...prev.wallLayers, nextLayer],
      }));
      onNotify?.(
        'Lapisan Dinding Ditambahkan',
        `${item.name} (${toDisplayThickness(item.defaultThickMm, unitSystem)} ${lbl.thickness}) ditambahkan ke tampak ${activeDirMeta.name}.`
      );
      return;
    }

    if (item.category === 'roof') {
      if (activeModule !== 'rttv') onChangeModule('rttv');
      if (item.roofRole === 'opaque') {
        setRttvUr(item.uValue);
        if (typeof item.alpha === 'number') setRttvAlpha(item.alpha);
        if (typeof item.weightKgM2 === 'number') setRttvWr(item.weightKgM2);
        onNotify?.(
          'Rakitan Atap Diterapkan',
          `${item.name} diterapkan ke RTTV (Ur ${toDisplayU(item.uValue, unitSystem).toFixed(2)} ${lbl.uVal}, α ${(item.alpha ?? rttvAlpha).toFixed(2)}).`
        );
      } else {
        setRttvUs(item.uValue);
        if (typeof item.sc === 'number') setRttvSc(item.sc);
        onNotify?.(
          'Skylight Atap Diterapkan',
          `${item.name} diterapkan ke RTTV (Us ${toDisplayU(item.uValue, unitSystem).toFixed(2)} ${lbl.uVal}, SC ${(item.sc ?? rttvSc).toFixed(2)}).`
        );
      }
    }
  };

  const handleApplyGlassQuick = (item: GlassMaterialItem, applyToAllFacades: boolean) => {
    const buildNextGlass = (prev: FacadeConfig): FacadeConfig => {
      if (typeof item.glassIdx === 'number' && !item.isCustom) {
        return {
          ...prev,
          glassIdx: item.glassIdx,
          customGlass: null,
        };
      }
      return {
        ...prev,
        customGlass: {
          id: item.id,
          name: item.name,
          uf: item.uValue,
          sck: item.sc,
          lt: item.vlt,
          sfPct: Math.round(item.shgc * 100),
          extra: item.author ? `${item.subtitle} · Sumber: ${item.author}` : item.subtitle,
        },
      };
    };

    if (applyToAllFacades) {
      setFacades((prev) => {
        const next = { ...prev };
        (Object.keys(next) as DirectionKey[]).forEach((dir) => {
          next[dir] = buildNextGlass(next[dir]);
        });
        return next;
      });
      onNotify?.(
        'Kaca Diisi ke Semua Tampak',
        `${item.name} (U ${toDisplayU(item.uValue, unitSystem).toFixed(2)} ${lbl.uVal}, SHGC ${item.shgc.toFixed(2)}, SC ${item.sc.toFixed(2)}) diterapkan ke seluruh orientasi.`
      );
    } else {
      updateActiveFacade(buildNextGlass);
      onNotify?.(
        'Kaca Diisi Otomatis',
        `${item.name} diterapkan pada tampak ${activeDirMeta.name} (U ${toDisplayU(item.uValue, unitSystem).toFixed(2)} ${lbl.uVal}, SHGC ${item.shgc.toFixed(2)}).`
      );
    }
  };

  const handleApplyWallQuick = (item: WallMaterialItem, mode: 'replace' | 'append') => {
    const nextLayer: WallLayer =
      typeof item.matIdx === 'number' && !item.isCustom
        ? { matIdx: item.matIdx, thickMm: item.defaultThickMm }
        : {
            matIdx: -1,
            thickMm: item.defaultThickMm,
            customName: item.name,
            customK: item.kValue,
            customDensity: item.density,
          };

    if (mode === 'append') {
      if (activeFacade.wallLayers.length >= 5) {
        onNotify?.(
          'Batas Lapisan Tercapai',
          `Tampak ${activeDirMeta.name} sudah memiliki 5 lapisan dinding. Gunakan tombol "Pakai" atau hapus satu lapisan terlebih dahulu.`
        );
        return;
      }
      updateActiveFacade((prev) => ({
        ...prev,
        wallLayers: [...prev.wallLayers, nextLayer],
      }));
      onNotify?.(
        'Lapisan Dinding Ditambahkan',
        `${item.name} (${toDisplayThickness(item.defaultThickMm, unitSystem)} ${lbl.thickness}) ditambahkan ke tampak ${activeDirMeta.name}.`
      );
      return;
    }

    updateActiveFacade((prev) => ({
      ...prev,
      wallMatIdx: typeof item.wallMatIdx === 'number' ? item.wallMatIdx : prev.wallMatIdx,
      wallLayers: [nextLayer],
    }));
    onNotify?.(
      'Dinding Diisi Otomatis',
      `${item.name} (U≈${toDisplayU(item.layerU, unitSystem).toFixed(2)} ${lbl.uVal}, k=${toDisplayK(item.kValue, unitSystem).toFixed(3)}) diterapkan ke tampak ${activeDirMeta.name}.`
    );
  };

  const canAcceptZone = (
    zone: 'ottv-glass' | 'ottv-wall' | 'rttv-roof',
    item: MaterialDbItem | null
  ) => {
    if (!item) return false;
    if (zone === 'ottv-glass') return item.category === 'glass';
    if (zone === 'ottv-wall') return item.category === 'wall';
    return item.category === 'roof' || item.category === 'glass';
  };

  const handleZoneDragOver = (
    e: React.DragEvent,
    zone: 'ottv-glass' | 'ottv-wall' | 'rttv-roof'
  ) => {
    if (draggingMaterial && !canAcceptZone(zone, draggingMaterial)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (dragOverZone !== zone) setDragOverZone(zone);
  };

  const handleZoneDragLeave = (
    e: React.DragEvent,
    zone: 'ottv-glass' | 'ottv-wall' | 'rttv-roof'
  ) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dragOverZone === zone) {
      setDragOverZone(null);
    }
  };

  const handleZoneDrop = (
    e: React.DragEvent,
    zone: 'ottv-glass' | 'ottv-wall' | 'rttv-roof'
  ) => {
    e.preventDefault();
    setDragOverZone(null);
    const dropped = resolveDroppedMaterial(e);
    setDraggingMaterial(null);
    if (!dropped) return;
    if (!canAcceptZone(zone, dropped)) {
      const hint =
        zone === 'ottv-glass'
          ? 'Area ini hanya menerima material Kaca.'
          : zone === 'ottv-wall'
          ? 'Area ini hanya menerima material Dinding & Insulasi.'
          : 'Area ini hanya menerima material Atap atau Kaca Skylight.';
      onNotify?.('Target Tidak Cocok', hint);
      return;
    }
    handleApplyMaterialFromDb(dropped, zone);
  };


  const handleExportCsv = () => {
                  if (!isSignedIn) {
                    onRequireAuthForExport?.('Ekspor OTTV ke CSV');
                    return;
                  }
                  if (onRequireAuthForExport && !onRequireAuthForExport('Ekspor OTTV ke CSV')) {
                    return;
                  }
                  const fileName = exportOttvToCsv(ottvActiveExportSnapshot);
                  void recordSilentActivityAudit({
                    actionType: 'EXPORT_CSV',
                    calcType: 'OTTV',
                    city: ottvCity,
                    typologyName: activeTypology.name,
                    areaM2: ottvCalc.totalAreaM2,
                    primaryMetric: ottvCalc.avg,
                    metricLabel: `OTTV ${ottvCalc.avg.toFixed(2)} W/m²`,
                    pass: ottvCalc.avg <= ottvTargetSi,
                    summary: `Ekspor CSV OTTV · ${fileName}`,
                    parameters: { ottvCity, envelopeTypology, activeDirs, facades },
                  });
                  onNotify?.(
                    'Ekspor CSV Berhasil',
                    `Berkas ${fileName} berhasil diunduh untuk ${contributingOttvRows.length} tampak aktif.`
                  );
                  };

  const handleExportExcel = async () => {
              if (!isSignedIn) {
                onRequireAuthForExport?.('Laporan Excel');
                return;
              }
              if (onRequireAuthForExport && !onRequireAuthForExport('Laporan Excel')) {
                return;
              }
              if (activeModule === 'ottv') {
                const fileName = await exportOttvDatabaseToExcelXlsx(ottvActiveExportSnapshot, []);
                void recordSilentActivityAudit({
                  actionType: 'EXPORT_EXCEL',
                  calcType: 'OTTV',
                  city: ottvCity,
                  typologyName: activeTypology.name,
                  areaM2: ottvCalc.totalAreaM2,
                  primaryMetric: ottvCalc.avg,
                  metricLabel: `OTTV ${ottvCalc.avg.toFixed(2)} W/m²`,
                  pass: ottvCalc.avg <= ottvTargetSi,
                  summary: `Ekspor Excel OTTV · ${fileName}`,
                  parameters: { ottvCity, envelopeTypology, activeDirs, facades },
                });
                onNotify?.(
                  'Workbook Excel Diunduh',
                  `Berkas ${fileName} siap dibuka di Excel lengkap dengan rumus SNI 6389:2020.`
                );
                return;
              }
              const modType = activeModule === 'rttv' ? 'RTTV' : activeModule === 'ike' ? 'IKE' : 'OTTV';
              void recordSilentActivityAudit({
                actionType: 'EXPORT_EXCEL',
                calcType: modType,
                city: modType === 'RTTV' ? rttvCity : ottvCity,
                typologyName: modType === 'IKE' ? ikeCalc.crit.name : activeTypology.name,
                areaM2: modType === 'RTTV' ? rttvAr + rttvAs : modType === 'IKE' ? ikeArea : ottvCalc.totalAreaM2,
                primaryMetric: modType === 'RTTV' ? rttvCalc.total : modType === 'IKE' ? ikeCalc.ikeMonth : ottvCalc.avg,
                metricLabel: modType === 'RTTV' ? `RTTV ${rttvCalc.total.toFixed(2)} W/m²` : modType === 'IKE' ? `IKE ${ikeCalc.ikeMonth.toFixed(2)} kWh/m²/bln` : `OTTV ${ottvCalc.avg.toFixed(2)} W/m²`,
                pass: modType === 'RTTV' ? rttvCalc.pass : modType === 'IKE' ? ikeCalc.ikeMonth <= ikeCalc.crit.ef : ottvCalc.avg <= ottvTargetSi,
                summary: `Ekspor Spreadsheet ${modType}`,
                parameters: modType === 'RTTV'
                  ? { rttvCity, rttvAr, rttvAs, rttvAlpha, rttvUr, rttvUs, rttvSc, rttvSf }
                  : { ikeType, ikeArea, ikeTariff, ikeEf, ikeAc, ikeLight, ikeEquip, ikeUtil },
              });
              const csvEsc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
              const lines: string[] = [
                ['Green Building Lab — Jimmy Juan', 'Ekspor Excel', new Date().toLocaleString('id-ID')].map(csvEsc).join(','),
                '',
                ['RINGKASAN OTTV', `Kota: ${ottvCity}`, `Tipologi: ${activeTypology.shortName}`, `OTTV Total: ${ottvCalc.avg.toFixed(2)} W/m2`, `Target: <= ${ottvTargetSi.toFixed(1)} W/m2`, ottvCalc.avg <= ottvTargetSi ? 'LULUS SNI' : 'MELEBIHI TARGET'].map(csvEsc).join(','),
                ['Arah', 'Luas', 'WWR', 'Uw', 'Uf', 'SC Total', 'SF', 'Konduksi Dinding', 'Konduksi Kaca', 'Radiasi Kaca', 'OTTVi'].map(csvEsc).join(','),
                ...contributingOttvRows.map((r) =>
                  [
                    `${r.name} · ${r.key}`,
                    r.cfg.areaM2,
                    r.cfg.wwrPct,
                    r.uw.toFixed(2),
                    r.glass.uf.toFixed(2),
                    (r.glass.sck * r.shading.sceff).toFixed(2),
                    r.sf.toFixed(1),
                    r.cw.toFixed(2),
                    r.cg.toFixed(2),
                    r.rg.toFixed(2),
                    r.tot.toFixed(2),
                  ]
                    .map(csvEsc)
                    .join(',')
                ),
                '',
                ['RINGKASAN RTTV', `Kota: ${rttvCity}`, `Luas Atap Masif: ${rttvAr} m2`, `Luas Skylight: ${rttvAs} m2`, `Rasio Skylight: ${rttvCalc.srr.toFixed(1)}%`, `RTTV Total: ${rttvCalc.total.toFixed(2)} W/m2`, `Target: <= ${rttvCalc.limit.toFixed(1)} W/m2`, rttvCalc.pass ? 'LULUS SNI' : 'MELEBIHI TARGET'].map(csvEsc).join(','),
                ['Komponen RTTV', 'Konduksi Atap Masif', 'Konduksi Skylight', 'Radiasi Skylight'].map(csvEsc).join(','),
                ['Nilai', rttvCalc.termOpaque.toFixed(2), rttvCalc.termCond.toFixed(2), rttvCalc.termRad.toFixed(2)].map(csvEsc).join(','),
                '',
                ['RINGKASAN IKE', `Tipologi: ${ikeCalc.crit.name}`, `Luas Lantai: ${ikeArea} m2`, `Total Listrik: ${ikeCalc.totalKwh} kWh/bln`, `IKE Bulanan: ${ikeCalc.ikeMonth.toFixed(2)} kWh/m2/bln`, `Status: ${ikeCalc.status}`, `Estimasi Biaya/Thn: ${ikeCalc.costLabel}`].map(csvEsc).join(','),
              ];
              const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
                type: 'text/csv;charset=utf-8;',
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `GreenBuildingLab-${activeModule.toUpperCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
              onNotify?.(
                'Laporan Excel Diunduh',
                'Ringkasan lengkap OTTV tampak aktif, RTTV atap, dan audit IKE siap dibuka di Microsoft Excel.'
              );
              };

  return (
    <section className={`w-full flex-1 flex flex-col space-y-5 ${showTech ? '' : 'lab-simple'}`}>
      {/* Lab Header, Segmented Module Switcher & Metric/Imperial Unit Toggle */}
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#DFDDD6] dark:border-[#242D28] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            {activeModule === 'comfort'
              ? 'ASHRAE 55 · ISO 7730 · SNI 03-6572'
              : activeModule === 'solar'
              ? 'PLTS atap & BIPV'
              : activeModule === 'carbon'
              ? 'EN 15978 · ICE v3'
              : activeModule === 'daylight'
              ? 'SNI 03-2396 · IES LM-83'
              : 'SNI 6389:2020'}
          </p>
          <h1 className="font-serif-display text-3xl sm:text-5xl font-semibold text-[#171B18] dark:text-[#EEF1EF] tracking-tight">
            {activeModule === 'ottv'
              ? 'Kalkulator OTTV'
              : activeModule === 'rttv'
              ? 'Kalkulator RTTV'
              : activeModule === 'ike'
              ? 'Kalkulator IKE'
              : activeModule === 'comfort'
              ? 'Thermal'
              : activeModule === 'solar'
              ? 'PLTS'
              : activeModule === 'carbon'
              ? 'Karbon'
              : 'Daylight'}
          </h1>
        </div>

        <div data-tour="lab-toolbar" className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          {/* Glassy Pill Module Switcher with Liquid Notch */}
          <div data-tour="lab-modules">
          <GlassyLiquidTabs
            items={[
              { id: 'ottv', label: 'OTTV', icon: Thermometer },
              { id: 'rttv', label: 'RTTV', icon: Layers },
              { id: 'ike', label: 'IKE', icon: Zap },
              { id: 'comfort', label: 'Thermal', icon: Shirt },
              { id: 'solar', label: 'PLTS', icon: Sun },
              { id: 'carbon', label: 'Karbon', icon: Leaf },
              { id: 'daylight', label: 'Daylight', icon: Aperture },
            ]}
            activeId={activeModule}
            layoutGroupId="lab-module-liquid-tabs"
            ariaLabel="Modul Green Building Lab"
            size="sm"
            onSelect={(mod, dir) => {
              setLabCurtainDir(dir);
              onChangeModule(mod, dir);
            }}
          />
          </div>


          <button
            type="button"
            onClick={() => setTourOpen(true)}
            className="px-4 py-2 rounded-full border border-emerald-700/25 dark:border-emerald-400/30 bg-white/75 dark:bg-white/10 backdrop-blur-md hover:border-emerald-700 dark:hover:border-emerald-400 text-emerald-900 dark:text-emerald-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer shadow-xs"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Panduan</span>
          </button>


          {activeModule === 'ottv' && (
            <>
              {isAdmin && (
                <button
                  type="button"
                  disabled={syncingOttvDb}
                  onClick={async () => {
                    if (!isSignedIn || !userUid) {
                      onRequireAuthForExport?.('Sinkronisasi Database Admin');
                      return;
                    }
                    setSyncingOttvDb(true);
                    try {
                      const res = await ottvDataExport.syncToDatabase({
                        userId: userUid,
                        userEmail: userEmail || 'pengguna@greenbuildinglab.id',
                        userName: userName || 'Pengguna Lab',
                        projectName: ottvActiveExportSnapshot.projectName,
                        activeSnapshot: ottvActiveExportSnapshot,
                        facadesPayload: JSON.stringify({ activeDirs, facades }),
                        isVerifiedUser,
                      });
                      onNotify?.(
                        'Sinkronisasi Berhasil',
                        `${res.fileName} diunduh dan arsip desain berhasil disinkronkan.`
                      );
                    } finally {
                      setSyncingOttvDb(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#1E5643] dark:border-[#34D399] bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{syncingOttvDb ? 'Sync...' : 'Sync Database'}</span>
                </button>
              )}
            </>
          )}

          <div data-tour="lab-export">
          <ExportMenu
            locked={!isSignedIn}
            options={[
              ...(activeModule === 'ottv' || activeModule === 'rttv' || activeModule === 'ike'
                ? [
                    {
                      label:
                        activeModule === 'ottv'
                          ? 'Cetak'
                          : activeModule === 'rttv'
                          ? 'Cetak'
                          : 'Cetak',
                      icon: Printer,
                      onClick: handlePrintLabReport,
                    },
                  ]
                : []),
              ...(activeModule === 'ottv'
                ? [{ label: 'CSV', icon: FileText, onClick: handleExportCsv }]
                : []),
              { label: 'Excel', icon: FileSpreadsheet, onClick: handleExportExcel },
              {
                label: 'PDF',
                icon: FileDown,
                onClick: () => {
                  if (onRequireAuthForExport && !onRequireAuthForExport('Laporan Teknis PDF')) {
                    return;
                  }
                  setPdfModalOpen(true);
                },
              },
            ]}
          />
          </div>

          {(activeModule === 'ottv' || activeModule === 'rttv' || activeModule === 'ike') && (
            <button
              type="button"
              data-tour="lab-save"
              onClick={() => onRequestSave(activeModule.toUpperCase() as 'OTTV' | 'RTTV' | 'IKE')}
              className="px-4 py-2 rounded-full border border-emerald-700/25 dark:border-emerald-400/30 bg-white/80 dark:bg-white/10 backdrop-blur-md hover:border-emerald-700 dark:hover:border-emerald-400 text-emerald-900 dark:text-emerald-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer shadow-xs"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Simpan</span>
            </button>
          )}
        </div>
      </div>


      {/* Mode sederhana untuk orang awam: langkah jelas, detail teknis terlipat */}
      <div className="rounded-2xl border border-emerald-700/20 dark:border-emerald-400/25 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              {activeModule === 'ottv'
                ? `OTTV = panas yang masuk lewat dinding & kaca. Makin kecil makin baik. Batas SNI ${ottvTargetSi} W/m².`
                : activeModule === 'rttv'
                ? `RTTV = panas yang masuk lewat atap. Makin kecil makin baik. Batas SNI ${rttvTargetSi} W/m².`
                : activeModule === 'ike'
                ? 'IKE = pemakaian listrik per m². Makin kecil makin hemat.'
                : activeModule === 'comfort'
                ? 'Cek ruangan terasa nyaman atau terlalu panas.'
                : activeModule === 'solar'
                ? 'Perkiraan listrik dari panel surya di atap.'
                : activeModule === 'carbon'
                ? 'Perkiraan emisi karbon bangunan dan penghematannya.'
                : 'Cek cahaya alami di dalam ruangan.'}
            </p>
            <ol className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#39433D] dark:text-[#C5D0C9]">
              {(activeModule === 'ottv' || activeModule === 'rttv'
                ? ['1 · Lokasi', '2 · Bangunan', activeModule === 'ottv' ? '3 · Dinding & Kaca' : '3 · Atap', '4 · Hasil']
                : ['1 · Isi data', '2 · Lihat hasil', '3 · Simpan / Ekspor']
              ).map((step) => (
                <li key={step} className="font-medium whitespace-nowrap">{step}</li>
              ))}
            </ol>
            {(activeModule === 'ottv' || activeModule === 'rttv') && (
              <p className="mt-2.5 text-sm text-[#171B18] dark:text-[#EEF1EF]">
                Hasil:{' '}
                <strong className="font-mono-data text-xl">
                  {(activeModule === 'ottv' ? ottvCalc.avg : rttvCalc.total).toFixed(1)} W/m²
                </strong>{' '}
                ·{' '}
                <strong className={(activeModule === 'ottv' ? ottvCalc.avg <= ottvTargetSi : rttvCalc.total <= rttvTargetSi) ? 'text-emerald-700 dark:text-emerald-300' : 'text-[#9E4A2A] dark:text-[#F09A79]'}>
                  {(activeModule === 'ottv' ? ottvCalc.avg <= ottvTargetSi : rttvCalc.total <= rttvTargetSi) ? 'Lulus SNI' : 'Tidak Lulus'}
                </strong>
                {activeModule === 'ottv' && <> · Sisi terpanas: {ottvCalc.maxR.name}</>}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowTech((v) => !v)}
            aria-expanded={showTech}
            className="px-3.5 py-2 rounded-full border border-emerald-700/30 dark:border-emerald-400/35 bg-white/80 dark:bg-white/10 text-xs font-medium text-emerald-900 dark:text-emerald-200 whitespace-nowrap cursor-pointer"
          >
            {showTech ? 'Sembunyikan detail teknis' : 'Detail teknis'}
          </button>
        </div>
      </div>

      {/* Portfolio-Wide Aggregated OTTV & RTTV Summary Stats from Saved Snapshots */}
      <div data-tech>
      <PortfolioStatsPanel
        snapshots={snapshots}
        unitSystem={unitSystem}
        isSignedIn={isSignedIn}
        onOpenSnapshots={onOpenSnapshots}
        onQuickSave={
          activeModule === 'ottv' || activeModule === 'rttv' || activeModule === 'ike'
            ? () => onRequestSave(activeModule.toUpperCase() as 'OTTV' | 'RTTV' | 'IKE')
            : () => onRequestSave('OTTV')
        }
      />
      </div>

      {/* Local Site Climate Fetcher & Searchable Thermal Material Database (OTTV & RTTV) */}
      {(activeModule === 'ottv' || activeModule === 'rttv') && (
        <div className="space-y-4">
          <div data-tour="lab-climate">
            <Suspense fallback={<LabSubmoduleFallback label="Memuat peta..." />}>
              <SiteClimatePanel
                currentCity={activeModule === 'ottv' ? ottvCity : rttvCity}
                unitSystem={unitSystem}
                onApplySniCity={handleApplyClimateCity}
                evaluateSiteImpact={evaluateSiteImpact}
                externalClimate={siteClimate}
                onNotify={onNotify}
              />
            </Suspense>
          </div>

          <div data-tech>
          <Suspense fallback={<LabSubmoduleFallback label="Memuat material..." />}>
            <MaterialDatabasePanel
              activeModule={activeModule}
              unitSystem={unitSystem}
              activeFacadeName={activeDirMeta.name}
              activeCityName={activeModule === 'ottv' ? ottvCity : rttvCity}
              activeFacadeSfSi={ottvCalc.activeRow.sf}
              activeRoofSfSi={rttvSf}
              customMaterials={customMaterials}
              defaultAuthor={userName}
              onAddCustomMaterial={handleAddCustomMaterial}
              onRemoveCustomMaterial={handleRemoveCustomMaterial}
              onImportCustomMaterials={handleImportCustomMaterials}
              onApplyMaterial={(item) => handleApplyMaterialFromDb(item)}
              onDragStartItem={setDraggingMaterial}
              onNotify={onNotify}
            />
          </Suspense>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODULE 1: OTTV (SNI 6389:2020) — GROUPED PER 8 FACADE ORIENTATIONS
         ===================================================================== */}
      <div className="overflow-x-clip">
      <AnimatePresence mode="wait" custom={slideDir}>
        {activeModule === 'ottv' && (
          <motion.div
            key="ottv"
            custom={slideDir}
            variants={MODULE_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <div data-tech className="flex flex-wrap items-center justify-between gap-4 py-3 px-4 rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17]">
              <div className="space-y-1 text-xs font-mono-data text-[#39433D] dark:text-[#C5D0C9]">
                <div>
                  OTTV<sub>i</sub> = α [U<sub>w</sub> (1 − WWR) TD<sub>Ek</sub>] + (U<sub>f</sub> × WWR × ΔT) + (SC × WWR × SF) · OTTV<sub>tot</sub> = Σ(A<sub>i</sub>·OTTV<sub>i</sub>) / ΣA<sub>i</sub>
                </div>
                <div className="text-[#647068] dark:text-[#8E9B93]">
                  {activeTypology.standardRef} · Tipologi {activeTypology.shortName} · Satuan aktif: {lbl.systemName} · Target OTTV ≤ {ottvTargetDisp}{' '}
                  {lbl.flux}
                </div>
              </div>
              <button
                type="button"
                onClick={handleApplyOttvPreset}
                className="px-3.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Preset Ideal Tropis</span>
              </button>
            </div>

            {/* Climate Scenario Toggle Bar for OTTV Calculations */}
            <div data-tech className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] px-4 py-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
                    Skenario Iklim OTTV
                  </p>
                  <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                    Beralih antara kondisi standar SNI 6389:2020 dan hingga 3 skenario iklim tapak tersimpan untuk menguji sensitivitas OTTV.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Pilih skenario iklim untuk perhitungan OTTV"
                  className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#0D110F]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectClimateScenarioId?.(null)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      !activeOttvScenario
                        ? 'bg-white dark:bg-[#1A221E] text-[#1F5C46] dark:text-[#34D399] shadow-xs'
                        : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
                    }`}
                  >
                    Standar SNI
                  </button>

                  {climateScenarios.map((scen) => {
                    const isActive = activeOttvScenario?.id === scen.id;
                    return (
                      <button
                        key={scen.id}
                        type="button"
                        onClick={() => {
                          onSelectClimateScenarioId?.(scen.id);
                          if (scen.matchedSniCity && scen.matchedSniCity !== ottvCity) {
                            setOttvCity(scen.matchedSniCity);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-white dark:bg-[#1A221E] text-[#1F5C46] dark:text-[#34D399] shadow-xs'
                            : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
                        }`}
                      >
                        {scen.name}
                      </button>
                    );
                  })}

                  {climateScenarios.length === 0 && onSeedDefaultScenarios && (
                    <button
                      type="button"
                      onClick={onSeedDefaultScenarios}
                      className="px-3 py-1.5 rounded-md text-xs font-medium text-[#1F5C46] dark:text-[#34D399] hover:bg-white/70 dark:hover:bg-[#1A221E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      + Buat 3 Skenario
                    </button>
                  )}
                </div>
              </div>

              {activeOttvScenario && (
                <div className="pt-2.5 border-t border-[#ECEAE3] dark:border-[#222B26] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-data tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#515C55] dark:text-[#A4B0A9]">
                    <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      Aktif: {activeOttvScenario.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      SF ×{activeOttvScenario.solarFactorMultiplier.toFixed(2)} · 
                      {activeOttvScenario.solarFactorMultiplier >= 1 ? '+' : ''}
                      {Math.round((activeOttvScenario.solarFactorMultiplier - 1) * 100)}%
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>ΔT kaca {activeOttvScenario.deltaTGlassK.toFixed(1)} K</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      ΔTDEk {activeOttvScenario.tempDeltaC >= 0 ? '+' : ''}
                      {activeOttvScenario.tempDeltaC.toFixed(1)} K
                    </span>
                  </div>
                  <span
                    className={`font-semibold ${
                      ottvCalc.avg <= ottvCalc.baseAvg
                        ? 'text-[#1F5C46] dark:text-[#34D399]'
                        : 'text-[#9E4A2A] dark:text-[#F09A79]'
                    }`}
                  >
                    Δ vs Standar SNI:{' '}
                    {ottvCalc.avg >= ottvCalc.baseAvg ? '+' : '−'}
                    {toDisplayFlux(Math.abs(ottvCalc.avg - ottvCalc.baseAvg), unitSystem).toFixed(
                      fluxDec
                    )}{' '}
                    {lbl.flux}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* OTTV Controls Column */}
              <div className="xl:col-span-5 space-y-5 min-w-0">
                {/* Poin 1: Tipologi Bangunan & Lokasi Kota (Global Tapak) */}
                <div
                  data-tour="ottv-directions"
                  className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-4"
                >
                  {/* Tipologi Bangunan Dropdown (SNI 6389:2020 Baseline Target) */}
                  <div className="pb-3.5 border-b border-[#ECEAE3] dark:border-[#222B26] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="ottv-typology"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]"
                      >
                        <Building2 className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                        <span>Tipologi bangunan</span>
                      </label>
                      <span className="text-[11px] font-mono-data tabular-nums text-[#1F5C46] dark:text-[#34D399]">
                        OTTV ≤ {ottvTargetDisp} {lbl.flux}
                      </span>
                    </div>
                    <select
                      id="ottv-typology"
                      value={envelopeTypology}
                      onChange={(e) =>
                        handleSelectEnvelopeTypology(e.target.value as EnvelopeTypologyKey)
                      }
                      className="w-full px-3 py-2.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] cursor-pointer"
                    >
                      {SNI_ENVELOPE_TYPOLOGIES.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.name} — OTTV ≤ {toDisplayFlux(t.ottvTarget, unitSystem).toFixed(fluxDec)} · RTTV ≤{' '}
                          {toDisplayFlux(t.rttvTarget, unitSystem).toFixed(fluxDec)} {lbl.flux}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-3 gap-2 pt-0.5 text-[11px]">
                      <div className="px-2.5 py-1.5 rounded-md bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26]">
                        <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                          Target OTTV
                        </span>
                        <span className="font-mono-data tabular-nums font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          ≤ {ottvTargetDisp} {lbl.flux}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-md bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26]">
                        <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                          Target RTTV
                        </span>
                        <span className="font-mono-data tabular-nums font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          ≤ {rttvTargetDisp} / {rttvOpaqueTargetDisp}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-md bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26]">
                        <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                          WWR Acuan
                        </span>
                        <span className="font-mono-data tabular-nums font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          {activeTypology.wwrBenchmark}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#647068] dark:text-[#8E9B93]">
                      {activeTypology.note}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="ottv-city"
                      className="block text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1.5"
                    >
                      1. Lokasi kota
                    </label>
                    <select
                      id="ottv-city"
                      value={ottvCity}
                      onChange={(e) => setOttvCity(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    >
                      {SNI_CITIES.map((c) => (
                        <option key={c.city} value={c.city}>
                          {c.city} · B: {toDisplayFlux(c.W, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)} · T:{' '}
                          {toDisplayFlux(c.E, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)} · Atap:{' '}
                          {toDisplayFlux(c.roof, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)} {lbl.flux}
                        </option>
                      ))}
                    </select>
                    {siteClimate && (
                      <div className="mt-2.5 grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#EDF6F2] dark:bg-[#152821] border border-[#C6E1D5] dark:border-[#244739] text-[11px]">
                        <div>
                          <span className="block text-[#515C55] dark:text-[#96A39B]">Pin Tapak</span>
                          <span className="font-medium text-[#171B18] dark:text-[#EEF1EF] break-words block">
                            {siteClimate.locationName}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[#515C55] dark:text-[#96A39B]">Suhu Tapak</span>
                          <span className="font-mono-data font-semibold text-[#1F5C46] dark:text-[#6EE7B7]">
                            {toDisplayTemp(siteClimate.avgTempC, unitSystem).toFixed(1)} {lbl.temp}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[#515C55] dark:text-[#96A39B]">Kelembapan</span>
                          <span className="font-mono-data font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                            RH {Math.round(siteClimate.avgHumidityPct)}%
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Dynamic Facade Orientation Selector (Default 4 Primary + Add/Remove up to 8) */}
                  <div className="pt-3 border-t border-[#ECEAE3] dark:border-[#222B26] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
                        <Compass className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                        <span>Tampak fasad aktif · {activeDirs.length}/8 arah</span>
                      </div>
                      <span className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                        Default 4 arah utama · tambah/hapus dinamis
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {ottvCalc.rows.map((r) => {
                        const isSel = r.key === selectedDir;
                        const isOff = r.cfg.areaM2 <= 0;
                        return (
                          <div
                            key={r.key}
                            className={`relative rounded-lg border transition-colors ${
                              isSel
                                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821]'
                                : 'border-[#E2E0D9] dark:border-[#242D28] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#B8B4A9]'
                            } ${isOff ? 'opacity-60' : ''}`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedDir(r.key)}
                              className="w-full px-2.5 py-2 text-left cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-1 pr-4">
                                <span
                                  className={`text-[11px] font-mono-data font-semibold ${
                                    isSel
                                      ? 'text-[#1F5C46] dark:text-[#34D399]'
                                      : 'text-[#171B18] dark:text-[#EEF1EF]'
                                  }`}
                                >
                                  {r.short}
                                </span>
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isOff
                                      ? 'bg-[#9CA3AF]'
                                      : r.pass
                                      ? 'bg-[#1F5C46] dark:bg-[#34D399]'
                                      : 'bg-[#9E4A2A] dark:bg-[#F09A79]'
                                  }`}
                                />
                              </div>
                              <p className="text-[10px] text-[#515C55] dark:text-[#A4B0A9] break-words">
                                {r.name}
                              </p>
                              <p className="font-mono-data text-[10px] text-[#647068] dark:text-[#8E9B93]">
                                {toDisplayFlux(r.tot, unitSystem).toFixed(fluxDec)} {lbl.flux}
                              </p>
                            </button>
                            {activeDirs.length > 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveDirection(r.key);
                                }}
                                title={`Hapus tampak ${r.name}`}
                                aria-label={`Hapus tampak ${r.name}`}
                                className="absolute top-1.5 right-1.5 p-0.5 rounded text-[#647068] hover:text-[#B85D38] hover:bg-white/80 dark:hover:bg-[#1E2723] cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Add Orientation Dropdown + Quick Add 4 Diagonals */}
                    {inactiveDirs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <div className="flex-1 min-w-[180px] relative">
                          <select
                            aria-label="Tambah tampak atau orientasi fasad"
                            value=""
                            onChange={(e) => {
                              const val = e.target.value as DirectionKey;
                              if (val) handleAddDirection(val);
                            }}
                            className="w-full px-3 py-1.5 rounded-lg border border-dashed border-[#1E5643]/50 dark:border-[#34D399]/50 bg-[#EDF6F2]/60 dark:bg-[#152821]/60 text-[11px] font-medium text-[#1E5643] dark:text-[#6EE7B7] cursor-pointer"
                          >
                            <option value="">+ Tambah Tampak / Orientasi · {inactiveDirs.length} tersedia...</option>
                            {inactiveDirs.map((d) => (
                              <option key={d.key} value={d.key}>
                                + {d.name} · {d.short} — SF {ottvCalc.cityObj[d.key]} W/m²
                              </option>
                            ))}
                          </select>
                        </div>
                        {inactiveDirs.some((d) => ['NE', 'SE', 'SW', 'NW'].includes(d.key)) && (
                          <button
                            type="button"
                            onClick={handleAddAllDiagonals}
                            className="px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1E5643] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            <span>4 Diagonal</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Grouped Facade Configuration Card (Points 2–6 for selected orientation) */}
                <div
                  data-tour="ottv-facade-card"
                  className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEAE3] dark:border-[#222B26]">
                    <div>
                      <p className="text-xs font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                        Tampak {activeDirMeta.name} · {activeDirMeta.short} · SF{' '}
                        {toDisplayFlux(activeRow.sf, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)}{' '}
                        {lbl.flux}
                      </p>
                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        Kusen, kaca, WWR, peneduh, dan dinding independen untuk tampak ini
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyActiveFacadeToAll}
                      className="px-2.5 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] text-[11px] font-medium text-[#1F5C46] dark:text-[#34D399] hover:bg-[#EDF6F2] dark:hover:bg-[#152821] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Salin ke {activeDirs.length} tampak</span>
                    </button>
                  </div>

                  {/* Facade Area A_i */}
                  <div className="grid grid-cols-12 gap-3 items-center">
                    <label
                      htmlFor="ottv-facade-area"
                      className="col-span-7 text-xs font-medium text-[#515C55] dark:text-[#A4B0A9]"
                    >
                      Luas tampak {activeDirMeta.name} A<sub>{activeDirMeta.short}</sub> · {lbl.area}
                      <span className="block text-[10px] font-normal text-[#647068] dark:text-[#8E9B93]">
                        Isi 0 jika bangunan tidak memiliki fasad arah ini
                      </span>
                    </label>
                    <div className="col-span-5 flex items-center gap-1.5">
                      <input
                        id="ottv-facade-area"
                        type="number"
                        min={0}
                        step={unitSystem === 'metric' ? 10 : 100}
                        value={toDisplayArea(activeFacade.areaM2, unitSystem)}
                        onChange={(e) => {
                          const m2 = fromDisplayArea(Number(e.target.value), unitSystem);
                          updateActiveFacade((prev) => ({ ...prev, areaM2: m2 }));
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-right text-[#171B18] dark:text-[#EEF1EF]"
                      />
                      <span className="text-xs font-mono-data text-[#647068] shrink-0">{lbl.area}</span>
                    </div>
                  </div>

                  {/* Poin 2: WWR */}
                  <div className="space-y-2 pt-3 border-t border-[#ECEAE3] dark:border-[#222B26]">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="ottv-wwr" className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
                        2. Rasio bukaan kaca {activeDirMeta.name}
                      </label>
                      <span className="font-mono-data font-semibold text-[#1F5C46] dark:text-[#34D399]">
                        {activeFacade.wwrPct}%
                      </span>
                    </div>
                    <input
                      id="ottv-wwr"
                      type="range"
                      min={0}
                      max={85}
                      step={1}
                      value={activeFacade.wwrPct}
                      onChange={(e) =>
                        updateActiveFacade((prev) => ({ ...prev, wwrPct: Number(e.target.value) }))
                      }
                      className="w-full cursor-pointer"
                    />
                  </div>

                  {/* Inline Searchable Indonesian Building Materials Picker */}
                  <OttvMaterialQuickPicker
                    allMaterials={allMaterials}
                    unitSystem={unitSystem}
                    activeFacadeName={activeDirMeta.name}
                    onApplyGlass={handleApplyGlassQuick}
                    onApplyWall={handleApplyWallQuick}
                  />

                  {/* Poin 3 & 4: Glass & Shading */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#ECEAE3] dark:border-[#222B26]">
                    <div
                      onDragOver={(e) => handleZoneDragOver(e, 'ottv-glass')}
                      onDragLeave={(e) => handleZoneDragLeave(e, 'ottv-glass')}
                      onDrop={(e) => handleZoneDrop(e, 'ottv-glass')}
                      className={`rounded-lg transition-all ${
                        dragOverZone === 'ottv-glass'
                          ? 'p-2.5 -m-2.5 border-2 border-dashed border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821]'
                          : canAcceptZone('ottv-glass', draggingMaterial)
                          ? 'p-2.5 -m-2.5 border border-dashed border-[#1F5C46]/60 dark:border-[#34D399]/60 bg-[#EDF6F2]/50 dark:bg-[#152821]/40'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label
                          htmlFor="ottv-glass"
                          className="block text-xs font-medium text-[#515C55] dark:text-[#A4B0A9]"
                        >
                          3. Kaca Asahimas / AGC / Indonesia
                        </label>
                        {canAcceptZone('ottv-glass', draggingMaterial) && (
                          <span className="text-[10px] font-medium text-[#1F5C46] dark:text-[#34D399]">
                            Lepas kaca di sini
                          </span>
                        )}
                      </div>
                      <select
                        id="ottv-glass"
                        value={activeFacade.customGlass ? 'custom' : String(activeFacade.glassIdx)}
                        onChange={(e) => {
                          if (e.target.value === 'custom') return;
                          updateActiveFacade((prev) => ({
                            ...prev,
                            glassIdx: Number(e.target.value),
                            customGlass: null,
                          }));
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      >
                        {activeFacade.customGlass && (
                          <optgroup label="Kaca Terpilih / Katalog Indonesia">
                            <option value="custom">
                              {activeFacade.customGlass.name} · U{' '}
                              {toDisplayU(activeFacade.customGlass.uf, unitSystem).toFixed(2)} · SHGC{' '}
                              {(activeFacade.customGlass.sfPct / 100).toFixed(2)}
                            </option>
                          </optgroup>
                        )}
                        {glassGroups.map((grp) => (
                          <optgroup key={grp.label} label={grp.label}>
                            {grp.items.map((g) => (
                              <option key={g.idx} value={String(g.idx)}>
                                {g.name} · U {toDisplayU(g.uf, unitSystem).toFixed(2)} · SC {g.sck}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono-data tabular-nums text-[#647068] dark:text-[#8E9B93]">
                        <span className="font-semibold text-[#1F5C46] dark:text-[#34D399]">
                          U {toDisplayU(activeRow.glass.uf, unitSystem).toFixed(2)} {lbl.uVal}
                        </span>
                        <span className="font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                          SHGC {(activeRow.glass.sfPct / 100).toFixed(2)}
                        </span>
                        <span>SCk {activeRow.glass.sck.toFixed(2)}</span>
                        <span>VLT {activeRow.glass.lt}%</span>
                      </div>
                      {activeRow.glass.extra && (
                        <p className="mt-2 text-[11px] text-[#515C55] dark:text-[#A4B0A9] leading-relaxed">
                          {activeRow.glass.extra}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="ottv-shading"
                        className="block text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1.5"
                      >
                        4. Peneduh luar · SC<sub>eff</sub>
                      </label>
                      <select
                        id="ottv-shading"
                        value={activeFacade.shadingIdx}
                        onChange={(e) =>
                          updateActiveFacade((prev) => ({
                            ...prev,
                            shadingIdx: Number(e.target.value),
                            customSceff: null,
                            customShadingLabel: null,
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      >
                        {SHADING_OPTIONS.map((s, i) => (
                          <option key={s.name} value={i}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      {typeof activeFacade.customSceff === 'number' && (
                        <div className="mt-1.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#EDF6F2] dark:bg-[#152821] border border-[#C6E1D5] dark:border-[#244739] text-[10.5px] font-mono-data text-[#1E5643] dark:text-[#6EE7B7]">
                          <span className="break-words">
                            {activeFacade.customShadingLabel || 'Simulasi 3D'} · SCeff{' '}
                            {activeFacade.customSceff.toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveFacade((prev) => ({
                                ...prev,
                                customSceff: null,
                                customShadingLabel: null,
                              }))
                            }
                            className="underline shrink-0 cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Poin 3b: Frame (Kusen per tampak) */}
                  <div className="space-y-2 pt-3 border-t border-[#ECEAE3] dark:border-[#222B26]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
                        3b. Kusen jendela tampak {activeDirMeta.name}</span>
                      <span className="font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                        U<sub>f</sub> = {toDisplayU(activeRow.ufSys, unitSystem).toFixed(2)} {lbl.uVal}
                      </span>
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <select
                        aria-label="Material kusen jendela"
                        value={activeFacade.frameMatIdx}
                        onChange={(e) =>
                          updateActiveFacade((prev) => ({
                            ...prev,
                            frameMatIdx: Number(e.target.value),
                          }))
                        }
                        className="col-span-8 px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      >
                        {SNI_TABEL_3.map((f, i) => (
                          <option key={f.name} value={i}>
                            {f.frameless
                              ? f.name
                              : `${FRAME_SHORT_NAMES[i]} (U = ${toDisplayU(f.u, unitSystem).toFixed(2)} ${lbl.uVal})`}
                          </option>
                        ))}
                      </select>
                      <div className="col-span-4 flex items-center gap-1">
                        <input
                          type="number"
                          aria-label="Persentase luas kusen"
                          min={0}
                          max={40}
                          value={activeFacade.framePct}
                          onChange={(e) =>
                            updateActiveFacade((prev) => ({
                              ...prev,
                              framePct: Number(e.target.value),
                            }))
                          }
                          className="w-full px-2 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-right text-[#171B18] dark:text-[#EEF1EF]"
                        />
                        <span className="text-xs font-mono-data text-[#647068]">%</span>
                      </div>
                    </div>
                  </div>

                  {/* Poin 5: Absorptance */}
                  <div className="space-y-2.5 pt-3 border-t border-[#ECEAE3] dark:border-[#222B26]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
                        5. Absorptansi termal α
                      </span>
                      <span className="font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                        α = {activeRow.alphaEff.toFixed(2)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        aria-label="Material permukaan dinding"
                        value={activeFacade.wallMatIdx}
                        onChange={(e) =>
                          updateActiveFacade((prev) => ({
                            ...prev,
                            wallMatIdx: Number(e.target.value),
                          }))
                        }
                        className="px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      >
                        {SNI_TABEL_1.map((m, i) => (
                          <option key={m.name} value={i}>
                            {m.name} · α {m.alpha}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Warna cat permukaan"
                        value={activeFacade.paintIdx}
                        onChange={(e) =>
                          updateActiveFacade((prev) => ({
                            ...prev,
                            paintIdx: Number(e.target.value),
                          }))
                        }
                        className="px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      >
                        {SNI_TABEL_2.map((p, i) => (
                          <option key={p.name} value={i}>
                            {p.name}
                            {p.alpha !== null ? ` (α ${p.alpha})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-[#515C55] dark:text-[#A4B0A9] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={activeFacade.hasSri}
                        onChange={(e) =>
                          updateActiveFacade((prev) => ({ ...prev, hasSri: e.target.checked }))
                        }
                        className="rounded"
                      />
                      <span>Cat tersertifikasi SRI</span>
                    </label>
                  </div>

                  {/* Poin 6: Wall Layers (Drop Zone for Wall & Insulation Materials) */}
                  <div
                    onDragOver={(e) => handleZoneDragOver(e, 'ottv-wall')}
                    onDragLeave={(e) => handleZoneDragLeave(e, 'ottv-wall')}
                    onDrop={(e) => handleZoneDrop(e, 'ottv-wall')}
                    className={`space-y-3 pt-3 border-t transition-all ${
                      dragOverZone === 'ottv-wall'
                        ? 'rounded-lg p-3 -mx-1 border-2 border-dashed border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821]'
                        : canAcceptZone('ottv-wall', draggingMaterial)
                        ? 'rounded-lg p-3 -mx-1 border border-dashed border-[#1F5C46]/60 dark:border-[#34D399]/60 bg-[#EDF6F2]/50 dark:bg-[#152821]/40'
                        : 'border-[#ECEAE3] dark:border-[#222B26]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-medium text-[#515C55] dark:text-[#A4B0A9]">
                          6. Lapisan dinding tampak {activeDirMeta.name}</span>
                        {canAcceptZone('ottv-wall', draggingMaterial) && (
                          <p className="text-[11px] font-medium text-[#1F5C46] dark:text-[#34D399] mt-0.5">
                            Lepas material di sini untuk menambahkan lapisan dinding baru
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeFacade.wallLayers.length < 5) {
                            updateActiveFacade((prev) => ({
                              ...prev,
                              wallLayers: [...prev.wallLayers, { matIdx: 5, thickMm: 50 }],
                            }));
                          }
                        }}
                        disabled={activeFacade.wallLayers.length >= 5}
                        className="px-2.5 py-1 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#1F5C46] dark:text-[#34D399] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Lapisan</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {activeFacade.wallLayers.map((l, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <select
                            aria-label={`Material lapisan ${idx + 1}`}
                            value={l.matIdx}
                            onChange={(e) => {
                              const nextIdx = Number(e.target.value);
                              updateActiveFacade((prev) => {
                                const next = prev.wallLayers.slice();
                                next[idx] =
                                  nextIdx === -1
                                    ? { ...next[idx], matIdx: -1 }
                                    : {
                                        thickMm: next[idx].thickMm,
                                        matIdx: nextIdx,
                                      };
                                return { ...prev, wallLayers: next };
                              });
                            }}
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                          >
                            {l.matIdx === -1 && l.customName && (
                              <option value={-1}>
                                {l.customName} · k={toDisplayK(l.customK || 0.04, unitSystem).toFixed(2)} · Kustom
                              </option>
                            )}
                            {SNI_TABEL_5.map((m, mi) => (
                              <option key={m.name} value={mi}>
                                {m.name} · k={toDisplayK(m.k, unitSystem).toFixed(2)}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            aria-label={`Tebal lapisan ${idx + 1} ${lbl.thickness}`}
                            min={unitSystem === 'metric' ? 1 : 0.1}
                            max={unitSystem === 'metric' ? 500 : 20}
                            step={unitSystem === 'metric' ? 1 : 0.1}
                            value={toDisplayThickness(l.thickMm, unitSystem)}
                            onChange={(e) => {
                              const nextMm = fromDisplayThickness(
                                Number(e.target.value) || 1,
                                unitSystem
                              );
                              updateActiveFacade((prev) => {
                                const next = prev.wallLayers.slice();
                                next[idx] = { ...next[idx], thickMm: Math.max(1, nextMm) };
                                return { ...prev, wallLayers: next };
                              });
                            }}
                            className="w-16 px-2 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-right text-[#171B18] dark:text-[#EEF1EF]"
                          />
                          <span className="text-xs font-mono-data text-[#647068]">{lbl.thickness}</span>
                          {activeFacade.wallLayers.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Hapus lapisan ${idx + 1}`}
                              onClick={() =>
                                updateActiveFacade((prev) => ({
                                  ...prev,
                                  wallLayers: prev.wallLayers.filter((_, i) => i !== idx),
                                }))
                              }
                              className="p-1 text-[#9E4A2A] dark:text-[#F09A79] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                      <div>
                        <label
                          htmlFor="ottv-rup"
                          className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                        >
                          Permukaan dalam R<sub>UP</sub> · R<sub>UL</sub>:{' '}
                          {toDisplayR(0.044, unitSystem).toFixed(2)}
                        </label>
                        <select
                          id="ottv-rup"
                          value={activeFacade.rupIdx}
                          onChange={(e) =>
                            updateActiveFacade((prev) => ({
                              ...prev,
                              rupIdx: Number(e.target.value),
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-[11px] text-[#171B18] dark:text-[#EEF1EF]"
                        >
                          {SNI_TABEL_4_RUP.map((r, i) => (
                            <option key={r.name} value={i}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="ottv-rru"
                          className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                        >
                          Rongga udara R<sub>RU</sub></label>
                        <select
                          id="ottv-rru"
                          value={activeFacade.rruIdx}
                          onChange={(e) =>
                            updateActiveFacade((prev) => ({
                              ...prev,
                              rruIdx: Number(e.target.value),
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-[11px] text-[#171B18] dark:text-[#EEF1EF]"
                        >
                          {SNI_TABEL_6.map((r, i) => (
                            <option key={r.name} value={i}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-3 pt-2 border-t border-[#ECEAE3] dark:border-[#222B26] font-mono-data text-xs">
                      <div>
                        <span className="block text-[10px] text-[#647068]">R total</span>
                        <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          {toDisplayR(activeRow.rTotal, unitSystem).toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-[#647068]">U dinding</span>
                        <span className="font-semibold text-[#1F5C46] dark:text-[#34D399]">
                          {toDisplayU(activeRow.uw, unitSystem).toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-[#647068]">Massa</span>
                        <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          {roundNum(toDisplayMass(activeRow.mass, unitSystem), 1)}{' '}
                          {unitSystem === 'metric' ? 'kg' : 'lb'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-[#647068]">TDEk</span>
                        <span className="font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                          {toDisplayDeltaT(activeRow.tdek, unitSystem).toFixed(0)} {lbl.deltaT}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* OTTV Results Column */}
              <div data-tour="ottv-results" className="xl:col-span-7 space-y-6 min-w-0">
                {/* KPI Strip with Interactive SNI 6389:2020 Formula & Optimization Tooltips */}
                {(() => {
                  const safeAvg = Math.max(0.01, ottvCalc.avg);
                  const radShare = (ottvCalc.avgRg / safeAvg) * 100;
                  const wallShare = (ottvCalc.avgCw / safeAvg) * 100;
                  const glassCondShare = (ottvCalc.avgCg / safeAvg) * 100;
                  const ottvGapSi = ottvCalc.avg - ottvTargetSi;
                  const maxScTotal = ottvCalc.maxR.glass.sck * ottvCalc.maxR.shading.sceff;
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-[#DFDDD6] dark:border-[#242D28] pb-5">
                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>OTTV total terbobot</span>
                          <FormulaInsightTooltip
                            align="left"
                            title="OTTV Total"
                            standardRef="SNI 6389:2020 Pasal 4.3"
                            formula="OTTV = Σ(Aᵢ × OTTVᵢ) / ΣAᵢ · OTTVᵢ = α·Uw·(1−WWR)·TDEk + Uf·WWR·ΔT + SC·WWR·SF"
                            summary="Rata-rata perpindahan panas menyeluruh selubung vertikal yang dibobotkan terhadap luas tiap orientasi tampak aktif."
                            components={[
                              {
                                symbol: 'Q_rad',
                                label: 'Radiasi kaca',
                                value: `${toDisplayFlux(ottvCalc.avgRg, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                sharePct: radShare,
                                tone: radShare > 55 ? 'bad' : 'warn',
                              },
                              {
                                symbol: 'Q_dind',
                                label: 'Konduksi dinding',
                                value: `${toDisplayFlux(ottvCalc.avgCw, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                sharePct: wallShare,
                                tone: 'good',
                              },
                              {
                                symbol: 'Q_kaca',
                                label: 'Konduksi kaca',
                                value: `${toDisplayFlux(ottvCalc.avgCg, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                sharePct: glassCondShare,
                                tone: 'info',
                              },
                            ]}
                            optimizationTips={
                              ottvGapSi > 0
                                ? [
                                    `Turunkan OTTV sebesar ${toDisplayFlux(ottvGapSi, unitSystem).toFixed(fluxDec)} ${lbl.flux} untuk memenuhi target ${activeTypology.shortName} · ≤ ${ottvTargetDisp} ${lbl.flux}.`,
                                    radShare >= 50
                                      ? `Radiasi kaca menyumbang ${Math.round(radShare)}% beban: ganti kaca ke SC lebih rendah, tambahkan overstek/sirip, atau kurangi WWR.`
                                      : `Konduksi dinding menyumbang ${Math.round(wallShare)}%: gunakan cat warna terang atau tambah insulasi dinding untuk menurunkan Uw.`,
                                  ]
                                : [
                                    `Selubung sudah memenuhi SNI 6389:2020 dengan margin aman ${toDisplayFlux(Math.abs(ottvGapSi), unitSystem).toFixed(fluxDec)} ${lbl.flux}.`,
                                    'Pertahankan keseimbangan antara SC rendah dan VLT ≥ 40% agar pencahayaan alami tetap optimal.',
                                  ]
                            }
                          />
                        </div>
                        <p className="font-mono-data text-3xl font-semibold text-[#1F5C46] dark:text-[#34D399] mt-1">
                          {toDisplayFlux(ottvCalc.avg, unitSystem).toFixed(fluxDec)}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                          {lbl.flux} · {ottvCalc.activeCount} tampak
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>Tertinggi</span>
                          <FormulaInsightTooltip
                            align="center"
                            title={`Tampak Kritis — ${ottvCalc.maxR.name}`}
                            standardRef="SNI 6389:2020 Tabel 8"
                            formula={`OTTV(${ottvCalc.maxR.short}) = ${toDisplayFlux(ottvCalc.maxR.cw, unitSystem).toFixed(fluxDec)} + ${toDisplayFlux(ottvCalc.maxR.cg, unitSystem).toFixed(fluxDec)} + ${toDisplayFlux(ottvCalc.maxR.rg, unitSystem).toFixed(fluxDec)}`}
                            summary={`Orientasi ${ottvCalc.maxR.name} menerima beban termal terbesar karena kombinasi Faktor Surya dan konfigurasi bukaan · WWR ${ottvCalc.maxR.cfg.wwrPct}%.`}
                            components={[
                              {
                                symbol: 'SF',
                                label: `Faktor surya ${ottvCity} · ${ottvCalc.maxR.short}`,
                                value: `${toDisplayFlux(ottvCalc.maxR.sf, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)} ${lbl.flux}`,
                                tone: 'warn',
                              },
                              {
                                symbol: 'SC',
                                label: 'SC total',
                                value: `${maxScTotal.toFixed(2)} · ${ottvCalc.maxR.glass.sck.toFixed(2)} × ${ottvCalc.maxR.shading.sceff.toFixed(2)}`,
                                tone: maxScTotal > 0.45 ? 'bad' : 'good',
                              },
                              {
                                symbol: 'Q_rad',
                                label: 'Radiasi kaca pada tampak ini',
                                value: `${toDisplayFlux(ottvCalc.maxR.rg, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                sharePct: (ottvCalc.maxR.rg / Math.max(0.01, ottvCalc.maxR.tot)) * 100,
                                tone: 'bad',
                              },
                            ]}
                            optimizationTips={[
                              `Klik baris "${ottvCalc.maxR.name}" pada tabel di bawah untuk langsung menyunting orientasi kritis ini.`,
                              ottvCalc.maxR.cfg.wwrPct > 30
                                ? `Kurangi WWR pada tampak ${ottvCalc.maxR.name} dari ${ottvCalc.maxR.cfg.wwrPct}% menuju ≤ 30%, atau pasang peneduh luar untuk menurunkan SCeff.`
                                : `Gunakan kaca berlapis Low-E / Double Glazing untuk menekan SCk < 0,40 dan Uf pada tampak ${ottvCalc.maxR.name}.`,
                            ]}
                          />
                        </div>
                        <p className="font-mono-data text-3xl font-semibold text-[#9E4A2A] dark:text-[#F09A79] mt-1">
                          {toDisplayFlux(ottvCalc.maxR.tot, unitSystem).toFixed(fluxDec)}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                          {ottvCalc.maxR.name} · SF {toDisplayFlux(ottvCalc.maxR.sf, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>Terendah</span>
                          <FormulaInsightTooltip
                            align="center"
                            title={`Tampak Terendah — ${ottvCalc.minR.name}`}
                            standardRef="SNI 6389:2020 · Strategi Pembobotan"
                            formula={`OTTV(${ottvCalc.minR.short}) = ${toDisplayFlux(ottvCalc.minR.tot, unitSystem).toFixed(fluxDec)} ${lbl.flux}`}
                            summary={`Orientasi ${ottvCalc.minR.name} memiliki perpindahan panas terendah sehingga membantu menekan nilai OTTV total terbobot bangunan.`}
                            components={[
                              {
                                symbol: 'SF',
                                label: `Faktor surya ${ottvCalc.minR.name}`,
                                value: `${toDisplayFlux(ottvCalc.minR.sf, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)} ${lbl.flux}`,
                                tone: 'good',
                              },
                              {
                                symbol: 'WWR',
                                label: 'Rasio jendela / dinding',
                                value: `${ottvCalc.minR.cfg.wwrPct}%`,
                                tone: 'info',
                              },
                            ]}
                            optimizationTips={[
                              `Prioritaskan bukaan pencahayaan alami lebih lebar pada tampak ber-SF rendah seperti ${ottvCalc.minR.name}, sambil meminimalkan kaca pada sisi Timur/Barat.`,
                              'Dalam SNI 6389:2020, kinerja baik pada satu orientasi dapat mengompensasi tampak lain melalui pembobotan luas Aᵢ.',
                            ]}
                          />
                        </div>
                        <p className="font-mono-data text-3xl font-semibold text-[#0E7490] dark:text-[#38BDF8] mt-1">
                          {toDisplayFlux(ottvCalc.minR.tot, unitSystem).toFixed(fluxDec)}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                          {ottvCalc.minR.name} · SF {toDisplayFlux(ottvCalc.minR.sf, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>Status SNI · {activeTypology.shortName}</span>
                          <FormulaInsightTooltip
                            align="right"
                            title={`Kepatuhan Target ${activeTypology.name}`}
                            standardRef={activeTypology.standardRef}
                            formula={`Syarat Lulus: OTTV total ≤ ${ottvTargetDisp} ${lbl.flux}`}
                            summary="Penilaian kelulusan selubung bangunan mengikuti batas maksimum OTTV berdasarkan tipologi bangunan pada SNI 6389:2020."
                            components={[
                              {
                                symbol: 'Aktual',
                                label: 'OTTV total terbobot',
                                value: `${toDisplayFlux(ottvCalc.avg, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                tone: ottvCalc.avg <= ottvTargetSi ? 'good' : 'bad',
                              },
                              {
                                symbol: 'Target',
                                label: `Batas ${activeTypology.shortName}`,
                                value: `≤ ${ottvTargetDisp} ${lbl.flux}`,
                                tone: 'info',
                              },
                              {
                                symbol: 'Tampak',
                                label: 'Jumlah arah lulus individu',
                                value: `${ottvCalc.passCount}/${ottvCalc.activeCount} tampak`,
                                tone: ottvCalc.passCount === ottvCalc.activeCount ? 'good' : 'warn',
                              },
                            ]}
                            optimizationTips={[
                              ottvCalc.avg <= ottvTargetSi
                                ? 'Bangunan lulus syarat selubung vertikal. Simpan sebagai Desain A/B di panel perbandingan untuk menguji varian penghematan biaya kaca.'
                                : `Fokus pada ${ottvCalc.activeCount - ottvCalc.passCount} tampak yang masih kritis; menurunkan SC kaca sebesar 0,15 umumnya mengurangi OTTV 5–9 W/m².`,
                              'Pastikan pemilihan kusen juga dioptimalkan jika WWR ≥ 40%.',
                            ]}
                          />
                        </div>
                        <p
                          className={`font-mono-data text-lg font-semibold mt-2 ${
                            ottvCalc.avg <= ottvTargetSi
                              ? 'text-[#1F5C46] dark:text-[#34D399]'
                              : 'text-[#9E4A2A] dark:text-[#F09A79]'
                          }`}
                        >
                          {ottvCalc.avg <= ottvTargetSi ? 'Lulus SNI' : 'Tidak Lulus'}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                          {ottvCalc.passCount}/{ottvCalc.activeCount} arah ≤ {ottvTargetDisp} {lbl.flux}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {/* 8-Direction Table (Click any row to edit that orientation) */}
                <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#ECEAE3] dark:border-[#222B26] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                      Rekapitulasi OTTV {ottvCalc.rows.length} tampak aktif
                    </span>
                    <span className="font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                      {ottvCity} · ΣA {toDisplayArea(ottvCalc.totalAreaM2, unitSystem).toLocaleString('id-ID')}{' '}
                      {lbl.area}
                    </span>
                  </div>
                  {/* Compact 2-Column Mobile Orientation Cards (< md) */}
                  <div className="md:hidden p-3.5 grid grid-cols-2 gap-2.5">
                    {ottvCalc.rows.map((r) => {
                      const isSelected = r.key === selectedDir;
                      const isOff = r.cfg.areaM2 <= 0;
                      return (
                        <button
                          key={`mob-dir-${r.key}`}
                          type="button"
                          onClick={() => setSelectedDir(r.key)}
                          className={`text-left rounded-xl border p-3 space-y-1.5 transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821]'
                              : 'border-[#E4DFD5] dark:border-[#242D28] bg-[#FAF8F4] dark:bg-[#0F1412]'
                          } ${isOff ? 'opacity-50' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] break-words">
                              {r.name} · {r.short}
                            </span>
                            <span
                              className={`text-[10px] font-mono-data font-semibold ${
                                isOff
                                  ? 'text-[#647068]'
                                  : r.pass
                                  ? 'text-[#1E5643] dark:text-[#34D399]'
                                  : 'text-[#B85D38] dark:text-[#F09A79]'
                              }`}
                            >
                              {isOff ? 'Off' : r.pass ? 'Lulus' : 'Kritis'}
                            </span>
                          </div>
                          <p
                            className={`font-mono-data text-base font-bold ${
                              isOff
                                ? 'text-[#647068]'
                                : r.pass
                                ? 'text-[#1E5643] dark:text-[#34D399]'
                                : 'text-[#B85D38] dark:text-[#F09A79]'
                            }`}
                          >
                            {toDisplayFlux(r.tot, unitSystem).toFixed(fluxDec)}{' '}
                            <span className="text-[10px] font-normal text-[#647068]">{lbl.flux}</span>
                          </p>
                          <p className="font-mono-data text-[10px] text-[#647068] dark:text-[#8E9B93]">
                            WWR {r.cfg.wwrPct}% · A {toDisplayArea(r.cfg.areaM2, unitSystem)}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Full 8-Direction Table (md+) */}
                  <div className="hidden md:block overflow-x-auto max-w-full">
                    <table className="w-full text-left text-xs font-mono-data border-collapse">
                      <thead>
                        <tr className="border-b border-[#ECEAE3] dark:border-[#222B26] text-[#647068] dark:text-[#8E9B93]">
                          <th className="py-2.5 px-3.5 font-medium">Sisi</th>
                          <th className="py-2.5 px-2 text-right font-medium">Luas</th>
                          <th data-tech className="py-2.5 px-2 text-right font-medium">WWR</th>
                          <th data-tech className="py-2.5 px-2 font-medium">Kusen</th>
                          <th data-tech className="py-2.5 px-2 text-right font-medium">Dinding</th>
                          <th data-tech className="py-2.5 px-2 text-right font-medium">Kaca</th>
                          <th className="py-2.5 px-2 text-right font-medium">Nilai</th>
                          <th className="py-2.5 px-3.5 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEAE3] dark:divide-[#202924]">
                        {ottvCalc.rows.map((r) => {
                          const isSelected = r.key === selectedDir;
                          const isOff = r.cfg.areaM2 <= 0;
                          return (
                            <tr
                              key={r.key}
                              onClick={() => setSelectedDir(r.key)}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[#EDF6F2] dark:bg-[#152821]'
                                  : 'hover:bg-[#F7F6F3] dark:hover:bg-[#111714]'
                              } ${isOff ? 'opacity-50' : ''}`}
                            >
                              <td className="py-2.5 px-3.5 text-[#171B18] dark:text-[#EEF1EF] font-medium whitespace-nowrap">
                                {r.name} · {r.short}
                              </td>
                              <td className="py-2.5 px-2 text-right text-[#647068] dark:text-[#8E9B93]">
                                {toDisplayArea(r.cfg.areaM2, unitSystem)}
                              </td>
                              <td data-tech className="py-2.5 px-2 text-right text-[#647068] dark:text-[#8E9B93]">
                                {r.cfg.wwrPct}%
                              </td>
                              <td data-tech className="py-2.5 px-2 text-[#515C55] dark:text-[#A4B0A9] whitespace-nowrap">
                                {r.frameShort}
                              </td>
                              <td data-tech className="py-2.5 px-2 text-right text-[#1F5C46] dark:text-[#6EE7B7]">
                                {toDisplayFlux(r.cw, unitSystem).toFixed(fluxDec)}
                              </td>
                              <td data-tech className="py-2.5 px-2 text-right text-[#9E4A2A] dark:text-[#F09A79]">
                                {toDisplayFlux(r.cg + r.rg, unitSystem).toFixed(fluxDec)}
                              </td>
                              <td
                                className={`py-2.5 px-2 text-right font-semibold ${
                                  isOff
                                    ? 'text-[#647068]'
                                    : r.pass
                                    ? 'text-[#1F5C46] dark:text-[#34D399]'
                                    : 'text-[#9E4A2A] dark:text-[#F09A79]'
                                }`}
                              >
                                {toDisplayFlux(r.tot, unitSystem).toFixed(fluxDec)}
                              </td>
                              <td
                                className={`py-2.5 px-3.5 text-right ${
                                  isOff
                                    ? 'text-[#647068]'
                                    : r.pass
                                    ? 'text-[#1F5C46] dark:text-[#34D399]'
                                    : 'text-[#9E4A2A] dark:text-[#F09A79]'
                                }`}
                              >
                                {isOff ? 'Nonaktif' : r.pass ? 'Lulus' : 'Kritis'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 8-Direction Stacked Bar Chart (Recharts) */}
                <div data-tech className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                      Grafik dekomposisi OTTV {ottvCalc.rows.length} tampak aktif terhadap target {ottvTargetDisp} {lbl.flux} · {activeTypology.shortName}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        Hover batang untuk rincian
                      </span>
                      <FormulaInsightTooltip
                        align="right"
                        triggerLabel="Panduan komponen"
                        title="Rumus OTTV"
                        standardRef="SNI 6389:2020 Tabel 1–8"
                        formula="OTTVᵢ = [α·Uw·(1−WWR)·TDEk] + [Uf·WWR·ΔT] + [SCk·SCeff·WWR·SF]"
                        summary="Setiap batang menunjukkan kontribusi 3 mekanisme perpindahan panas pada selubung vertikal agar optimasi tepat sasaran."
                        components={[
                          { symbol: 'Hijau', label: 'Konduksi dinding masif', value: 'α · Uw · (1−WWR) · TDEk', tone: 'good' },
                          { symbol: 'Biru', label: 'Konduksi jendela + kusen', value: 'Uf · WWR · 5 K', tone: 'info' },
                          { symbol: 'Terakota', label: 'Radiasi matahari langsung', value: 'SCk · SCeff · WWR · SF', tone: 'bad' },
                        ]}
                        optimizationTips={[
                          'Porsi terakota paling efektif diturunkan melalui kaca SC rendah + peneduh luar + pengurangan WWR.',
                          'Porsi hijau diturunkan dengan cat reflektif dan lapisan insulasi atau bata ringan AAC.',
                        ]}
                      />
                    </div>
                  </div>
                  <div className="w-full h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={ottvStackedData}
                        margin={{ top: 14, right: 16, left: 0, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#DFDDD6" vertical={false} />
                        <XAxis
                          dataKey="arah"
                          tick={{ fontSize: 11, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                          axisLine={{ stroke: '#DFDDD6' }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, Math.ceil(maxOttvChart * 1.1)]}
                          tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                          axisLine={false}
                          tickLine={false}
                          width={40}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(31, 92, 70, 0.06)' }}
                          content={({ active, payload }) => {
                            if (!active || !payload || !payload[0]) return null;
                            const d = payload[0].payload as {
                              nama: string;
                              arah: string;
                              kusen: string;
                              wwr: number;
                              dinding: number;
                              kondKaca: number;
                              radKaca: number;
                              total: number;
                            };
                            return (
                              <div className="rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] px-3 py-2.5 shadow-sm text-xs space-y-1">
                                <p className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                                  Tampak {d.nama} · {d.arah} · WWR {d.wwr}% · {d.kusen}
                                </p>
                                <p className="font-mono-data text-[#1F5C46] dark:text-[#6EE7B7]">
                                  Konduksi dinding: {d.dinding.toFixed(fluxDec)} {lbl.flux}
                                </p>
                                <p className="font-mono-data text-[#0E7490] dark:text-[#38BDF8]">
                                  Konduksi kaca: {d.kondKaca.toFixed(fluxDec)} {lbl.flux}
                                </p>
                                <p className="font-mono-data text-[#9E4A2A] dark:text-[#F09A79]">
                                  Radiasi kaca: {d.radKaca.toFixed(fluxDec)} {lbl.flux}
                                </p>
                                <p className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF] pt-1 border-t border-[#ECEAE3] dark:border-[#222B26]">
                                  Total OTTVi: {d.total.toFixed(fluxDec)} {lbl.flux}
                                </p>
                              </div>
                            );
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'Plus Jakarta Sans' }} />
                        <ReferenceLine
                          y={ottvTargetDisp}
                          stroke="#9E4A2A"
                          strokeDasharray="5 3"
                          strokeWidth={1.5}
                          label={{
                            value: `Target ${ottvTargetDisp}`,
                            position: 'insideTopRight',
                            fill: '#9E4A2A',
                            fontSize: 10,
                            fontFamily: 'JetBrains Mono',
                          }}
                        />
                        <Bar
                          dataKey="dinding"
                          name="Konduksi dinding"
                          stackId="a"
                          fill="#1F5C46"
                          maxBarSize={32}
                        />
                        <Bar
                          dataKey="kondKaca"
                          name="Konduksi kaca"
                          stackId="a"
                          fill="#0E7490"
                          maxBarSize={32}
                        />
                        <Bar
                          dataKey="radKaca"
                          name="Radiasi kaca"
                          stackId="a"
                          fill="#9E4A2A"
                          radius={[3, 3, 0, 0]}
                          maxBarSize={32}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Right-Column Architectural Diagnostics: Formula Breakdown, Polar Radar & 1-Click Passive Optimization */}
                <OttvRightInsightsPanel
                  rows={contributingOttvRows}
                  activeRow={activeRow}
                  maxRow={ottvCalc.maxR}
                  ottvAvgSi={ottvCalc.avg}
                  ottvTargetSi={ottvTargetSi}
                  totalAreaM2={ottvCalc.totalAreaM2}
                  deltaTGlassSi={activeOttvScenario ? activeOttvScenario.deltaTGlassK : 5}
                  typologyShortName={activeTypology.shortName}
                  cityName={ottvCity}
                  scenarioLabel={activeOttvScenario ? activeOttvScenario.name : 'Standar SNI'}
                  unitSystem={unitSystem}
                  onSelectDirection={setSelectedDir}
                  onOptimizeCriticalFacade={(dirKey, nextWwr, nextShadingIdx) => {
                    setFacades((prev) => ({
                      ...prev,
                      [dirKey]: {
                        ...prev[dirKey],
                        wwrPct: nextWwr,
                        shadingIdx: nextShadingIdx,
                      },
                    }));
                    setSelectedDir(dirKey);
                    onNotify?.(
                      'Tampak Kritis Dioptimalkan',
                      `WWR ${nextWwr}% dan kisi peneduh kinerja tinggi diterapkan pada tampak ${dirKey}.`
                    );
                  }}
                  onApplyReflectiveWall={(dirKey) => {
                    setFacades((prev) => ({
                      ...prev,
                      [dirKey]: {
                        ...prev[dirKey],
                        paintIdx: 7,
                        hasSri: true,
                      },
                    }));
                    onNotify?.(
                      'Cat Reflektif SRI Diterapkan',
                      `Cat putih kilap + lapisan SRI aktif pada tampak ${dirKey}.`
                    );
                  }}
                  onNavigateModule={onChangeModule}
                />

                {/* Relocated Wall Section Diagram to Balance Right Column Height (Zero Empty Scroll Void) */}
                <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        Potongan Lapisan Dinding — Tampak {activeDirMeta.name} · {activeDirMeta.short}
                      </p>
                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        Profil penampang termal multi-lapis berdasarkan Tabel 5 SNI 6389:2020
                      </p>
                    </div>
                    <span className="font-mono-data text-xs font-semibold text-[#1E5643] dark:text-[#34D399]">
                      Total {toDisplayThickness(activeRow.totalThick, unitSystem)} {lbl.thickness} · Uw {toDisplayU(activeRow.uw, unitSystem).toFixed(2)} {lbl.uVal}
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 600 220"
                    className="w-full h-auto block rounded-xl bg-[#F7F6F3]/80 dark:bg-[#0D110F]/80 border border-[#ECEAE3] dark:border-[#222B26]"
                  >
                    {(() => {
                      let curX = 36;
                      return activeFacade.wallLayers.map((l, idx) => {
                        const mat = SNI_TABEL_5[l.matIdx] || SNI_TABEL_5[0];
                        const w = Math.max(
                          18,
                          Math.min(86, (l.thickMm / Math.max(1, activeRow.totalThick)) * 160)
                        );
                        const x = curX;
                        curX += w;
                        const cy = 40 + (idx + 0.5) * (130 / activeFacade.wallLayers.length);
                        return (
                          <g key={idx}>
                            <rect
                              x={x}
                              y={30}
                              width={w}
                              height={140}
                              fill={wallLayerFills[l.matIdx % wallLayerFills.length]}
                              stroke="#171B18"
                              strokeWidth="1.2"
                            />
                            <line x1={x + w / 2} y1={cy} x2={245} y2={cy} stroke="#647068" strokeWidth="1" />
                            <circle cx={x + w / 2} cy={cy} r="2.5" fill="#1F5C46" />
                            <text
                              x={254}
                              y={cy + 4}
                              fontSize="11"
                              fontFamily="JetBrains Mono"
                              fill="currentColor"
                              className="text-[#171B18] dark:text-[#EEF1EF]"
                            >
                              {mat.name} — {toDisplayThickness(l.thickMm, unitSystem)} {lbl.thickness}
                            </text>
                          </g>
                        );
                      });
                    })()}
                    <text
                      x="36"
                      y="198"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="JetBrains Mono"
                      fill="#1F5C46"
                    >
                      Tebal {toDisplayThickness(activeRow.totalThick, unitSystem)} {lbl.thickness} · Uw{' '}
                      {toDisplayU(activeRow.uw, unitSystem).toFixed(2)} {lbl.uVal} · Massa{' '}
                      {roundNum(toDisplayMass(activeRow.mass, unitSystem), 1)} {lbl.mass}
                    </text>
                  </svg>
                </div>
              </div>
            </div>

            {/* Admin-Only OTTV Project Database & Google Apps Script Sync (Not rendered in public DOM) */}
            {isAdmin && (
              <OttvDatabasePanel
                isAdmin={isAdmin}
                activeSnapshot={ottvActiveExportSnapshot}
                serializeCurrentFacades={serializeCurrentOttvFacades}
                onLoadRecord={handleLoadOttvDatabaseRecord}
                userUid={userUid}
                userEmail={userEmail}
                userName={userName}
                isSignedIn={isSignedIn}
                isVerifiedUser={isVerifiedUser}
                onRequireAuthForExport={onRequireAuthForExport}
                onNotify={(msg) => onNotify?.('Database OTTV', msg)}
              />
            )}
          </motion.div>
        )}

        {/* =====================================================================
            MODULE 2: RTTV (SNI 6389:2020 PASAL 4.4)
           ===================================================================== */}
        {activeModule === 'rttv' && (
          <motion.div
            key="rttv"
            custom={slideDir}
            variants={MODULE_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <div className="py-3 px-4 rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] font-mono-data text-xs text-[#39433D] dark:text-[#C5D0C9] space-y-1">
              <div>
                RTTV = [α (A<sub>r</sub> × U<sub>r</sub> × TD<sub>EQ</sub>) + (A<sub>s</sub> × U<sub>s</sub> × ΔT) + (A<sub>s</sub> × SC × SF)] / (A<sub>r</sub> + A<sub>s</sub>)
              </div>
              <div className="text-[#647068] dark:text-[#8E9B93]">
                {activeTypology.standardRef} · Tipologi {activeTypology.shortName} · Satuan aktif: {lbl.systemName} · Target ≤{' '}
                {rttvTargetDisp} {lbl.flux} atau ≤{' '}
                {rttvOpaqueTargetDisp} {lbl.flux}</div>
            </div>

            <div data-tour="rttv-module" className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div
                onDragOver={(e) => handleZoneDragOver(e, 'rttv-roof')}
                onDragLeave={(e) => handleZoneDragLeave(e, 'rttv-roof')}
                onDrop={(e) => handleZoneDrop(e, 'rttv-roof')}
                className={`xl:col-span-5 rounded-xl p-6 space-y-4 transition-all ${
                  dragOverZone === 'rttv-roof'
                    ? 'border-2 border-dashed border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821]'
                    : canAcceptZone('rttv-roof', draggingMaterial)
                    ? 'border-2 border-dashed border-[#1F5C46]/60 dark:border-[#34D399]/60 bg-[#EDF6F2]/50 dark:bg-[#152821]/40'
                    : 'border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17]'
                }`}
              >
                {canAcceptZone('rttv-roof', draggingMaterial) && (
                  <div className="px-3 py-2 rounded-lg bg-white/80 dark:bg-[#0D110F]/80 border border-dashed border-[#1F5C46]/50 dark:border-[#34D399]/50 text-xs font-medium text-[#1F5C46] dark:text-[#34D399]">
                    Lepas material atap atau skylight di sini untuk memperbarui parameter RTTV
                  </div>
                )}

                {/* Tipologi Bangunan Dropdown (Synchronized with OTTV · SNI 6389:2020) */}
                <div className="pb-3.5 border-b border-[#ECEAE3] dark:border-[#222B26] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="rttv-typology"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]"
                    >
                      <Building2 className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                      <span>Tipologi bangunan</span>
                    </label>
                    <span className="text-[11px] font-mono-data tabular-nums text-[#1F5C46] dark:text-[#34D399]">
                      RTTV ≤ {toDisplayFlux(rttvCalc.limit, unitSystem).toFixed(fluxDec)} {lbl.flux}
                    </span>
                  </div>
                  <select
                    id="rttv-typology"
                    value={envelopeTypology}
                    onChange={(e) =>
                      handleSelectEnvelopeTypology(e.target.value as EnvelopeTypologyKey)
                    }
                    className="w-full px-3 py-2.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] cursor-pointer"
                  >
                    {SNI_ENVELOPE_TYPOLOGIES.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.name} — Skylight ≤ {toDisplayFlux(t.rttvTarget, unitSystem).toFixed(fluxDec)} · Masif ≤{' '}
                        {toDisplayFlux(t.rttvOpaqueTarget, unitSystem).toFixed(fluxDec)} {lbl.flux}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2 pt-0.5 text-[11px]">
                    <div className="px-2.5 py-1.5 rounded-md bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26]">
                      <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                        RTTV Skylight
                      </span>
                      <span className="font-mono-data tabular-nums font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        ≤ {rttvTargetDisp} {lbl.flux}
                      </span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-md bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26]">
                      <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                        Atap Masif
                      </span>
                      <span className="font-mono-data tabular-nums font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        ≤ {rttvOpaqueTargetDisp} {lbl.flux}
                      </span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-md bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26]">
                      <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                        Target OTTV
                      </span>
                      <span className="font-mono-data tabular-nums font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        ≤ {ottvTargetDisp} {lbl.flux}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#647068] dark:text-[#8E9B93]">
                    {activeTypology.note}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="rttv-city"
                    className="block text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1.5"
                  >
                    Lokasi kota
                  </label>
                  <select
                    id="rttv-city"
                    value={rttvCity}
                    onChange={(e) => {
                      const next = e.target.value;
                      setRttvCity(next);
                      const found = SNI_CITIES.find((c) => c.city === next);
                      if (found) setRttvSf(found.roof);
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                  >
                    {SNI_CITIES.map((c) => (
                      <option key={c.city} value={c.city}>
                        {c.city} · SF Atap: {toDisplayFlux(c.roof, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)}{' '}
                        {lbl.flux}
                      </option>
                    ))}
                  </select>
                  {siteClimate && (
                    <div className="mt-2.5 grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#EDF6F2] dark:bg-[#152821] border border-[#C6E1D5] dark:border-[#244739] text-[11px]">
                      <div>
                        <span className="block text-[#515C55] dark:text-[#96A39B]">Pin Tapak</span>
                        <span className="font-medium text-[#171B18] dark:text-[#EEF1EF] break-words block">
                          {siteClimate.locationName}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[#515C55] dark:text-[#96A39B]">Suhu Tapak</span>
                        <span className="font-mono-data font-semibold text-[#1F5C46] dark:text-[#6EE7B7]">
                          {toDisplayTemp(siteClimate.avgTempC, unitSystem).toFixed(1)} {lbl.temp}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[#515C55] dark:text-[#96A39B]">Kelembapan</span>
                        <span className="font-mono-data font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                          RH {Math.round(siteClimate.avgHumidityPct)}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="rttv-ar" className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Luas atap Ar · {lbl.area}
                    </label>
                    <input
                      id="rttv-ar"
                      type="number"
                      step={unitSystem === 'metric' ? 10 : 100}
                      value={toDisplayArea(rttvAr, unitSystem)}
                      onChange={(e) => setRttvAr(fromDisplayArea(Number(e.target.value), unitSystem))}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label htmlFor="rttv-as" className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Luas skylight As · {lbl.area}
                    </label>
                    <input
                      id="rttv-as"
                      type="number"
                      step={unitSystem === 'metric' ? 5 : 50}
                      value={toDisplayArea(rttvAs, unitSystem)}
                      onChange={(e) => setRttvAs(fromDisplayArea(Number(e.target.value), unitSystem))}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label htmlFor="rttv-alpha" className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Absorptansi
                    </label>
                    <input
                      id="rttv-alpha"
                      type="number"
                      step={0.02}
                      value={rttvAlpha}
                      onChange={(e) => setRttvAlpha(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label htmlFor="rttv-ur" className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Transmitansi Ur · {lbl.uVal}
                    </label>
                    <input
                      id="rttv-ur"
                      type="number"
                      step={unitSystem === 'metric' ? 0.05 : 0.01}
                      value={roundNum(toDisplayU(rttvUr, unitSystem), 2)}
                      onChange={(e) => setRttvUr(fromDisplayU(Number(e.target.value), unitSystem))}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label htmlFor="rttv-wr" className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Berat atap · {lbl.mass}
                    </label>
                    <input
                      id="rttv-wr"
                      type="number"
                      step={unitSystem === 'metric' ? 10 : 2}
                      value={roundNum(toDisplayMass(rttvWr, unitSystem), 1)}
                      onChange={(e) => setRttvWr(fromDisplayMass(Number(e.target.value), unitSystem))}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label htmlFor="rttv-sf" className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      SF atap · {lbl.flux}
                    </label>
                    <input
                      id="rttv-sf"
                      type="number"
                      step={1}
                      value={roundNum(toDisplayFlux(rttvSf, unitSystem), 1)}
                      onChange={(e) => setRttvSf(fromDisplayFlux(Number(e.target.value), unitSystem))}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label htmlFor="rttv-us" className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Transmitansi Us · {lbl.uVal}
                    </label>
                    <input
                      id="rttv-us"
                      type="number"
                      step={unitSystem === 'metric' ? 0.1 : 0.02}
                      value={roundNum(toDisplayU(rttvUs, unitSystem), 2)}
                      onChange={(e) => setRttvUs(fromDisplayU(Number(e.target.value), unitSystem))}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label htmlFor="rttv-sc" className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      SC skylight
                    </label>
                    <input
                      id="rttv-sc"
                      type="number"
                      step={0.02}
                      value={rttvSc}
                      onChange={(e) => setRttvSc(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-[#ECEAE3] dark:border-[#222B26] flex justify-between text-xs font-mono-data">
                  <span className="text-[#647068] dark:text-[#8E9B93]">TDEQ otomatis</span>
                  <span className="font-semibold text-[#1F5C46] dark:text-[#34D399]">
                    {toDisplayDeltaT(rttvCalc.tdeq, unitSystem).toFixed(0)} {lbl.deltaT}
                  </span>
                </div>
              </div>

              <div className="xl:col-span-7 xl:sticky xl:top-20 space-y-6 min-w-0">
                {(() => {
                  const safeRttv = Math.max(0.01, rttvCalc.total);
                  const opaqueShare = (rttvCalc.termOpaque / safeRttv) * 100;
                  const condShare = (rttvCalc.termCond / safeRttv) * 100;
                  const radShare = (rttvCalc.termRad / safeRttv) * 100;
                  const rttvGapSi = rttvCalc.total - rttvCalc.limit;
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-[#DFDDD6] dark:border-[#242D28] pb-5">
                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>RTTV total</span>
                          <FormulaInsightTooltip
                            align="left"
                            title="Rumus RTTV"
                            standardRef="SNI 6389:2020 Pasal 4.4"
                            formula="RTTV = [α(Ar·Ur·TDEQ) + (As·Us·ΔT) + (As·SC·SF)] / (Ar + As)"
                            summary="Perpindahan panas termal menyeluruh bidang atap yang menggabungkan konduksi atap masif, konduksi skylight, dan radiasi surya horizontal."
                            components={[
                              {
                                symbol: 'Q_atap',
                                label: `Konduksi atap masif · TDEQ ${toDisplayDeltaT(rttvCalc.tdeq, unitSystem).toFixed(0)} ${lbl.deltaT}`,
                                value: `${toDisplayFlux(rttvCalc.termOpaque, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                sharePct: opaqueShare,
                                tone: opaqueShare > 55 ? 'warn' : 'good',
                              },
                              {
                                symbol: 'Q_rad',
                                label: 'Radiasi skylight',
                                value: `${toDisplayFlux(rttvCalc.termRad, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                sharePct: radShare,
                                tone: radShare > 45 ? 'bad' : 'info',
                              },
                              {
                                symbol: 'Q_sky',
                                label: 'Konduksi skylight',
                                value: `${toDisplayFlux(rttvCalc.termCond, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                sharePct: condShare,
                                tone: 'info',
                              },
                            ]}
                            optimizationTips={
                              opaqueShare >= radShare
                                ? [
                                    `Konduksi atap masif dominan · ${Math.round(opaqueShare)}%: tambahkan insulasi glasswool/rockwool untuk menurunkan Ur ≤ 0,40 W/m²K atau gunakan pelapis Cool Roof.`,
                                    rttvWr <= 230
                                      ? 'Menaikkan massa atap > 230 kg/m² menurunkan TDEQ dari 20–24 K menjadi 16 K sesuai Tabel 9 SNI.'
                                      : 'Massa termal atap sudah pada kategori berat; fokuskan optimasi pada absorptansi α dan insulasi Ur.',
                                  ]
                                : [
                                    `Radiasi skylight dominan · ${Math.round(radShare)}%: turunkan SC skylight menuju ≤ 0,35 atau perkecil luas skylight As.`,
                                    'Pertimbangkan skylight hadap utara agar cahaya difus masuk tanpa radiasi zenit langsung.',
                                  ]
                            }
                          />
                        </div>
                        <p className="font-mono-data text-3xl font-semibold text-[#1F5C46] dark:text-[#34D399] mt-1">
                          {toDisplayFlux(rttvCalc.total, unitSystem).toFixed(fluxDec)}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                          Batas ≤ {toDisplayFlux(rttvCalc.limit, unitSystem).toFixed(fluxDec)} {lbl.flux}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>Rasio skylight</span>
                          <FormulaInsightTooltip
                            align="center"
                            title="Skylight Roof Ratio"
                            standardRef="SNI 6389:2020 Pasal 4.4 & Tabel 8"
                            formula="SRR = [As / (Ar + As)] × 100%"
                            summary="Persentase bukaan transparan atap terhadap total luas atap. Bidang horizontal menerima radiasi matahari 2×–3× lebih kuat daripada dinding vertikal."
                            components={[
                              {
                                symbol: 'As',
                                label: 'Luas skylight',
                                value: `${toDisplayArea(rttvAs, unitSystem).toLocaleString('id-ID')} ${lbl.area}`,
                                tone: 'info',
                              },
                              {
                                symbol: 'Ar',
                                label: 'Luas atap masif',
                                value: `${toDisplayArea(rttvAr, unitSystem).toLocaleString('id-ID')} ${lbl.area}`,
                                tone: 'neutral',
                              },
                              {
                                symbol: 'SF_atap',
                                label: `Faktor surya atap ${rttvCity}`,
                                value: `${toDisplayFlux(rttvSf, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)} ${lbl.flux}`,
                                tone: 'warn',
                              },
                            ]}
                            optimizationTips={[
                              rttvCalc.srr > 10
                                ? `Rasio skylight ${rttvCalc.srr.toFixed(1)}% tergolong tinggi untuk iklim tropis: jaga SRR di kisaran 3%–8% atau turunkan SC ≤ 0,30.`
                                : rttvAs === 0
                                ? 'Atap masif mengikuti ambang lebih ketat tanpa skylight; pastikan Ur dan α atap sangat rendah.'
                                : `Rasio skylight ${rttvCalc.srr.toFixed(1)}% berada pada rentang terkendali untuk pencahayaan atrium tropis.`,
                            ]}
                          />
                        </div>
                        <p className="font-mono-data text-3xl font-semibold text-[#0E7490] dark:text-[#38BDF8] mt-1">
                          {rttvCalc.srr.toFixed(1)}%
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">As / A total</p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>Radiasi skylight</span>
                          <FormulaInsightTooltip
                            align="center"
                            title="Suku Radiasi Surya Skylight"
                            standardRef="SNI 6389:2020 Pasal 4.4"
                            formula="Q_rad = (As × SC × SF_atap) / (Ar + As)"
                            summary="Beban panas radiasi matahari langsung yang menembus skylight; paling sensitif terhadap koefisien peneduh dan luas skylight."
                            components={[
                              { symbol: 'SC', label: 'Shading Coefficient skylight', value: rttvSc.toFixed(2), tone: rttvSc > 0.45 ? 'bad' : 'good' },
                              { symbol: 'SF', label: 'Faktor surya horizontal', value: `${toDisplayFlux(rttvSf, unitSystem).toFixed(unitSystem === 'metric' ? 0 : 1)} ${lbl.flux}`, tone: 'warn' },
                              { symbol: 'Porsi', label: 'Kontribusi terhadap RTTV', value: `${Math.round(radShare)}%`, tone: radShare > 50 ? 'bad' : 'info' },
                            ]}
                            optimizationTips={[
                              'Menurunkan SC skylight sebesar 50% langsung memangkas suku radiasi ini sebesar 50%.',
                              'Pasang kanopi pelindung eksternal atau baffle interior di bawah skylight untuk meredam panas sekaligus mencegah silau.',
                            ]}
                          />
                        </div>
                        <p className="font-mono-data text-3xl font-semibold text-[#9E4A2A] dark:text-[#F09A79] mt-1">
                          {toDisplayFlux(rttvCalc.termRad, unitSystem).toFixed(fluxDec)}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">{lbl.flux}</p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>Status SNI · {activeTypology.shortName}</span>
                          <FormulaInsightTooltip
                            align="right"
                            title={`Ambang RTTV Tipologi ${activeTypology.name}`}
                            standardRef={activeTypology.standardRef}
                            formula={
                              rttvAs > 0
                                ? `Dengan skylight: RTTV ≤ ${rttvTargetDisp} ${lbl.flux}`
                                : `Atap masif: RTTV ≤ ${rttvOpaqueTargetDisp} ${lbl.flux}`
                            }
                            summary="SNI 6389:2020 menetapkan batas RTTV berbeda antara atap berskylight dan atap masif tanpa skylight."
                            components={[
                              {
                                symbol: 'Aktual',
                                label: 'RTTV terhitung',
                                value: `${toDisplayFlux(rttvCalc.total, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                tone: rttvCalc.pass ? 'good' : 'bad',
                              },
                              {
                                symbol: 'Selisih',
                                label: rttvCalc.pass ? 'Margin aman' : 'Kelebihan beban',
                                value: `${rttvCalc.pass ? '−' : '+'}${toDisplayFlux(Math.abs(rttvGapSi), unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                                tone: rttvCalc.pass ? 'good' : 'bad',
                              },
                            ]}
                            optimizationTips={[
                              rttvCalc.pass
                                ? 'Desain atap memenuhi SNI 6389:2020. Gunakan kurva sensitivitas di bawah untuk melihat batas maksimum penambahan skylight.'
                                : `Kurangi RTTV minimal ${toDisplayFlux(rttvGapSi, unitSystem).toFixed(fluxDec)} ${lbl.flux} dengan menurunkan SC skylight, mengecilkan As, atau menambah insulasi atap.`,
                            ]}
                          />
                        </div>
                        <p
                          className={`font-mono-data text-lg font-semibold mt-2 ${
                            rttvCalc.pass
                              ? 'text-[#1F5C46] dark:text-[#34D399]'
                              : 'text-[#9E4A2A] dark:text-[#F09A79]'
                          }`}
                        >
                          {rttvCalc.pass ? 'Lulus SNI' : 'Melebihi Target'}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                          {rttvCalc.pass
                            ? `Margin aman ${toDisplayFlux(rttvCalc.limit - rttvCalc.total, unitSystem).toFixed(fluxDec)} ${lbl.flux}`
                            : `Berlebih +${toDisplayFlux(rttvCalc.total - rttvCalc.limit, unitSystem).toFixed(fluxDec)} ${lbl.flux}`}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
                      Kurva sensitivitas rasio skylight terhadap target {activeTypology.shortName} · {lbl.flux}
                    </p>
                    <FormulaInsightTooltip
                      align="right"
                      triggerLabel="Panduan kurva"
                      title="Kurva SRR"
                      standardRef="SNI 6389:2020 Pasal 4.4"
                      formula="Kemiringan garis ∝ (Us·ΔT + SC·SF) − (α·Ur·TDEQ)"
                      summary="Garis menunjukkan kenaikan RTTV ketika rasio skylight ditingkatkan dari 0% hingga 30% dengan material atap & kaca saat ini."
                      optimizationTips={[
                        'Titik potong garis hijau terhadap garis putus-putus merah adalah rasio skylight maksimum yang masih lulus SNI.',
                        'Untuk melandaikan kurva agar skylight bisa lebih luas, turunkan nilai SC skylight atau pilih kaca Low-E di basis data material.',
                      ]}
                    />
                  </div>
                  <svg viewBox="0 0 560 230" className="w-full h-auto block">
                    <line
                      x1={cPadL}
                      y1={cY(rttvCalc.limit)}
                      x2={cPadL + cW}
                      y2={cY(rttvCalc.limit)}
                      stroke="#9E4A2A"
                      strokeWidth="1.5"
                      strokeDasharray="5 3"
                    />
                    <text
                      x={cPadL + cW}
                      y={cY(rttvCalc.limit) - 6}
                      textAnchor="end"
                      fontSize="9"
                      fontWeight="600"
                      fontFamily="JetBrains Mono"
                      fill="#9E4A2A"
                    >
                      Target {activeTypology.shortName} {toDisplayFlux(rttvCalc.limit, unitSystem).toFixed(fluxDec)} {lbl.flux}
                    </text>
                    <path d={curvePathD} fill="none" stroke="#1F5C46" strokeWidth="2.4" />
                    <circle
                      cx={cX(Math.min(30, rttvCalc.srr))}
                      cy={cY(rttvCalc.total)}
                      r="6"
                      fill={rttvCalc.pass ? '#1F5C46' : '#9E4A2A'}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    {[0, 5, 10, 15, 20, 25, 30].map((p) => (
                      <text
                        key={p}
                        x={cX(p)}
                        y={cPadT + cH + 18}
                        textAnchor="middle"
                        fontSize="9"
                        fontFamily="JetBrains Mono"
                        fill="#647068"
                      >
                        {p}%
                      </text>
                    ))}
                  </svg>
                </div>

                {/* RTTV Component Breakdown & 1-Click Roof Thermal Optimization (Fills Right Column Cleanly) */}
                {(() => {
                  const safeRttv = Math.max(0.01, rttvCalc.total);
                  const pctOpaque = (rttvCalc.termOpaque / safeRttv) * 100;
                  const pctCond = (rttvCalc.termCond / safeRttv) * 100;
                  const pctRad = (rttvCalc.termRad / safeRttv) * 100;
                  return (
                    <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 shadow-sm space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                            Komposisi Beban Panas Atap &amp; Optimasi Cepat SNI 6389:2020
                          </p>
                          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                            Distribusi kontribusi konduksi atap masif vs skylight dan aksi pasif 1-klik
                          </p>
                        </div>
                        <span className="font-mono-data text-xs text-[#1E5643] dark:text-[#34D399]">
                          TD<sub>EQ</sub> = {rttvCalc.tdeq} K · α = {rttvAlpha.toFixed(2)}
                        </span>
                      </div>

                      <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#ECEAE3] dark:bg-[#0D110F]">
                        <div
                          style={{ width: `${Math.min(100, pctOpaque)}%` }}
                          className="bg-[#1E5643] h-full transition-all duration-300"
                          title={`Konduksi atap masif: ${pctOpaque.toFixed(1)}%`}
                        />
                        <div
                          style={{ width: `${Math.min(100, pctCond)}%` }}
                          className="bg-[#0E7490] h-full transition-all duration-300"
                          title={`Konduksi skylight: ${pctCond.toFixed(1)}%`}
                        />
                        <div
                          style={{ width: `${Math.min(100, pctRad)}%` }}
                          className="bg-[#B85D38] h-full transition-all duration-300"
                          title={`Radiasi skylight: ${pctRad.toFixed(1)}%`}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div className="rounded-xl p-3 bg-[#F7F5F0]/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-[#222B26]">
                          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Atap Masif</p>
                          <p className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399] mt-0.5">
                            {toDisplayFlux(rttvCalc.termOpaque, unitSystem).toFixed(fluxDec)} {lbl.flux}
                          </p>
                          <p className="font-mono-data text-[10px] text-[#647068]">{pctOpaque.toFixed(0)}%</p>
                        </div>
                        <div className="rounded-xl p-3 bg-[#F7F5F0]/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-[#222B26]">
                          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Konduksi Skylight</p>
                          <p className="font-mono-data font-semibold text-[#0E7490] dark:text-[#38BDF8] mt-0.5">
                            {toDisplayFlux(rttvCalc.termCond, unitSystem).toFixed(fluxDec)} {lbl.flux}
                          </p>
                          <p className="font-mono-data text-[10px] text-[#647068]">{pctCond.toFixed(0)}%</p>
                        </div>
                        <div className="rounded-xl p-3 bg-[#F7F5F0]/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-[#222B26]">
                          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Radiasi Skylight</p>
                          <p className="font-mono-data font-semibold text-[#B85D38] dark:text-[#F09A79] mt-0.5">
                            {toDisplayFlux(rttvCalc.termRad, unitSystem).toFixed(fluxDec)} {lbl.flux}
                          </p>
                          <p className="font-mono-data text-[10px] text-[#647068]">{pctRad.toFixed(0)}%</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRttvAlpha(0.25);
                            onNotify?.('Cool Roof Diterapkan', 'Absorptansi surya atap diturunkan ke α = 0,25.');
                          }}
                          className="px-3 py-1.5 rounded-xl border border-[#1E5643]/30 dark:border-[#34D399]/30 bg-[#EDF5F1] dark:bg-[#152821] hover:bg-[#1E5643] hover:text-white dark:hover:bg-[#34D399] dark:hover:text-[#0B1411] text-[11px] font-semibold text-[#1E5643] dark:text-[#34D399] transition-colors cursor-pointer"
                        >
                          Terapkan Cool Roof
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRttvUr(0.35);
                            onNotify?.('Insulasi Atap Diterapkan', 'Transmitansi atap dioptimalkan menjadi Ur = 0,35 W/m²K.');
                          }}
                          className="px-3 py-1.5 rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] bg-white/80 dark:bg-[#0D110F] hover:border-[#1E5643] dark:hover:border-[#34D399] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] transition-colors cursor-pointer"
                        >
                          Insulasi Rockwool
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRttvSc(0.32);
                            setRttvUs(1.8);
                            onNotify?.('Skylight Low-E Diterapkan', 'Kaca skylight dioptimalkan ke Low-E Double Glazed.');
                          }}
                          className="px-3 py-1.5 rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] bg-white/80 dark:bg-[#0D110F] hover:border-[#1E5643] dark:hover:border-[#34D399] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] transition-colors cursor-pointer"
                        >
                          Skylight Low-E
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </motion.div>
        )}

        {/* =====================================================================
            MODULE 3: IKE (PERMEN ESDM 13/2012)
           ===================================================================== */}
        {activeModule === 'ike' && (
          <motion.div
            key="ike"
            custom={slideDir}
            variants={MODULE_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <div className="py-3 px-4 rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] font-mono-data text-xs text-[#39433D] dark:text-[#C5D0C9]">
              {unitSystem === 'metric'
                ? 'IKE Bulanan = Total konsumsi listrik (kWh/bln) / Luas lantai bruto (m²) · Acuan Permen ESDM No. 13 Tahun 2012'
                : 'EUI Bulanan (IP) = [Total listrik (kWh/bln) × 3,412 kBTU/kWh] / Luas lantai bruto (ft²) · Konversi Permen ESDM 13/2012'}
            </div>

            <div data-tour="ike-module" className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-5 space-y-6 min-w-0">
                {/* Primary IKE Inputs */}
                <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 space-y-4">
                  <div>
                    <label
                      htmlFor="ike-type"
                      className="block text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1.5"
                    >
                      Tipologi bangunan
                    </label>
                    <select
                      id="ike-type"
                      value={ikeType}
                      onChange={(e) => handleSelectIkeType(e.target.value as IkeTypeKey)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    >
                      {IKE_CRITERIA.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="ike-area" className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                        Luas lantai · {lbl.area}
                      </label>
                      <input
                        id="ike-area"
                        type="number"
                        min={1}
                        step={unitSystem === 'metric' ? 50 : 500}
                        value={toDisplayArea(ikeArea, unitSystem)}
                        onChange={(e) =>
                          setIkeArea(Math.max(1, fromDisplayArea(Number(e.target.value), unitSystem)))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>
                    {[
                      { id: 'ike-tariff', label: 'Tarif (Rp/kWh)', val: ikeTariff, set: setIkeTariff },
                      { id: 'ike-ac', label: 'Tata udara / AC (kWh/bln)', val: ikeAc, set: setIkeAc },
                      { id: 'ike-light', label: 'Pencahayaan (kWh/bln)', val: ikeLight, set: setIkeLight },
                      { id: 'ike-equip', label: 'Peralatan (kWh/bln)', val: ikeEquip, set: setIkeEquip },
                      { id: 'ike-util', label: 'Utilitas (kWh/bln)', val: ikeUtil, set: setIkeUtil },
                    ].map((f) => (
                      <div key={f.id}>
                        <label
                          htmlFor={f.id}
                          className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                        >
                          {f.label}
                        </label>
                        <input
                          id={f.id}
                          type="number"
                          min={0}
                          value={f.val}
                          onChange={(e) => f.set(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <label
                      htmlFor="ike-ef"
                      className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                    >
                      Faktor emisi jaringan listrik · {lbl.ef}
                    </label>
                    <input
                      id="ike-ef"
                      type="number"
                      step={0.01}
                      min={0.1}
                      value={roundNum(toDisplayEf(ikeEf, unitSystem), 2)}
                      onChange={(e) => setIkeEf(fromDisplayEf(Number(e.target.value), unitSystem))}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                </div>

                {/* Equipment & Utility Database */}
                <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
                      Basis data peralatan dan utilitas
                    </p>
                    <button
                      type="button"
                      onClick={handleLoadIkePreset}
                      className="px-2.5 py-1 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#1F5C46] dark:text-[#34D399] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Zap className="w-3 h-3" />
                      <span>Muat contoh beban</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <select
                      aria-label="Kategori beban"
                      value={dbCat}
                      onChange={(e) => handleSelectDbCat(e.target.value as 'equip' | 'util')}
                      className="col-span-4 px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                    >
                      <option value="equip">Peralatan</option>
                      <option value="util">Utilitas</option>
                    </select>
                    <select
                      aria-label="Pilih item beban"
                      value={dbItemIdx}
                      onChange={(e) => handleSelectDbItem(Number(e.target.value))}
                      className="col-span-8 px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                    >
                      {dbItemsForCurrent.map((it, i) => (
                        <option key={it.name} value={i}>
                          {it.name} · {it.watt} W
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-[11px] font-mono-data">
                    <div>
                      <span className="block text-[#647068] mb-0.5">Jumlah</span>
                      <input
                        type="number"
                        min={1}
                        value={dbQty}
                        onChange={(e) => setDbQty(Number(e.target.value))}
                        className="w-full px-2 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-right text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>
                    <div>
                      <span className="block text-[#647068] mb-0.5">Watt</span>
                      <input
                        type="number"
                        min={1}
                        value={dbWatt}
                        onChange={(e) => setDbWatt(Number(e.target.value))}
                        className="w-full px-2 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-right text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>
                    <div>
                      <span className="block text-[#647068] mb-0.5">Jam/hr</span>
                      <input
                        type="number"
                        min={0.5}
                        max={24}
                        step={0.5}
                        value={dbHours}
                        onChange={(e) => setDbHours(Number(e.target.value))}
                        className="w-full px-2 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-right text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>
                    <div>
                      <span className="block text-[#647068] mb-0.5">Hr/bln</span>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={dbDays}
                        onChange={(e) => setDbDays(Number(e.target.value))}
                        className="w-full px-2 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-right text-[#171B18] dark:text-[#EEF1EF]"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleAddCustomIkeItem}
                      className="flex-1 py-2 px-3 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium cursor-pointer"
                    >
                      Tambah ke daftar
                    </button>
                    <button
                      type="button"
                      onClick={() => syncCustomItemsTotals([])}
                      className="px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#9E4A2A] dark:text-[#F09A79] cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {customItems.length === 0 ? (
                      <p className="p-3 rounded-lg border border-dashed border-[#D8D5CD] dark:border-[#2A352F] text-center text-xs text-[#647068] dark:text-[#8E9B93]">
                        Pilih peralatan atau utilitas di atas, atau gunakan contoh beban.
                      </p>
                    ) : (
                      customItems.map((it, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[#171B18] dark:text-[#EEF1EF] break-words">
                              {it.cat === 'equip' ? 'Peralatan' : 'Utilitas'} · {it.name}
                            </p>
                            <p className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                              {it.qty} × {it.watt} W · {it.hours} jam/hr ·{' '}
                              {Math.round(it.kwh).toLocaleString('id-ID')} kWh/bln
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label="Hapus item beban"
                            onClick={() =>
                              syncCustomItemsTotals(customItems.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-[#9E4A2A] dark:text-[#F09A79] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Relocated Donut Load Breakdown to Balance Left Column (Zero Scroll Void) */}
                <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 flex flex-col items-center gap-4">
                  <div className="w-full flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
                      Proporsi beban listrik
                    </p>
                    <span className="font-mono-data text-[11px] text-[#1E5643] dark:text-[#34D399]">
                      {Math.round(ikeCalc.totalKwh).toLocaleString('id-ID')} kWh/bln
                    </span>
                  </div>
                  <div className="w-full grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-5 flex justify-center">
                      <svg viewBox="0 0 180 180" className="w-36 h-36">
                        <circle cx="90" cy="90" r={donutR} fill="none" stroke="#ECEAE3" strokeWidth="22" />
                        {(() => {
                          let offset = 0;
                          return ikeParts.map((p) => {
                            const dash = (p.val / sumParts) * donutCirc;
                            const cur = offset;
                            offset += dash;
                            return (
                              <circle
                                key={p.label}
                                cx="90"
                                cy="90"
                                r={donutR}
                                fill="none"
                                stroke={p.color}
                                strokeWidth="22"
                                strokeDasharray={`${dash.toFixed(1)} ${donutCirc.toFixed(1)}`}
                                strokeDashoffset={(-cur).toFixed(1)}
                                transform="rotate(-90 90 90)"
                              />
                            );
                          });
                        })()}
                        <text
                          x="90"
                          y="88"
                          textAnchor="middle"
                          fontSize="18"
                          fontWeight="600"
                          fontFamily="JetBrains Mono"
                          fill="currentColor"
                        >
                          {Math.round(ikeCalc.totalKwh / 1000)}k
                        </text>
                        <text
                          x="90"
                          y="104"
                          textAnchor="middle"
                          fontSize="9"
                          fontFamily="JetBrains Mono"
                          fill="#647068"
                        >
                          kWh/bln
                        </text>
                      </svg>
                    </div>
                    <div className="sm:col-span-7 space-y-2 text-xs">
                      {ikeParts.map((p) => (
                        <div key={p.label} className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-[#515C55] dark:text-[#A4B0A9]">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: p.color }}
                            />
                            {p.label}
                          </span>
                          <span className="font-mono-data font-medium text-[#171B18] dark:text-[#EEF1EF] tabular-nums">
                            {Math.round((p.val / sumParts) * 100)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Relocated Regulatory ESDM Band & Envelope Synergy Card (Zero Left-Column Gap) */}
                <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
                        Posisi pita regulasi ESDM · {lbl.ikeMonth}
                      </p>
                      <FormulaInsightTooltip
                        align="right"
                        triggerLabel="Kaitan SNI 6389"
                        title="Selubung & IKE"
                        standardRef="SNI 6389:2020 × Permen ESDM 13/2012"
                        formula="ΔE_AC ≈ f(ΔOTTV, ΔRTTV, COP_HVAC)"
                        summary="Selubung bangunan dengan OTTV dan RTTV rendah mengurangi beban pendinginan puncak yang harus ditangani sistem tata udara."
                        components={[
                          { symbol: 'OTTV', label: 'Kinerja dinding & kaca aktif', value: `${toDisplayFlux(ottvCalc.avg, unitSystem).toFixed(fluxDec)} ${lbl.flux}`, tone: ottvCalc.avg <= ottvTargetSi ? 'good' : 'bad' },
                          { symbol: 'RTTV', label: 'Kinerja atap aktif', value: `${toDisplayFlux(rttvCalc.total, unitSystem).toFixed(fluxDec)} ${lbl.flux}`, tone: rttvCalc.pass ? 'good' : 'bad' },
                          { symbol: 'Porsi AC', label: 'Beban tata udara saat ini', value: `${Math.round((ikeAc / sumParts) * 100)}% total listrik`, tone: (ikeAc / sumParts) > 0.55 ? 'warn' : 'good' },
                        ]}
                        optimizationTips={[
                          'Setiap penurunan 5 W/m² pada OTTV umumnya menurunkan konsumsi energi AC sebesar 3%–6% pada gedung perkantoran tropis.',
                          'Kombinasikan peneduh eksternal, kaca Low-E, dan sensor pencahayaan daylight agar beban panas internal lampu ikut turun.',
                        ]}
                      />
                    </div>

                    <svg viewBox="0 0 580 86" className="w-full h-auto block">
                      <text x={benchBx} y="16" fontSize="9.5" fontWeight="600" fontFamily="JetBrains Mono" fill="#647068">
                        Zona Permen ESDM 13/2012 · {ikeCalc.crit.name}
                      </text>
                      <rect x={benchBx} y="26" width={benchXs(ikeCalc.crit.se) - benchBx} height="18" rx="3" fill="#1F5C46" />
                      <rect
                        x={benchXs(ikeCalc.crit.se)}
                        y="26"
                        width={benchXs(ikeCalc.crit.ef) - benchXs(ikeCalc.crit.se)}
                        height="18"
                        fill="#0E7490"
                      />
                      <rect
                        x={benchXs(ikeCalc.crit.ef)}
                        y="26"
                        width={benchXs(ikeCalc.crit.ce) - benchXs(ikeCalc.crit.ef)}
                        height="18"
                        fill="#C98A2C"
                      />
                      <rect
                        x={benchXs(ikeCalc.crit.ce)}
                        y="26"
                        width={Math.max(8, benchBx + benchBw - benchXs(ikeCalc.crit.ce))}
                        height="18"
                        rx="3"
                        fill="#9E4A2A"
                      />
                      <polygon
                        points={`${benchXs(ikeCalc.ikeMonth)},46 ${benchXs(ikeCalc.ikeMonth) - 5.5},56 ${
                          benchXs(ikeCalc.ikeMonth) + 5.5
                        },56`}
                        fill="currentColor"
                      />
                      <text
                        x={benchXs(ikeCalc.ikeMonth)}
                        y="72"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fontFamily="JetBrains Mono"
                        fill="currentColor"
                      >
                        IKE {toDisplayIke(ikeCalc.ikeMonth, unitSystem).toFixed(2)} {lbl.ikeMonth}
                      </text>
                    </svg>
                  </div>

                  <div className="pt-3 border-t border-[#ECEAE3] dark:border-[#222B26] space-y-2 text-xs">
                    <p className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                      Ringkasan optimasi selubung &amp; beban listrik
                    </p>
                    <ul className="space-y-1.5 text-[11.5px] leading-relaxed text-[#515C55] dark:text-[#A4B0A9]">
                      <li>
                        <strong className="text-[#171B18] dark:text-[#EEF1EF]">Selubung SNI 6389:2020:</strong>{' '}
                        OTTV {toDisplayFlux(ottvCalc.avg, unitSystem).toFixed(fluxDec)} {lbl.flux} · 
                        {ottvCalc.avg <= ottvTargetSi ? 'lulus' : 'perlu optimasi SC/WWR'} · RTTV{' '}
                        {toDisplayFlux(rttvCalc.total, unitSystem).toFixed(fluxDec)} {lbl.flux} · 
                        {rttvCalc.pass ? 'lulus' : 'perlu insulasi/cool roof'}.
                      </li>
                      <li>
                        <strong className="text-[#171B18] dark:text-[#EEF1EF]">Target operasi:</strong>{' '}
                        {ikeCalc.ikeMonth <= ikeCalc.crit.ef
                          ? `Memenuhi batas Efisien (${toDisplayIke(ikeCalc.crit.ef, unitSystem).toFixed(2)} ${lbl.ikeMonth}); jaga lonjakan AC di bulan kemarau (Sep–Okt).`
                          : `Pangkas ${toDisplayIke(ikeCalc.ikeMonth - ikeCalc.crit.ef, unitSystem).toFixed(2)} ${lbl.ikeMonth} dengan prioritas pada sistem tata udara (${Math.round((ikeAc / sumParts) * 100)}%) dan pencahayaan (${Math.round((ikeLight / sumParts) * 100)}%).`}
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* IKE Results & Charts */}
              <div className="xl:col-span-7 space-y-6 min-w-0">
                {(() => {
                  const safeArea = Math.max(1, ikeArea);
                  const acSharePct = (ikeAc / sumParts) * 100;
                  const lightSharePct = (ikeLight / sumParts) * 100;
                  const equipSharePct = (ikeEquip / sumParts) * 100;
                  const utilSharePct = (ikeUtil / sumParts) * 100;
                  const deltaEfSi = ikeCalc.ikeMonth - ikeCalc.crit.ef;
                  const potentialKwhYear = deltaEfSi > 0 ? deltaEfSi * safeArea * 12 : 0;
                  const potentialRpYear = potentialKwhYear * Math.max(1, ikeTariff);
                  const potentialCo2Year = (potentialKwhYear * Math.max(0.05, ikeEf)) / 1000;
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-[#DFDDD6] dark:border-[#242D28] pb-5">
                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>IKE bulanan</span>
                          <FormulaInsightTooltip
                            align="left"
                            title="IKE Bulanan"
                            standardRef="Permen ESDM 13/2012 · Integrasi SNI 6389:2020"
                            formula="IKE_bln = (E_AC + E_Lampu + E_Alat + E_Util) / A_bruto"
                            summary="Mengukur rata-rata konsumsi energi listrik per satuan luas lantai bruto tiap bulan untuk mengevaluasi efisiensi operasional bangunan."
                            components={[
                              {
                                symbol: 'AC',
                                label: 'Tata udara',
                                value: `${toDisplayIke(ikeAc / safeArea, unitSystem).toFixed(2)} ${lbl.ikeMonth}`,
                                sharePct: acSharePct,
                                tone: acSharePct > 55 ? 'bad' : 'good',
                              },
                              {
                                symbol: 'Lampu',
                                label: 'Pencahayaan',
                                value: `${toDisplayIke(ikeLight / safeArea, unitSystem).toFixed(2)} ${lbl.ikeMonth}`,
                                sharePct: lightSharePct,
                                tone: 'info',
                              },
                              {
                                symbol: 'Alat',
                                label: 'Peralatan & stopkontak',
                                value: `${toDisplayIke(ikeEquip / safeArea, unitSystem).toFixed(2)} ${lbl.ikeMonth}`,
                                sharePct: equipSharePct,
                                tone: 'warn',
                              },
                              {
                                symbol: 'Util',
                                label: 'Utilitas',
                                value: `${toDisplayIke(ikeUtil / safeArea, unitSystem).toFixed(2)} ${lbl.ikeMonth}`,
                                sharePct: utilSharePct,
                                tone: 'neutral',
                              },
                            ]}
                            optimizationTips={[
                              acSharePct >= 45
                                ? `Beban AC mendominasi · ${Math.round(acSharePct)}%: optimasi selubung SNI 6389:2020 · OTTV ≤ ${ottvTargetDisp}, RTTV ≤ ${rttvTargetDisp} ${lbl.flux} menurunkan beban pendinginan 12%–22%.`
                                : 'Proporsi AC terkendali; optimalkan penjadwalan peralatan kantor dan otomasi pencahayaan.',
                              lightSharePct >= 18
                                ? 'Gunakan estimator Daylight Autonomy di lab ini untuk menerapkan sensor peredup cahaya alami & LED efisiensi tinggi.'
                                : 'Pertahankan setpoint termostat AC di 25 °C ± 1 °C sesuai SNI 6390:2020.',
                            ]}
                          />
                        </div>
                        <p className="font-mono-data text-3xl font-semibold text-[#1F5C46] dark:text-[#34D399] mt-1">
                          {toDisplayIke(ikeCalc.ikeMonth, unitSystem).toFixed(2)}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">{lbl.ikeMonth}</p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>IKE tahunan</span>
                          <FormulaInsightTooltip
                            align="center"
                            title="IKE Tahunan"
                            standardRef="Permen ESDM 13/2012 · BGH PUPR"
                            formula="IKE_thn = IKE_bln × 12 = (ΣkWh_bln × 12) / A_bruto"
                            summary="Akumulasi intensitas energi setahun penuh yang digunakan dalam audit energi, sertifikasi Greenship, dan pelaporan Bangunan Gedung Hijau."
                            components={[
                              {
                                symbol: 'Aktual',
                                label: 'EUI bangunan saat ini',
                                value: `${toDisplayIke(ikeCalc.ikeYear, unitSystem).toFixed(1)} ${lbl.ikeYear}`,
                                tone: deltaEfSi <= 0 ? 'good' : 'bad',
                              },
                              {
                                symbol: 'Efisien',
                                label: `Target ${ikeCalc.crit.name.replace(' (Ber-AC)', '')}`,
                                value: `≤ ${toDisplayIke(ikeCalc.crit.ef * 12, unitSystem).toFixed(1)} ${lbl.ikeYear}`,
                                tone: 'info',
                              },
                              {
                                symbol: 'SE',
                                label: 'Target Sangat Efisien',
                                value: `≤ ${toDisplayIke(ikeCalc.crit.se * 12, unitSystem).toFixed(1)} ${lbl.ikeYear}`,
                                tone: 'good',
                              },
                            ]}
                            optimizationTips={[
                              'Bandingkan profil tahunan terhadap kurva proyeksi 12 bulan di bawah untuk mengantisipasi lonjakan beban AC saat puncak kemarau.',
                              'Pasang sub-metering terpisah pada panel chiller/VRF dan pencahayaan untuk memantau penyimpangan bulanan.',
                            ]}
                          />
                        </div>
                        <p className="font-mono-data text-3xl font-semibold text-[#0E7490] dark:text-[#38BDF8] mt-1">
                          {toDisplayIke(ikeCalc.ikeYear, unitSystem).toFixed(1)}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                          {Math.round(ikeCalc.totalKwh).toLocaleString('id-ID')} kWh/bln
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>Estimasi biaya / thn</span>
                          <FormulaInsightTooltip
                            align="center"
                            title="Biaya & Karbon"
                            standardRef="Tarif PLN & Faktor Emisi Grid Nasional"
                            formula="Biaya = E_bln × 12 × Tarif · CO₂ = (E_bln × 12 × EF) / 1000"
                            summary="Estimasi pengeluaran listrik operasional dan emisi karbon tahunan berdasarkan tarif listrik serta faktor emisi grid PLN yang dipilih."
                            components={[
                              {
                                symbol: 'Tarif',
                                label: 'Tarif listrik aktif',
                                value: `Rp ${ikeTariff.toLocaleString('id-ID')}/kWh`,
                                tone: 'neutral',
                              },
                              {
                                symbol: 'EF',
                                label: 'Faktor emisi grid',
                                value: `${ikeEf.toFixed(2)} kgCO₂/kWh`,
                                tone: 'info',
                              },
                              ...(potentialKwhYear > 0
                                ? [
                                    {
                                      symbol: 'Hemat',
                                      label: 'Potensi menuju Efisien',
                                      value: `${Math.round(potentialRpYear / 1e6).toLocaleString('id-ID')} Jt · ${potentialCo2Year.toFixed(1)} tCO₂`,
                                      tone: 'good' as const,
                                    },
                                  ]
                                : []),
                            ]}
                            optimizationTips={[
                              potentialKwhYear > 0
                                ? `Menurunkan IKE ke batas Efisien menghemat ~${Math.round(potentialKwhYear).toLocaleString('id-ID')} kWh/thn dan menekan emisi ${potentialCo2Year.toFixed(1)} ton CO₂e/thn.`
                                : 'Evaluasi integrasi PLTS atap untuk memangkas biaya operasional dan emisi Scope 2 lebih lanjut.',
                            ]}
                          />
                        </div>
                        <p className="font-mono-data text-2xl font-semibold text-[#9E4A2A] dark:text-[#F09A79] mt-1.5">
                          {ikeCalc.costLabel}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                          {Math.round(toDisplayCo2Ton(ikeCalc.co2Ton, unitSystem)).toLocaleString('id-ID')}{' '}
                          {lbl.co2Ton}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-xs text-[#647068] dark:text-[#8E9B93]">
                          <span>Klasifikasi ESDM</span>
                          <FormulaInsightTooltip
                            align="right"
                            title={`Pita Klasifikasi — ${ikeCalc.crit.name}`}
                            standardRef="Permen ESDM No. 13 Tahun 2012"
                            formula={`SE ≤ ${toDisplayIke(ikeCalc.crit.se, unitSystem).toFixed(1)} · Ef ≤ ${toDisplayIke(ikeCalc.crit.ef, unitSystem).toFixed(1)} · CE ≤ ${toDisplayIke(ikeCalc.crit.ce, unitSystem).toFixed(1)} ${lbl.ikeMonth}`}
                            summary="Empat kategori efisiensi energi bangunan gedung yang menjadi acuan audit energi wajib di Indonesia."
                            components={[
                              { symbol: 'Sangat Efisien', label: 'Pita terbaik', value: `≤ ${toDisplayIke(ikeCalc.crit.se, unitSystem).toFixed(1)}`, tone: 'good' },
                              { symbol: 'Efisien', label: 'Ambang target', value: `≤ ${toDisplayIke(ikeCalc.crit.ef, unitSystem).toFixed(1)}`, tone: 'info' },
                              { symbol: 'Cukup Efisien', label: 'Perlu evaluasi', value: `≤ ${toDisplayIke(ikeCalc.crit.ce, unitSystem).toFixed(1)}`, tone: 'warn' },
                              { symbol: 'Boros', label: 'Audit prioritas', value: `> ${toDisplayIke(ikeCalc.crit.ce, unitSystem).toFixed(1)}`, tone: 'bad' },
                            ]}
                            optimizationTips={[
                              deltaEfSi > 0
                                ? `Pangkas IKE minimal ${toDisplayIke(deltaEfSi, unitSystem).toFixed(2)} ${lbl.ikeMonth} melalui retrofit selubung, chiller/VRF COP tinggi, dan kontrol pencahayaan.`
                                : 'Bangunan berada di zona patuh regulasi; klik baris tipologi lain pada tabel matriks di bawah untuk uji lintas fungsi.',
                            ]}
                          />
                        </div>
                        <p
                          className={`font-mono-data text-lg font-semibold mt-2 ${
                            ikeCalc.tone === 'good'
                              ? 'text-[#1F5C46] dark:text-[#34D399]'
                              : ikeCalc.tone === 'info'
                              ? 'text-[#0E7490] dark:text-[#38BDF8]'
                              : ikeCalc.tone === 'warn'
                              ? 'text-[#B45309] dark:text-[#FBBF24]'
                              : 'text-[#9E4A2A] dark:text-[#F09A79]'
                          }`}
                        >
                          {ikeCalc.status}
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">Permen ESDM 13/2012</p>
                      </div>
                    </div>
                  );
                })()}

                <div data-tech className="space-y-6">
                {/* Interactive 12-Month Seasonal Energy Consumption Projection Line Chart */}
                <IkeSeasonalProjectionChart
                  criteria={ikeCalc.crit}
                  areaM2={ikeArea}
                  tariffRpPerKwh={ikeTariff}
                  acKwhMonth={ikeAc}
                  lightKwhMonth={ikeLight}
                  equipKwhMonth={ikeEquip}
                  utilKwhMonth={ikeUtil}
                  unitSystem={unitSystem}
                  siteCityLabel={siteClimate?.locationName || ottvCity}
                />

                {/* Interactive Bar Chart: Current IKE vs Permen ESDM 13/2012 Benchmark & Efficiency Gap */}
                <IkeBenchmarkBarChart
                  criteria={ikeCalc.crit}
                  currentIkeMonthSi={ikeCalc.ikeMonth}
                  areaM2={ikeArea}
                  tariffRpPerKwh={ikeTariff}
                  unitSystem={unitSystem}
                  period={ikeBenchPeriod}
                  onPeriodChange={setIkeBenchPeriod}
                  loadBreakdown={ikeParts.map((p) => ({
                    label: p.label,
                    kwhMonth: p.val,
                    color: p.color,
                  }))}
                />

                </div>
              </div>
            </div>

            {/* Perbandingan IKE selebar container agar tabel tidak terpotong */}
            <div data-tech className="w-full min-w-0">
              <IkeBenchmarkTable
                activeType={ikeType}
                currentIkeMonthSi={ikeCalc.ikeMonth}
                areaM2={ikeArea}
                tariffRpPerKwh={ikeTariff}
                unitSystem={unitSystem}
                onSelectTypology={handleSelectIkeType}
                period={ikeBenchPeriod}
                onPeriodChange={setIkeBenchPeriod}
              />
            </div>

            {/* Full-Width Interactive What-If Energy Retrofit Simulator (Eliminates Left-Column Empty Space) */}
            <div data-tech>
            <IkeRetrofitSimulator
              criteria={ikeCalc.crit}
              areaM2={ikeArea}
              tariffRpPerKwh={ikeTariff}
              emissionFactorKgPerKwh={ikeEf}
              acKwh={ikeAc}
              lightKwh={ikeLight}
              equipKwh={ikeEquip}
              utilKwh={ikeUtil}
              unitSystem={unitSystem}
              selectedIds={ikeRetrofitSelectedIds}
              onSelectedIdsChange={setIkeRetrofitSelectedIds}
              adoptionPct={ikeRetrofitAdoptionPct}
              onAdoptionPctChange={setIkeRetrofitAdoptionPct}
              onCommitRetrofits={({ acKwh, lightKwh, equipKwh, utilKwh, appliedNames }) => {
                setIkeAc(acKwh);
                setIkeLight(lightKwh);
                setIkeEquip(equipKwh);
                setIkeUtil(utilKwh);
                onNotify?.(
                  'Simulasi Retrofit Diterapkan',
                  `Beban IKE diperbarui · ${appliedNames.join(', ')}.`
                );
              }}
            />
            </div>
          </motion.div>
        )}

        {/* =====================================================================
            MODULE 3B: RENEWABLE ENERGY POTENTIAL (SOLAR PV / PLTS)
           ===================================================================== */}
        {activeModule === 'solar' && (
          <motion.div
            key="solar"
            custom={slideDir}
            variants={MODULE_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <Suspense fallback={<LabSubmoduleFallback label="Memuat kalkulator PLTS & energi surya..." />}>
              <SolarPvPotentialModule
                unitSystem={unitSystem}
                siteCityName={siteClimate?.locationName || ottvCity}
                siteLatDeg={siteClimate?.latitude ?? passiveShadingSync?.signedLat ?? -6.99}
                siteLngDeg={siteClimate?.longitude ?? 110.42}
                siteAvgSolarMj={siteClimate?.avgSolarMj ?? null}
                hasLiveSiteClimate={Boolean(siteClimate)}
                passiveShadingSync={passiveShadingSync}
                ikeTotalMonthlyKwh={ikeCalc.totalKwh}
                ikeAreaM2={ikeArea}
                ikeCriteria={ikeCalc.crit}
                ikeTariffRpPerKwh={ikeTariff}
                ikeEmissionFactor={ikeEf}
                onApplyPvOffsetToIke={(monthlyPvKwh, offsetPct) => {
                  // Proportionally reduce net grid electricity consumption across active IKE loads
                  const ratio = Math.max(0.15, 1 - Math.min(0.85, monthlyPvKwh / Math.max(1, ikeCalc.totalKwh)));
                  setIkeAc((v) => Math.max(100, Math.round(v * ratio)));
                  setIkeLight((v) => Math.max(50, Math.round(v * ratio)));
                  setIkeEquip((v) => Math.max(50, Math.round(v * ratio)));
                  setIkeUtil((v) => Math.max(50, Math.round(v * ratio)));
                  onChangeModule('ike');
                  onNotify?.(
                    'Offset PLTS Diterapkan ke IKE',
                    `Produksi surya rata-rata ${monthlyPvKwh.toLocaleString('id-ID')} kWh/bln · offset ${offsetPct.toFixed(1)}% diterapkan pada beban bersih grid PLN.`
                  );
                }}
                onNotify={onNotify}
              />
            </Suspense>
          </motion.div>
        )}

        {/* =====================================================================
            MODULE 4: EMBODIED CARBON (EN 15978 A1–A3 / ICE v3) + 3D MODEL
           ===================================================================== */}
        {activeModule === 'carbon' && (
          <motion.div
            key="carbon"
            custom={slideDir}
            variants={MODULE_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <Suspense fallback={<LabSubmoduleFallback label="Memuat modul Embodied Carbon 3D..." />}>
              <EmbodiedCarbonModule
                unitSystem={unitSystem}
                onNotify={onNotify}
                onRequireAuthForExport={onRequireAuthForExport}
              />
            </Suspense>
          </motion.div>
        )}

        {/* =====================================================================
            MODULE 5: DAYLIGHT AUTONOMY (sDA) & LIGHTING REDUCTION ESTIMATOR
           ===================================================================== */}
        {activeModule === 'daylight' && (
          <motion.div
            key="daylight"
            custom={slideDir}
            variants={MODULE_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <Suspense fallback={<LabSubmoduleFallback label="Memuat simulator Daylight Autonomy..." />}>
              <DaylightAutonomyModule
                unitSystem={unitSystem}
                envelopeSync={(() => {
                  const activeRows = ottvCalc.rows.filter((r) => r.cfg.areaM2 > 0);
                  const rowsSet = activeRows.length > 0 ? activeRows : ottvCalc.rows;
                  const totalA = rowsSet.reduce((s, r) => s + Math.max(1, r.cfg.areaM2), 0);
                  const wWwr =
                    rowsSet.reduce((s, r) => s + r.cfg.wwrPct * Math.max(1, r.cfg.areaM2), 0) / totalA;
                  const wVlt =
                    rowsSet.reduce((s, r) => s + r.glass.lt * Math.max(1, r.cfg.areaM2), 0) / totalA;
                  const wSc =
                    rowsSet.reduce((s, r) => s + r.glass.sck * Math.max(1, r.cfg.areaM2), 0) / totalA;
                  const wShade =
                    rowsSet.reduce((s, r) => s + r.shading.sceff * Math.max(1, r.cfg.areaM2), 0) /
                    totalA;
                  const sync: OttvEnvelopeSyncData = {
                    city: ottvCity,
                    wwrPct: wWwr,
                    vltPct: wVlt,
                    glassName: ottvCalc.activeRow.glass.name,
                    scAvg: wSc,
                    shadingFactor: wShade,
                    floorAreaM2: ikeArea,
                    ikeTariff,
                    ikeEf,
                    currentIkeLightMonthKwh: ikeLight,
                  };
                  return sync;
                })()}
                onApplyLightingToIke={(monthlyLightKwh, reductionPct) => {
                  setIkeLight(Math.max(100, monthlyLightKwh));
                  onChangeModule('ike');
                  onNotify?.(
                    'Beban Pencahayaan IKE Diperbarui',
                    `Penghematan cahaya alami −${reductionPct.toFixed(
                      1
                    )}% diterapkan: beban pencahayaan bulanan menjadi ${monthlyLightKwh.toLocaleString(
                      'id-ID'
                    )} kWh/bln.`
                  );
                }}
                onNotify={onNotify}
              />
            </Suspense>
          </motion.div>
        )}

        {activeModule === 'comfort' && (
          <motion.div
            key="comfort"
            custom={slideDir}
            variants={MODULE_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="w-full"
          >
            <Suspense fallback={<LabSubmoduleFallback label="Memuat kalkulator Kenyamanan Termal..." />}>
              <ThermalComfortModule
                syncedSiteClimate={siteClimate}
                ottvCity={ottvCity}
                userUid={userUid}
                userEmail={userEmail}
                userName={userName}
                isSignedIn={isSignedIn}
                onRequireAuthForExport={onRequireAuthForExport}
                onNotify={onNotify}
              />
            </Suspense>
          </motion.div>
        )}
      </AnimatePresence>
      </div>

      {/* Visual Design Comparison (Desain A vs Desain B with Recharts BarCharts) */}
      {(activeModule === 'ottv' || activeModule === 'rttv' || activeModule === 'ike') && (
        <div data-tech data-tour="lab-compare">
          <DesignComparisonPanel
            activeModule={activeModule}
            unitSystem={unitSystem}
            ottvA={ottvA}
            ottvB={ottvB}
            rttvA={rttvA}
            rttvB={rttvB}
            ikeA={ikeA}
            ikeB={ikeB}
            onCaptureA={() => handleCaptureCompare('A')}
            onCaptureB={() => handleCaptureCompare('B')}
            onLoadSample={handleLoadSampleComparison}
            onClear={handleClearComparison}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* Interactive Guided Walkthrough Overlay */}
      {tourOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-[120]"><ImageLoadingSkeleton label="Memuat..." showLabel /></div>}>
          <LabTourOverlay
            open={tourOpen}
            activeModule={activeModule}
            onChangeModule={onChangeModule}
            onClose={closeLabGuide}
          />
        </Suspense>
      )}

      {/* PDF Technical Summary Report Modal (Live A4 Preview + html2canvas & jsPDF Export) */}
      {pdfModalOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-[120]"><ImageLoadingSkeleton label="Memuat..." showLabel /></div>}>
          <PdfExportModal
            open={pdfModalOpen}
            defaultAuthor={userName || 'Jimmy Juan, S.Tr.T., IAI — Green Building Lab'}
            unitSystemLabel={lbl.systemName}
            reportData={pdfReportData}
            onClose={() => setPdfModalOpen(false)}
            onExportSuccess={handlePdfExportSuccess}
          />
        </Suspense>
      )}

      {/* Dedicated Single-Page A4 High-Contrast Print-to-PDF Reports (OTTV / RTTV / IKE) */}
      {(activeModule === 'ottv' || activeModule === 'rttv') && (
        <EnvelopePrintReport
          mode={activeModule}
          consultantName={userName || 'Jimmy Juan, S.Tr.T., IAI'}
          siteCity={siteClimate?.locationName || (activeModule === 'ottv' ? ottvCity : rttvCity)}
          typologyName={activeTypology.name}
          unitSystem={unitSystem}
          ottvAvgSi={ottvCalc.avg}
          ottvTargetSi={ottvTargetSi}
          ottvTotalAreaM2={ottvCalc.totalAreaM2}
          ottvAvgCw={ottvCalc.avgCw}
          ottvAvgCg={ottvCalc.avgCg}
          ottvAvgRg={ottvCalc.avgRg}
          ottvPassCount={ottvCalc.passCount}
          ottvActiveCount={ottvCalc.activeCount}
          ottvRows={contributingOttvRows.map((r) => ({
            short: r.short,
            name: r.name,
            areaM2: r.cfg.areaM2,
            wwrPct: r.cfg.wwrPct,
            frameShort: r.frameShort,
            cw: r.cw,
            cg: r.cg,
            rg: r.rg,
            tot: r.tot,
            pass: r.pass,
          }))}
          activeScenarioName={activeOttvScenario?.name || null}
          rttvTotalSi={rttvCalc.total}
          rttvLimitSi={rttvCalc.limit}
          rttvPass={rttvCalc.pass}
          rttvArM2={rttvAr}
          rttvAsM2={rttvAs}
          rttvSrrPct={rttvCalc.srr}
          rttvTermOpaque={rttvCalc.termOpaque}
          rttvTermCond={rttvCalc.termCond}
          rttvTermRad={rttvCalc.termRad}
          rttvAlpha={rttvAlpha}
          rttvUr={rttvUr}
          rttvUs={rttvUs}
          rttvSc={rttvSc}
          rttvSf={rttvSf}
          rttvTdeq={rttvCalc.tdeq}
        />
      )}

      {activeModule === 'ike' && (
        <IkePrintReport
          consultantName={userName || 'Jimmy Juan, S.Tr.T., IAI'}
          siteCity={siteClimate?.locationName || ottvCity}
          activeType={ikeType}
          criteria={ikeCalc.crit}
          areaM2={ikeArea}
          tariffRpPerKwh={ikeTariff}
          emissionFactorKgPerKwh={ikeEf}
          acKwh={ikeAc}
          lightKwh={ikeLight}
          equipKwh={ikeEquip}
          utilKwh={ikeUtil}
          ikeMonthSi={ikeCalc.ikeMonth}
          ikeYearSi={ikeCalc.ikeYear}
          costYearRp={ikeCalc.costYear}
          co2TonYear={ikeCalc.co2Ton}
          statusLabel={ikeCalc.status}
          ottvAvgSi={ottvCalc.avg}
          ottvTargetSi={ottvTargetSi}
          rttvTotalSi={rttvCalc.total}
          rttvTargetSi={rttvTargetSi}
          selectedRetrofitIds={ikeRetrofitSelectedIds}
          adoptionPct={ikeRetrofitAdoptionPct}
          unitSystem={unitSystem}
        />
      )}
    </section>
  );
};
