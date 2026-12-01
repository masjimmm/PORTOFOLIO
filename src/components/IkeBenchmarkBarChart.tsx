import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { IkeCriteriaItem } from '../data/sniData';
import { getUnitLabels, toDisplayIke, type UnitSystem } from '../utils/units';

export type IkeChartPeriod = 'monthly' | 'annual';

export interface IkeLoadBreakdownItem {
  label: string;
  kwhMonth: number;
  color: string;
}

interface IkeBenchmarkBarChartProps {
  criteria: IkeCriteriaItem;
  currentIkeMonthSi: number;
  areaM2: number;
  tariffRpPerKwh: number;
  unitSystem: UnitSystem;
  period: IkeChartPeriod;
  onPeriodChange: (next: IkeChartPeriod) => void;
  loadBreakdown: IkeLoadBreakdownItem[];
}

interface ChartDatum {
  key: 'current' | 'se' | 'ef' | 'ce';
  label: string;
  shortLabel: string;
  description: string;
  baseValue: number;
  gapValue: number;
  totalValue: number;
  baseColor: string;
  deltaToEf: number;
  deltaToEfPct: number;
}

function formatRupiahCompact(amount: number): string {
  if (amount >= 1e9) return `Rp ${(amount / 1e9).toFixed(2)} M/thn`;
  if (amount >= 1e6) return `Rp ${Math.round(amount / 1e6).toLocaleString('id-ID')} Jt/thn`;
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}/thn`;
}

export const IkeBenchmarkBarChart: React.FC<IkeBenchmarkBarChartProps> = ({
  criteria,
  currentIkeMonthSi,
  areaM2,
  tariffRpPerKwh,
  unitSystem,
  period,
  onPeriodChange,
  loadBreakdown,
}) => {
  const lbl = getUnitLabels(unitSystem);
  const mult = period === 'annual' ? 12 : 1;
  const unitLabel = period === 'annual' ? lbl.ikeYear : lbl.ikeMonth;
  const dec = period === 'annual' ? 1 : 2;
  const tickDec = period === 'annual' ? 0 : 1;

  const currentDisp = toDisplayIke(currentIkeMonthSi * mult, unitSystem);
  const seDisp = toDisplayIke(criteria.se * mult, unitSystem);
  const efDisp = toDisplayIke(criteria.ef * mult, unitSystem);
  const ceDisp = toDisplayIke(criteria.ce * mult, unitSystem);

  const deltaToEfSi = currentIkeMonthSi - criteria.ef;
  const deltaToEfDisp = currentDisp - efDisp;
  const deltaToEfPct = criteria.ef > 0 ? (deltaToEfSi / criteria.ef) * 100 : 0;
  const hasEfficiencyGap = deltaToEfSi > 0.0005;

  const deltaToSeDisp = currentDisp - seDisp;
  const isVeryEfficient = currentIkeMonthSi <= criteria.se;
  const isBoros = currentIkeMonthSi > criteria.ce;

  const excessKwhMonth = hasEfficiencyGap ? deltaToEfSi * Math.max(1, areaM2) : 0;
  const excessKwhYear = excessKwhMonth * 12;
  const excessCostYearRp = excessKwhYear * Math.max(1, tariffRpPerKwh);

  const topLoadDriver = useMemo(() => {
    if (loadBreakdown.length === 0) return null;
    const total = loadBreakdown.reduce((s, item) => s + Math.max(0, item.kwhMonth), 0);
    if (total <= 0) return null;
    const sorted = [...loadBreakdown].sort((a, b) => b.kwhMonth - a.kwhMonth);
    const top = sorted[0];
    return {
      label: top.label,
      sharePct: (top.kwhMonth / total) * 100,
    };
  }, [loadBreakdown]);

  const chartData: ChartDatum[] = useMemo(() => {
    const withinTarget = hasEfficiencyGap ? efDisp : currentDisp;
    const gapVal = hasEfficiencyGap ? Math.max(0, currentDisp - efDisp) : 0;
    const currentBaseColor = isVeryEfficient ? '#1F5C46' : '#0E7490';

    return [
      {
        key: 'current',
        label: 'IKE Aktual',
        shortLabel: 'Bangunan Ini',
        description: hasEfficiencyGap
          ? `Melampaui batas Efisien ESDM sebesar +${gapVal.toFixed(dec)} ${unitLabel}`
          : isVeryEfficient
          ? 'Berada pada zona terbaik (Sangat Efisien)'
          : 'Memenuhi batas Efisien Permen ESDM 13/2012',
        baseValue: Number(withinTarget.toFixed(dec)),
        gapValue: Number(gapVal.toFixed(dec)),
        totalValue: Number(currentDisp.toFixed(dec)),
        baseColor: currentBaseColor,
        deltaToEf: Number(deltaToEfDisp.toFixed(dec)),
        deltaToEfPct,
      },
      {
        key: 'se',
        label: 'Sangat Efisien',
        shortLabel: 'Sangat Efisien',
        description: `Batas atas kategori Sangat Efisien (≤ ${seDisp.toFixed(dec)} ${unitLabel})`,
        baseValue: Number(seDisp.toFixed(dec)),
        gapValue: 0,
        totalValue: Number(seDisp.toFixed(dec)),
        baseColor: '#2E7D60',
        deltaToEf: Number((seDisp - efDisp).toFixed(dec)),
        deltaToEfPct: efDisp > 0 ? ((seDisp - efDisp) / efDisp) * 100 : 0,
      },
      {
        key: 'ef',
        label: 'Target Efisien',
        shortLabel: 'Target Efisien',
        description: `Ambang regulasi Efisien Permen ESDM 13/2012 (≤ ${efDisp.toFixed(dec)} ${unitLabel})`,
        baseValue: Number(efDisp.toFixed(dec)),
        gapValue: 0,
        totalValue: Number(efDisp.toFixed(dec)),
        baseColor: '#0E7490',
        deltaToEf: 0,
        deltaToEfPct: 0,
      },
      {
        key: 'ce',
        label: 'Cukup Efisien',
        shortLabel: 'Batas Cukup',
        description: `Batas atas Cukup Efisien; di atas nilai ini masuk kategori Boros`,
        baseValue: Number(ceDisp.toFixed(dec)),
        gapValue: 0,
        totalValue: Number(ceDisp.toFixed(dec)),
        baseColor: '#C98A2C',
        deltaToEf: Number((ceDisp - efDisp).toFixed(dec)),
        deltaToEfPct: efDisp > 0 ? ((ceDisp - efDisp) / efDisp) * 100 : 0,
      },
    ];
  }, [
    currentDisp,
    seDisp,
    efDisp,
    ceDisp,
    hasEfficiencyGap,
    isVeryEfficient,
    dec,
    unitLabel,
    deltaToEfDisp,
    deltaToEfPct,
  ]);

  const yMax = useMemo(() => {
    const peak = Math.max(currentDisp, ceDisp, efDisp * 1.15, 1);
    const padded = peak * 1.18;
    if (period === 'annual') {
      return Math.ceil(padded / 20) * 20;
    }
    return Math.ceil(padded * 2) / 2;
  }, [currentDisp, ceDisp, efDisp, period]);

  const statusText = isVeryEfficient
    ? '● Sangat Efisien — Di bawah seluruh ambang regulasi'
    : !hasEfficiencyGap
    ? '● Memenuhi Target Efisien Permen ESDM 13/2012'
    : isBoros
    ? '▲ Kategori Boros — Melampaui batas Cukup Efisien'
    : '▲ Celah Efisiensi — Melampaui batas Efisien';

  const statusToneClass = isVeryEfficient
    ? 'text-[#1F5C46] dark:text-[#34D399]'
    : !hasEfficiencyGap
    ? 'text-[#0E7490] dark:text-[#38BDF8]'
    : isBoros
    ? 'text-[#9E4A2A] dark:text-[#F09A79]'
    : 'text-[#B45309] dark:text-[#FBBF24]';

  return (
    <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] overflow-hidden">
      {/* Header + Period Switcher */}
      <div className="px-5 py-3.5 border-b border-[#ECEAE3] dark:border-[#222B26] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
            Grafik batang IKE aktual vs acuan Permen ESDM 13/2012 — {criteria.name}
          </p>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Perbandingan intensitas konsumsi energi ({unitLabel}) dengan sorotan celah efisiensi terhadap ambang Efisien
          </p>
        </div>

        <div
          role="group"
          aria-label="Pilih satuan periode grafik IKE"
          className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#0D110F]"
        >
          {(
            [
              { key: 'monthly', label: 'Bulanan' },
              { key: 'annual', label: 'Tahunan (×12)' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => onPeriodChange(opt.key)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                period === opt.key
                  ? 'bg-white dark:bg-[#1A221E] text-[#1F5C46] dark:text-[#34D399] shadow-xs'
                  : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Efficiency Gap Telemetry Strip (Claim-to-Proof Adjacency) */}
      <div className="px-5 py-3.5 bg-[#F7F6F3] dark:bg-[#0D110F] border-b border-[#ECEAE3] dark:border-[#222B26] grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-0.5">
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {hasEfficiencyGap ? 'Celah efisiensi vs Target Efisien' : 'Margin aman vs Target Efisien'}
          </p>
          <p
            className={`font-mono-data tabular-nums text-base font-semibold ${
              hasEfficiencyGap
                ? 'text-[#9E4A2A] dark:text-[#F09A79]'
                : 'text-[#1F5C46] dark:text-[#34D399]'
            }`}
          >
            {hasEfficiencyGap
              ? `+${deltaToEfDisp.toFixed(dec)}`
              : `−${Math.abs(deltaToEfDisp).toFixed(dec)}`}{' '}
            <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
              {unitLabel} ({hasEfficiencyGap ? '+' : ''}
              {deltaToEfPct.toFixed(1)}%)
            </span>
          </p>
          <p className={`text-[11px] font-medium ${statusToneClass}`}>{statusText}</p>
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {hasEfficiencyGap
              ? 'Reduksi energi diperlukan untuk lulus Efisien'
              : 'Jarak menuju pita Sangat Efisien'}
          </p>
          {hasEfficiencyGap ? (
            <>
              <p className="font-mono-data tabular-nums text-base font-semibold text-[#9E4A2A] dark:text-[#F09A79]">
                {Math.round(excessKwhMonth).toLocaleString('id-ID')}{' '}
                <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
                  kWh/bln
                </span>
              </p>
              <p className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
                {Math.round(excessKwhYear).toLocaleString('id-ID')} kWh/thn ·{' '}
                {formatRupiahCompact(excessCostYearRp)}
              </p>
            </>
          ) : (
            <>
              <p className="font-mono-data tabular-nums text-base font-semibold text-[#1F5C46] dark:text-[#34D399]">
                {isVeryEfficient
                  ? `−${Math.abs(deltaToSeDisp).toFixed(dec)}`
                  : `+${deltaToSeDisp.toFixed(dec)}`}{' '}
                <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
                  {unitLabel}
                </span>
              </p>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                {isVeryEfficient
                  ? 'Sudah melampaui target Sangat Efisien'
                  : `Ambang Sangat Efisien: ≤ ${seDisp.toFixed(dec)} ${unitLabel}`}
              </p>
            </>
          )}
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {hasEfficiencyGap ? 'Prioritas optimasi beban dominan' : 'Proporsi beban listrik utama'}
          </p>
          {topLoadDriver ? (
            <>
              <p className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
                {topLoadDriver.label}{' '}
                <span className="font-mono-data tabular-nums text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
                  ({topLoadDriver.sharePct.toFixed(0)}% total)
                </span>
              </p>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                {hasEfficiencyGap
                  ? `Kurangi beban ${topLoadDriver.label.toLowerCase()} atau pencahayaan untuk menutup celah`
                  : 'Pertahankan jadwal operasional & kontrol otomasi'}
              </p>
            </>
          ) : (
            <p className="text-xs text-[#647068] dark:text-[#8E9B93]">—</p>
          )}
        </div>
      </div>

      {/* Interactive Recharts Bar Chart */}
      <div className="px-4 sm:px-5 pt-4 pb-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#647068] dark:text-[#8E9B93]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: isVeryEfficient ? '#1F5C46' : '#0E7490' }}
              />
              <span>Porsi dalam ambang Efisien</span>
            </span>
            {hasEfficiencyGap && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#9E4A2A] dark:text-[#F09A79]">
                <span className="w-2.5 h-2.5 rounded-xs shrink-0 bg-[#9E4A2A]" />
                <span>Celah efisiensi (+{deltaToEfDisp.toFixed(dec)})</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0 border-t-2 border-dashed border-[#0E7490]" />
              <span>
                Target Efisien ({efDisp.toFixed(dec)} {unitLabel})
              </span>
            </span>
          </div>
          <span className="font-mono-data tabular-nums">
            Satuan: {unitLabel}
          </span>
        </div>

        <div className="w-full h-64 sm:h-72" role="img" aria-label={`Grafik batang perbandingan IKE aktual ${currentDisp.toFixed(dec)} ${unitLabel} terhadap acuan Permen ESDM 13/2012 untuk tipologi ${criteria.name}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 24, right: 16, left: 4, bottom: 6 }}
              barCategoryGap="24%"
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#DFDDD6"
                strokeOpacity={0.65}
                vertical={false}
              />

              {/* Highlight shaded band for Efficiency Gap or Efficiency Safety Margin */}
              {hasEfficiencyGap ? (
                <ReferenceArea
                  y1={efDisp}
                  y2={currentDisp}
                  fill="#9E4A2A"
                  fillOpacity={0.08}
                  ifOverflow="extendDomain"
                />
              ) : (
                <ReferenceArea
                  y1={currentDisp}
                  y2={efDisp}
                  fill="#1F5C46"
                  fillOpacity={0.06}
                  ifOverflow="extendDomain"
                />
              )}

              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                axisLine={{ stroke: '#DFDDD6' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, yMax]}
                tickFormatter={(v: number) => v.toFixed(tickDec)}
                tick={{ fontSize: 10.5, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                axisLine={false}
                tickLine={false}
                width={46}
              />

              <Tooltip
                cursor={{ fill: 'rgba(31, 92, 70, 0.06)' }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const datum = payload[0]?.payload as ChartDatum | undefined;
                  if (!datum) return null;

                  return (
                    <div className="rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] px-3.5 py-2.5 shadow-sm text-xs space-y-1.5 max-w-[260px]">
                      <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        {datum.label}
                      </p>
                      <p className="font-mono-data tabular-nums text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        {datum.totalValue.toFixed(dec)}{' '}
                        <span className="text-[11px] font-normal text-[#647068] dark:text-[#8E9B93]">
                          {unitLabel}
                        </span>
                      </p>

                      {datum.key === 'current' && datum.gapValue > 0 && (
                        <div className="pt-1 border-t border-[#ECEAE3] dark:border-[#222B26] space-y-0.5 text-[11px] font-mono-data tabular-nums">
                          <div className="flex justify-between gap-4 text-[#515C55] dark:text-[#A4B0A9]">
                            <span>Dalam batas Efisien</span>
                            <span>{datum.baseValue.toFixed(dec)}</span>
                          </div>
                          <div className="flex justify-between gap-4 font-semibold text-[#9E4A2A] dark:text-[#F09A79]">
                            <span>Celah Efisiensi</span>
                            <span>+{datum.gapValue.toFixed(dec)}</span>
                          </div>
                        </div>
                      )}

                      {datum.key !== 'ef' && (
                        <p
                          className={`text-[11px] font-mono-data tabular-nums ${
                            datum.deltaToEf <= 0
                              ? 'text-[#1F5C46] dark:text-[#34D399]'
                              : 'text-[#9E4A2A] dark:text-[#F09A79]'
                          }`}
                        >
                          vs Target Efisien:{' '}
                          {datum.deltaToEf <= 0
                            ? `−${Math.abs(datum.deltaToEf).toFixed(dec)}`
                            : `+${datum.deltaToEf.toFixed(dec)}`}{' '}
                          ({datum.deltaToEf <= 0 ? '' : '+'}
                          {datum.deltaToEfPct.toFixed(1)}%)
                        </p>
                      )}

                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] leading-snug">
                        {datum.description}
                      </p>
                    </div>
                  );
                }}
              />

              {/* Subtle Reference Line for Sangat Efisien */}
              <ReferenceLine
                y={seDisp}
                stroke="#1F5C46"
                strokeDasharray="2 4"
                strokeOpacity={0.6}
                strokeWidth={1.2}
                label={{
                  value: `Sangat Efisien (${seDisp.toFixed(dec)})`,
                  position: 'insideBottomRight',
                  fill: '#1F5C46',
                  fontSize: 9.5,
                  fontFamily: 'JetBrains Mono',
                }}
              />

              {/* Primary Reference Line for Regulated Target Efisien */}
              <ReferenceLine
                y={efDisp}
                stroke="#0E7490"
                strokeDasharray="5 4"
                strokeWidth={1.6}
                label={{
                  value: `Target Efisien (${efDisp.toFixed(dec)})`,
                  position: 'insideTopRight',
                  fill: '#0E7490',
                  fontSize: 10,
                  fontFamily: 'JetBrains Mono',
                  fontWeight: 600,
                }}
              />

              {/* Base Segment (Compliant Portion for Current Building + Benchmark Bars) */}
              <Bar
                dataKey="baseValue"
                stackId="ike"
                maxBarSize={68}
                radius={[4, 4, 0, 0]}
              >
                {chartData.map((entry) => (
                  <Cell
                    key={entry.key}
                    fill={entry.baseColor}
                    fillOpacity={entry.key === 'current' ? 1 : 0.72}
                  />
                ))}
                <LabelList
                  dataKey="totalValue"
                  position="top"
                  content={(props) => {
                    const { x, y, width, index } = props;
                    if (
                      typeof x !== 'number' ||
                      typeof y !== 'number' ||
                      typeof width !== 'number' ||
                      typeof index !== 'number'
                    ) {
                      return null;
                    }
                    const item = chartData[index];
                    // If current bar has a gap, label renders above the stacked gap bar instead
                    if (!item || item.gapValue > 0) return null;
                    return (
                      <text
                        x={x + width / 2}
                        y={y - 7}
                        textAnchor="middle"
                        fontSize={10.5}
                        fontFamily="JetBrains Mono"
                        fontWeight={item.key === 'current' ? 700 : 500}
                        fill={item.key === 'current' ? '#1F5C46' : '#647068'}
                      >
                        {item.totalValue.toFixed(dec)}
                      </text>
                    );
                  }}
                />
              </Bar>

              {/* Stacked Efficiency Gap Segment (Visible Only When IKE Aktual > Target Efisien) */}
              <Bar
                dataKey="gapValue"
                stackId="ike"
                maxBarSize={68}
                fill="#9E4A2A"
                radius={[4, 4, 0, 0]}
              >
                <LabelList
                  dataKey="gapValue"
                  position="top"
                  content={(props) => {
                    const { x, y, width, index } = props;
                    if (
                      typeof x !== 'number' ||
                      typeof y !== 'number' ||
                      typeof width !== 'number' ||
                      typeof index !== 'number'
                    ) {
                      return null;
                    }
                    const item = chartData[index];
                    if (!item || item.gapValue <= 0) return null;
                    return (
                      <text
                        x={x + width / 2}
                        y={y - 7}
                        textAnchor="middle"
                        fontSize={10.5}
                        fontFamily="JetBrains Mono"
                        fontWeight={700}
                        fill="#9E4A2A"
                      >
                        {item.totalValue.toFixed(dec)} (+{item.gapValue.toFixed(dec)})
                      </text>
                    );
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
