import React from 'react';
import { ArrowRight, Compass, Sliders, Sun, ThermometerSun } from 'lucide-react';
import {
  getUnitLabels,
  toDisplayArea,
  toDisplayDeltaT,
  toDisplayFlux,
  toDisplayU,
  type UnitSystem,
} from '../utils/units';
import type { DirectionKey, LabModule } from './GreenBuildingLab';

export interface OttvInsightRow {
  key: DirectionKey;
  name: string;
  short: string;
  cfg: {
    areaM2: number;
    wwrPct: number;
    shadingIdx: number;
    paintIdx: number;
    hasSri: boolean;
  };
  glass: {
    name: string;
    uf: number;
    sck: number;
    lt: number;
  };
  shading: {
    name: string;
    sceff: number;
  };
  ufSys: number;
  alphaEff: number;
  uw: number;
  tdek: number;
  sf: number;
  cw: number;
  cg: number;
  rg: number;
  tot: number;
  pass: boolean;
}

interface OttvRightInsightsPanelProps {
  rows: OttvInsightRow[];
  activeRow: OttvInsightRow;
  maxRow: OttvInsightRow;
  ottvAvgSi: number;
  ottvTargetSi: number;
  totalAreaM2: number;
  deltaTGlassSi: number;
  typologyShortName: string;
  cityName: string;
  scenarioLabel: string;
  unitSystem: UnitSystem;
  onSelectDirection: (dir: DirectionKey) => void;
  onOptimizeCriticalFacade: (dir: DirectionKey, nextWwr: number, nextShadingIdx: number) => void;
  onApplyReflectiveWall: (dir: DirectionKey) => void;
  onNavigateModule: (mod: LabModule) => void;
}

const COMPASS_ORDER: DirectionKey[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const COMPASS_META: Record<DirectionKey, { name: string; short: string }> = {
  N: { name: 'Utara', short: 'U' },
  NE: { name: 'Timur Laut', short: 'TL' },
  E: { name: 'Timur', short: 'T' },
  SE: { name: 'Tenggara', short: 'TGR' },
  S: { name: 'Selatan', short: 'S' },
  SW: { name: 'Barat Daya', short: 'BD' },
  W: { name: 'Barat', short: 'B' },
  NW: { name: 'Barat Laut', short: 'BL' },
};

export const OttvRightInsightsPanel: React.FC<OttvRightInsightsPanelProps> = ({
  rows,
  activeRow,
  maxRow,
  ottvAvgSi,
  ottvTargetSi,
  totalAreaM2,
  deltaTGlassSi,
  typologyShortName,
  cityName,
  scenarioLabel,
  unitSystem,
  onSelectDirection,
  onOptimizeCriticalFacade,
  onApplyReflectiveWall,
  onNavigateModule,
}) => {
  const lbl = getUnitLabels(unitSystem);
  const fluxDec = unitSystem === 'metric' ? 1 : 2;
  const activeSafeTot = Math.max(0.01, activeRow.tot);
  const cwShare = (activeRow.cw / activeSafeTot) * 100;
  const cgShare = (activeRow.cg / activeSafeTot) * 100;
  const rgShare = (activeRow.rg / activeSafeTot) * 100;

  // Glazing optical-thermal balance (SHGC_eff & Light-to-Solar Gain Ratio)
  const scTotal = activeRow.glass.sck * activeRow.shading.sceff;
  const shgcEff = Math.max(0.05, scTotal * 0.87);
  const vltRatio = Math.max(0.05, activeRow.glass.lt / 100);
  const lsgRatio = vltRatio / shgcEff;
  const lsgStatus =
    lsgRatio >= 1.25
      ? { text: 'Selektif optimal', tone: 'text-[#1E5643] dark:text-[#34D399]' }
      : lsgRatio >= 0.9
      ? { text: 'Seimbang', tone: 'text-[#0E7490] dark:text-[#38BDF8]' }
      : { text: 'Dominan panas', tone: 'text-[#B85D38] dark:text-[#F09A79]' };

  // Envelope geometry & cooling load conversion (1 TR = 3.517 kW, 1 PK ≈ 2.64 kW cooling)
  const activeRows = rows.filter((r) => r.cfg.areaM2 > 0);
  const totalGlassAreaM2 = activeRows.reduce(
    (sum, r) => sum + r.cfg.areaM2 * (r.cfg.wwrPct / 100),
    0
  );
  const totalOpaqueAreaM2 = Math.max(0, totalAreaM2 - totalGlassAreaM2);
  const weightedWwrPct = totalAreaM2 > 0 ? (totalGlassAreaM2 / totalAreaM2) * 100 : 0;

  const activeFacadeKw = (activeRow.tot * Math.max(0, activeRow.cfg.areaM2)) / 1000;
  const totalEnvelopeKw =
    activeRows.reduce((sum, r) => sum + r.tot * r.cfg.areaM2, 0) / 1000;
  const totalEnvelopeTr = totalEnvelopeKw / 3.517;
  const totalEnvelopePk = totalEnvelopeKw / 2.64;
  const marginSi = ottvTargetSi - ottvAvgSi;

  // Polar compass geometry (strictly keyed by each unique compass axis)
  const orderedCompassEntries = COMPASS_ORDER.map((dirKey) => {
    const matched = rows.find((r) => r.key === dirKey);
    const meta = COMPASS_META[dirKey];
    return {
      dirKey,
      name: matched?.name || meta.name,
      short: matched?.short || meta.short,
      row: matched || null,
    };
  });
  const maxValInCompass = Math.max(
    ottvTargetSi * 1.25,
    ...orderedCompassEntries.map((e) => (e.row ? e.row.tot : 0))
  );
  const cx = 112;
  const cy = 112;
  const maxR = 76;
  const targetRadius = Math.min(maxR, (ottvTargetSi / maxValInCompass) * maxR);

  const compassPoints = orderedCompassEntries.map((entry, idx) => {
    const angleRad = ((idx * 45 - 90) * Math.PI) / 180;
    const isOff = !entry.row || entry.row.cfg.areaM2 <= 0;
    const totVal = entry.row ? entry.row.tot : 0;
    const radius = isOff ? 6 : Math.min(maxR, (totVal / maxValInCompass) * maxR);
    const x = cx + Math.cos(angleRad) * radius;
    const y = cy + Math.sin(angleRad) * radius;
    const labelX = cx + Math.cos(angleRad) * (maxR + 18);
    const labelY = cy + Math.sin(angleRad) * (maxR + 18);
    return {
      dirKey: entry.dirKey,
      name: entry.name,
      short: entry.short,
      row: entry.row,
      x,
      y,
      labelX,
      labelY,
      isOff,
    };
  });

  const polygonPath = compassPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ') + ' Z';

  // Optimization simulation 1: Critical orientation shading + WWR cap
  const nextCriticalWwr = Math.min(maxRow.cfg.wwrPct, 25);
  const nextCriticalShadingIdx = Math.max(maxRow.cfg.shadingIdx, 4); // Kisi peneduh kinerja tinggi (0.34)
  const targetShadingSceff = nextCriticalShadingIdx === 4 ? 0.34 : maxRow.shading.sceff;
  const simCritWwrFrac = nextCriticalWwr / 100;
  const simCritCw = maxRow.alphaEff * maxRow.uw * (1 - simCritWwrFrac) * maxRow.tdek;
  const simCritCg = maxRow.ufSys * simCritWwrFrac * deltaTGlassSi;
  const simCritRg = maxRow.glass.sck * targetShadingSceff * simCritWwrFrac * maxRow.sf;
  const simCritTot = simCritCw + simCritCg + simCritRg;
  const critDropSi = Math.max(0, maxRow.tot - simCritTot);
  const canOptimizeCritical =
    critDropSi >= 0.4 &&
    (maxRow.cfg.wwrPct > 25 || maxRow.cfg.shadingIdx < 4);

  // Optimization simulation 2: Reflective paint + SRI on active orientation
  const targetAlpha = 0.25 * 0.85; // Putih kilap (0.25) + SRI coating factor
  const simWallCw = targetAlpha * activeRow.uw * (1 - activeRow.cfg.wwrPct / 100) * activeRow.tdek;
  const wallDropSi = Math.max(0, activeRow.cw - simWallCw);
  const canOptimizeWall = wallDropSi >= 0.3 && (activeRow.cfg.paintIdx !== 7 || !activeRow.cfg.hasSri);

  const wwrFrac = activeRow.cfg.wwrPct / 100;

  return (
    <div className="space-y-6">
      {/* ====================================================================
          CARD 1: LIVE FORMULA DECOMPOSITION & OPTICAL-THERMAL BALANCE
         ==================================================================== */}
      <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEAE3] dark:border-[#222B26] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[#1E5643] dark:text-[#34D399]">
              <ThermometerSun className="w-3.5 h-3.5" />
              <span>Bedah Rumus SNI 6389:2020 · Tampak {activeRow.name} ({activeRow.short})</span>
            </div>
            <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
              Substitusi numerik langsung komponen perpindahan panas dan keseimbangan pencahayaan kaca aktif.
            </p>
          </div>
          <div className="text-right">
            <p
              className={`font-mono-data tabular-nums text-lg font-semibold ${
                activeRow.pass
                  ? 'text-[#1E5643] dark:text-[#34D399]'
                  : 'text-[#B85D38] dark:text-[#F09A79]'
              }`}
            >
              {toDisplayFlux(activeRow.tot, unitSystem).toFixed(fluxDec)} {lbl.flux}
            </p>
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              {activeRow.pass ? 'Memenuhi batas' : 'Melebihi batas'} {toDisplayFlux(ottvTargetSi, unitSystem).toFixed(fluxDec)} {lbl.flux}
            </p>
          </div>
        </div>

        {/* 3 Live Substituted Formula Rows */}
        <div className="space-y-3.5">
          {[
            {
              title: '1. Konduksi Dinding Masif',
              formula: `α ${activeRow.alphaEff.toFixed(2)} × Uw ${toDisplayU(activeRow.uw, unitSystem).toFixed(2)} × (1−${wwrFrac.toFixed(2)}) × TDEk ${toDisplayDeltaT(activeRow.tdek, unitSystem).toFixed(0)}`,
              value: toDisplayFlux(activeRow.cw, unitSystem).toFixed(fluxDec),
              share: cwShare,
              barColor: 'bg-[#1E5643] dark:bg-[#34D399]',
              valColor: 'text-[#1E5643] dark:text-[#6EE7B7]',
            },
            {
              title: '2. Konduksi Jendela & Kusen',
              formula: `Uf ${toDisplayU(activeRow.ufSys, unitSystem).toFixed(2)} × WWR ${wwrFrac.toFixed(2)} × ΔT ${toDisplayDeltaT(deltaTGlassSi, unitSystem).toFixed(1)}`,
              value: toDisplayFlux(activeRow.cg, unitSystem).toFixed(fluxDec),
              share: cgShare,
              barColor: 'bg-[#0E7490] dark:bg-[#38BDF8]',
              valColor: 'text-[#0E7490] dark:text-[#38BDF8]',
            },
            {
              title: '3. Radiasi Surya Langsung Kaca',
              formula: `SCk ${activeRow.glass.sck.toFixed(2)} × SCeff ${activeRow.shading.sceff.toFixed(2)} × WWR ${wwrFrac.toFixed(2)} × SF ${toDisplayFlux(activeRow.sf, unitSystem).toFixed(0)}`,
              value: toDisplayFlux(activeRow.rg, unitSystem).toFixed(fluxDec),
              share: rgShare,
              barColor: 'bg-[#B85D38] dark:bg-[#F09A79]',
              valColor: 'text-[#B85D38] dark:text-[#F09A79]',
            },
          ].map((term) => (
            <div key={term.title} className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                    {term.title}
                  </span>
                  <span className="block sm:inline sm:ml-2 font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                    {term.formula}
                  </span>
                </div>
                <div className="font-mono-data tabular-nums whitespace-nowrap">
                  <span className={`font-semibold ${term.valColor}`}>
                    {term.value} {lbl.flux}
                  </span>
                  <span className="text-[11px] text-[#647068] dark:text-[#8E9B93] ml-1.5">
                    ({Math.round(term.share)}%)
                  </span>
                </div>
              </div>
              <div className="h-2 rounded-full bg-[#F1EFEA] dark:bg-[#1D2521] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${term.barColor}`}
                  style={{ width: `${Math.min(100, Math.max(2, term.share))}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* 4-Metric Optical & Cooling Load Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#ECEAE3] dark:border-[#222B26]">
          <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#0F1412] border border-[#E4DFD5] dark:border-[#222B26] p-3">
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">SHGC Efektif</p>
            <p className="font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
              {shgcEff.toFixed(2)}
            </p>
            <p className="text-[10px] font-mono-data text-[#647068] dark:text-[#8E9B93] mt-0.5">
              SCtot {scTotal.toFixed(2)} · VLT {activeRow.glass.lt}%
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#0F1412] border border-[#E4DFD5] dark:border-[#222B26] p-3">
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Rasio LSG (VLT/SHGC)</p>
            <p className={`font-mono-data tabular-nums text-base font-semibold mt-0.5 ${lsgStatus.tone}`}>
              {lsgRatio.toFixed(2)}
            </p>
            <p className="text-[10px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
              {lsgStatus.text}
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#0F1412] border border-[#E4DFD5] dark:border-[#222B26] p-3">
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Panas Tampak {activeRow.short}
            </p>
            <p className="font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
              {activeFacadeKw.toFixed(2)} <span className="text-xs font-normal">kW</span>
            </p>
            <p className="text-[10px] font-mono-data text-[#647068] dark:text-[#8E9B93] mt-0.5">
              Luas {toDisplayArea(activeRow.cfg.areaM2, unitSystem)} {lbl.area}
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#0F1412] border border-[#E4DFD5] dark:border-[#222B26] p-3">
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Beban AC Selubung</p>
            <p className="font-mono-data tabular-nums text-base font-semibold text-[#1E5643] dark:text-[#34D399] mt-0.5">
              {totalEnvelopeKw.toFixed(1)} <span className="text-xs font-normal">kW</span>
            </p>
            <p className="text-[10px] font-mono-data text-[#647068] dark:text-[#8E9B93] mt-0.5">
              ≈ {totalEnvelopeTr.toFixed(1)} TR · {Math.ceil(totalEnvelopePk)} PK
            </p>
          </div>
        </div>
      </div>

      {/* ====================================================================
          CARD 2: INTERACTIVE 8-DIRECTION POLAR COMPASS & ENVELOPE BALANCE
         ==================================================================== */}
      <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEAE3] dark:border-[#222B26] pb-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
            <Compass className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
            <span>Peta Polar Orientasi 8 Arah &amp; Neraca Selubung Bangunan</span>
          </div>
          <span className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
            Klik titik arah untuk menyunting tampak
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          {/* Interactive Solar-OTTV Polar Radar SVG */}
          <div className="md:col-span-5 flex flex-col items-center">
            <svg
              viewBox="0 0 224 224"
              className="w-full max-w-[230px] h-auto select-none"
              role="img"
              aria-label="Diagram polar OTTV 8 arah mata angin"
            >
              {/* Concentric grid rings */}
              {[0.35, 0.7, 1].map((ratio) => (
                <circle
                  key={ratio}
                  cx={cx}
                  cy={cy}
                  r={maxR * ratio}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="0.8"
                  className="text-[#E4DFD5] dark:text-[#26312C]"
                />
              ))}

              {/* Target SNI dashed ring */}
              <circle
                cx={cx}
                cy={cy}
                r={targetRadius}
                fill="none"
                stroke="#B85D38"
                strokeWidth="1.25"
                strokeDasharray="4 3"
              />

              {/* Radial axis spokes */}
              {COMPASS_ORDER.map((dirKey, idx) => {
                const angleRad = ((idx * 45 - 90) * Math.PI) / 180;
                const x2 = cx + Math.cos(angleRad) * maxR;
                const y2 = cy + Math.sin(angleRad) * maxR;
                return (
                  <line
                    key={`spoke-${dirKey}`}
                    x1={cx}
                    y1={cy}
                    x2={x2}
                    y2={y2}
                    stroke="currentColor"
                    strokeWidth="0.75"
                    className="text-[#E4DFD5] dark:text-[#26312C]"
                  />
                );
              })}

              {/* OTTV Polygon */}
              <path
                d={polygonPath}
                fill="rgba(30, 86, 67, 0.16)"
                stroke="#1E5643"
                strokeWidth="1.75"
                className="dark:fill-[#34D399]/18 dark:stroke-[#34D399]"
              />

              {/* Interactive Compass Nodes */}
              {compassPoints.map(({ dirKey, name, short, row, x, y, labelX, labelY, isOff }) => {
                const isSelected = Boolean(row && row.key === activeRow.key);
                const nodeFill = isOff
                  ? '#9AA59F'
                  : row?.pass
                  ? '#1E5643'
                  : '#B85D38';
                return (
                  <g
                    key={`node-${dirKey}`}
                    onClick={() => {
                      if (row) onSelectDirection(row.key);
                    }}
                    className={row ? 'cursor-pointer group' : 'opacity-60'}
                  >
                    <title>
                      {row
                        ? `${name} (${short}): ${toDisplayFlux(row.tot, unitSystem).toFixed(fluxDec)} ${lbl.flux}`
                        : `${name} (${short}): Nonaktif`}
                    </title>
                    {isSelected && (
                      <circle
                        cx={x}
                        cy={y}
                        r={8}
                        fill="none"
                        stroke={nodeFill}
                        strokeWidth="1.5"
                        opacity="0.45"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 4.8 : 3.5}
                      fill={nodeFill}
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                    <text
                      x={labelX}
                      y={labelY + 3.5}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="JetBrains Mono"
                      fontWeight={isSelected ? '700' : '500'}
                      className={
                        isSelected
                          ? 'fill-[#1E5643] dark:fill-[#34D399]'
                          : 'fill-[#515C55] dark:fill-[#96A39B] group-hover:fill-[#171B18] dark:group-hover:fill-white'
                      }
                    >
                      {short}
                    </text>
                  </g>
                );
              })}
            </svg>
            <p className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93] text-center">
              Lingkaran putus-putus = Batas {toDisplayFlux(ottvTargetSi, unitSystem).toFixed(fluxDec)} {lbl.flux}
            </p>
          </div>

          {/* Envelope Geometry & Compliance Summary Table */}
          <div className="md:col-span-7 divide-y divide-[#ECEAE3] dark:divide-[#222B26] text-xs">
            {[
              {
                label: 'Total Luas Selubung Aktif (ΣA)',
                value: `${toDisplayArea(totalAreaM2, unitSystem).toLocaleString('id-ID')} ${lbl.area}`,
                tone: 'text-[#171B18] dark:text-[#EEF1EF]',
              },
              {
                label: 'Total Bukaan Kaca & WWR Terbobot',
                value: `${toDisplayArea(totalGlassAreaM2, unitSystem).toLocaleString('id-ID')} ${lbl.area} (${weightedWwrPct.toFixed(1)}%)`,
                tone: 'text-[#0E7490] dark:text-[#38BDF8]',
              },
              {
                label: 'Total Dinding Masif (ΣA_dinding)',
                value: `${toDisplayArea(totalOpaqueAreaM2, unitSystem).toLocaleString('id-ID')} ${lbl.area}`,
                tone: 'text-[#171B18] dark:text-[#EEF1EF]',
              },
              {
                label: 'Total Perolehan Panas Selubung',
                value: `${totalEnvelopeKw.toFixed(2)} kW · ${totalEnvelopeTr.toFixed(1)} TR`,
                tone: 'text-[#171B18] dark:text-[#EEF1EF]',
              },
              {
                label: `Margin Kepatuhan (${typologyShortName})`,
                value:
                  marginSi >= 0
                    ? `Aman −${toDisplayFlux(marginSi, unitSystem).toFixed(fluxDec)} ${lbl.flux}`
                    : `Lebih +${toDisplayFlux(Math.abs(marginSi), unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
                tone:
                  marginSi >= 0
                    ? 'text-[#1E5643] dark:text-[#34D399]'
                    : 'text-[#B85D38] dark:text-[#F09A79]',
              },
              {
                label: 'Acuan Iklim & Skenario',
                value: `${cityName} · ${scenarioLabel}`,
                tone: 'text-[#515C55] dark:text-[#A4B0A9]',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <span className="text-[#515C55] dark:text-[#96A39B]">{item.label}</span>
                <span className={`font-mono-data tabular-nums font-semibold text-right ${item.tone}`}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ====================================================================
          CARD 3: SMART PASSIVE OPTIMIZATION RECOMMENDATIONS (1-CLICK APPLY)
         ==================================================================== */}
      <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEAE3] dark:border-[#222B26] pb-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
            <Sliders className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
            <span>Rekomendasi Optimasi Pasif &amp; Aksi Cepat Lintas Modul</span>
          </div>
          <span className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Terhitung otomatis dari konfigurasi aktif
          </span>
        </div>

        <div className="space-y-3">
          {/* Action 1: Critical Orientation Shading/WWR Optimization */}
          <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#0F1412] border border-[#E4DFD5] dark:border-[#222B26] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                Prioritas Orientasi Kritis: Tampak {maxRow.name} ({maxRow.short})
              </p>
              <p className="text-xs text-[#515C55] dark:text-[#96A39B] leading-relaxed">
                {canOptimizeCritical ? (
                  <>
                    Menerapkan kisi peneduh kinerja tinggi (SCeff 0,34) dan WWR {nextCriticalWwr}% pada tampak{' '}
                    {maxRow.name} diproyeksikan memangkas OTTV tampak ini sebesar{' '}
                    <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                      −{toDisplayFlux(critDropSi, unitSystem).toFixed(fluxDec)} {lbl.flux}
                    </span>
                    .
                  </>
                ) : (
                  <>
                    Tampak {maxRow.name} sudah menggunakan peneduh kinerja tinggi dan rasio bukaan terkendali ({maxRow.cfg.wwrPct}%). Pertimbangkan peningkatan spesifikasi kaca Low-E untuk margin tambahan.
                  </>
                )}
              </p>
            </div>
            {canOptimizeCritical && (
              <button
                type="button"
                onClick={() =>
                  onOptimizeCriticalFacade(
                    maxRow.key,
                    nextCriticalWwr,
                    nextCriticalShadingIdx
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Optimalkan {maxRow.short}
              </button>
            )}
          </div>

          {/* Action 2: Wall Reflectance Upgrade on Active Facade */}
          <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#0F1412] border border-[#E4DFD5] dark:border-[#222B26] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                Reflektansi Permukaan Dinding · Tampak {activeRow.name}
              </p>
              <p className="text-xs text-[#515C55] dark:text-[#96A39B] leading-relaxed">
                {canOptimizeWall ? (
                  <>
                    Beralih ke cat putih kilap reflektif (Tabel 2, α = 0,25) + lapisan SRI menurunkan komponen konduksi dinding tampak {activeRow.name} hingga{' '}
                    <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                      −{toDisplayFlux(wallDropSi, unitSystem).toFixed(fluxDec)} {lbl.flux}
                    </span>
                    .
                  </>
                ) : (
                  <>
                    Dinding tampak {activeRow.name} sudah memiliki absorptansi reflektif rendah (α efektif {activeRow.alphaEff.toFixed(2)}). Fokuskan efisiensi pada pengurangan Uw insulasi atau radiasi kaca.
                  </>
                )}
              </p>
            </div>
            {canOptimizeWall && (
              <button
                type="button"
                onClick={() => onApplyReflectiveWall(activeRow.key)}
                className="px-3.5 py-2 rounded-xl border border-[#1E5643] dark:border-[#34D399] text-[#1E5643] dark:text-[#34D399] hover:bg-[#1E5643] hover:text-white dark:hover:bg-[#34D399] dark:hover:text-[#0B1411] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Terapkan Cat SRI ({activeRow.short})
              </button>
            )}
          </div>

          {/* Action 3: Cross-Module Workflow Links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigateModule('daylight')}
              className="rounded-xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] hover:border-[#1E5643] dark:hover:border-[#34D399] p-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer group"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                  Uji Keseimbangan Daylight (sDA)
                </p>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate mt-0.5">
                  Sinkron otomatis WWR {weightedWwrPct.toFixed(0)}% &amp; VLT {activeRow.glass.lt}%
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-[#1E5643] dark:text-[#34D399] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateModule('solar')}
              className="rounded-xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] hover:border-[#1E5643] dark:hover:border-[#34D399] p-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer group"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-[#B85D38] dark:text-[#F09A79] shrink-0" />
                  <span>Hitung Offset Energi di PLTS</span>
                </p>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate mt-0.5">
                  Bandingkan produksi surya vs beban AC {totalEnvelopeKw.toFixed(1)} kW
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-[#1E5643] dark:text-[#34D399] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
