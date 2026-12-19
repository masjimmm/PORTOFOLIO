import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Compass,
  ImageDown,
  Lightbulb,
  RefreshCw,
  Sun,
  Zap,
} from 'lucide-react';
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
import { GLASS_SPECS, SNI_CITIES } from '../data/sniData';
import { exportComparisonChartPng } from '../utils/exportChartPng';
import {
  fromDisplayArea,
  getUnitLabels,
  toDisplayArea,
  toDisplayCo2Ton,
  type UnitSystem,
} from '../utils/units';
import { DaylightHeatmapD3, type DaylightGridCell } from './DaylightHeatmapD3';
import { recordSilentActivityAudit } from '../utils/silentAuditLog';

export interface OttvEnvelopeSyncData {
  city: string;
  wwrPct: number;
  vltPct: number;
  glassName: string;
  scAvg: number;
  shadingFactor: number;
  floorAreaM2: number;
  ikeTariff: number;
  ikeEf: number;
  currentIkeLightMonthKwh: number;
}

interface DaylightAutonomyModuleProps {
  unitSystem: UnitSystem;
  envelopeSync: OttvEnvelopeSyncData;
  onApplyLightingToIke: (monthlyLightKwh: number, reductionPct: number) => void;
  onNotify?: (title: string, msg: string) => void;
}

const SHADING_OBSTRUCTION_OPTIONS = [
  { id: 'none', label: 'Tanpa penghalang luar', factor: 1.0, skyAngle: 68 },
  { id: 'moderate', label: 'Overstek / sirip sedang', factor: 0.84, skyAngle: 56 },
  { id: 'dense', label: 'Selubung sekunder / kisi rapat', factor: 0.68, skyAngle: 44 },
  { id: 'urban', label: 'Terhalang bangunan sekitar', factor: 0.55, skyAngle: 35 },
] as const;

const CONTROL_STRATEGIES = [
  {
    id: 'continuous',
    label: 'Fotokontrol peredupan kontinu',
    eff: 0.88,
    note: 'Sensor cahaya meredupkan LED secara proporsional mengikuti lux alami.',
  },
  {
    id: 'stepped',
    label: 'Kontrol bertahap 2-zona / 50%',
    eff: 0.72,
    note: 'Lampu zona jendela padam bertahap saat ambang lux tercapai.',
  },
  {
    id: 'manual',
    label: 'Sakelar manual penghuni',
    eff: 0.45,
    note: 'Hanya memanfaatkan perilaku penghuni tanpa sensor otomatis.',
  },
] as const;

const TARGET_LUX_OPTIONS = [
  { lux: 200, label: '200 lux — Residensial / Lobi' },
  { lux: 300, label: '300 lux — Perkantoran / Ruang Kelas' },
  { lux: 500, label: '500 lux — Studio Gambar / Laboratorium' },
] as const;

const ORIENTATION_OPTIONS = [
  { key: 'N', short: 'U', label: 'Utara', diffuseBoost: 0.96, directSunFactor: 0.30, note: 'Cahaya difus stabil · risiko silau paling rendah' },
  { key: 'NE', short: 'TL', label: 'Timur Laut', diffuseBoost: 1.02, directSunFactor: 0.68, note: 'Matahari pagi miring · perlu sirip vertikal ringan' },
  { key: 'E', short: 'T', label: 'Timur', diffuseBoost: 1.07, directSunFactor: 0.94, note: 'Radiasi pagi kuat · potensi silau tinggi pukul 07–10' },
  { key: 'SE', short: 'TGR', label: 'Tenggara', diffuseBoost: 1.01, directSunFactor: 0.64, note: 'Paparan pagi-siang moderat · seimbang untuk ruang kerja' },
  { key: 'S', short: 'S', label: 'Selatan', diffuseBoost: 0.95, directSunFactor: 0.34, note: 'Cahaya merata sepanjang hari · ideal untuk sDA tinggi & ASE rendah' },
  { key: 'SW', short: 'BD', label: 'Barat Daya', diffuseBoost: 1.04, directSunFactor: 0.78, note: 'Matahari sore cukup kuat · disarankan kisi luar atau Low-E' },
  { key: 'W', short: 'B', label: 'Barat', diffuseBoost: 1.09, directSunFactor: 1.00, note: 'Puncak sinar langsung sore · risiko ASE & panas tertinggi' },
  { key: 'NW', short: 'BL', label: 'Barat Laut', diffuseBoost: 1.03, directSunFactor: 0.74, note: 'Sinar sore miring · butuh peneduh vertikal & kontrol tirai' },
] as const;

const GRID_COLS = 14;
const GRID_ROWS = 8;
const TYPICAL_BAY_WIDTH_M = 8.0;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
// Tropical Indonesian seasonal daylight clearness profile (rainy Nov–Mar vs dry May–Oct)
const TROPICAL_SKY_FACTORS = [0.87, 0.88, 0.94, 0.98, 1.04, 1.07, 1.09, 1.11, 1.1, 1.06, 0.95, 0.89];

export const DaylightAutonomyModule: React.FC<DaylightAutonomyModuleProps> = ({
  unitSystem,
  envelopeSync,
  onApplyLightingToIke,
  onNotify,
}) => {
  const lbl = getUnitLabels(unitSystem);
  const chartBoxRef = useRef<HTMLDivElement>(null);
  const [exportingChart, setExportingChart] = useState(false);

  // Core glazing, orientation & envelope inputs (initialized from live OTTV envelope)
  const [orientationKey, setOrientationKey] = useState<(typeof ORIENTATION_OPTIONS)[number]['key']>('N');
  const [wwrPct, setWwrPct] = useState<number>(() => Math.round(envelopeSync.wwrPct));
  const [vltPct, setVltPct] = useState<number>(() => Math.round(envelopeSync.vltPct));
  const [selectedGlassPreset, setSelectedGlassPreset] = useState<string>('custom');
  const [shadingId, setShadingId] = useState<string>('moderate');

  // Room geometry & lighting system inputs
  const [floorAreaM2, setFloorAreaM2] = useState<number>(() => Math.max(100, envelopeSync.floorAreaM2));
  const [perimeterDepthM, setPerimeterDepthM] = useState<number>(6.0);
  const [windowHeadHeightM, setWindowHeadHeightM] = useState<number>(2.8);
  const [targetLux, setTargetLux] = useState<number>(300);
  const [lpdWm2, setLpdWm2] = useState<number>(9.0); // SNI 6197 office LED baseline
  const [daylightHours, setDaylightHours] = useState<number>(9);
  const [operatingDays, setOperatingDays] = useState<number>(260);
  const [controlId, setControlId] = useState<string>('continuous');

  const orientationObj =
    ORIENTATION_OPTIONS.find((o) => o.key === orientationKey) || ORIENTATION_OPTIONS[0];
  const shadingObj =
    SHADING_OBSTRUCTION_OPTIONS.find((s) => s.id === shadingId) || SHADING_OBSTRUCTION_OPTIONS[1];
  const controlObj =
    CONTROL_STRATEGIES.find((c) => c.id === controlId) || CONTROL_STRATEGIES[0];

  const handleSyncFromOttv = () => {
    setWwrPct(Math.round(envelopeSync.wwrPct));
    setVltPct(Math.round(envelopeSync.vltPct));
    setFloorAreaM2(Math.max(100, envelopeSync.floorAreaM2));
    setSelectedGlassPreset('custom');
    if (envelopeSync.shadingFactor >= 0.92) setShadingId('none');
    else if (envelopeSync.shadingFactor >= 0.76) setShadingId('moderate');
    else setShadingId('dense');
    onNotify?.(
      'Parameter Disinkronkan dari OTTV',
      `WWR ${Math.round(envelopeSync.wwrPct)}% dan VLT ${Math.round(
        envelopeSync.vltPct
      )}% (${envelopeSync.glassName}) dimuat ke estimator Daylight Autonomy.`
    );
  };

  const handlePickGlassPreset = (idxStr: string) => {
    setSelectedGlassPreset(idxStr);
    if (idxStr === 'custom') return;
    const spec = GLASS_SPECS[Number(idxStr)];
    if (spec) {
      setVltPct(Math.round(spec.lt));
    }
  };

  // ===== DAYLIGHT AUTONOMY & ANNUAL LIGHTING REDUCTION MODEL =====
  const calc = useMemo(() => {
    const wwr = Math.min(0.85, Math.max(0.05, wwrPct / 100));
    const vlt = Math.min(0.88, Math.max(0.12, vltPct / 100));
    const depth = Math.min(14, Math.max(2.5, perimeterDepthM));
    const headH = Math.min(4.5, Math.max(1.8, windowHeadHeightM));
    const area = Math.max(20, floorAreaM2);
    const lpd = Math.max(2, lpdWm2);
    const hrs = Math.min(12, Math.max(4, daylightHours));
    const days = Math.min(365, Math.max(100, operatingDays));

    const cityObj = SNI_CITIES.find((c) => c.city === envelopeSync.city) || SNI_CITIES[0];
    const citySolarMultiplier = Math.min(1.12, Math.max(0.92, cityObj.roof / 430));

    // Effective Aperture (EA = WWR * VLT * Shading * Maintenance 0.85)
    const maintenanceFactor = 0.85;
    const effectiveAperture = wwr * vlt * shadingObj.factor * maintenanceFactor;

    // Effective daylight penetration depth (ASHRAE 90.1 / EN 17037: ~2.5 x window head height)
    const penetrationDepthM = Math.min(depth, 2.5 * headH * Math.pow(vlt / 0.55, 0.25));
    const daylightZoneRatio = Math.min(1, penetrationDepthM / depth);

    // Simplified BRE Average Daylight Factor (DF %)
    const floorCeilingWallFactor = 2.0 + 3.2 * (depth / Math.max(2.4, headH));
    const dfAvgPct =
      ((vlt * wwr * shadingObj.skyAngle * maintenanceFactor * orientationObj.diffuseBoost) /
        (floorCeilingWallFactor * (1 - 0.55))) *
      1.65;

    // Spatial 14×8 floorplan sensor grid at workplane 0.85m (IES LM-83 sDA 300/50% & ASE 1000,250h)
    const outdoorDiffuseLux = 21000 * citySolarMultiplier * orientationObj.diffuseBoost;
    const directBeamDepthM = Math.max(1.2, headH * 1.55 * shadingObj.factor);
    const windowHalfSpanNorm = Math.min(0.48, Math.max(0.16, (wwr / 0.85) * 0.45));
    const annualOccupiedHours = hrs * days;

    const gridCells: DaylightGridCell[] = [];
    let sdaPassCells = 0;
    let aseExceedCells = 0;

    for (let r = 0; r < GRID_ROWS; r++) {
      const yNorm = (r + 0.5) / GRID_ROWS; // 0..1 across room width
      const distFromCenter = Math.abs(yNorm - 0.5);
      // Lateral distribution: brighter opposite the glazed aperture, tapering near side walls
      const lateralFactor =
        distFromCenter <= windowHalfSpanNorm
          ? 1.0 - 0.14 * (distFromCenter / Math.max(0.1, windowHalfSpanNorm))
          : Math.max(0.56, 0.86 - (distFromCenter - windowHalfSpanNorm) * 1.15);

      for (let c = 0; c < GRID_COLS; c++) {
        const xMeters = ((c + 0.5) / GRID_COLS) * depth;
        const yMeters = yNorm * TYPICAL_BAY_WIDTH_M;

        // Diffuse sky illuminance decay along room depth
        const diffuseDecay = Math.exp(-xMeters / Math.max(1.25, headH * 1.18));
        const diffuseLux = outdoorDiffuseLux * (dfAvgPct / 100) * (1.88 * diffuseDecay + 0.2) * lateralFactor;

        // Direct solar beam contribution (orientation + shading + WWR driven)
        const beamProfile = Math.exp(-Math.pow(xMeters / Math.max(0.9, directBeamDepthM * 0.72), 1.65));
        const directPeakLux =
          4400 *
          citySolarMultiplier *
          orientationObj.directSunFactor *
          wwr *
          vlt *
          Math.pow(shadingObj.factor, 1.35) *
          beamProfile *
          lateralFactor;

        const cellLux = diffuseLux + directPeakLux * 0.38;

        // Percentage of occupied annual hours reaching >= targetLux (sigmoid response around targetLux)
        const ratioToTarget = cellLux / Math.max(100, targetLux);
        const sdaHoursPct = Math.min(
          98,
          Math.max(0, (100 / (1 + Math.exp(-3.1 * (ratioToTarget - 0.92)))))
        );
        const passesSda = sdaHoursPct >= 50;
        if (passesSda) sdaPassCells += 1;

        // Annual hours receiving >= 1,000 lux direct sunlight (IES LM-83 ASE 1000,250h)
        const directGlareStrength = (directPeakLux * 1.15 + diffuseLux * 0.28) / 1000;
        const directSunHours =
          directGlareStrength >= 0.55
            ? Math.min(
                annualOccupiedHours * 0.55,
                Math.max(
                  0,
                  (directGlareStrength - 0.52) *
                    540 *
                    orientationObj.directSunFactor *
                    Math.pow(shadingObj.factor, 1.2)
                )
              )
            : 0;
        const exceedsAse = directSunHours > 250;
        if (exceedsAse) aseExceedCells += 1;

        gridCells.push({
          col: c,
          row: r,
          xMeters,
          yMeters,
          lux: cellLux,
          sdaHoursPct,
          directSunHours,
          passesSda,
          exceedsAse,
        });
      }
    }

    const totalCells = GRID_COLS * GRID_ROWS;
    const sdaPct = (sdaPassCells / totalCells) * 100;
    const asePct = (aseExceedCells / totalCells) * 100;

    // Annual Sunlight Exposure / Glare risk indicator (LEED v4.1 threshold: <=10% ideal, <=20% manageable, >20% high)
    const glareRisk: 'low' | 'moderate' | 'high' =
      asePct > 20 ? 'high' : asePct > 10 ? 'moderate' : 'low';

    // Annual baseline electric lighting energy (kWh/yr)
    const baselineAnnualKwh = (area * lpd * hrs * days) / 1000;
    const baselineMonthlyKwh = baselineAnnualKwh / 12;

    // Effective annual interior lighting energy reduction (%)
    const annualReductionPct = Math.min(82, Math.max(0, sdaPct * controlObj.eff * 0.92));
    const savedAnnualKwh = baselineAnnualKwh * (annualReductionPct / 100);
    const residualAnnualKwh = baselineAnnualKwh - savedAnnualKwh;
    const residualMonthlyKwh = residualAnnualKwh / 12;

    // Cost & CO2 savings (synced with IKE tariff & emission factor)
    const annualCostSavedRp = savedAnnualKwh * Math.max(500, envelopeSync.ikeTariff);
    const annualCo2SavedTon = (savedAnnualKwh * Math.max(0.1, envelopeSync.ikeEf)) / 1000;

    // 12-Month Breakdown
    const monthlySeries = MONTHS.map((month, idx) => {
      const skyF = TROPICAL_SKY_FACTORS[idx];
      const monthSda = Math.min(97, sdaPct * skyF);
      const monthRedPct = Math.min(84, monthSda * controlObj.eff * 0.92);
      const baseMonth = baselineMonthlyKwh;
      const savedMonth = baseMonth * (monthRedPct / 100);
      const electricMonth = Math.max(0, baseMonth - savedMonth);
      return {
        month,
        sdaPct: Math.round(monthSda),
        baselineKwh: Math.round(baseMonth),
        electricKwh: Math.round(electricMonth),
        savedKwh: Math.round(savedMonth),
      };
    });

    // Rating tier (GREENSHIP / LEED v4.1 sDA >=55%/75% AND ASE <=10%)
    let tierLabel = 'Perlu Optimasi Bukaan';
    let tierTone: 'good' | 'info' | 'warn' | 'bad' = 'warn';
    if (sdaPct >= 75 && asePct <= 10) {
      tierLabel = 'Sangat Optimal (LEED 3 Poin)';
      tierTone = 'good';
    } else if (sdaPct >= 55 && asePct <= 10) {
      tierLabel = 'Memenuhi Target (sDA ≥ 55%, ASE ≤ 10%)';
      tierTone = 'info';
    } else if (sdaPct >= 55 && asePct > 10) {
      tierLabel = 'sDA Baik · Perlu Kontrol Silau (ASE > 10%)';
      tierTone = 'warn';
    } else if (sdaPct < 35) {
      tierLabel = 'Cahaya Alami Rendah';
      tierTone = 'bad';
    }

    // Illuminance curve points along room depth (for 2D Section SVG)
    const profilePoints: { distM: number; lux: number }[] = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const dist = (i / steps) * depth;
      const decay = Math.exp(-dist / Math.max(1.2, headH * 1.15));
      const localLux = outdoorDiffuseLux * (dfAvgPct / 100) * (1.85 * decay + 0.22);
      profilePoints.push({ distM: dist, lux: localLux });
    }

    const costSavedLabel =
      annualCostSavedRp >= 1e9
        ? `Rp ${(annualCostSavedRp / 1e9).toFixed(2)} M`
        : `Rp ${Math.round(annualCostSavedRp / 1e6).toLocaleString('id-ID')} Jt`;

    return {
      effectiveAperture,
      penetrationDepthM,
      daylightZoneRatio,
      dfAvgPct,
      sdaPct,
      asePct,
      gridCells,
      glareRisk,
      baselineAnnualKwh,
      annualReductionPct,
      savedAnnualKwh,
      residualAnnualKwh,
      residualMonthlyKwh,
      annualCostSavedRp,
      costSavedLabel,
      annualCo2SavedTon,
      monthlySeries,
      tierLabel,
      tierTone,
      profilePoints,
    };
  }, [
    orientationObj,
    wwrPct,
    vltPct,
    perimeterDepthM,
    windowHeadHeightM,
    floorAreaM2,
    lpdWm2,
    daylightHours,
    operatingDays,
    targetLux,
    shadingObj,
    controlObj,
    envelopeSync.city,
    envelopeSync.ikeTariff,
    envelopeSync.ikeEf,
  ]);

  const daylightAuditInitRef = useRef(false);
  React.useEffect(() => {
    if (!daylightAuditInitRef.current) {
      daylightAuditInitRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      void recordSilentActivityAudit({
        actionType: 'CALC_UPDATE',
        calcType: 'DAYLIGHT',
        city: envelopeSync.city,
        typologyName: `${orientationObj.label} · ${controlObj.label}`,
        areaM2: floorAreaM2,
        primaryMetric: calc.sdaPct,
        metricLabel: `sDA ${calc.sdaPct.toFixed(0)}% · ASE ${calc.asePct.toFixed(0)}%`,
        pass: calc.sdaPct >= 55 && calc.asePct <= 10,
        summary: `Daylight sDA ${calc.sdaPct.toFixed(0)}% · ASE ${calc.asePct.toFixed(0)}% · WWR ${wwrPct}% · VLT ${vltPct}%`,
        parameters: {
          orientationKey,
          wwrPct,
          vltPct,
          shadingId,
          floorAreaM2,
          perimeterDepthM,
          windowHeadHeightM,
          targetLux,
          controlId,
          sdaPct: Number(calc.sdaPct.toFixed(1)),
          asePct: Number(calc.asePct.toFixed(1)),
        },
      });
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [
    envelopeSync.city,
    orientationObj.label,
    controlObj.label,
    floorAreaM2,
    calc.sdaPct,
    calc.asePct,
    orientationKey,
    wwrPct,
    vltPct,
    shadingId,
    perimeterDepthM,
    windowHeadHeightM,
    targetLux,
    controlId,
  ]);

  const handleDownloadChartPng = async () => {
    if (!chartBoxRef.current) return;
    setExportingChart(true);
    try {
      const fileName = await exportComparisonChartPng(chartBoxRef.current, {
        filePrefix: 'Grafik-Daylight-Autonomy',
        title: 'Estimasi Pengurangan Beban Pencahayaan Tahunan (Daylight Autonomy)',
        subtitle: `WWR ${wwrPct}% · VLT ${vltPct}% · Target ${targetLux} lux · ${envelopeSync.city} · ${controlObj.label}`,
        kpiItems: [
          {
            label: 'Spatial Daylight Autonomy (sDA)',
            value: `${calc.sdaPct.toFixed(0)}%`,
            accent: calc.sdaPct >= 55 ? 'emerald' : 'alert',
          },
          {
            label: 'Pengurangan Listrik Lampu',
            value: `−${calc.annualReductionPct.toFixed(1)}% / thn`,
            accent: 'emerald',
          },
          {
            label: 'Penghematan Energi & Biaya',
            value: `${Math.round(calc.savedAnnualKwh).toLocaleString('id-ID')} kWh (${calc.costSavedLabel})`,
            accent: 'ink',
          },
        ],
        legendItems: [
          { label: 'Beban Lampu Listrik Tersisa (kWh/bln)', color: '#1F5C46' },
          { label: 'Energi Dihemat Cahaya Alami (kWh/bln)', color: '#D9A441' },
        ],
      });
      onNotify?.('Grafik PNG Diunduh', `${fileName} (resolusi tinggi 3×) berhasil disimpan.`);
    } catch (err) {
      onNotify?.(
        'Gagal Mengunduh PNG',
        err instanceof Error ? err.message : 'Tidak dapat mengekspor grafik.'
      );
    } finally {
      setExportingChart(false);
    }
  };

  // SVG Room Section coordinates
  const svgW = 540;
  const svgH = 215;
  const roomX = 76;
  const roomY = 34;
  const roomW = 424;
  const roomH = 136;
  const winHeightPx = Math.max(24, Math.min(roomH - 18, (wwrPct / 100) * roomH * 1.1));
  const winTopPx = roomY + Math.max(8, roomH - (windowHeadHeightM / 4.2) * (roomH - 12));
  const winBottomPx = Math.min(roomY + roomH - 8, winTopPx + winHeightPx);
  const penX = roomX + (calc.penetrationDepthM / Math.max(2.5, perimeterDepthM)) * roomW;

  const maxPlotLux = Math.max(targetLux * 2.4, 850);
  const luxToY = (lx: number) =>
    roomY + roomH - (Math.min(maxPlotLux, lx) / maxPlotLux) * (roomH - 16);
  const luxCurveD = calc.profilePoints
    .map((pt, idx) => {
      const px = roomX + (pt.distM / Math.max(2.5, perimeterDepthM)) * roomW;
      const py = luxToY(pt.lux);
      return `${idx === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');
  const targetLuxY = luxToY(targetLux);

  return (
    <div className="space-y-6">
      {/* Formula & Standard Strip + OTTV Sync Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-3 px-4 rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17]">
        <div className="space-y-1 text-xs font-mono-data text-[#39433D] dark:text-[#C5D0C9]">
          <div>
            EA = WWR × VLT × f<sub>peneduh</sub> × M · ΔE<sub>lampu</sub> = E<sub>dasar</sub> × sDA<sub>{targetLux}</sub> × η<sub>kontrol</sub>
          </div>
          <div className="text-[#647068] dark:text-[#8E9B93]">
            Model Sederhana IES LM-83 &amp; SNI 03-2396-2001 · Target GREENSHIP / LEED sDA ≥ 55% · Zona efektif 2,5 × H<sub>jendela</sub>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncFromOttv}
            className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Sinkronkan dari OTTV · {Math.round(envelopeSync.wwrPct)}% WWR</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onApplyLightingToIke(Math.round(calc.residualMonthlyKwh), calc.annualReductionPct)
            }
            className="px-3 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Terapkan ke IKE</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4-Column Hairline KPI Summary Strip (sDA 300/50%, ASE 1000,250h, Lighting Reduction, Savings) */}
      <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] overflow-hidden shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#ECEAE3] dark:divide-[#202924]">
          <div className="p-5 space-y-1">
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Spatial Daylight Autonomy · sDA<sub>{targetLux}/50%</sub>
            </p>
            <p
              className={`font-mono-data text-3xl font-semibold tabular-nums ${
                calc.tierTone === 'good'
                  ? 'text-[#1E5643] dark:text-[#34D399]'
                  : calc.tierTone === 'info'
                  ? 'text-[#0E7490] dark:text-[#38BDF8]'
                  : calc.tierTone === 'warn'
                  ? 'text-[#B45309] dark:text-[#FBBF24]'
                  : 'text-[#B85D38] dark:text-[#F09A79]'
              }`}
            >
              {calc.sdaPct.toFixed(0)}%
            </p>
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">{calc.tierLabel}</p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Annual Sunlight Exposure · ASE<sub>1000,250j</sub>
            </p>
            <p
              className={`font-mono-data text-3xl font-semibold tabular-nums ${
                calc.asePct <= 10
                  ? 'text-[#1E5643] dark:text-[#34D399]'
                  : calc.asePct <= 20
                  ? 'text-[#B45309] dark:text-[#FBBF24]'
                  : 'text-[#B85D38] dark:text-[#F09A79]'
              }`}
            >
              {calc.asePct.toFixed(1)}%
            </p>
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              {calc.asePct <= 10
                ? 'Lulus IES LM-83 (≤ 10% · Bebas Silau)'
                : calc.asePct <= 20
                ? 'Batas Toleransi (10–20% · Perlu Peneduh)'
                : 'Risiko Silau Tinggi (> 20%)'}
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Pengurangan Pencahayaan Tahunan
            </p>
            <p className="font-mono-data text-3xl font-semibold tabular-nums text-[#1E5643] dark:text-[#34D399]">
              −{calc.annualReductionPct.toFixed(1)}%
            </p>
            <p className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Hemat {Math.round(calc.savedAnnualKwh).toLocaleString('id-ID')} kWh/thn · {calc.costSavedLabel}
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Effective Aperture &amp; DF
            </p>
            <p className="font-mono-data text-3xl font-semibold tabular-nums text-[#171B18] dark:text-[#EEF1EF]">
              {calc.effectiveAperture.toFixed(2)}
            </p>
            <p className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
              DF {calc.dfAvgPct.toFixed(1)}% · −{toDisplayCo2Ton(calc.annualCo2SavedTon, unitSystem).toFixed(1)} {lbl.co2Ton}/thn
            </p>
          </div>
        </div>
      </div>

      {/* Main 12-Column Split: Left Controls, Right D3 Spatial Heatmap + Section Diagram + Monthly Energy Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Envelope Glazing, Orientation & Space Controls */}
        <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-5">
          {/* Card 1: Building Orientation, WWR & Glazing Transmission (VLT) */}
          <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                <Sun className="w-4 h-4 text-[#C98A2C]" />
                <span>1. Orientasi Fasad, Bukaan &amp; Kaca</span>
              </div>
              <span className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                EA {calc.effectiveAperture.toFixed(2)}
              </span>
            </div>

            {/* Building Orientation 8-Direction Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#515C55] dark:text-[#A4B0A9] inline-flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                  <span>Orientasi Fasad Bangunan</span>
                </span>
                <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                  {orientationObj.label} · {orientationObj.short}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {ORIENTATION_OPTIONS.map((dir) => {
                  const active = orientationKey === dir.key;
                  return (
                    <button
                      key={dir.key}
                      type="button"
                      onClick={() => setOrientationKey(dir.key)}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-mono-data transition-colors cursor-pointer ${
                        active
                          ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#34D399] font-semibold'
                          : 'border-[#E4DFD5] dark:border-[#242D28] bg-[#FAF8F4] dark:bg-[#0F1412] text-[#515C55] dark:text-[#96A39B] hover:border-[#1E5643]/60'
                      }`}
                    >
                      <span className="block font-semibold leading-tight">{dir.short}</span>
                      <span className="block text-[10px] leading-tight opacity-80">{dir.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                {orientationObj.note}
              </p>
            </div>

            {/* WWR Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="da-wwr" className="text-[#515C55] dark:text-[#A4B0A9]">
                  Rasio Jendela terhadap Dinding
                </label>
                <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {wwrPct}%
                </span>
              </div>
              <input
                id="da-wwr"
                type="range"
                min={5}
                max={85}
                step={1}
                value={wwrPct}
                onChange={(e) => setWwrPct(Number(e.target.value))}
                className="w-full accent-[#1F5C46] dark:accent-[#34D399]"
              />
              <div className="flex justify-between text-[10.5px] font-mono-data text-[#737F78]">
                <span>5%</span>
                <span>30–40%</span>
                <span>85%</span>
              </div>
            </div>

            {/* VLT Glass Catalog Preset */}
            <div>
              <label
                htmlFor="da-glass-preset"
                className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
              >
                Pilih jenis kaca cepat
              </label>
              <select
                id="da-glass-preset"
                value={selectedGlassPreset}
                onChange={(e) => handlePickGlassPreset(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
              >
                <option value="custom">Kustom / Sinkron OTTV · VLT {vltPct}%</option>
                {GLASS_SPECS.map((g, idx) => (
                  <option key={g.name} value={String(idx)}>
                    {g.name} — VLT {g.lt}% · SC {g.sck.toFixed(2)}
                  </option>
                ))}
              </select>
            </div>

            {/* VLT Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="da-vlt" className="text-[#515C55] dark:text-[#A4B0A9]">
                  Visible Light Transmittance
                </label>
                <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {vltPct}%
                </span>
              </div>
              <input
                id="da-vlt"
                type="range"
                min={15}
                max={88}
                step={1}
                value={vltPct}
                onChange={(e) => {
                  setVltPct(Number(e.target.value));
                  setSelectedGlassPreset('custom');
                }}
                className="w-full accent-[#1F5C46] dark:accent-[#34D399]"
              />
              <div className="flex justify-between text-[10.5px] font-mono-data text-[#737F78]">
                <span>15%</span>
                <span>45–65%</span>
                <span>88%</span>
              </div>
            </div>

            {/* Exterior Shading / Obstruction */}
            <div>
              <label
                htmlFor="da-shading"
                className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
              >
                Peneduh luar &amp; halangan langit
              </label>
              <select
                id="da-shading"
                value={shadingId}
                onChange={(e) => setShadingId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
              >
                {SHADING_OBSTRUCTION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {calc.glareRisk !== 'low' && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                  calc.glareRisk === 'high'
                    ? 'bg-[#FDF2EE] dark:bg-[#2C1B16] border-[#E7C2B4] dark:border-[#5D3326] text-[#9E4A2A] dark:text-[#F09A79]'
                    : 'bg-[#FEF9EC] dark:bg-[#272112] border-[#EFE0B4] dark:border-[#53431C] text-[#92610E] dark:text-[#FBBF24]'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {calc.glareRisk === 'high'
                    ? 'Risiko silau (ASE) & beban panas tinggi: kombinasi WWR × VLT terlalu besar tanpa peneduh cukup. Gunakan kisi peneduh luar atau kaca Low-E dengan VLT 45–60% dan SC rendah.'
                    : 'Perhatikan potensi silau pada fasad Barat/Timur: tambahkan rak cahaya (light shelf) atau tirai roller semi-transparan.'}
                </span>
              </div>
            )}
          </div>

          {/* Card 2: Space Geometry & Lighting Power */}
          <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              <Lightbulb className="w-4 h-4 text-[#1F5C46] dark:text-[#34D399]" />
              <span>2. Geometri Ruang &amp; Sistem Pencahayaan</span>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="da-area"
                  className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                >
                  Luas zona pencahayaan · {lbl.area}
                </label>
                <input
                  id="da-area"
                  type="number"
                  min={20}
                  step={unitSystem === 'metric' ? 50 : 500}
                  value={toDisplayArea(floorAreaM2, unitSystem)}
                  onChange={(e) => setFloorAreaM2(fromDisplayArea(Number(e.target.value), unitSystem))}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                />
              </div>

              <div>
                <label
                  htmlFor="da-lpd"
                  className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                >
                  Daya lampu / LPD
                </label>
                <input
                  id="da-lpd"
                  type="number"
                  min={2}
                  max={25}
                  step={0.5}
                  value={lpdWm2}
                  onChange={(e) => setLpdWm2(Math.max(2, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                />
              </div>

              <div>
                <label
                  htmlFor="da-depth"
                  className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                >
                  Kedalaman ruang dari jendela
                </label>
                <input
                  id="da-depth"
                  type="number"
                  min={2.5}
                  max={14}
                  step={0.5}
                  value={perimeterDepthM}
                  onChange={(e) => setPerimeterDepthM(Math.max(2.5, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                />
              </div>

              <div>
                <label
                  htmlFor="da-head"
                  className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                >
                  Tinggi ambang atas jendela
                </label>
                <input
                  id="da-head"
                  type="number"
                  min={1.8}
                  max={4.5}
                  step={0.1}
                  value={windowHeadHeightM}
                  onChange={(e) => setWindowHeadHeightM(Math.max(1.8, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                />
              </div>

              <div>
                <label
                  htmlFor="da-hours"
                  className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                >
                  Jam operasi siang / hari
                </label>
                <input
                  id="da-hours"
                  type="number"
                  min={4}
                  max={12}
                  step={0.5}
                  value={daylightHours}
                  onChange={(e) => setDaylightHours(Math.min(12, Math.max(4, Number(e.target.value))))}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                />
              </div>

              <div>
                <label
                  htmlFor="da-days"
                  className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                >
                  Hari operasi / tahun
                </label>
                <input
                  id="da-days"
                  type="number"
                  min={100}
                  max={365}
                  step={5}
                  value={operatingDays}
                  onChange={(e) =>
                    setOperatingDays(Math.min(365, Math.max(100, Number(e.target.value))))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="da-lux"
                className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
              >
                Target iluminansi bidang kerja
              </label>
              <select
                id="da-lux"
                value={targetLux}
                onChange={(e) => setTargetLux(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
              >
                {TARGET_LUX_OPTIONS.map((t) => (
                  <option key={t.lux} value={t.lux}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="da-control"
                className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
              >
                Strategi kontrol lampu otomatis
              </label>
              <select
                id="da-control"
                value={controlId}
                onChange={(e) => setControlId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
              >
                {CONTROL_STRATEGIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] mt-1">
                {controlObj.note}
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: D3 Spatial Floorplan Heatmap + 2D Penetration Section + Monthly Energy Chart */}
        <div className="xl:col-span-7 space-y-5">
          {/* D3.js Interactive Spatial Floorplan Daylight Heatmap */}
          <DaylightHeatmapD3
            cells={calc.gridCells}
            cols={GRID_COLS}
            rows={GRID_ROWS}
            roomDepthM={perimeterDepthM}
            roomWidthM={TYPICAL_BAY_WIDTH_M}
            wwrPct={wwrPct}
            targetLux={targetLux}
            orientationLabel={orientationObj.label}
            sdaPct={calc.sdaPct}
            asePct={calc.asePct}
          />

          {/* Interactive 2D Architectural Daylight Section */}
          <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Potongan Penetrasi Cahaya Alami &amp; Kurva Iluminansi
                </h2>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  Zona cahaya efektif {calc.penetrationDepthM.toFixed(1)} m dari total kedalaman ruang{' '}
                  {perimeterDepthM.toFixed(1)} m · {Math.round(calc.daylightZoneRatio * 100)}% zona perimeter
                </p>
              </div>
              <span className="font-mono-data text-[11px] text-[#1F5C46] dark:text-[#6EE7B7]">
                Target {targetLux} lux
              </span>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-auto min-w-[440px]"
                role="img"
                aria-label="Diagram potongan penetrasi cahaya alami ruangan"
              >
                <defs>
                  <linearGradient id="daylightConeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#F5C55B" stopOpacity={Math.min(0.42, (vltPct / 100) * 0.55)} />
                    <stop offset="65%" stopColor="#F5C55B" stopOpacity={Math.min(0.18, (vltPct / 100) * 0.25)} />
                    <stop offset="100%" stopColor="#F5C55B" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Exterior Sky Indicator */}
                <circle cx="34" cy="48" r="13" fill="#E8B44C" fillOpacity="0.9" />
                <text
                  x="34"
                  y="78"
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="JetBrains Mono"
                  fill="#647068"
                >
                  WWR {wwrPct}%
                </text>
                <text
                  x="34"
                  y="91"
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="JetBrains Mono"
                  fill="#1F5C46"
                >
                  VLT {vltPct}%
                </text>

                {/* Room Outline */}
                <rect
                  x={roomX}
                  y={roomY}
                  width={roomW}
                  height={roomH}
                  fill="#F7F6F3"
                  stroke="#94A099"
                  strokeWidth="1.5"
                />

                {/* Daylight Penetration Fill */}
                <polygon
                  points={`${roomX},${winTopPx} ${penX},${roomY + roomH} ${roomX},${roomY + roomH}`}
                  fill="url(#daylightConeGrad)"
                />

                {/* Active Glazing Opening on Left Wall */}
                <rect
                  x={roomX - 4}
                  y={winTopPx}
                  width="8"
                  height={Math.max(14, winBottomPx - winTopPx)}
                  fill="#38BDF8"
                  fillOpacity={0.35 + (vltPct / 100) * 0.55}
                  stroke="#0E7490"
                  strokeWidth="1.5"
                />

                {/* Exterior Shading Overhang Preview (when shading !== none) */}
                {shadingId !== 'none' && (
                  <rect
                    x={roomX - (shadingId === 'dense' || shadingId === 'urban' ? 28 : 18)}
                    y={winTopPx - 5}
                    width={shadingId === 'dense' || shadingId === 'urban' ? 28 : 18}
                    height="5"
                    fill="#39433D"
                  />
                )}

                {/* Effective Penetration Boundary Line */}
                <line
                  x1={penX}
                  y1={roomY}
                  x2={penX}
                  y2={roomY + roomH}
                  stroke="#1F5C46"
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                />

                {/* Target Illuminance Threshold Line */}
                <line
                  x1={roomX}
                  y1={targetLuxY}
                  x2={roomX + roomW}
                  y2={targetLuxY}
                  stroke="#C98A2C"
                  strokeWidth="1.2"
                  strokeDasharray="5 3"
                />
                <text
                  x={roomX + roomW - 6}
                  y={targetLuxY - 5}
                  textAnchor="end"
                  fontSize="9"
                  fontFamily="JetBrains Mono"
                  fill="#B45309"
                >
                  Ambang {targetLux} lux
                </text>

                {/* Illuminance Falloff Curve */}
                <path
                  d={luxCurveD}
                  fill="none"
                  stroke="#1F5C46"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />

                {/* Dimension Labels */}
                <text
                  x={(roomX + penX) / 2}
                  y={roomY + 14}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono"
                  fill="#1F5C46"
                  fontWeight="600"
                >
                  Zona Cahaya Alami · {calc.penetrationDepthM.toFixed(1)} m
                </text>

                <text
                  x={roomX}
                  y={roomY + roomH + 18}
                  textAnchor="start"
                  fontSize="9"
                  fontFamily="JetBrains Mono"
                  fill="#647068"
                >
                  0 m
                </text>
                <text
                  x={penX}
                  y={roomY + roomH + 18}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="JetBrains Mono"
                  fill="#1F5C46"
                >
                  {calc.penetrationDepthM.toFixed(1)} m
                </text>
                <text
                  x={roomX + roomW}
                  y={roomY + roomH + 18}
                  textAnchor="end"
                  fontSize="9"
                  fontFamily="JetBrains Mono"
                  fill="#647068"
                >
                  {perimeterDepthM.toFixed(1)} m
                </text>
              </svg>
            </div>
          </div>

          {/* Monthly Electric Lighting Reduction Recharts BarChart + HD PNG Export */}
          <div
            ref={chartBoxRef}
            className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Proyeksi Konsumsi &amp; Penghematan Lampu Bulanan
                </h2>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  Baseline {Math.round(calc.baselineAnnualKwh).toLocaleString('id-ID')} kWh/thn → Sisa listrik{' '}
                  {Math.round(calc.residualAnnualKwh).toLocaleString('id-ID')} kWh/thn · {envelopeSync.city}
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadChartPng}
                disabled={exportingChart}
                className="no-print px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <ImageDown className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                <span>{exportingChart ? 'Menyimpan...' : 'Unduh PNG (HD)'}</span>
              </button>
            </div>

            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={calc.monthlySeries}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E0D9" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: '#647068' }}
                    axisLine={{ stroke: '#D8D5CD' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10.5, fill: '#647068' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      `${Number(value).toLocaleString('id-ID')} kWh`,
                      String(name),
                    ]}
                    contentStyle={{
                      backgroundColor: '#171B18',
                      border: '1px solid #2A352F',
                      borderRadius: '8px',
                      fontSize: '11px',
                      color: '#EEF1EF',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                  <Bar
                    dataKey="electricKwh"
                    name="Listrik Lampu Tersisa"
                    stackId="a"
                    fill="#1F5C46"
                    radius={[0, 0, 0, 0]}
                    maxBarSize={30}
                  />
                  <Bar
                    dataKey="savedKwh"
                    name="Dihemat Cahaya Alami"
                    stackId="a"
                    fill="#D9A441"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={30}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
