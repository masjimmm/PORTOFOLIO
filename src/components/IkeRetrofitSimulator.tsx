import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Undo2,
} from 'lucide-react';
import type { IkeCriteriaItem } from '../data/sniData';
import {
  evaluateIkeWhatIf,
  formatRupiahCompact,
  IKE_RETROFIT_CATALOG,
  recommendRetrofitsForTarget,
  type IkeBandResult,
} from '../utils/ikeRetrofits';
import {
  getUnitLabels,
  toDisplayCo2Ton,
  toDisplayIke,
  type UnitSystem,
} from '../utils/units';

interface IkeRetrofitSimulatorProps {
  criteria: IkeCriteriaItem;
  areaM2: number;
  tariffRpPerKwh: number;
  emissionFactorKgPerKwh: number;
  acKwh: number;
  lightKwh: number;
  equipKwh: number;
  utilKwh: number;
  unitSystem: UnitSystem;
  selectedIds?: string[];
  onSelectedIdsChange?: (next: string[]) => void;
  adoptionPct?: number;
  onAdoptionPctChange?: (next: number) => void;
  onCommitRetrofits: (nextLoads: {
    acKwh: number;
    lightKwh: number;
    equipKwh: number;
    utilKwh: number;
    appliedNames: string[];
  }) => void;
}

function getToneText(tone: IkeBandResult['tone']): string {
  if (tone === 'good') return 'text-[#1E5643] dark:text-[#34D399]';
  if (tone === 'info') return 'text-[#0E7490] dark:text-[#38BDF8]';
  if (tone === 'warn') return 'text-[#9A6316] dark:text-[#FBBF24]';
  return 'text-[#B85D38] dark:text-[#F09A79]';
}

export const IkeRetrofitSimulator: React.FC<IkeRetrofitSimulatorProps> = ({
  criteria,
  areaM2,
  tariffRpPerKwh,
  emissionFactorKgPerKwh,
  acKwh,
  lightKwh,
  equipKwh,
  utilKwh,
  unitSystem,
  selectedIds: controlledSelectedIds,
  onSelectedIdsChange,
  adoptionPct: controlledAdoptionPct,
  onAdoptionPctChange,
  onCommitRetrofits,
}) => {
  const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>([
    'led-lighting',
    'hvac-optimization',
  ]);
  const [internalAdoptionPct, setInternalAdoptionPct] = useState<number>(100);
  const selectedIds = controlledSelectedIds ?? internalSelectedIds;
  const adoptionPct = controlledAdoptionPct ?? internalAdoptionPct;

  const setSelectedIds = (updater: string[] | ((prev: string[]) => string[])) => {
    const next = typeof updater === 'function' ? updater(selectedIds) : updater;
    setInternalSelectedIds(next);
    onSelectedIdsChange?.(next);
  };

  const setAdoptionPct = (next: number) => {
    setInternalAdoptionPct(next);
    onAdoptionPctChange?.(next);
  };

  const [undoSnapshot, setUndoSnapshot] = useState<{
    acKwh: number;
    lightKwh: number;
    equipKwh: number;
    utilKwh: number;
  } | null>(null);

  const lbl = getUnitLabels(unitSystem);

  const inputMemo = useMemo(
    () => ({
      criteria,
      areaM2,
      tariffRpPerKwh,
      emissionFactorKgPerKwh,
      acKwh,
      lightKwh,
      equipKwh,
      utilKwh,
    }),
    [
      criteria,
      areaM2,
      tariffRpPerKwh,
      emissionFactorKgPerKwh,
      acKwh,
      lightKwh,
      equipKwh,
      utilKwh,
    ]
  );

  const sim = useMemo(
    () => evaluateIkeWhatIf(inputMemo, selectedIds, adoptionPct),
    [inputMemo, selectedIds, adoptionPct]
  );

  const toggleRetrofit = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const applyPreset = (preset: 'quick-win' | 'target' | 'deep' | 'clear') => {
    if (preset === 'clear') {
      setSelectedIds([]);
      return;
    }
    if (preset === 'quick-win') {
      setSelectedIds(['led-lighting', 'plug-load-mgmt', 'bas-scheduling']);
      return;
    }
    if (preset === 'deep') {
      setSelectedIds([
        'led-lighting',
        'hvac-optimization',
        'envelope-shading',
        'daylight-dimming',
        'vsd-utility',
        'rooftop-pv',
      ]);
      return;
    }
    setSelectedIds(recommendRetrofitsForTarget(inputMemo, adoptionPct));
  };

  const handleCommitToCalculator = () => {
    if (selectedIds.length === 0) return;
    setUndoSnapshot({ acKwh, lightKwh, equipKwh, utilKwh });

    // Distribute rooftop PV offset proportionally across load buckets so total IKE matches exactly
    const pvScale =
      sim.projected.grossKwhBeforePv > 0
        ? sim.projected.totalKwh / sim.projected.grossKwhBeforePv
        : 1;

    const appliedNames = IKE_RETROFIT_CATALOG.filter((r) => selectedIds.includes(r.id)).map(
      (r) => r.shortName
    );

    onCommitRetrofits({
      acKwh: Math.round(sim.projected.acKwh * pvScale),
      lightKwh: Math.round(sim.projected.lightKwh * pvScale),
      equipKwh: Math.round(sim.projected.equipKwh * pvScale),
      utilKwh: Math.round(sim.projected.utilKwh * pvScale),
      appliedNames,
    });
    setSelectedIds([]);
  };

  const handleUndoCommit = () => {
    if (!undoSnapshot) return;
    onCommitRetrofits({
      ...undoSnapshot,
      appliedNames: ['Baseline Dikembalikan'],
    });
    setUndoSnapshot(null);
  };

  // Dual-marker Permen ESDM 13/2012 SVG track math
  const trackMaxSi = Math.max(
    criteria.ce * 1.32,
    sim.baseline.ikeMonth * 1.12,
    sim.projected.ikeMonth * 1.12,
    6
  );
  const bx = 20;
  const bw = 560;
  const toX = (valSi: number) =>
    bx + (Math.min(Math.max(0, valSi), trackMaxSi) / trackMaxSi) * bw;

  const baseX = toX(sim.baseline.ikeMonth);
  const projX = toX(sim.projected.ikeMonth);
  const hasSavings = selectedIds.length > 0 && sim.delta.savedKwhMonth > 0.5;

  const subLoads = [
    {
      label: 'Tata Udara (AC)',
      base: sim.baseline.acKwh,
      proj: sim.projected.acKwh,
      color: 'bg-[#1F5C46] dark:bg-[#34D399]',
    },
    {
      label: 'Pencahayaan',
      base: sim.baseline.lightKwh,
      proj: sim.projected.lightKwh,
      color: 'bg-[#C98A2C] dark:bg-[#FBBF24]',
    },
    {
      label: 'Peralatan',
      base: sim.baseline.equipKwh,
      proj: sim.projected.equipKwh,
      color: 'bg-[#0E7490] dark:bg-[#38BDF8]',
    },
    {
      label: 'Utilitas',
      base: sim.baseline.utilKwh,
      proj: sim.projected.utilKwh,
      color: 'bg-[#7A6A58] dark:bg-[#A89B8C]',
    },
  ];
  const maxSubLoad = Math.max(1, ...subLoads.map((s) => s.base));

  return (
    <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-5">
      {/* Header & Quick Presets */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEAE3] dark:border-[#222B26] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            <SlidersHorizontal className="w-4 h-4 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Simulator &ldquo;What-If&rdquo; Retrofit Energi IKE</span>
          </div>
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Aktifkan kombinasi retrofit di bawah untuk memproyeksikan penurunan IKE terhadap target{' '}
            <span className="font-mono-data text-[#171B18] dark:text-[#EEF1EF]">
              Efisien ≤ {toDisplayIke(criteria.ef, unitSystem).toFixed(2)} {lbl.ikeMonth}
            </span>{' '}
            ({criteria.name}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('quick-win')}
            className="px-2.5 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Quick Win
          </button>
          <button
            type="button"
            onClick={() => applyPreset('target')}
            className="px-2.5 py-1.5 rounded-md border border-[#1F5C46]/50 dark:border-[#34D399]/50 bg-[#EDF6F2] dark:bg-[#152821] text-[11px] font-medium text-[#1F5C46] dark:text-[#34D399] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Target className="w-3 h-3" />
            <span>Capai Target Efisien</span>
          </button>
          <button
            type="button"
            onClick={() => applyPreset('deep')}
            className="px-2.5 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Deep Retrofit
          </button>
          <button
            type="button"
            onClick={() => applyPreset('clear')}
            disabled={selectedIds.length === 0}
            className="px-2.5 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] text-[11px] font-medium text-[#647068] dark:text-[#8E9B93] hover:text-[#9E4A2A] dark:hover:text-[#F09A79] disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Undo banner if user just committed a retrofit */}
      {undoSnapshot && (
        <div className="px-3.5 py-2.5 rounded-lg border border-[#1F5C46]/35 dark:border-[#34D399]/35 bg-[#EDF6F2] dark:bg-[#152821] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#1F5C46] dark:text-[#6EE7B7]">
            Beban hasil retrofit telah diterapkan ke kalkulator IKE utama.
          </span>
          <button
            type="button"
            onClick={handleUndoCommit}
            className="px-2.5 py-1 rounded-md border border-[#1F5C46] dark:border-[#34D399] text-[#1F5C46] dark:text-[#34D399] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Undo2 className="w-3 h-3" />
            <span>Kembalikan Baseline</span>
          </button>
        </div>
      )}

      {/* KPI Projection Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-4 border-b border-[#ECEAE3] dark:border-[#222B26]">
        <div>
          <span className="block text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Proyeksi IKE bulanan
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-data tabular-nums text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              {toDisplayIke(sim.projected.ikeMonth, unitSystem).toFixed(2)}
            </span>
            <span className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
              {lbl.ikeMonth}
            </span>
          </div>
          <p className="mt-0.5 font-mono-data tabular-nums text-[11px] text-[#1F5C46] dark:text-[#34D399]">
            {hasSavings
              ? `−${toDisplayIke(sim.delta.savedIkeMonth, unitSystem).toFixed(2)} (−${sim.delta.savedPct.toFixed(1)}%)`
              : `Baseline ${toDisplayIke(sim.baseline.ikeMonth, unitSystem).toFixed(2)}`}
          </p>
        </div>

        <div>
          <span className="block text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Klasifikasi Permen ESDM
          </span>
          <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
            {sim.delta.bandImproved ? (
              <>
                <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93] line-through">
                  {sim.baseline.band.status}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399] shrink-0" />
                <span className={getToneText(sim.projected.band.tone)}>
                  {sim.projected.band.status}
                </span>
              </>
            ) : (
              <span className={getToneText(sim.projected.band.tone)}>
                {sim.projected.band.status}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] font-mono-data tabular-nums text-[#647068] dark:text-[#8E9B93]">
            {sim.delta.meetsEfTarget
              ? `Surplus ${toDisplayIke(Math.abs(sim.delta.gapToEfMonth), unitSystem).toFixed(2)} di bawah target`
              : `Sisa gap +${toDisplayIke(sim.delta.gapToEfMonth, unitSystem).toFixed(2)} ke Efisien`}
          </p>
        </div>

        <div>
          <span className="block text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Hemat energi &amp; biaya / thn
          </span>
          <div className="mt-1 font-mono-data tabular-nums text-base font-semibold text-[#1F5C46] dark:text-[#34D399]">
            {hasSavings ? formatRupiahCompact(sim.delta.savedRpYear) : 'Rp 0'}
          </div>
          <p className="mt-0.5 font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {Math.round(sim.delta.savedKwhYear).toLocaleString('id-ID')} kWh/thn · −
            {toDisplayCo2Ton(sim.delta.savedCo2TonYear, unitSystem).toFixed(1)} {lbl.co2Ton}
          </p>
        </div>

        <div>
          <span className="block text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Estimasi CapEx &amp; payback
          </span>
          <div className="mt-1 font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            {sim.delta.estPaybackYears !== null
              ? `${sim.delta.estPaybackYears.toFixed(1)} thn`
              : '—'}
          </div>
          <p className="mt-0.5 font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {sim.delta.estCapexRp > 0
              ? `Est. ${formatRupiahCompact(sim.delta.estCapexRp)} (${selectedIds.length} opsi)`
              : 'Pilih minimal 1 retrofit'}
          </p>
        </div>
      </div>

      {/* Dual-Marker Permen ESDM 13/2012 Benchmark Track SVG */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#647068] dark:text-[#8E9B93]">
          <span>Pergeseran posisi IKE terhadap pita Permen ESDM 13/2012</span>
          <div className="flex items-center gap-3 font-mono-data">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border-2 border-[#647068] dark:border-[#8E9B93] inline-block" />
              Baseline ({toDisplayIke(sim.baseline.ikeMonth, unitSystem).toFixed(2)})
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#1F5C46] dark:text-[#34D399] font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1F5C46] dark:bg-[#34D399] inline-block" />
              What-If ({toDisplayIke(sim.projected.ikeMonth, unitSystem).toFixed(2)})
            </span>
          </div>
        </div>

        <svg
          viewBox="0 0 600 94"
          className="w-full h-auto block rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26]"
          role="img"
          aria-label={`Perbandingan baseline IKE ${toDisplayIke(sim.baseline.ikeMonth, unitSystem).toFixed(2)} dan proyeksi retrofit ${toDisplayIke(sim.projected.ikeMonth, unitSystem).toFixed(2)} ${lbl.ikeMonth}`}
        >
          {/* 4 Regulated Benchmark Bands */}
          <rect
            x={bx}
            y="34"
            width={Math.max(4, toX(criteria.se) - bx)}
            height="18"
            rx="3"
            fill="#1F5C46"
          />
          <rect
            x={toX(criteria.se)}
            y="34"
            width={Math.max(4, toX(criteria.ef) - toX(criteria.se))}
            height="18"
            fill="#0E7490"
          />
          <rect
            x={toX(criteria.ef)}
            y="34"
            width={Math.max(4, toX(criteria.ce) - toX(criteria.ef))}
            height="18"
            fill="#C98A2C"
          />
          <rect
            x={toX(criteria.ce)}
            y="34"
            width={Math.max(6, bx + bw - toX(criteria.ce))}
            height="18"
            rx="3"
            fill="#9E4A2A"
          />

          {/* Threshold tick lines */}
          {[
            { val: criteria.se, label: `SE ${toDisplayIke(criteria.se, unitSystem).toFixed(1)}` },
            { val: criteria.ef, label: `Target ${toDisplayIke(criteria.ef, unitSystem).toFixed(1)}` },
            { val: criteria.ce, label: `CE ${toDisplayIke(criteria.ce, unitSystem).toFixed(1)}` },
          ].map((tick) => {
            const tx = toX(tick.val);
            return (
              <g key={tick.label}>
                <line
                  x1={tx}
                  y1="30"
                  x2={tx}
                  y2="56"
                  stroke="#FFFFFF"
                  strokeOpacity="0.65"
                  strokeWidth="1.2"
                />
                <text
                  x={tx}
                  y="70"
                  textAnchor="middle"
                  fill="#647068"
                  fontSize="9"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {tick.label}
                </text>
              </g>
            );
          })}

          {/* Reduction Vector Line between Baseline and Projected */}
          {hasSavings && baseX - projX > 6 && (
            <g>
              <line
                x1={baseX}
                y1="20"
                x2={projX + 6}
                y2="20"
                stroke="#1F5C46"
                strokeWidth="2"
                strokeDasharray="4 2"
              />
              <polygon
                points={`${projX},20 ${projX + 7},16 ${projX + 7},24`}
                fill="#1F5C46"
              />
            </g>
          )}

          {/* Baseline Marker (hollow circle) */}
          <line
            x1={baseX}
            y1="24"
            x2={baseX}
            y2="54"
            stroke="#647068"
            strokeWidth="1.2"
            strokeDasharray="2 2"
          />
          <circle
            cx={baseX}
            cy="20"
            r="5"
            fill="#F7F6F3"
            stroke="#647068"
            strokeWidth="2"
          />

          {/* Projected What-If Marker (solid forest emerald) */}
          <line
            x1={projX}
            y1="25"
            x2={projX}
            y2="56"
            stroke="#1F5C46"
            strokeWidth="2"
          />
          <circle cx={projX} cy="20" r="5.5" fill="#1F5C46" stroke="#FFFFFF" strokeWidth="1.5" />

          {/* Bottom band labels */}
          <text
            x={bx}
            y="86"
            fill="#1F5C46"
            fontSize="8.5"
            fontFamily="IBM Plex Mono, monospace"
          >
            Sangat Efisien
          </text>
          <text
            x={bx + bw}
            y="86"
            textAnchor="end"
            fill="#9E4A2A"
            fontSize="8.5"
            fontFamily="IBM Plex Mono, monospace"
          >
            Boros (&gt; {toDisplayIke(criteria.ce, unitSystem).toFixed(1)} {lbl.ikeMonth})
          </text>
        </svg>
      </div>

      {/* Adoption Coverage Slider + Compact Sub-Load Delta Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center p-3.5 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26]">
        <div className="lg:col-span-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="ike-whatif-adoption"
              className="font-medium text-[#171B18] dark:text-[#EEF1EF]"
            >
              Cakupan implementasi retrofit
            </label>
            <span className="font-mono-data tabular-nums font-semibold text-[#1F5C46] dark:text-[#34D399]">
              {adoptionPct}%
            </span>
          </div>
          <input
            id="ike-whatif-adoption"
            type="range"
            min={50}
            max={100}
            step={5}
            value={adoptionPct}
            onChange={(e) => setAdoptionPct(Number(e.target.value))}
            className="w-full accent-[#1F5C46] dark:accent-[#34D399] cursor-pointer"
          />
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Uji implementasi bertahap (mis. 70% area lantai) sebelum retrofit penuh 100%.
          </p>
        </div>

        <div className="lg:col-span-7 space-y-2">
          {subLoads.map((row) => {
            const basePct = (row.base / maxSubLoad) * 100;
            const projPct = (row.proj / maxSubLoad) * 100;
            const saved = Math.max(0, row.base - row.proj);
            return (
              <div key={row.label} className="space-y-0.5">
                <div className="flex items-center justify-between text-[11px] font-mono-data tabular-nums">
                  <span className="font-sans text-[#515C55] dark:text-[#A4B0A9]">
                    {row.label}
                  </span>
                  <span className="text-[#171B18] dark:text-[#EEF1EF]">
                    {Math.round(row.proj).toLocaleString('id-ID')} kWh
                    {saved > 10 && (
                      <span className="text-[#1F5C46] dark:text-[#34D399] ml-1.5">
                        (−{Math.round(saved).toLocaleString('id-ID')})
                      </span>
                    )}
                  </span>
                </div>
                <div className="relative h-2 rounded-full bg-[#E6E4DC] dark:bg-[#1E2722] overflow-hidden">
                  {/* Baseline ghost bar */}
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-[#C7C4B9] dark:bg-[#313D36]"
                    style={{ width: `${Math.min(100, basePct)}%` }}
                  />
                  {/* Projected active bar */}
                  <div
                    className={`absolute inset-y-0 left-0 rounded-full transition-all duration-200 ${row.color}`}
                    style={{ width: `${Math.min(100, projPct)}%` }}
                  />
                </div>
              </div>
            );
          })}
          {sim.projected.pvOffsetKwh > 0 && (
            <div className="flex items-center justify-between text-[11px] font-mono-data tabular-nums pt-0.5 text-[#1F5C46] dark:text-[#34D399]">
              <span className="font-sans">Substitusi PLTS Atap</span>
              <span>−{Math.round(sim.projected.pvOffsetKwh).toLocaleString('id-ID')} kWh/bln</span>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Retrofit Toggle Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {IKE_RETROFIT_CATALOG.map((item) => {
          const active = selectedIds.includes(item.id);
          const impact = sim.standaloneById[item.id];
          return (
            <button
              key={item.id}
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => toggleRetrofit(item.id)}
              className={`text-left p-3.5 rounded-lg border transition-colors flex flex-col justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C46] dark:focus-visible:ring-[#34D399] ${
                active
                  ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2]/80 dark:bg-[#13241D]'
                  : 'border-[#E2E0D9] dark:border-[#242D28] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46]/60 dark:hover:border-[#34D399]/60'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                    <span>{item.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-data">{item.impactSummary}</span>
                  </div>
                  <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug">
                    {item.name}
                  </p>
                </div>

                {/* Tactile toggle switch indicator */}
                <span
                  aria-hidden="true"
                  className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    active
                      ? 'bg-[#1F5C46] dark:bg-[#34D399] justify-end'
                      : 'bg-[#D2CFC6] dark:bg-[#2A352F] justify-start'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white dark:bg-[#0D110F] flex items-center justify-center">
                    {active && <Check className="w-2.5 h-2.5 text-[#1F5C46]" />}
                  </span>
                </span>
              </div>

              <p className="text-[11px] text-[#515C55] dark:text-[#96A39B] leading-relaxed">
                {item.description}
              </p>

              <div className="pt-1.5 border-t border-[#E6E4DC]/80 dark:border-[#222B26] flex items-center justify-between gap-2 text-[11px] font-mono-data tabular-nums">
                <span className="text-[#1F5C46] dark:text-[#34D399] font-medium">
                  −{toDisplayIke(impact.savedIkeMonth, unitSystem).toFixed(2)} {lbl.ikeMonth} (
                  −{Math.round(impact.savedKwhMonth).toLocaleString('id-ID')} kWh/bln)
                </span>
                <span className="text-[#647068] dark:text-[#8E9B93]">{item.standardRef}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Commit Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECEAE3] dark:border-[#222B26]">
        <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
          Penghematan kombinasi dihitung secara multiplikatif per pos beban agar tidak terjadi
          penghitungan ganda (double counting).
        </p>
        <button
          type="button"
          disabled={!hasSavings}
          onClick={handleCommitToCalculator}
          className="px-4 py-2 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Terapkan Proyeksi ke Kalkulator IKE</span>
        </button>
      </div>
    </div>
  );
};
