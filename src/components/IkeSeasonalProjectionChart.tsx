import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { IkeCriteriaItem } from '../data/sniData';
import { getUnitLabels, toDisplayIke, type UnitSystem } from '../utils/units';

type SeasonalScenario = 'normal' | 'elNino' | 'sniOptimized';
type ProjectionMetric = 'ike' | 'kwh';

interface IkeSeasonalProjectionChartProps {
  criteria: IkeCriteriaItem;
  areaM2: number;
  tariffRpPerKwh: number;
  acKwhMonth: number;
  lightKwhMonth: number;
  equipKwhMonth: number;
  utilKwhMonth: number;
  unitSystem: UnitSystem;
  siteCityLabel?: string;
}

interface MonthlyProjectionDatum {
  month: string;
  monthFull: string;
  seasonPhase: string;
  climateTempIndex: string;
  projectedIke: number;
  baselineIke: number;
  optimizedIke: number;
  projectedKwh: number;
  baselineKwh: number;
  optimizedKwh: number;
  acShareKwh: number;
  nonAcShareKwh: number;
  deltaPctVsBase: number;
  monthlyCostRp: number;
  withinTarget: boolean;
}

// Indonesian tropical seasonal load profiles (Jan–Dec)
// HVAC peaks in dry-transition months (Apr–May & Sep–Nov, peak Oct); lowers in wet monsoon (Jan–Feb, Dec).
// Lighting nudges slightly higher in overcast monsoon months; equipment & utilities stay steady.
const TROPICAL_MONTH_PROFILE: {
  short: string;
  full: string;
  phase: string;
  tempNote: string;
  acFactor: number;
  lightFactor: number;
  otherFactor: number;
}[] = [
  { short: 'Jan', full: 'Januari', phase: 'Musim Hujan Puncak', tempNote: 'Sejuk · berawan', acFactor: 0.90, lightFactor: 1.04, otherFactor: 0.99 },
  { short: 'Feb', full: 'Februari', phase: 'Musim Hujan', tempNote: 'Sejuk · lembap tinggi', acFactor: 0.88, lightFactor: 1.03, otherFactor: 0.98 },
  { short: 'Mar', full: 'Maret', phase: 'Peralihan Hujan–Kemarau', tempNote: 'Hangat moderat', acFactor: 0.98, lightFactor: 1.01, otherFactor: 1.00 },
  { short: 'Apr', full: 'April', phase: 'Pancaroba I', tempNote: 'Panas & lembap', acFactor: 1.06, lightFactor: 0.99, otherFactor: 1.01 },
  { short: 'Mei', full: 'Mei', phase: 'Awal Kemarau', tempNote: 'Radiasi surya tinggi', acFactor: 1.09, lightFactor: 0.98, otherFactor: 1.01 },
  { short: 'Jun', full: 'Juni', phase: 'Kemarau (Solstis Utara)', tempNote: 'Kering · angin timur', acFactor: 1.02, lightFactor: 0.97, otherFactor: 1.00 },
  { short: 'Jul', full: 'Juli', phase: 'Kemarau Tengah', tempNote: 'Malam lebih sejuk', acFactor: 0.97, lightFactor: 0.97, otherFactor: 0.99 },
  { short: 'Agu', full: 'Agustus', phase: 'Kemarau Kering', tempNote: 'Terik siang hari', acFactor: 1.02, lightFactor: 0.98, otherFactor: 1.00 },
  { short: 'Sep', full: 'September', phase: 'Kemarau Puncak', tempNote: 'Suhu harian naik', acFactor: 1.09, lightFactor: 0.98, otherFactor: 1.01 },
  { short: 'Okt', full: 'Oktober', phase: 'Puncak Panas / Pancaroba II', tempNote: 'Suhu puncak tahunan', acFactor: 1.15, lightFactor: 0.99, otherFactor: 1.02 },
  { short: 'Nov', full: 'November', phase: 'Awal Musim Hujan', tempNote: 'Lembap & gerah', acFactor: 1.04, lightFactor: 1.01, otherFactor: 1.00 },
  { short: 'Des', full: 'Desember', phase: 'Musim Hujan', tempNote: 'Sejuk · berawan', acFactor: 0.91, lightFactor: 1.04, otherFactor: 0.99 },
];

const SCENARIO_META: Record<
  SeasonalScenario,
  {
    label: string;
    shortLabel: string;
    acMultiplier: number;
    dryPeakBoost: number;
    note: string;
  }
> = {
  normal: {
    label: 'Musim Tropis Normal',
    shortLabel: 'Normal',
    acMultiplier: 1.0,
    dryPeakBoost: 0,
    note: 'Fluktuasi beban pendinginan standar iklim tropis lembap Indonesia (puncak Apr–Mei & Sep–Okt).',
  },
  elNino: {
    label: 'Kemarau Ekstrem (+10% AC)',
    shortLabel: 'Kemarau Ekstrem',
    acMultiplier: 1.06,
    dryPeakBoost: 0.08,
    note: 'Simulasi anomali suhu kemarau panjang / efek UHI (+6% AC rata-rata, +14% saat puncak kemarau).',
  },
  sniOptimized: {
    label: 'Optimasi SNI Selubung (−18% AC)',
    shortLabel: 'Optimasi SNI',
    acMultiplier: 0.82,
    dryPeakBoost: -0.04,
    note: 'Proyeksi setelah optimasi selubung SNI 6389:2020 (kaca SC rendah, peneduh, atap dingin) & kontrol HVAC.',
  },
};

function formatRupiahMillions(rp: number): string {
  if (rp >= 1e9) return `Rp ${(rp / 1e9).toFixed(2)} M`;
  if (rp >= 1e6) return `Rp ${(rp / 1e6).toFixed(1)} Jt`;
  return `Rp ${Math.round(rp).toLocaleString('id-ID')}`;
}

export const IkeSeasonalProjectionChart: React.FC<IkeSeasonalProjectionChartProps> = ({
  criteria,
  areaM2,
  tariffRpPerKwh,
  acKwhMonth,
  lightKwhMonth,
  equipKwhMonth,
  utilKwhMonth,
  unitSystem,
  siteCityLabel,
}) => {
  const [scenario, setScenario] = useState<SeasonalScenario>('normal');
  const [metric, setMetric] = useState<ProjectionMetric>('ike');
  const [showSniCurve, setShowSniCurve] = useState(true);

  const lbl = getUnitLabels(unitSystem);
  const safeArea = Math.max(1, areaM2);
  const safeAc = Math.max(0, acKwhMonth);
  const safeLight = Math.max(0, lightKwhMonth);
  const safeOther = Math.max(0, equipKwhMonth) + Math.max(0, utilKwhMonth);
  const baseTotalKwh = Math.max(1, safeAc + safeLight + safeOther);
  const baseIkeSi = baseTotalKwh / safeArea;

  const targetEfDisp = toDisplayIke(criteria.ef, unitSystem);
  const targetKwhMonth = criteria.ef * safeArea;
  const ikeDec = 2;

  const data: MonthlyProjectionDatum[] = useMemo(() => {
    const scen = SCENARIO_META[scenario];
    return TROPICAL_MONTH_PROFILE.map((m) => {
      const isDryPeak = m.acFactor > 1.03;
      const effAcFactor = m.acFactor * scen.acMultiplier + (isDryPeak ? scen.dryPeakBoost : 0);
      const acKwh = safeAc * effAcFactor;
      const nonAcKwh = safeLight * m.lightFactor + safeOther * m.otherFactor;
      const projKwh = acKwh + nonAcKwh;
      const projIkeSi = projKwh / safeArea;

      // Always compute the SNI-optimized reference trajectory for visual comparison
      const optAcFactor = m.acFactor * 0.82 - (isDryPeak ? 0.04 : 0);
      const optKwh = safeAc * optAcFactor + safeLight * (m.lightFactor * 0.92) + safeOther * m.otherFactor;
      const optIkeSi = optKwh / safeArea;

      const deltaPctVsBase = ((projKwh - baseTotalKwh) / baseTotalKwh) * 100;

      return {
        month: m.short,
        monthFull: m.full,
        seasonPhase: m.phase,
        climateTempIndex: m.tempNote,
        projectedIke: Number(toDisplayIke(projIkeSi, unitSystem).toFixed(ikeDec)),
        baselineIke: Number(toDisplayIke(baseIkeSi, unitSystem).toFixed(ikeDec)),
        optimizedIke: Number(toDisplayIke(optIkeSi, unitSystem).toFixed(ikeDec)),
        projectedKwh: Math.round(projKwh),
        baselineKwh: Math.round(baseTotalKwh),
        optimizedKwh: Math.round(optKwh),
        acShareKwh: Math.round(acKwh),
        nonAcShareKwh: Math.round(nonAcKwh),
        deltaPctVsBase,
        monthlyCostRp: projKwh * Math.max(1, tariffRpPerKwh),
        withinTarget: projIkeSi <= criteria.ef,
      };
    });
  }, [
    scenario,
    safeAc,
    safeLight,
    safeOther,
    safeArea,
    baseTotalKwh,
    baseIkeSi,
    unitSystem,
    tariffRpPerKwh,
    criteria.ef,
  ]);

  const summary = useMemo(() => {
    const peak = data.reduce((best, cur) =>
      cur.projectedKwh > best.projectedKwh ? cur : best
    );
    const trough = data.reduce((best, cur) =>
      cur.projectedKwh < best.projectedKwh ? cur : best
    );
    const passMonths = data.filter((d) => d.withinTarget).length;
    const totalYearKwh = data.reduce((s, d) => s + d.projectedKwh, 0);
    const totalYearCostRp = data.reduce((s, d) => s + d.monthlyCostRp, 0);
    const swingPct =
      trough.projectedKwh > 0
        ? ((peak.projectedKwh - trough.projectedKwh) / trough.projectedKwh) * 100
        : 0;
    return { peak, trough, passMonths, totalYearKwh, totalYearCostRp, swingPct };
  }, [data]);

  const yDomain = useMemo((): [number, number] => {
    if (metric === 'ike') {
      const vals = data.flatMap((d) =>
        showSniCurve ? [d.projectedIke, d.baselineIke, d.optimizedIke] : [d.projectedIke, d.baselineIke]
      );
      vals.push(targetEfDisp);
      const minV = Math.min(...vals);
      const maxV = Math.max(...vals);
      const pad = Math.max(0.8, (maxV - minV) * 0.22);
      return [
        Math.max(0, Math.floor((minV - pad) * 2) / 2),
        Math.ceil((maxV + pad) * 2) / 2,
      ];
    }
    const vals = data.flatMap((d) =>
      showSniCurve ? [d.projectedKwh, d.baselineKwh, d.optimizedKwh] : [d.projectedKwh, d.baselineKwh]
    );
    vals.push(targetKwhMonth);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const pad = Math.max(1000, (maxV - minV) * 0.22);
    return [
      Math.max(0, Math.floor((minV - pad) / 1000) * 1000),
      Math.ceil((maxV + pad) / 1000) * 1000,
    ];
  }, [data, metric, showSniCurve, targetEfDisp, targetKwhMonth]);

  const activeDataKey = metric === 'ike' ? 'projectedIke' : 'projectedKwh';
  const baseDataKey = metric === 'ike' ? 'baselineIke' : 'baselineKwh';
  const optDataKey = metric === 'ike' ? 'optimizedIke' : 'optimizedKwh';
  const refValue = metric === 'ike' ? targetEfDisp : Math.round(targetKwhMonth);
  const activeUnitLabel = metric === 'ike' ? lbl.ikeMonth : 'kWh/bln';

  return (
    <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] overflow-hidden">
      {/* Header & Controls */}
      <div className="px-5 py-3.5 border-b border-[#ECEAE3] dark:border-[#222B26] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
            Proyeksi tren konsumsi energi 12 bulan vs fluktuasi musiman
            {siteCityLabel ? ` · ${siteCityLabel}` : ''}
          </p>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {SCENARIO_META[scenario].note}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Metric Toggle (IKE vs kWh) */}
          <div
            role="group"
            aria-label="Pilih metrik proyeksi bulanan"
            className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#0D110F]"
          >
            {(
              [
                { key: 'ike', label: 'IKE' },
                { key: 'kwh', label: 'kWh/bln' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setMetric(opt.key)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  metric === opt.key
                    ? 'bg-white dark:bg-[#1A221E] text-[#1F5C46] dark:text-[#34D399] shadow-xs'
                    : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Seasonal Scenario Selector */}
          <div
            role="group"
            aria-label="Pilih skenario iklim musiman"
            className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#0D110F]"
          >
            {(Object.keys(SCENARIO_META) as SeasonalScenario[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setScenario(key)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scenario === key
                    ? 'bg-white dark:bg-[#1A221E] text-[#1F5C46] dark:text-[#34D399] shadow-xs'
                    : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
                }`}
              >
                {SCENARIO_META[key].shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3-Column Seasonal Projection Telemetry Strip */}
      <div className="px-5 py-3.5 bg-[#F7F6F3] dark:bg-[#0D110F] border-b border-[#ECEAE3] dark:border-[#222B26] grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-0.5">
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Puncak musiman ({summary.peak.monthFull})
          </p>
          <p className="font-mono-data tabular-nums text-sm font-semibold text-[#9E4A2A] dark:text-[#F09A79]">
            {metric === 'ike'
              ? `${summary.peak.projectedIke.toFixed(ikeDec)} ${lbl.ikeMonth}`
              : `${summary.peak.projectedKwh.toLocaleString('id-ID')} kWh`}
          </p>
          <p className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {summary.peak.deltaPctVsBase >= 0 ? '+' : ''}
            {summary.peak.deltaPctVsBase.toFixed(1)}% vs dasar · {summary.peak.seasonPhase}
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Terendah ({summary.trough.monthFull}) · Rentang fluktuasi
          </p>
          <p className="font-mono-data tabular-nums text-sm font-semibold text-[#1F5C46] dark:text-[#34D399]">
            {metric === 'ike'
              ? `${summary.trough.projectedIke.toFixed(ikeDec)} ${lbl.ikeMonth}`
              : `${summary.trough.projectedKwh.toLocaleString('id-ID')} kWh`}
          </p>
          <p className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Amplitudo musiman {summary.swingPct.toFixed(1)}% · {summary.trough.seasonPhase}
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Kepatuhan musiman &amp; proyeksi 12 bulan
          </p>
          <p
            className={`font-mono-data tabular-nums text-sm font-semibold ${
              summary.passMonths === 12
                ? 'text-[#1F5C46] dark:text-[#34D399]'
                : summary.passMonths >= 6
                ? 'text-[#B45309] dark:text-[#FBBF24]'
                : 'text-[#9E4A2A] dark:text-[#F09A79]'
            }`}
          >
            {summary.passMonths}/12 bulan ≤ Efisien
          </p>
          <p className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {Math.round(summary.totalYearKwh).toLocaleString('id-ID')} kWh/thn ·{' '}
            {formatRupiahMillions(summary.totalYearCostRp)}
          </p>
        </div>
      </div>

      {/* Line Chart Legend & Interactive Overlay Toggle */}
      <div className="px-4 sm:px-5 pt-4 pb-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#647068] dark:text-[#8E9B93]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#171B18] dark:text-[#EEF1EF]">
              <span className="w-4 h-0.5 bg-[#0E7490] inline-block" />
              <span>Proyeksi musiman</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0 border-t-2 border-dashed border-[#647068]" />
              <span>Dasar konstan</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0 border-t-2 border-dashed border-[#9E4A2A]" />
              <span>
                Batas Efisien (
                {metric === 'ike'
                  ? `${targetEfDisp.toFixed(ikeDec)} ${lbl.ikeMonth}`
                  : `${Math.round(targetKwhMonth).toLocaleString('id-ID')} kWh`}
                )
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowSniCurve((v) => !v)}
            aria-pressed={showSniCurve}
            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showSniCurve
                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#647068] dark:text-[#8E9B93]'
            }`}
          >
            <span className="w-3 h-0 border-t-2 border-dotted border-current" />
            <span>Kurva Optimasi SNI</span>
          </button>
        </div>

        {/* Recharts 12-Month Projection LineChart */}
        <div
          className="w-full h-64 sm:h-72"
          role="img"
          aria-label={`Grafik garis proyeksi konsumsi energi 12 bulan dalam satuan ${activeUnitLabel} untuk skenario ${SCENARIO_META[scenario].label}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 18, right: 18, left: 4, bottom: 6 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#DFDDD6"
                strokeOpacity={0.65}
                vertical={false}
              />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                axisLine={{ stroke: '#DFDDD6' }}
                tickLine={false}
              />
              <YAxis
                domain={yDomain}
                tickFormatter={(v: number) =>
                  metric === 'ike'
                    ? v.toFixed(1)
                    : v >= 1000
                    ? `${(v / 1000).toFixed(0)}k`
                    : String(v)
                }
                tick={{ fontSize: 10.5, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                axisLine={false}
                tickLine={false}
                width={46}
              />

              <Tooltip
                cursor={{ stroke: '#647068', strokeDasharray: '3 3', strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const d = payload[0]?.payload as MonthlyProjectionDatum | undefined;
                  if (!d) return null;
                  const deltaEfIke = d.projectedIke - targetEfDisp;

                  return (
                    <div className="rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] px-3.5 py-2.5 shadow-sm text-xs space-y-1.5 min-w-[230px]">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          {d.monthFull}
                        </p>
                        <span className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                          {d.seasonPhase}
                        </span>
                      </div>

                      <div className="space-y-0.5 font-mono-data tabular-nums text-[11px] pt-1 border-t border-[#ECEAE3] dark:border-[#222B26]">
                        <div className="flex justify-between gap-4">
                          <span className="text-[#515C55] dark:text-[#A4B0A9]">Proyeksi IKE</span>
                          <span className="font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                            {d.projectedIke.toFixed(ikeDec)} {lbl.ikeMonth}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#515C55] dark:text-[#A4B0A9]">Total listrik</span>
                          <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                            {d.projectedKwh.toLocaleString('id-ID')} kWh
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#515C55] dark:text-[#A4B0A9]">Beban AC / Non-AC</span>
                          <span className="text-[#515C55] dark:text-[#A4B0A9]">
                            {Math.round(d.acShareKwh / 1000)}k / {Math.round(d.nonAcShareKwh / 1000)}k kWh
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#515C55] dark:text-[#A4B0A9]">Variasi musiman</span>
                          <span
                            className={
                              d.deltaPctVsBase > 0
                                ? 'text-[#9E4A2A] dark:text-[#F09A79]'
                                : 'text-[#1F5C46] dark:text-[#34D399]'
                            }
                          >
                            {d.deltaPctVsBase >= 0 ? '+' : ''}
                            {d.deltaPctVsBase.toFixed(1)}% vs dasar
                          </span>
                        </div>
                        {showSniCurve && (
                          <div className="flex justify-between gap-4 text-[#1F5C46] dark:text-[#34D399]">
                            <span>Target Optimasi SNI</span>
                            <span>
                              {metric === 'ike'
                                ? `${d.optimizedIke.toFixed(ikeDec)} ${lbl.ikeMonth}`
                                : `${d.optimizedKwh.toLocaleString('id-ID')} kWh`}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between gap-4 text-[#647068] dark:text-[#8E9B93]">
                          <span>Estimasi biaya</span>
                          <span>{formatRupiahMillions(d.monthlyCostRp)}</span>
                        </div>
                      </div>

                      <p
                        className={`text-[11px] font-medium pt-1 border-t border-[#ECEAE3] dark:border-[#222B26] ${
                          d.withinTarget
                            ? 'text-[#1F5C46] dark:text-[#34D399]'
                            : 'text-[#9E4A2A] dark:text-[#F09A79]'
                        }`}
                      >
                        {d.withinTarget
                          ? `● Memenuhi batas Efisien (−${Math.abs(deltaEfIke).toFixed(ikeDec)} ${lbl.ikeMonth})`
                          : `▲ Melebihi batas Efisien (+${deltaEfIke.toFixed(ikeDec)} ${lbl.ikeMonth})`}
                      </p>
                    </div>
                  );
                }}
              />

              {/* Regulated Permen ESDM 13/2012 Efficient Ceiling */}
              <ReferenceLine
                y={refValue}
                stroke="#9E4A2A"
                strokeDasharray="5 4"
                strokeWidth={1.5}
                label={{
                  value:
                    metric === 'ike'
                      ? `Batas Efisien ${targetEfDisp.toFixed(ikeDec)}`
                      : `Batas ${Math.round(targetKwhMonth / 1000)}k kWh`,
                  position: 'insideTopRight',
                  fill: '#9E4A2A',
                  fontSize: 10,
                  fontFamily: 'JetBrains Mono',
                  fontWeight: 600,
                }}
              />

              {/* Flat Non-Seasonal Baseline Line */}
              <Line
                type="monotone"
                dataKey={baseDataKey}
                name="Dasar konstan"
                stroke="#647068"
                strokeWidth={1.4}
                strokeDasharray="4 4"
                dot={false}
                activeDot={false}
              />

              {/* Optional SNI 6389:2020 Envelope + HVAC Optimized Projection Curve */}
              {showSniCurve && (
                <Line
                  type="monotone"
                  dataKey={optDataKey}
                  name="Optimasi SNI"
                  stroke="#1F5C46"
                  strokeWidth={1.8}
                  strokeDasharray="3 3"
                  dot={false}
                  activeDot={{ r: 4, fill: '#1F5C46', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                />
              )}

              {/* Primary Seasonal Building Performance Projection Line */}
              <Line
                type="monotone"
                dataKey={activeDataKey}
                name="Proyeksi musiman"
                stroke="#0E7490"
                strokeWidth={2.5}
                dot={(dotProps) => {
                  const { cx, cy, payload } = dotProps as {
                    cx?: number;
                    cy?: number;
                    payload?: MonthlyProjectionDatum;
                  };
                  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) {
                    return <g key="empty" />;
                  }
                  const fillColor = payload.withinTarget ? '#1F5C46' : '#9E4A2A';
                  return (
                    <circle
                      key={payload.month}
                      cx={cx}
                      cy={cy}
                      r={4.2}
                      fill={fillColor}
                      stroke="#FFFFFF"
                      strokeWidth={1.5}
                    />
                  );
                }}
                activeDot={{ r: 6, stroke: '#FFFFFF', strokeWidth: 2, fill: '#0E7490' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
