import React from 'react';
import { formatIdr } from '../data/rabAhspData';
import type { RabExecutiveReportData, ReportVolumeRow } from '../utils/rabReportBuilder';
import { LoadingImage } from './LoadingImage';

function formatCompactRp(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `Rp ${(value / 1_000_000_000).toFixed(2)} M`;
  }
  if (abs >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toFixed(1)} Jt`;
  }
  if (abs >= 1_000) {
    return `Rp ${Math.round(value / 1_000).toLocaleString('id-ID')} Rb`;
  }
  return formatIdr(value);
}

/* ============================================================================
   1. HORIZONTAL BAR CHART — DISTRIBUSI BIAYA 13 DIVISI PEKERJAAN (SHEET RAB)
   Sorted largest -> smallest with crisp Rupiah & Bobot (%) labels on paper
   ============================================================================ */
export const DivisionDistributionBarSvg: React.FC<{
  divisions: RabExecutiveReportData['rab']['sortedActiveDivisions'];
}> = ({ divisions }) => {
  if (divisions.length === 0) {
    return (
      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500 text-center">
        Belum ada data kelompok pekerjaan untuk divisualisasikan.
      </div>
    );
  }

  const maxVal = Math.max(...divisions.map((d) => d.subtotal), 1);
  const rowH = 26;
  const padT = 14;
  const padB = 14;
  const labelW = 192;
  const valueColW = 158;
  const svgW = 720;
  const barAreaW = svgW - labelW - valueColW - 20;
  const svgH = padT + divisions.length * rowH + padB;

  const palette = [
    '#064E3B',
    '#065F46',
    '#047857',
    '#059669',
    '#10B981',
    '#14B8A6',
    '#0D9488',
    '#0F766E',
    '#115E59',
    '#34D399',
    '#2DD4BF',
    '#6EE7B7',
    '#5EEAD4',
  ];

  return (
    <div
      className="print-avoid-break rounded-xl border border-[#D1FAE5] bg-white p-3.5"
      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#064E3B]">
            Grafik 1 · Distribusi Biaya Kelompok Pekerjaan
          </p>
          <p className="text-[9.5px] text-slate-500">
            Urutan penyerap anggaran terbesar hingga terkecil
          </p>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[9.5px] font-mono-data font-bold text-[#064E3B]">
          {divisions.length} Kelompok Aktif
        </span>
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Grafik Batang Horizontal Distribusi Biaya Kelompok Pekerjaan"
      >
        {/* Subtle vertical gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const gx = labelW + t * barAreaW;
          return (
            <line
              key={t}
              x1={gx}
              y1={padT - 4}
              x2={gx}
              y2={svgH - padB + 4}
              stroke="#E2E8F0"
              strokeWidth={t === 0 ? 1.1 : 0.75}
              strokeDasharray={t === 0 ? undefined : '3 3'}
            />
          );
        })}

        {divisions.map((div, idx) => {
          const y = padT + idx * rowH;
          const barW = Math.max(4, (div.subtotal / maxVal) * barAreaW);
          const color = palette[idx % palette.length];
          const labelText = `${div.roman}. ${div.shortName}`;
          const trimmedLabel = labelText.length > 29 ? `${labelText.slice(0, 28)}…` : labelText;

          return (
            <g key={div.id}>
              {/* Subtle alternating row band */}
              {idx % 2 === 1 && (
                <rect x={0} y={y - 1} width={svgW} height={rowH} fill="#F8FAFC" rx={3} />
              )}

              {/* Division name */}
              <text
                x={labelW - 8}
                y={y + 15.5}
                textAnchor="end"
                fontSize={10}
                fontWeight={idx < 3 ? 700 : 500}
                fill={idx < 3 ? '#064E3B' : '#1E293B'}
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {trimmedLabel}
              </text>

              {/* Background track */}
              <rect
                x={labelW}
                y={y + 5}
                width={barAreaW}
                height={14}
                rx={4}
                fill="#F1F5F9"
              />

              {/* Colored vector bar */}
              <rect
                x={labelW}
                y={y + 5}
                width={barW}
                height={14}
                rx={4}
                fill={color}
              />

              {/* Exact Rupiah + Percentage directly readable on paper */}
              <text
                x={labelW + barAreaW + 8}
                y={y + 15.5}
                fontSize={9.5}
                fontWeight={700}
                fill="#0F172A"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {formatIdr(div.subtotal)}
              </text>
              <text
                x={svgW - 4}
                y={y + 15.5}
                textAnchor="end"
                fontSize={9.5}
                fontWeight={700}
                fill="#047857"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {div.weightPct.toFixed(1)}%
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/* ============================================================================
   1B. VECTOR DONUT CHART — PERBANDINGAN TOTAL ANGGARAN ANTAR-PEKERJAAN (SHEET RAB)
   Zero-animation pure SVG vector donut synced 100% with RAB table divisions
   ============================================================================ */
export const DivisionBudgetDonutSvg: React.FC<{
  divisions: RabExecutiveReportData['rab']['sortedActiveDivisions'];
  grandSubtotal: number;
}> = ({ divisions, grandSubtotal }) => {
  if (divisions.length === 0 || grandSubtotal <= 0) {
    return null;
  }

  const palette = [
    '#064E3B',
    '#047857',
    '#10B981',
    '#0F766E',
    '#14B8A6',
    '#0284C7',
    '#3B82F6',
    '#D97706',
    '#EA580C',
    '#64748B',
    '#475569',
    '#0D9488',
    '#059669',
  ];

  const radius = 58;
  const cx = 82;
  const cy = 82;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const arcs = divisions.map((div, idx) => {
    const frac = Math.max(0, div.subtotal / grandSubtotal);
    const dashLen = frac * circumference;
    const dashOffset = -cumulative * circumference;
    cumulative += frac;
    return {
      ...div,
      color: palette[idx % palette.length],
      dashLen,
      dashOffset,
    };
  });

  const topDiv = arcs[0];

  return (
    <div
      className="print-avoid-break rounded-xl border border-[#D1FAE5] bg-white p-3.5"
      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-200">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#064E3B]">
            Diagram Donat · Perbandingan Anggaran Antar-Pekerjaan
          </p>
          <p className="text-[9.5px] text-slate-500">
            Dominan: {topDiv.roman}. {topDiv.shortName} · {topDiv.weightPct.toFixed(1)}%
          </p>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[9.5px] font-mono-data font-bold text-[#064E3B] tabular-nums">
          {arcs.length} Kelompok
        </span>
      </div>

      <div className="grid grid-cols-12 gap-3 items-center">
        <div className="col-span-4 flex items-center justify-center">
          <svg
            viewBox="0 0 164 164"
            className="w-36 h-36 block"
            role="img"
            aria-label="Diagram Donat Perbandingan Total Anggaran Antar-Pekerjaan"
          >
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="#F1F5F9"
              strokeWidth={22}
            />
            {arcs.map((arc) => (
              <circle
                key={arc.id}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={22}
                strokeDasharray={`${arc.dashLen} ${circumference}`}
                strokeDashoffset={arc.dashOffset}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            ))}
            <text
              x={cx}
              y={cy - 6}
              textAnchor="middle"
              fontSize={7.5}
              fontWeight={600}
              fill="#64748B"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              SUBTOTAL RAB
            </text>
            <text
              x={cx}
              y={cy + 9}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight={800}
              fill="#064E3B"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {formatCompactRp(grandSubtotal)}
            </text>
          </svg>
        </div>

        <div className="col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {arcs.map((arc) => (
            <div
              key={arc.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: arc.color }}
                />
                <span className="text-[8.8px] font-semibold text-slate-800 truncate">
                  {arc.roman}. {arc.shortName}
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="font-mono-data text-[8.8px] font-bold text-[#064E3B] tabular-nums">
                  {arc.weightPct.toFixed(1)}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   2. DONUT CHART — KOMPOSISI UPAH, BAHAN & ALAT (DARI R UBA, TAMPIL DI RAB)
   ============================================================================ */
export const UbaCompositionDonutSvg: React.FC<{
  ruba: RabExecutiveReportData['ruba'];
}> = ({ ruba }) => {
  const total = Math.max(ruba.totalDirect, 1);
  const slices = [
    {
      key: 'bahan',
      label: 'Bahan / Material',
      amount: ruba.totalBahan,
      pct: ruba.bahanPct,
      color: '#064E3B',
      bgLight: '#ECFDF5',
      borderColor: '#A7F3D0',
    },
    {
      key: 'upah',
      label: 'Upah Tenaga Kerja',
      amount: ruba.totalUpah,
      pct: ruba.upahPct,
      color: '#10B981',
      bgLight: '#F0FDF4',
      borderColor: '#86EFAC',
    },
    {
      key: 'alat',
      label: 'Peralatan / Sewa',
      amount: ruba.totalAlat,
      pct: ruba.alatPct,
      color: '#D97706',
      bgLight: '#FFFBEB',
      borderColor: '#FDE68A',
    },
  ];

  // SVG stroke-dasharray donut geometry
  const radius = 58;
  const cx = 82;
  const cy = 82;
  const circumference = 2 * Math.PI * radius;

  let cumulativeFraction = 0;
  const arcs = slices.map((s) => {
    const frac = ruba.totalDirect > 0 ? s.amount / total : 0;
    const dashLen = frac * circumference;
    const dashOffset = -cumulativeFraction * circumference;
    cumulativeFraction += frac;
    return { ...s, frac, dashLen, dashOffset };
  });

  return (
    <div
      className="print-avoid-break rounded-xl border border-[#D1FAE5] bg-white p-3.5"
      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-200">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#064E3B]">
            Grafik 2 · Komposisi Biaya Upah, Bahan &amp; Alat
          </p>
          <p className="text-[9.5px] text-slate-500">
            Struktur biaya langsung konstruksi sebelum Overhead &amp; PPN 11%
          </p>
        </div>
        <span className="px-2 py-0.5 rounded bg-slate-100 text-[9.5px] font-mono-data font-bold text-slate-700">
          Direct Cost
        </span>
      </div>

      <div className="grid grid-cols-12 gap-3 items-center">
        {/* Vector Donut SVG */}
        <div className="col-span-5 flex items-center justify-center">
          <svg
            viewBox="0 0 164 164"
            className="w-36 h-36 block"
            role="img"
            aria-label="Grafik Donat Komposisi Upah, Bahan dan Alat"
          >
            {/* Base track */}
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth={22}
            />
            {arcs.map((a) =>
              a.dashLen > 0.5 ? (
                <circle
                  key={a.key}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={a.color}
                  strokeWidth={22}
                  strokeDasharray={`${a.dashLen} ${circumference}`}
                  strokeDashoffset={a.dashOffset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                />
              ) : null
            )}
            {/* Inner white hole for crisp center readout */}
            <circle cx={cx} cy={cy} r={44} fill="#FFFFFF" />
            <text
              x={cx}
              y={cy - 6}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight={600}
              fill="#64748B"
              fontFamily="system-ui, sans-serif"
            >
              TOTAL R UBA
            </text>
            <text
              x={cx}
              y={cy + 9}
              textAnchor="middle"
              fontSize={11}
              fontWeight={800}
              fill="#064E3B"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              {formatCompactRp(ruba.totalDirect)}
            </text>
          </svg>
        </div>

        {/* Side breakdown legend with exact Rupiah & % */}
        <div className="col-span-7 space-y-2">
          {slices.map((s) => (
            <div
              key={s.key}
              className="rounded-lg px-2.5 py-2 border flex items-center justify-between gap-2"
              style={{ backgroundColor: s.bgLight, borderColor: s.borderColor }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold text-slate-900 leading-tight truncate">
                    {s.label}
                  </p>
                  <p className="text-[9.5px] font-mono-data text-slate-600 tabular-nums">
                    {formatIdr(s.amount)}
                  </p>
                </div>
              </div>
              <span
                className="font-mono-data text-xs font-extrabold tabular-nums shrink-0"
                style={{ color: s.color }}
              >
                {s.pct.toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   3. FLOOR COMPARISON BAR CHART — PERBANDINGAN BIAYA PER LANTAI / ZONA
   Displayed on Section REKAP LANTAI (Total Biaya & Biaya per m²)
   ============================================================================ */
export const FloorComparisonBarSvg: React.FC<{
  floors: RabExecutiveReportData['rekapLantai']['floors'];
}> = ({ floors }) => {
  const activeFloors = floors.filter((f) => f.subtotal > 0 || f.itemCount > 0);
  if (activeFloors.length === 0) {
    return (
      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500 text-center">
        Belum ada distribusi biaya per lantai/zona.
      </div>
    );
  }

  const maxSubtotal = Math.max(...activeFloors.map((f) => f.subtotal), 1);
  const maxPerM2 = Math.max(...activeFloors.map((f) => f.costPerM2), 1);

  const svgW = 720;
  const svgH = 230;
  const padL = 62;
  const padR = 24;
  const padT = 30;
  const padB = 54;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const groupW = plotW / activeFloors.length;
  const singleBarW = Math.min(34, Math.max(12, groupW * 0.3));

  return (
    <div
      className="print-avoid-break rounded-xl border border-[#D1FAE5] bg-white p-3.5"
      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#064E3B]">
            Grafik 3 · Perbandingan Total Biaya &amp; Biaya per m² Antar-Lantai / Zona
          </p>
          <p className="text-[9.5px] text-slate-500">
            Visualisasi sebaran anggaran konstruksi dan intensitas biaya tiap zona bangunan
          </p>
        </div>
        <div className="flex items-center gap-3 text-[9.5px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-[#064E3B]">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#064E3B] inline-block" />
            Total Biaya
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#047857]">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#10B981] inline-block" />
            Biaya / m²
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Grafik Batang Perbandingan Biaya per Lantai dan Zona"
      >
        {/* Horizontal Gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + plotH - t * plotH;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={svgW - padR}
                y2={y}
                stroke={t === 0 ? '#94A3B8' : '#E2E8F0'}
                strokeWidth={t === 0 ? 1.1 : 0.75}
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fontSize={8.5}
                fill="#64748B"
                fontFamily="ui-monospace, monospace"
              >
                {formatCompactRp(maxSubtotal * t).replace('Rp ', '')}
              </text>
            </g>
          );
        })}

        {activeFloors.map((fl, idx) => {
          const cx = padL + idx * groupW + groupW / 2;
          const hSub = Math.max(3, (fl.subtotal / maxSubtotal) * plotH);
          const hM2 = Math.max(3, (fl.costPerM2 / maxPerM2) * plotH);
          const ySub = padT + plotH - hSub;
          const yM2 = padT + plotH - hM2;
          const xSub = cx - singleBarW - 2.5;
          const xM2 = cx + 2.5;
          const shortFloor = fl.floor.length > 15 ? `${fl.floor.slice(0, 14)}…` : fl.floor;

          return (
            <g key={fl.floor}>
              {/* Total Cost Bar (Deep Forest) */}
              <rect
                x={xSub}
                y={ySub}
                width={singleBarW}
                height={hSub}
                rx={3.5}
                fill="#064E3B"
              />
              <text
                x={xSub + singleBarW / 2}
                y={ySub - 5}
                textAnchor="middle"
                fontSize={8}
                fontWeight={700}
                fill="#064E3B"
                fontFamily="ui-monospace, monospace"
              >
                {formatCompactRp(fl.subtotal).replace('Rp ', '')}
              </text>

              {/* Cost/m² Bar (Emerald) */}
              <rect
                x={xM2}
                y={yM2}
                width={singleBarW}
                height={hM2}
                rx={3.5}
                fill="#10B981"
              />
              <text
                x={xM2 + singleBarW / 2}
                y={yM2 - 5}
                textAnchor="middle"
                fontSize={8}
                fontWeight={700}
                fill="#047857"
                fontFamily="ui-monospace, monospace"
              >
                {formatCompactRp(fl.costPerM2).replace('Rp ', '')}
              </text>

              {/* X-Axis Floor Name + Weight Badge */}
              <text
                x={cx}
                y={padT + plotH + 15}
                textAnchor="middle"
                fontSize={9.5}
                fontWeight={700}
                fill="#0F172A"
                fontFamily="system-ui, sans-serif"
              >
                {shortFloor}
              </text>
              <text
                x={cx}
                y={padT + plotH + 28}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight={600}
                fill="#047857"
                fontFamily="ui-monospace, monospace"
              >
                Porsi {fl.weightPct.toFixed(1)}% · {fl.itemCount} item
              </text>
              <text
                x={cx}
                y={padT + plotH + 40}
                textAnchor="middle"
                fontSize={7.8}
                fill="#64748B"
                fontFamily="ui-monospace, monospace"
              >
                {formatIdr(fl.costPerM2)}/m²
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/* ============================================================================
   4. TKDN STACKED PROGRESS VISUAL — KDN VS KLN (SHEET TKDN)
   ============================================================================ */
export const TkdnProgressVisualSvg: React.FC<{
  tkdn: RabExecutiveReportData['tkdn'];
  ruba: RabExecutiveReportData['ruba'];
}> = ({ tkdn, ruba }) => {
  const kdnPct = Math.min(100, Math.max(0, tkdn.tkdnPct));
  const klnPct = Math.max(0, 100 - kdnPct);
  const svgW = 720;
  const barX = 12;
  const barW = svgW - 24;
  const kdnW = (kdnPct / 100) * barW;
  const targetX = barX + (tkdn.targetMinPct / 100) * barW;

  const groupBars = [
    {
      label: 'Upah Tenaga Kerja',
      total: ruba.totalUpah,
      kdn: tkdn.upahKdn,
      pct: ruba.totalUpah > 0 ? (tkdn.upahKdn / ruba.totalUpah) * 100 : 0,
      color: '#10B981',
    },
    {
      label: 'Bahan / Material',
      total: ruba.totalBahan,
      kdn: tkdn.bahanKdn,
      pct: ruba.totalBahan > 0 ? (tkdn.bahanKdn / ruba.totalBahan) * 100 : 0,
      color: '#064E3B',
    },
    {
      label: 'Peralatan / Sewa',
      total: ruba.totalAlat,
      kdn: tkdn.alatKdn,
      pct: ruba.totalAlat > 0 ? (tkdn.alatKdn / ruba.totalAlat) * 100 : 0,
      color: '#0D9488',
    },
  ];

  return (
    <div
      className="print-avoid-break rounded-xl border border-[#D1FAE5] bg-white p-3.5 space-y-3"
      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#064E3B]">
            Grafik 4 · Rasio Komponen Dalam Negeri vs Komponen Luar Negeri
          </p>
          <p className="text-[9.5px] text-slate-500">
            Evaluasi capaian TKDN terhadap ambang batas minimal konstruksi nasional · {tkdn.targetMinPct}%
          </p>
        </div>
        <span
          className="px-2.5 py-1 rounded-md text-[9.5px] font-mono-data font-bold border"
          style={{
            backgroundColor: tkdn.meetsTarget ? '#ECFDF5' : '#FEF2F2',
            borderColor: tkdn.meetsTarget ? '#10B981' : '#EF4444',
            color: tkdn.meetsTarget ? '#064E3B' : '#991B1B',
          }}
        >
          {tkdn.meetsTarget
            ? `✓ MEMENUHI TARGET TKDN (${kdnPct.toFixed(1)}% ≥ ${tkdn.targetMinPct}%)`
            : `⚠ DI BAWAH TARGET TKDN (${kdnPct.toFixed(1)}% < ${tkdn.targetMinPct}%)`}
        </span>
      </div>

      {/* Main Stacked Progress Bar SVG */}
      <svg
        viewBox={`0 0 ${svgW} 82`}
        className="w-full h-auto block"
        role="img"
        aria-label="Grafik Batang Bertumpuk Rasio KDN versus KLN"
      >
        <defs>
          <linearGradient id="kdnForestGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#064E3B" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>

        {/* Top labels */}
        <text x={barX} y={13} fontSize={9.5} fontWeight={700} fill="#064E3B" fontFamily="system-ui, sans-serif">
          KDN: {kdnPct.toFixed(1)}% · {formatIdr(tkdn.totalKdn)}
        </text>
        <text
          x={barX + barW}
          y={13}
          textAnchor="end"
          fontSize={9.5}
          fontWeight={700}
          fill="#64748B"
          fontFamily="system-ui, sans-serif"
        >
          KLN: {klnPct.toFixed(1)}% · {formatIdr(tkdn.totalKln)}
        </text>

        {/* Stacked bar track (KLN background) */}
        <rect x={barX} y={22} width={barW} height={30} rx={7} fill="#CBD5E1" />

        {/* KDN filled bar */}
        {kdnW > 2 && (
          <rect x={barX} y={22} width={kdnW} height={30} rx={7} fill="url(#kdnForestGrad)" />
        )}

        {/* Direct inside bar percentage callouts */}
        {kdnPct >= 14 && (
          <text
            x={barX + kdnW / 2}
            y={41}
            textAnchor="middle"
            fontSize={11}
            fontWeight={800}
            fill="#FFFFFF"
            fontFamily="ui-monospace, monospace"
          >
            KDN {kdnPct.toFixed(1)}%
          </text>
        )}
        {klnPct >= 14 && (
          <text
            x={barX + kdnW + (barW - kdnW) / 2}
            y={41}
            textAnchor="middle"
            fontSize={10.5}
            fontWeight={700}
            fill="#334155"
            fontFamily="ui-monospace, monospace"
          >
            KLN {klnPct.toFixed(1)}%
          </text>
        )}

        {/* Minimum 40% Target Marker */}
        <line
          x1={targetX}
          y1={18}
          x2={targetX}
          y2={62}
          stroke="#B45309"
          strokeWidth={1.6}
          strokeDasharray="3 2"
        />
        <text
          x={targetX}
          y={75}
          textAnchor="middle"
          fontSize={8.5}
          fontWeight={700}
          fill="#B45309"
          fontFamily="ui-monospace, monospace"
        >
          Target Minimal TKDN · {tkdn.targetMinPct}%
        </text>
      </svg>

      {/* 3 Sub-bars by Resource Category */}
      <div className="grid grid-cols-3 gap-2.5 pt-1">
        {groupBars.map((g) => (
          <div key={g.label} className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-2.5 space-y-1">
            <div className="flex items-center justify-between text-[9.5px]">
              <span className="font-semibold text-slate-700">{g.label}</span>
              <span className="font-mono-data font-bold text-[#064E3B]">{g.pct.toFixed(1)}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.min(100, g.pct)}%`, backgroundColor: g.color }}
              />
            </div>
            <p className="text-[8.8px] font-mono-data text-slate-500 tabular-nums">
              KDN {formatIdr(g.kdn)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
   5. SECTION V — ARCHITECTURAL DIMENSION SKETCH PREVIEW (SVG / UPLOADED IMAGE)
   Ensures every Volume Back-Up row shows crisp engineering sketch preview
   ============================================================================ */
export const VolumeSketchPreviewSvg: React.FC<{ row: ReportVolumeRow }> = ({ row }) => {
  if (row.sketchImageDataUrl) {
    return (
      <div className="w-24 h-16 max-h-[64px] rounded border border-slate-300 bg-white overflow-hidden flex items-center justify-center p-0.5">
        <LoadingImage
          src={row.sketchImageDataUrl}
          alt={`Sketsa ${row.name}`}
          className="object-contain w-full h-full max-h-[64px] rounded"
        />
      </div>
    );
  }

  // Render crisp architectural geometry sketch based on available dimensions (3D Prism / 2D Plan / Linear)
  const is3D = row.hasDims && row.p > 0 && row.l > 0 && row.t > 0;
  const is2D = row.hasDims && !is3D && ((row.p > 0 && row.l > 0) || (row.p > 0 && row.t > 0) || (row.l > 0 && row.t > 0));

  return (
    <svg
      viewBox="0 0 112 62"
      className="w-24 h-14 block rounded border border-slate-200 bg-[#F8FAFC]"
      role="img"
      aria-label={`Sketsa dimensi ${row.name}`}
    >
      {is3D ? (
        <>
          {/* Isometric 3D Block */}
          <polygon points="22,42 64,42 82,30 40,30" fill="#D1FAE5" stroke="#064E3B" strokeWidth="1" />
          <polygon points="22,20 64,20 82,8 40,8" fill="#ECFDF5" stroke="#064E3B" strokeWidth="1" />
          <polygon points="22,20 64,20 64,42 22,42" fill="#A7F3D0" fillOpacity="0.65" stroke="#064E3B" strokeWidth="1" />
          <polygon points="64,20 82,8 82,30 64,42" fill="#6EE7B7" fillOpacity="0.55" stroke="#064E3B" strokeWidth="1" />
          {/* Dimension labels P, L, T */}
          <text x="43" y="54" textAnchor="middle" fontSize="8" fontWeight="700" fill="#064E3B" fontFamily="ui-monospace, monospace">
            P:{row.p}m
          </text>
          <text x="90" y="23" fontSize="7.5" fontWeight="700" fill="#047857" fontFamily="ui-monospace, monospace">
            T:{row.t}
          </text>
          <text x="79" y="45" fontSize="7.5" fontWeight="700" fill="#0F766E" fontFamily="ui-monospace, monospace">
            L:{row.l}
          </text>
        </>
      ) : is2D ? (
        <>
          {/* 2D Elevation / Plan Rectangle with hatched corner */}
          <rect x="20" y="12" width="62" height="32" fill="#ECFDF5" stroke="#064E3B" strokeWidth="1.2" />
          <line x1="20" y1="12" x2="82" y2="44" stroke="#10B981" strokeWidth="0.6" strokeDasharray="2 2" />
          <line x1="82" y1="12" x2="20" y2="44" stroke="#10B981" strokeWidth="0.6" strokeDasharray="2 2" />
          <text x="51" y="56" textAnchor="middle" fontSize="8" fontWeight="700" fill="#064E3B" fontFamily="ui-monospace, monospace">
            {row.p > 0 ? `P:${row.p}m` : `L:${row.l}m`}
          </text>
          <text x="96" y="30" textAnchor="middle" fontSize="7.8" fontWeight="700" fill="#047857" fontFamily="ui-monospace, monospace">
            {row.t > 0 ? `T:${row.t}` : `L:${row.l}`}
          </text>
        </>
      ) : (
        <>
          {/* Linear / Direct Volume Schematic */}
          <line x1="16" y1="28" x2="96" y2="28" stroke="#064E3B" strokeWidth="2" />
          <line x1="16" y1="22" x2="16" y2="34" stroke="#064E3B" strokeWidth="1.2" />
          <line x1="96" y1="22" x2="96" y2="34" stroke="#064E3B" strokeWidth="1.2" />
          <circle cx="56" cy="28" r="3" fill="#10B981" />
          <text x="56" y="18" textAnchor="middle" fontSize="8" fontWeight="700" fill="#064E3B" fontFamily="ui-monospace, monospace">
            {row.totalVolume.toFixed(2)} {row.unit}
          </text>
          <text x="56" y="48" textAnchor="middle" fontSize="7.2" fill="#475569" fontFamily="system-ui, sans-serif">
            {row.hasDims ? `Dimensi ${row.p || row.l || row.t}m` : 'Vol. Langsung'}
          </text>
        </>
      )}
    </svg>
  );
};
