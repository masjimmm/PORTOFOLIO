import React, { useMemo } from 'react';
import {
  ArrowLeftRight,
  Check,
  Plus,
  Scale,
  X,
} from 'lucide-react';
import type { MaterialCategory, MaterialDbItem } from '../data/materialDatabase';
import {
  getUnitLabels,
  toDisplayFlux,
  toDisplayK,
  toDisplayMass,
  toDisplayR,
  toDisplayThickness,
  toDisplayU,
  type UnitSystem,
} from '../utils/units';
import {
  evaluateThermalHeat,
  getMaterialUValueSi,
  type ThermalScale,
} from '../utils/thermalHeatmap';
import type { LabModule } from './GreenBuildingLab';

interface MaterialQuickComparePanelProps {
  itemA: MaterialDbItem | null;
  itemB: MaterialDbItem | null;
  allMaterials: MaterialDbItem[];
  thermalScale: ThermalScale;
  activeModule: LabModule;
  unitSystem: UnitSystem;
  activeFacadeName: string;
  activeCityName: string;
  activeFacadeSfSi: number;
  activeRoofSfSi: number;
  onSelectSlot: (slot: 'A' | 'B', item: MaterialDbItem | null) => void;
  onSwap: () => void;
  onClearAll: () => void;
  onClose: () => void;
  onApplyMaterial: (item: MaterialDbItem) => void;
  onPickQuickPair: () => void;
}

interface ComputedThermalMetrics {
  uSi: number;
  sc: number | null;
  shgc: number | null;
  solarRejectionPct: number | null;
  solarHeatGainSi: number;
  solarHeatGainNote: string;
  conductionGainSi: number;
  totalUnitGainSi: number;
  vlt: number | null;
  lsg: number | null;
  kSi: number | null;
  rLayerSi: number | null;
  thickMm: number | null;
  surfaceMassSi: number | null;
  alpha: number | null;
  tdeqK: number | null;
}

function getCategoryLabel(item: MaterialDbItem): string {
  if (item.category === 'glass') return 'Kaca Fasad';
  if (item.category === 'wall') return 'Dinding / Insulasi';
  if (item.roofRole === 'skylight') return 'Skylight Atap';
  return 'Atap Masif';
}

function getApplyLabel(item: MaterialDbItem, activeModule: LabModule): string {
  if (item.category === 'wall') return 'Tambah Lapisan';
  if (item.category === 'glass' && activeModule === 'rttv') return 'Terapkan ke Skylight';
  return 'Terapkan ke Kalkulator';
}

function computeThermalMetrics(
  item: MaterialDbItem,
  facadeSfSi: number,
  roofSfSi: number
): ComputedThermalMetrics {
  const uSi = getMaterialUValueSi(item);

  if (item.category === 'glass') {
    const shgc = item.sc * 0.87;
    const solarHeatGainSi = item.sc * facadeSfSi;
    const conductionGainSi = item.uValue * 5; // SNI 6389:2020 ΔT = 5 K for fenestration
    return {
      uSi,
      sc: item.sc,
      shgc,
      solarRejectionPct: Math.max(0, (1 - shgc) * 100),
      solarHeatGainSi,
      solarHeatGainNote: `SC × SF (${Math.round(facadeSfSi)} W/m²)`,
      conductionGainSi,
      totalUnitGainSi: solarHeatGainSi + conductionGainSi,
      vlt: item.vlt,
      lsg: item.vlt / Math.max(1, shgc * 100),
      kSi: null,
      rLayerSi: null,
      thickMm: null,
      surfaceMassSi: null,
      alpha: null,
      tdeqK: null,
    };
  }

  if (item.category === 'roof') {
    if (item.roofRole === 'skylight') {
      const sc = item.sc ?? 0.45;
      const shgc = sc * 0.87;
      const solarHeatGainSi = sc * roofSfSi;
      const conductionGainSi = item.uValue * 5;
      return {
        uSi,
        sc,
        shgc,
        solarRejectionPct: Math.max(0, (1 - shgc) * 100),
        solarHeatGainSi,
        solarHeatGainNote: `SC × SF Atap (${Math.round(roofSfSi)} W/m²)`,
        conductionGainSi,
        totalUnitGainSi: solarHeatGainSi + conductionGainSi,
        vlt: null,
        lsg: null,
        kSi: null,
        rLayerSi: null,
        thickMm: null,
        surfaceMassSi: null,
        alpha: null,
        tdeqK: null,
      };
    }

    const alpha = item.alpha ?? 0.5;
    const wr = item.weightKgM2 ?? 200;
    const tdeqK = wr < 50 ? 24 : wr <= 230 ? 20 : 16;
    const solarHeatGainSi = alpha * item.uValue * tdeqK; // SNI 6389:2020 RTTV opaque term
    return {
      uSi,
      sc: null,
      shgc: null,
      solarRejectionPct: Math.max(0, (1 - alpha) * 100),
      solarHeatGainSi,
      solarHeatGainNote: `α × Ur × TDEq (${tdeqK} K)`,
      conductionGainSi: solarHeatGainSi,
      totalUnitGainSi: solarHeatGainSi,
      vlt: null,
      lsg: null,
      kSi: null,
      rLayerSi: 1 / Math.max(0.05, item.uValue),
      thickMm: null,
      surfaceMassSi: wr,
      alpha,
      tdeqK,
    };
  }

  // Wall / insulation layer (SNI 6389:2020 reference: α = 0.50, TDEq = 15 K)
  const rLayerSi = (item.defaultThickMm / 1000) / Math.max(0.01, item.kValue);
  const surfaceMassSi = (item.defaultThickMm / 1000) * item.density;
  const solarHeatGainSi = 0.5 * item.layerU * 15;
  return {
    uSi,
    sc: null,
    shgc: null,
    solarRejectionPct: null,
    solarHeatGainSi,
    solarHeatGainNote: 'Estimasi α 0,50 × U × 15 K',
    conductionGainSi: solarHeatGainSi,
    totalUnitGainSi: solarHeatGainSi,
    vlt: null,
    lsg: null,
    kSi: item.kValue,
    rLayerSi,
    thickMm: item.defaultThickMm,
    surfaceMassSi,
    alpha: null,
    tdeqK: 15,
  };
}

type Winner = 'A' | 'B' | 'tie' | 'na';

function evaluateWinner(
  valA: number | null,
  valB: number | null,
  prefer: 'lower' | 'higher',
  epsilon = 0.005
): { winner: Winner; delta: number | null; pctDiff: number | null } {
  if (valA === null || valB === null) {
    return { winner: 'na', delta: null, pctDiff: null };
  }
  const delta = valB - valA;
  if (Math.abs(delta) <= epsilon) {
    return { winner: 'tie', delta: 0, pctDiff: 0 };
  }
  const pctDiff = valA !== 0 ? (delta / Math.abs(valA)) * 100 : null;
  if (prefer === 'lower') {
    return { winner: valA < valB ? 'A' : 'B', delta, pctDiff };
  }
  return { winner: valA > valB ? 'A' : 'B', delta, pctDiff };
}

function formatSigned(val: number, decimals: number): string {
  const rounded = Number(val.toFixed(decimals));
  if (Object.is(rounded, -0) || rounded === 0) {
    return (0).toFixed(decimals);
  }
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(decimals)}`;
}

interface CompareRowSpec {
  id: string;
  label: string;
  sublabel?: string;
  valA: string;
  valB: string;
  numA: number | null;
  numB: number | null;
  displayNumA?: number | null;
  displayNumB?: number | null;
  unit?: string;
  decimals?: number;
  prefer?: 'lower' | 'higher';
  showBars?: boolean;
  highlight?: boolean;
}

export const MaterialQuickComparePanel: React.FC<MaterialQuickComparePanelProps> = ({
  itemA,
  itemB,
  allMaterials,
  thermalScale,
  activeModule,
  unitSystem,
  activeFacadeName,
  activeCityName,
  activeFacadeSfSi,
  activeRoofSfSi,
  onSelectSlot,
  onSwap,
  onClearAll,
  onClose,
  onApplyMaterial,
  onPickQuickPair,
}) => {
  const lbl = getUnitLabels(unitSystem);
  const fluxDecimals = unitSystem === 'metric' ? 1 : 2;
  const uDecimals = 2;

  const groupedOptions = useMemo(() => {
    const groups: { key: MaterialCategory; label: string; items: MaterialDbItem[] }[] = [
      { key: 'glass', label: 'Kaca Fasad', items: [] },
      { key: 'wall', label: 'Dinding & Insulasi', items: [] },
      { key: 'roof', label: 'Atap & Skylight', items: [] },
    ];
    allMaterials.forEach((m) => {
      const target = groups.find((g) => g.key === m.category);
      target?.items.push(m);
    });
    return groups.filter((g) => g.items.length > 0);
  }, [allMaterials]);

  const metricsA = useMemo(
    () => (itemA ? computeThermalMetrics(itemA, activeFacadeSfSi, activeRoofSfSi) : null),
    [itemA, activeFacadeSfSi, activeRoofSfSi]
  );

  const metricsB = useMemo(
    () => (itemB ? computeThermalMetrics(itemB, activeFacadeSfSi, activeRoofSfSi) : null),
    [itemB, activeFacadeSfSi, activeRoofSfSi]
  );

  const heatA = useMemo(
    () => (itemA ? evaluateThermalHeat(itemA, thermalScale) : null),
    [itemA, thermalScale]
  );

  const heatB = useMemo(
    () => (itemB ? evaluateThermalHeat(itemB, thermalScale) : null),
    [itemB, thermalScale]
  );

  const isCrossCategory = Boolean(
    itemA &&
      itemB &&
      (itemA.category !== itemB.category ||
        (itemA.category === 'roof' &&
          itemB.category === 'roof' &&
          itemA.roofRole !== itemB.roofRole))
  );

  const comparisonRows = useMemo<CompareRowSpec[]>(() => {
    if (!itemA || !itemB || !metricsA || !metricsB) return [];

    const uDispA = toDisplayU(metricsA.uSi, unitSystem);
    const uDispB = toDisplayU(metricsB.uSi, unitSystem);
    const shgDispA = toDisplayFlux(metricsA.solarHeatGainSi, unitSystem);
    const shgDispB = toDisplayFlux(metricsB.solarHeatGainSi, unitSystem);
    const totDispA = toDisplayFlux(metricsA.totalUnitGainSi, unitSystem);
    const totDispB = toDisplayFlux(metricsB.totalUnitGainSi, unitSystem);

    const rows: CompareRowSpec[] = [
      {
        id: 'u-value',
        label: 'U-Value (Konduksi Termal)',
        sublabel: 'Lebih rendah = isolasi termal lebih baik',
        valA: `${uDispA.toFixed(uDecimals)} ${lbl.uVal}`,
        valB: `${uDispB.toFixed(uDecimals)} ${lbl.uVal}`,
        numA: metricsA.uSi,
        numB: metricsB.uSi,
        displayNumA: uDispA,
        displayNumB: uDispB,
        unit: lbl.uVal,
        decimals: uDecimals,
        prefer: 'lower',
        showBars: true,
        highlight: true,
      },
      {
        id: 'sc',
        label: 'Shading Coefficient (SC)',
        sublabel: 'Lebih rendah = penetrasi radiasi surya lebih kecil',
        valA: metricsA.sc !== null ? metricsA.sc.toFixed(2) : '— (Masif)',
        valB: metricsB.sc !== null ? metricsB.sc.toFixed(2) : '— (Masif)',
        numA: metricsA.sc,
        numB: metricsB.sc,
        displayNumA: metricsA.sc,
        displayNumB: metricsB.sc,
        decimals: 2,
        prefer: 'lower',
        showBars: metricsA.sc !== null && metricsB.sc !== null,
        highlight: true,
      },
      {
        id: 'solar-heat-gain',
        label: 'Perolehan Panas Surya (Solar Heat Gain)',
        sublabel:
          metricsA.solarHeatGainNote === metricsB.solarHeatGainNote
            ? metricsA.solarHeatGainNote
            : `A: ${metricsA.solarHeatGainNote} · B: ${metricsB.solarHeatGainNote}`,
        valA: `${shgDispA.toFixed(fluxDecimals)} ${lbl.flux}`,
        valB: `${shgDispB.toFixed(fluxDecimals)} ${lbl.flux}`,
        numA: metricsA.solarHeatGainSi,
        numB: metricsB.solarHeatGainSi,
        displayNumA: shgDispA,
        displayNumB: shgDispB,
        unit: lbl.flux,
        decimals: fluxDecimals,
        prefer: 'lower',
        showBars: true,
        highlight: true,
      },
    ];

    // Show combined unit flux (Conduction + Solar Radiation) whenever glazing/skylight is involved
    const hasTransparent = metricsA.sc !== null || metricsB.sc !== null;
    if (hasTransparent) {
      rows.push({
        id: 'total-unit-gain',
        label: 'Total Beban Panas Unit (Konduksi + Surya)',
        sublabel: 'Per m² bukaan pada ΔT 5 K SNI 6389:2020',
        valA: `${totDispA.toFixed(fluxDecimals)} ${lbl.flux}`,
        valB: `${totDispB.toFixed(fluxDecimals)} ${lbl.flux}`,
        numA: metricsA.totalUnitGainSi,
        numB: metricsB.totalUnitGainSi,
        displayNumA: totDispA,
        displayNumB: totDispB,
        unit: lbl.flux,
        decimals: fluxDecimals,
        prefer: 'lower',
      });

      rows.push({
        id: 'shgc',
        label: 'SHGC (≈ 0,87 × SC)',
        sublabel: 'Fraksi energi surya total yang masuk ke ruang',
        valA: metricsA.shgc !== null ? metricsA.shgc.toFixed(2) : '—',
        valB: metricsB.shgc !== null ? metricsB.shgc.toFixed(2) : '—',
        numA: metricsA.shgc,
        numB: metricsB.shgc,
        displayNumA: metricsA.shgc,
        displayNumB: metricsB.shgc,
        decimals: 2,
        prefer: 'lower',
      });
    }

    if (metricsA.solarRejectionPct !== null || metricsB.solarRejectionPct !== null) {
      rows.push({
        id: 'solar-rejection',
        label: 'Penolakan / Refleksi Panas Surya',
        sublabel: 'Persentase radiasi surya yang ditahan atau dipantulkan',
        valA:
          metricsA.solarRejectionPct !== null
            ? `${Math.round(metricsA.solarRejectionPct)}%`
            : '—',
        valB:
          metricsB.solarRejectionPct !== null
            ? `${Math.round(metricsB.solarRejectionPct)}%`
            : '—',
        numA: metricsA.solarRejectionPct,
        numB: metricsB.solarRejectionPct,
        displayNumA: metricsA.solarRejectionPct,
        displayNumB: metricsB.solarRejectionPct,
        unit: '%',
        decimals: 0,
        prefer: 'higher',
      });
    }

    if (metricsA.vlt !== null || metricsB.vlt !== null) {
      rows.push({
        id: 'vlt',
        label: 'Transmisi Cahaya Alami (VLT)',
        sublabel: 'Lebih tinggi = potensi daylighting interior lebih besar',
        valA: metricsA.vlt !== null ? `${metricsA.vlt}%` : '—',
        valB: metricsB.vlt !== null ? `${metricsB.vlt}%` : '—',
        numA: metricsA.vlt,
        numB: metricsB.vlt,
        displayNumA: metricsA.vlt,
        displayNumB: metricsB.vlt,
        unit: '%',
        decimals: 0,
        prefer: 'higher',
      });

      rows.push({
        id: 'lsg',
        label: 'Rasio Selektivitas Cahaya-Panas (LSG)',
        sublabel: 'VLT / SHGC · > 1,25 menandakan kaca selektif spektral',
        valA: metricsA.lsg !== null ? metricsA.lsg.toFixed(2) : '—',
        valB: metricsB.lsg !== null ? metricsB.lsg.toFixed(2) : '—',
        numA: metricsA.lsg,
        numB: metricsB.lsg,
        displayNumA: metricsA.lsg,
        displayNumB: metricsB.lsg,
        decimals: 2,
        prefer: 'higher',
      });
    }

    if (metricsA.kSi !== null || metricsB.kSi !== null) {
      const kDispA = metricsA.kSi !== null ? toDisplayK(metricsA.kSi, unitSystem) : null;
      const kDispB = metricsB.kSi !== null ? toDisplayK(metricsB.kSi, unitSystem) : null;
      rows.push({
        id: 'k-value',
        label: 'Konduktivitas Termal (k)',
        sublabel: 'Lebih rendah = kemampuan insulasi material lebih tinggi',
        valA: kDispA !== null ? `${kDispA.toFixed(3)} ${lbl.kVal}` : '—',
        valB: kDispB !== null ? `${kDispB.toFixed(3)} ${lbl.kVal}` : '—',
        numA: metricsA.kSi,
        numB: metricsB.kSi,
        displayNumA: kDispA,
        displayNumB: kDispB,
        unit: lbl.kVal,
        decimals: 3,
        prefer: 'lower',
      });
    }

    if (metricsA.rLayerSi !== null || metricsB.rLayerSi !== null) {
      const rDispA = metricsA.rLayerSi !== null ? toDisplayR(metricsA.rLayerSi, unitSystem) : null;
      const rDispB = metricsB.rLayerSi !== null ? toDisplayR(metricsB.rLayerSi, unitSystem) : null;
      rows.push({
        id: 'r-value',
        label: 'Resistansi Termal (R-Value)',
        sublabel: 'Lebih tinggi = hambatan rambat panas lebih besar',
        valA: rDispA !== null ? `${rDispA.toFixed(2)} ${lbl.rVal}` : '—',
        valB: rDispB !== null ? `${rDispB.toFixed(2)} ${lbl.rVal}` : '—',
        numA: metricsA.rLayerSi,
        numB: metricsB.rLayerSi,
        displayNumA: rDispA,
        displayNumB: rDispB,
        unit: lbl.rVal,
        decimals: 2,
        prefer: 'higher',
      });
    }

    if (metricsA.alpha !== null || metricsB.alpha !== null) {
      rows.push({
        id: 'alpha',
        label: 'Absorptansi Surya Permukaan (α)',
        sublabel: 'Lebih rendah = permukaan atap lebih sejuk (cool roof)',
        valA: metricsA.alpha !== null ? metricsA.alpha.toFixed(2) : '—',
        valB: metricsB.alpha !== null ? metricsB.alpha.toFixed(2) : '—',
        numA: metricsA.alpha,
        numB: metricsB.alpha,
        displayNumA: metricsA.alpha,
        displayNumB: metricsB.alpha,
        decimals: 2,
        prefer: 'lower',
      });
    }

    if (metricsA.thickMm !== null || metricsB.thickMm !== null) {
      const tDispA =
        metricsA.thickMm !== null ? toDisplayThickness(metricsA.thickMm, unitSystem) : null;
      const tDispB =
        metricsB.thickMm !== null ? toDisplayThickness(metricsB.thickMm, unitSystem) : null;
      rows.push({
        id: 'thickness',
        label: 'Tebal Default Lapisan',
        valA: tDispA !== null ? `${tDispA} ${lbl.thickness}` : '—',
        valB: tDispB !== null ? `${tDispB} ${lbl.thickness}` : '—',
        numA: metricsA.thickMm,
        numB: metricsB.thickMm,
        displayNumA: tDispA,
        displayNumB: tDispB,
        unit: lbl.thickness,
        decimals: unitSystem === 'metric' ? 0 : 2,
      });
    }

    if (metricsA.surfaceMassSi !== null || metricsB.surfaceMassSi !== null) {
      const mDispA =
        metricsA.surfaceMassSi !== null ? toDisplayMass(metricsA.surfaceMassSi, unitSystem) : null;
      const mDispB =
        metricsB.surfaceMassSi !== null ? toDisplayMass(metricsB.surfaceMassSi, unitSystem) : null;
      rows.push({
        id: 'mass',
        label: 'Bobot / Massa Permukaan',
        valA: mDispA !== null ? `${Math.round(mDispA)} ${lbl.mass}` : '—',
        valB: mDispB !== null ? `${Math.round(mDispB)} ${lbl.mass}` : '—',
        numA: metricsA.surfaceMassSi,
        numB: metricsB.surfaceMassSi,
        displayNumA: mDispA,
        displayNumB: mDispB,
        unit: lbl.mass,
        decimals: 0,
      });
    }

    return rows;
  }, [itemA, itemB, metricsA, metricsB, unitSystem, lbl, fluxDecimals]);

  // Executive design summary comparing total unit heat gain & U-value
  const designVerdict = useMemo(() => {
    if (!itemA || !itemB || !metricsA || !metricsB) return null;

    const uEval = evaluateWinner(metricsA.uSi, metricsB.uSi, 'lower', 0.01);
    const gainEval = evaluateWinner(metricsA.totalUnitGainSi, metricsB.totalUnitGainSi, 'lower', 0.2);

    const betterItem =
      gainEval.winner === 'A'
        ? { slot: 'A' as const, item: itemA }
        : gainEval.winner === 'B'
        ? { slot: 'B' as const, item: itemB }
        : uEval.winner === 'A'
        ? { slot: 'A' as const, item: itemA }
        : uEval.winner === 'B'
        ? { slot: 'B' as const, item: itemB }
        : null;

    const fluxSavingSi = Math.abs(metricsB.totalUnitGainSi - metricsA.totalUnitGainSi);
    const higherFluxSi = Math.max(metricsA.totalUnitGainSi, metricsB.totalUnitGainSi);
    const fluxSavingPct = higherFluxSi > 0 ? (fluxSavingSi / higherFluxSi) * 100 : 0;

    return {
      betterItem,
      uWinner: uEval.winner,
      fluxSavingDisp: toDisplayFlux(fluxSavingSi, unitSystem),
      fluxSavingPct,
    };
  }, [itemA, itemB, metricsA, metricsB, unitSystem]);

  const renderSlotHeader = (
    slot: 'A' | 'B',
    item: MaterialDbItem | null,
    heat: ReturnType<typeof evaluateThermalHeat> | null
  ) => {
    const isA = slot === 'A';
    const accentBg = isA ? '#1F5C46' : '#B45309';
    const accentBorder = isA
      ? 'border-[#1F5C46]/35 dark:border-[#34D399]/35'
      : 'border-[#B45309]/35 dark:border-[#FBBF24]/35';
    const accentText = isA
      ? 'text-[#1F5C46] dark:text-[#34D399]'
      : 'text-[#B45309] dark:text-[#FBBF24]';
    const otherId = isA ? itemB?.id : itemA?.id;

    return (
      <div
        className={`rounded-lg border p-3.5 space-y-2.5 bg-white dark:bg-[#141A17] ${
          item ? accentBorder : 'border-dashed border-[#D8D5CD] dark:border-[#2A352F]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <span
              className="w-5 h-5 rounded text-white text-[11px] font-mono-data font-semibold flex items-center justify-center shrink-0 mt-0.5"
              style={{ backgroundColor: accentBg }}
            >
              {slot}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                <span className={`font-semibold ${accentText}`}>
                  Material {slot}
                </span>
                {item && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{getCategoryLabel(item)}</span>
                  </>
                )}
              </div>
              {item ? (
                <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug truncate mt-0.5">
                  {item.name}
                </p>
              ) : (
                <p className="text-xs text-[#647068] dark:text-[#8E9B93] mt-0.5">
                  Pilih dari daftar atau klik tombol Banding pada kartu material
                </p>
              )}
            </div>
          </div>

          {item && (
            <button
              type="button"
              onClick={() => onSelectSlot(slot, null)}
              aria-label={`Hapus Material ${slot} dari perbandingan`}
              className="p-1 rounded text-[#647068] hover:text-[#171B18] dark:hover:text-[#EEF1EF] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Direct Selector Dropdown */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={`Pilih Material ${slot} untuk perbandingan`}
            value={item?.id ?? ''}
            onChange={(e) => {
              const found = allMaterials.find((m) => m.id === e.target.value) || null;
              onSelectSlot(slot, found);
            }}
            className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF] focus:outline-none focus:border-[#1F5C46] dark:focus:border-[#34D399]"
          >
            <option value="">— Pilih Material {slot} —</option>
            {groupedOptions.map((grp) => (
              <optgroup key={grp.key} label={grp.label}>
                {grp.items.map((opt) => (
                  <option key={opt.id} value={opt.id} disabled={opt.id === otherId}>
                    {opt.name}
                    {opt.id === otherId ? ' (dipilih di slot lain)' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          {item && (
            <button
              type="button"
              onClick={() => onApplyMaterial(item)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isA
                  ? 'bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411]'
                  : 'border border-[#B45309] dark:border-[#FBBF24] text-[#92400E] dark:text-[#FBBF24] hover:bg-[#B45309]/10'
              }`}
            >
              <Plus className="w-3 h-3" />
              <span>{getApplyLabel(item, activeModule)}</span>
            </button>
          )}
        </div>

        {/* Clean Unboxed Metadata Line */}
        {item && heat && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
            <span className="truncate">{item.subtitle}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-medium whitespace-nowrap ${heat.textClass}`}>
              Kinerja U-Value: {heat.tierLabel}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-[#1F5C46]/30 dark:border-[#34D399]/30 bg-[#F7F6F3] dark:bg-[#0D110F] p-4 space-y-4">
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E0D9] dark:border-[#222B26]">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            <Scale className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Perbandingan Cepat Material (A vs B)</span>
          </div>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Acuan radiasi surya: {activeCityName} · Tampak {activeFacadeName} (SF{' '}
            <span className="font-mono-data tabular-nums">
              {toDisplayFlux(activeFacadeSfSi, unitSystem).toFixed(0)} {lbl.flux}
            </span>
            ) · Atap (SF{' '}
            <span className="font-mono-data tabular-nums">
              {toDisplayFlux(activeRoofSfSi, unitSystem).toFixed(0)} {lbl.flux}
            </span>
            )
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(!itemA || !itemB) && (
            <button
              type="button"
              onClick={onPickQuickPair}
              className="px-2.5 py-1.5 rounded-md border border-[#1F5C46]/40 dark:border-[#34D399]/40 bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#1F5C46] dark:text-[#34D399] hover:border-[#1F5C46] dark:hover:border-[#34D399] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Isi Contoh Pasangan
            </button>
          )}

          {itemA && itemB && (
            <button
              type="button"
              onClick={onSwap}
              className="px-2.5 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="w-3 h-3 text-[#1F5C46] dark:text-[#34D399]" />
              <span>Tukar A ↔ B</span>
            </button>
          )}

          {(itemA || itemB) && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-2.5 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] text-[11px] font-medium text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-[#EEF1EF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kosongkan
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel perbandingan cepat"
            className="p-1.5 rounded-md text-[#647068] hover:text-[#171B18] dark:hover:text-[#EEF1EF] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Dual Slot Selectors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {renderSlotHeader('A', itemA, heatA)}
        {renderSlotHeader('B', itemB, heatB)}
      </div>

      {/* Cross-Category Clarification */}
      {isCrossCategory && (
        <p className="text-[11px] text-[#647068] dark:text-[#96A39B] px-1">
          Catatan: Material A dan B berasal dari kategori berbeda. Parameter spesifik kategori (seperti SC pada kaca atau k/R pada dinding) ditampilkan sebagai &ldquo;—&rdquo; jika tidak berlaku.
        </p>
      )}

      {/* Side-by-Side Comparative Properties Table */}
      {itemA && itemB && metricsA && metricsB ? (
        <div className="space-y-3">
          <div className="rounded-lg border border-[#E2E0D9] dark:border-[#222B26] bg-white dark:bg-[#141A17] overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-[#E2E0D9] dark:border-[#222B26] bg-[#F7F6F3] dark:bg-[#111714] text-[11px] font-semibold text-[#515C55] dark:text-[#A4B0A9]">
                  <th className="py-2.5 px-3.5 w-[36%]">Properti Termal</th>
                  <th className="py-2.5 px-3 text-right w-[21%] text-[#1F5C46] dark:text-[#34D399]">
                    Material A
                  </th>
                  <th className="py-2.5 px-3 text-right w-[21%] text-[#B45309] dark:text-[#FBBF24]">
                    Material B
                  </th>
                  <th className="py-2.5 px-3.5 text-right w-[22%]">Selisih (B − A)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE3] dark:divide-[#1F2722] text-xs">
                {comparisonRows.map((row) => {
                  const evalRes = row.prefer
                    ? evaluateWinner(row.numA, row.numB, row.prefer)
                    : { winner: 'na' as Winner, delta: null, pctDiff: null };

                  const dispDelta =
                    row.displayNumA !== undefined &&
                    row.displayNumA !== null &&
                    row.displayNumB !== undefined &&
                    row.displayNumB !== null
                      ? row.displayNumB - row.displayNumA
                      : null;

                  const maxBar =
                    row.showBars && row.numA !== null && row.numB !== null
                      ? Math.max(row.numA, row.numB, 0.01)
                      : 1;

                  const barPctA =
                    row.showBars && row.numA !== null
                      ? Math.max(8, Math.min(100, (row.numA / maxBar) * 100))
                      : 0;
                  const barPctB =
                    row.showBars && row.numB !== null
                      ? Math.max(8, Math.min(100, (row.numB / maxBar) * 100))
                      : 0;

                  const deltaLabel =
                    dispDelta !== null
                      ? `${formatSigned(dispDelta, row.decimals ?? 2)}${
                          row.unit ? ` ${row.unit}` : ''
                        }`
                      : '—';

                  const winnerText =
                    evalRes.winner === 'A'
                      ? 'A lebih unggul'
                      : evalRes.winner === 'B'
                      ? 'B lebih unggul'
                      : evalRes.winner === 'tie'
                      ? 'Setara'
                      : '';

                  return (
                    <tr
                      key={row.id}
                      className={`transition-colors hover:bg-[#FAF9F6] dark:hover:bg-[#171E1B] ${
                        row.highlight ? 'bg-[#FCFCFA] dark:bg-[#141B18]' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3.5 align-top">
                        <div className="font-medium text-[#171B18] dark:text-[#EEF1EF] leading-snug">
                          {row.label}
                        </div>
                        {row.sublabel && (
                          <div className="text-[10.5px] text-[#647068] dark:text-[#8E9B93] leading-snug mt-0.5">
                            {row.sublabel}
                          </div>
                        )}
                      </td>

                      {/* Value A */}
                      <td className="py-2.5 px-3 text-right align-top">
                        <div
                          className={`font-mono-data tabular-nums font-semibold ${
                            evalRes.winner === 'A'
                              ? 'text-[#1F5C46] dark:text-[#34D399]'
                              : 'text-[#171B18] dark:text-[#EEF1EF]'
                          }`}
                        >
                          {row.valA}
                        </div>
                        {row.showBars && row.numA !== null && (
                          <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#ECEAE3] dark:bg-[#222B26] overflow-hidden flex justify-end">
                            <div
                              className="h-full rounded-full bg-[#1F5C46] dark:bg-[#34D399]"
                              style={{ width: `${barPctA}%` }}
                            />
                          </div>
                        )}
                      </td>

                      {/* Value B */}
                      <td className="py-2.5 px-3 text-right align-top">
                        <div
                          className={`font-mono-data tabular-nums font-semibold ${
                            evalRes.winner === 'B'
                              ? 'text-[#1F5C46] dark:text-[#34D399]'
                              : 'text-[#171B18] dark:text-[#EEF1EF]'
                          }`}
                        >
                          {row.valB}
                        </div>
                        {row.showBars && row.numB !== null && (
                          <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#ECEAE3] dark:bg-[#222B26] overflow-hidden flex justify-end">
                            <div
                              className="h-full rounded-full bg-[#B45309] dark:bg-[#FBBF24]"
                              style={{ width: `${barPctB}%` }}
                            />
                          </div>
                        )}
                      </td>

                      {/* Delta & Accessible Winner Text */}
                      <td className="py-2.5 px-3.5 text-right align-top">
                        <div className="font-mono-data tabular-nums text-[11.5px] font-medium text-[#39433D] dark:text-[#C5D0C9]">
                          {deltaLabel}
                          {evalRes.pctDiff !== null && Math.abs(evalRes.pctDiff) >= 0.5 && (
                            <span className="text-[#647068] dark:text-[#8E9B93]">
                              {' '}
                              ({formatSigned(evalRes.pctDiff, 0)}%)
                            </span>
                          )}
                        </div>
                        {winnerText && (
                          <div
                            className={`text-[10.5px] font-medium mt-0.5 ${
                              evalRes.winner === 'tie'
                                ? 'text-[#647068] dark:text-[#8E9B93]'
                                : evalRes.winner === 'A'
                                ? 'text-[#1F5C46] dark:text-[#34D399]'
                                : 'text-[#B45309] dark:text-[#FBBF24]'
                            }`}
                          >
                            {winnerText}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Design Decision Summary & Finalize Bar */}
          {designVerdict && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-start gap-2 text-xs text-[#39433D] dark:text-[#C5D0C9]">
                <Check className="w-4 h-4 text-[#1F5C46] dark:text-[#34D399] shrink-0 mt-0.5" />
                <span>
                  {designVerdict.betterItem ? (
                    <>
                      <strong className="text-[#171B18] dark:text-[#EEF1EF]">
                        Material {designVerdict.betterItem.slot} ({designVerdict.betterItem.item.name})
                      </strong>{' '}
                      menurunkan beban panas unit sebesar{' '}
                      <span className="font-mono-data tabular-nums font-semibold text-[#1F5C46] dark:text-[#34D399]">
                        {designVerdict.fluxSavingDisp.toFixed(fluxDecimals)} {lbl.flux}
                      </span>
                      {designVerdict.fluxSavingPct >= 1 && (
                        <>
                          {' '}
                          (hemat{' '}
                          <span className="font-mono-data tabular-nums font-semibold">
                            {Math.round(designVerdict.fluxSavingPct)}%
                          </span>
                          )
                        </>
                      )}{' '}
                      dibanding alternatifnya.
                    </>
                  ) : (
                    <>
                      Kedua material memiliki beban panas termal yang setara pada kondisi desain aktif.
                    </>
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onApplyMaterial(itemA)}
                  className="px-3 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  Pilih Material A
                </button>
                <button
                  type="button"
                  onClick={() => onApplyMaterial(itemB)}
                  className="px-3 py-1.5 rounded-lg border border-[#B45309] dark:border-[#FBBF24] text-[#92400E] dark:text-[#FBBF24] hover:bg-[#B45309]/10 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  Pilih Material B
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-[#D8D5CD] dark:border-[#2A352F] bg-white/70 dark:bg-[#141A17]/70 px-4 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#647068] dark:text-[#8E9B93]">
          <span>
            {itemA || itemB
              ? 'Pilih satu material lagi (klik tombol Banding pada kartu atau gunakan dropdown di atas) untuk menampilkan tabel perbandingan U-value, SC, dan perolehan panas surya.'
              : 'Pilih 2 material dari katalog di bawah untuk membandingkan U-value, Shading Coefficient (SC), dan perolehan panas surya secara berdampingan.'}
          </span>
          <button
            type="button"
            onClick={onPickQuickPair}
            className="px-3 py-1.5 rounded-md border border-[#1F5C46] dark:border-[#34D399] text-[#1F5C46] dark:text-[#34D399] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            Muat Contoh Perbandingan
          </button>
        </div>
      )}
    </div>
  );
};
