import React, { useMemo } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { PieChart as PieChartIcon } from 'lucide-react';
import { formatIdr } from '../data/rabAhspData';

export interface RabDonutGroupItem {
  id: string;
  code: string;
  label: string;
  subtotal: number;
  weightPct: number;
  itemCount: number;
}

interface RabCostDonutChartPanelProps {
  groups: RabDonutGroupItem[];
  grandSubtotal: number;
  modeLabel?: string;
}

const DONUT_PALETTE = [
  '#064E3B', // Deep Forest Emerald
  '#047857', // Emerald 700
  '#10B981', // Emerald 500
  '#0F766E', // Teal 700
  '#14B8A6', // Teal 500
  '#0284C7', // Sky 600
  '#3B82F6', // Blue 500
  '#D97706', // Amber 600
  '#EA580C', // Orange 600
  '#64748B', // Slate 500
  '#475569', // Slate 600
  '#0D9488', // Teal 600
  '#059669', // Emerald 600
];

function formatCompactIdr(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000) {
    return `Rp ${(val / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `Rp ${(val / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  return formatIdr(val);
}

const RabCostDonutChartPanel: React.FC<RabCostDonutChartPanelProps> = ({
  groups,
  grandSubtotal,
  modeLabel = 'Anggaran Aktif',
}) => {
  const activeSlices = useMemo(() => {
    return groups
      .filter((g) => g.subtotal > 0)
      .sort((a, b) => b.subtotal - a.subtotal)
      .map((g, idx) => ({
        ...g,
        color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
        shortName: `${g.code}. ${g.label}`,
      }));
  }, [groups]);

  if (grandSubtotal <= 0 || activeSlices.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#D8D3C8] dark:border-white/15 bg-white/60 dark:bg-[#0D110F]/55 p-5 flex items-center gap-3.5 text-xs text-[#515C55] dark:text-[#96A39B]">
        <span className="w-10 h-10 rounded-xl bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#34D399] flex items-center justify-center shrink-0">
          <PieChartIcon className="w-5 h-5" />
        </span>
        <div className="space-y-0.5">
          <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Visualisasi Komposisi Biaya Kelompok Pekerjaan
          </p>
          <p className="leading-relaxed">
            Diagram donat perbandingan anggaran antar-pekerjaan akan tampil otomatis setelah volume pekerjaan diisi pada tabel RAB di atas.
          </p>
        </div>
      </div>
    );
  }

  const topGroup = activeSlices[0];

  return (
    <div className="rounded-2xl border border-[#E4DFD5] dark:border-white/12 bg-white/80 dark:bg-[#0D110F]/75 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-[#EDF5F1] dark:bg-[#152821] text-[#064E3B] dark:text-[#34D399] flex items-center justify-center shrink-0">
            <PieChartIcon className="w-4 h-4" />
          </span>
          <div>
            <h4 className="text-xs sm:text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              Diagram Donat Komposisi Anggaran per Kelompok Pekerjaan
            </h4>
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              {activeSlices.length} kelompok pekerjaan aktif · Dominan:{' '}
              <strong className="text-[#064E3B] dark:text-[#34D399]">
                {topGroup.code}. {topGroup.label} · {topGroup.weightPct.toFixed(1)}%
              </strong>
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#EDF5F1] dark:bg-[#152821] text-[10.5px] font-mono-data font-semibold text-[#064E3B] dark:text-[#34D399]">
          {modeLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Donut Chart Container */}
        <div className="lg:col-span-5 relative h-[230px] sm:h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={activeSlices}
                dataKey="subtotal"
                nameKey="shortName"
                cx="50%"
                cy="50%"
                innerRadius="58%"
                outerRadius="86%"
                paddingAngle={2}
                stroke="none"
                isAnimationActive={false}
              >
                {activeSlices.map((entry) => (
                  <Cell key={entry.id} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: unknown, _name: unknown, item: { payload?: (typeof activeSlices)[number] }) => {
                  const num = typeof value === 'number' ? value : Number(value) || 0;
                  const pct = item?.payload ? ` ${item.payload.weightPct.toFixed(2)}%` : '';
                  return [`${formatIdr(num)}${pct}`, item?.payload?.shortName || 'Biaya'];
                }}
                contentStyle={{
                  borderRadius: '14px',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  backgroundColor: 'rgba(255, 255, 255, 0.96)',
                  fontSize: '11.5px',
                  color: '#171B18',
                  boxShadow: '0 8px 24px rgba(6, 78, 59, 0.12)',
                }}
              />
            </PieChart>
          </ResponsiveContainer>

          {/* Center Summary Metric */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <span className="text-[10px] font-mono-data uppercase tracking-wider text-[#647068] dark:text-[#8E9B93]">
              Subtotal RAB
            </span>
            <span className="font-mono-data text-sm sm:text-base font-bold text-[#064E3B] dark:text-[#34D399] tabular-nums mt-0.5">
              {formatCompactIdr(grandSubtotal)}
            </span>
            <span className="text-[10px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
              {activeSlices.length} kelompok
            </span>
          </div>
        </div>

        {/* Structured Legend Breakdown */}
        <div className="lg:col-span-7 space-y-2 max-h-[250px] overflow-y-auto pr-1">
          {activeSlices.map((slice) => (
            <div
              key={slice.id}
              className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 bg-[#F7F5F0]/80 dark:bg-[#141A17] border border-[#ECE7DD]/90 dark:border-white/8"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="font-mono-data text-[11px] font-bold text-[#064E3B] dark:text-[#34D399] shrink-0">
                  {slice.code}
                </span>
                <span className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] truncate">
                  {slice.label}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="hidden sm:inline font-mono-data text-[11px] text-[#424D46] dark:text-[#B9C4BD] tabular-nums">
                  {formatIdr(slice.subtotal)}
                </span>
                <span className="font-mono-data text-xs font-bold text-[#064E3B] dark:text-[#34D399] tabular-nums w-12 text-right">
                  {slice.weightPct.toFixed(1)}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default RabCostDonutChartPanel;
