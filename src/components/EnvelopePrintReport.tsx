import React from 'react';
import { createPortal } from 'react-dom';
import {
  getUnitLabels,
  toDisplayArea,
  toDisplayFlux,
  type UnitSystem,
} from '../utils/units';

export interface OttvPrintRow {
  short: string;
  name: string;
  areaM2: number;
  wwrPct: number;
  frameShort: string;
  cw: number;
  cg: number;
  rg: number;
  tot: number;
  pass: boolean;
}

interface EnvelopePrintReportProps {
  mode: 'ottv' | 'rttv';
  consultantName: string;
  siteCity: string;
  typologyName: string;
  unitSystem: UnitSystem;
  // OTTV Data
  ottvAvgSi: number;
  ottvTargetSi: number;
  ottvTotalAreaM2: number;
  ottvAvgCw: number;
  ottvAvgCg: number;
  ottvAvgRg: number;
  ottvPassCount: number;
  ottvActiveCount: number;
  ottvRows: OttvPrintRow[];
  activeScenarioName?: string | null;
  // RTTV Data
  rttvTotalSi: number;
  rttvLimitSi: number;
  rttvPass: boolean;
  rttvArM2: number;
  rttvAsM2: number;
  rttvSrrPct: number;
  rttvTermOpaque: number;
  rttvTermCond: number;
  rttvTermRad: number;
  rttvAlpha: number;
  rttvUr: number;
  rttvUs: number;
  rttvSc: number;
  rttvSf: number;
  rttvTdeq: number;
}

export const EnvelopePrintReport: React.FC<EnvelopePrintReportProps> = ({
  mode,
  consultantName,
  siteCity,
  typologyName,
  unitSystem,
  ottvAvgSi,
  ottvTargetSi,
  ottvTotalAreaM2,
  ottvAvgCw,
  ottvAvgCg,
  ottvAvgRg,
  ottvPassCount,
  ottvActiveCount,
  ottvRows,
  activeScenarioName,
  rttvTotalSi,
  rttvLimitSi,
  rttvPass,
  rttvArM2,
  rttvAsM2,
  rttvSrrPct,
  rttvTermOpaque,
  rttvTermCond,
  rttvTermRad,
  rttvAlpha,
  rttvUr,
  rttvUs,
  rttvSc,
  rttvSf,
  rttvTdeq,
}) => {
  if (typeof document === 'undefined') return null;

  const lbl = getUnitLabels(unitSystem);
  const fluxDec = unitSystem === 'metric' ? 1 : 2;
  const todayStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const isOttv = mode === 'ottv';
  const isPass = isOttv ? ottvAvgSi <= ottvTargetSi : rttvPass;
  const mainVal = isOttv ? ottvAvgSi : rttvTotalSi;
  const limitVal = isOttv ? ottvTargetSi : rttvLimitSi;

  // Compact Vector SVG Bar Chart for OTTV (8 directions) or RTTV (3 components)
  const svgW = 540;
  const svgH = 148;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxChartVal = isOttv
    ? Math.max(ottvTargetSi * 1.3, ...ottvRows.map((r) => r.tot * 1.15), 40)
    : Math.max(rttvLimitSi * 1.3, rttvTotalSi * 1.2, 35);
  const yPos = (v: number) => padT + plotH - (Math.min(v, maxChartVal) / maxChartVal) * plotH;
  const limitY = yPos(limitVal);

  return createPortal(
    <div
      id={`envelope-print-report-${mode}`}
      className="lab-print-sheet bg-white text-[#171B18]"
      aria-hidden="true"
    >
      {/* Official A4 Letterhead */}
      <div className="border-b-2 border-[#1E5643] pb-3 mb-4 flex items-start justify-between gap-4">
        <div>
          <p className="font-mono-data text-[8.5pt] uppercase tracking-wider text-[#1E5643] font-bold">
            GREEN BUILDING LAB — JIMMY JUAN, S.Tr.T., IAI
          </p>
          <h1 className="font-serif-display text-[19pt] font-bold text-[#171B18] leading-tight mt-0.5">
            {isOttv
              ? 'Laporan Perhitungan OTTV Selubung Bangunan'
              : 'Laporan Perhitungan RTTV Selubung Atap'}
          </h1>
          <p className="text-[8.5pt] text-[#4B554F] mt-1">
            Acuan Standar: <strong>SNI 6389:2020 &amp; Permen ESDM No. 13/2012</strong> · Kota:{' '}
            <strong>{siteCity}</strong> · Tipologi: <strong>{typologyName}</strong>
            {isOttv && activeScenarioName ? ` · Skenario: ${activeScenarioName}` : ''}
          </p>
        </div>

        <div className="text-right shrink-0">
          <span
            className="inline-block px-2.5 py-1 rounded-md font-mono-data text-[8.5pt] font-bold border"
            style={{
              backgroundColor: isPass ? '#EDF5F1' : '#FDF3EE',
              color: isPass ? '#1E5643' : '#B85D38',
              borderColor: isPass ? '#1E5643' : '#B85D38',
            }}
          >
            {isPass ? 'MEMENUHI SNI 6389:2020' : 'MELEBIHI BATAS SNI'}
          </span>
          <p className="font-mono-data text-[7.5pt] text-[#515C55] mt-1.5">Dicetak: {todayStr}</p>
          <p className="text-[7.5pt] text-[#515C55]">{consultantName}</p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-4 gap-2.5 mb-4">
        <div className="rounded-lg border border-[#D5CFC4] bg-[#FAF8F4] p-2.5">
          <p className="text-[7.5pt] text-[#515C55]">
            {isOttv ? 'OTTV Total Tertimbang' : 'Nilai RTTV Atap'}
          </p>
          <p
            className="font-mono-data text-[13pt] font-bold mt-0.5"
            style={{ color: isPass ? '#1E5643' : '#B85D38' }}
          >
            {toDisplayFlux(mainVal, unitSystem).toFixed(fluxDec)}{' '}
            <span className="text-[7.5pt] font-normal text-[#515C55]">{lbl.flux}</span>
          </p>
          <p className="font-mono-data text-[7.5pt] text-[#515C55] mt-0.5">
            Target ≤ {toDisplayFlux(limitVal, unitSystem).toFixed(fluxDec)} {lbl.flux}
          </p>
        </div>

        <div className="rounded-lg border border-[#D5CFC4] bg-[#FAF8F4] p-2.5">
          <p className="text-[7.5pt] text-[#515C55]">
            {isOttv ? 'Konduksi Dinding Masif' : 'Konduksi Atap Masif'}
          </p>
          <p className="font-mono-data text-[12pt] font-bold text-[#171B18] mt-0.5">
            {toDisplayFlux(isOttv ? ottvAvgCw : rttvTermOpaque, unitSystem).toFixed(fluxDec)}{' '}
            <span className="text-[7.5pt] font-normal text-[#515C55]">{lbl.flux}</span>
          </p>
          <p className="font-mono-data text-[7.5pt] text-[#515C55] mt-0.5">
            {isOttv ? 'Suku α·Uw·(1−WWR)·TDEk' : `α=${rttvAlpha.toFixed(2)} · Ur=${rttvUr.toFixed(2)}`}
          </p>
        </div>

        <div className="rounded-lg border border-[#D5CFC4] bg-[#FAF8F4] p-2.5">
          <p className="text-[7.5pt] text-[#515C55]">
            {isOttv ? 'Radiasi & Konduksi Kaca' : 'Konduksi & Radiasi Skylight'}
          </p>
          <p className="font-mono-data text-[12pt] font-bold text-[#B85D38] mt-0.5">
            {toDisplayFlux(
              isOttv ? ottvAvgCg + ottvAvgRg : rttvTermCond + rttvTermRad,
              unitSystem
            ).toFixed(fluxDec)}{' '}
            <span className="text-[7.5pt] font-normal text-[#515C55]">{lbl.flux}</span>
          </p>
          <p className="font-mono-data text-[7.5pt] text-[#515C55] mt-0.5">
            {isOttv
              ? `Kond ${toDisplayFlux(ottvAvgCg, unitSystem).toFixed(fluxDec)} · Rad ${toDisplayFlux(ottvAvgRg, unitSystem).toFixed(fluxDec)}`
              : `Kond ${toDisplayFlux(rttvTermCond, unitSystem).toFixed(fluxDec)} · Rad ${toDisplayFlux(rttvTermRad, unitSystem).toFixed(fluxDec)}`}
          </p>
        </div>

        <div className="rounded-lg border border-[#D5CFC4] bg-[#FAF8F4] p-2.5">
          <p className="text-[7.5pt] text-[#515C55]">
            {isOttv ? 'Cakupan & Luas Fasad' : 'Luas Atap & Rasio Skylight'}
          </p>
          <p className="font-mono-data text-[11.5pt] font-bold text-[#171B18] mt-0.5">
            {isOttv
              ? `${ottvPassCount}/${ottvActiveCount} Tampak Lulus`
              : `SRR ${rttvSrrPct.toFixed(1)}%`}
          </p>
          <p className="font-mono-data text-[7.5pt] text-[#515C55] mt-0.5">
            {isOttv
              ? `ΣA ${Math.round(toDisplayArea(ottvTotalAreaM2, unitSystem)).toLocaleString('id-ID')} ${lbl.area}`
              : `Ao ${Math.round(toDisplayArea(rttvArM2 + rttvAsM2, unitSystem)).toLocaleString('id-ID')} ${lbl.area}`}
          </p>
        </div>
      </div>

      {/* Main Breakdown Table */}
      <div className="rounded-lg border border-[#D5CFC4] p-3 mb-4">
        <p className="text-[8.5pt] font-bold text-[#171B18] mb-2">
          {isOttv
            ? '1. Rekapitulasi OTTV 8 Orientasi Fasad (SNI 6389:2020)'
            : '1. Rincian Parameter & Komponen Perpindahan Panas Atap (RTTV)'}
        </p>

        {isOttv ? (
          <table className="w-full text-[8pt] border-collapse font-mono-data">
            <thead>
              <tr className="border-b border-[#D5CFC4] bg-[#FAF8F4] text-[#515C55]">
                <th className="py-1.5 px-2 text-left font-semibold font-sans">Orientasi</th>
                <th className="py-1.5 px-2 text-right font-semibold">Luas ({lbl.area})</th>
                <th className="py-1.5 px-2 text-right font-semibold">WWR</th>
                <th className="py-1.5 px-2 text-left font-semibold font-sans">Kusen</th>
                <th className="py-1.5 px-2 text-right font-semibold">Dinding</th>
                <th className="py-1.5 px-2 text-right font-semibold">Kond. Kaca</th>
                <th className="py-1.5 px-2 text-right font-semibold">Rad. Kaca</th>
                <th className="py-1.5 px-2 text-right font-semibold">OTTVi</th>
                <th className="py-1.5 px-2 text-right font-semibold font-sans">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE7DD]">
              {ottvRows.map((r) => (
                <tr key={r.short}>
                  <td className="py-1.5 px-2 font-sans font-medium text-[#171B18]">
                    {r.name} ({r.short})
                  </td>
                  <td className="py-1.5 px-2 text-right">
                    {Math.round(toDisplayArea(r.areaM2, unitSystem)).toLocaleString('id-ID')}
                  </td>
                  <td className="py-1.5 px-2 text-right">{r.wwrPct}%</td>
                  <td className="py-1.5 px-2 font-sans">{r.frameShort}</td>
                  <td className="py-1.5 px-2 text-right text-[#1E5643]">
                    {toDisplayFlux(r.cw, unitSystem).toFixed(fluxDec)}
                  </td>
                  <td className="py-1.5 px-2 text-right text-[#0E7490]">
                    {toDisplayFlux(r.cg, unitSystem).toFixed(fluxDec)}
                  </td>
                  <td className="py-1.5 px-2 text-right text-[#B85D38]">
                    {toDisplayFlux(r.rg, unitSystem).toFixed(fluxDec)}
                  </td>
                  <td className="py-1.5 px-2 text-right font-bold">
                    {toDisplayFlux(r.tot, unitSystem).toFixed(fluxDec)}
                  </td>
                  <td
                    className="py-1.5 px-2 text-right font-sans font-semibold"
                    style={{ color: r.areaM2 <= 0 ? '#647068' : r.pass ? '#1E5643' : '#B85D38' }}
                  >
                    {r.areaM2 <= 0 ? 'Nonaktif' : r.pass ? 'Lulus' : 'Kritis'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-[8pt] border-collapse">
            <thead>
              <tr className="border-b border-[#D5CFC4] bg-[#FAF8F4] text-[#515C55]">
                <th className="py-1.5 px-2 text-left font-semibold">Komponen Selubung Atap</th>
                <th className="py-1.5 px-2 text-left font-semibold">Parameter Desain</th>
                <th className="py-1.5 px-2 text-right font-semibold font-mono-data">
                  Kontribusi ({lbl.flux})
                </th>
                <th className="py-1.5 px-2 text-right font-semibold font-mono-data">Porsi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE7DD]">
              <tr>
                <td className="py-1.5 px-2 font-medium">Konduksi Atap Masif (Ar)</td>
                <td className="py-1.5 px-2 font-mono-data text-[#515C55]">
                  Ar={Math.round(rttvArM2)} m² · α={rttvAlpha.toFixed(2)} · Ur={rttvUr.toFixed(2)} · TDEQ={rttvTdeq} K
                </td>
                <td className="py-1.5 px-2 text-right font-mono-data text-[#1E5643] font-semibold">
                  {toDisplayFlux(rttvTermOpaque, unitSystem).toFixed(fluxDec)}
                </td>
                <td className="py-1.5 px-2 text-right font-mono-data">
                  {rttvTotalSi > 0 ? Math.round((rttvTermOpaque / rttvTotalSi) * 100) : 0}%
                </td>
              </tr>
              <tr>
                <td className="py-1.5 px-2 font-medium">Konduksi Skylight (As)</td>
                <td className="py-1.5 px-2 font-mono-data text-[#515C55]">
                  As={Math.round(rttvAsM2)} m² (SRR {rttvSrrPct.toFixed(1)}%) · Us={rttvUs.toFixed(2)} · ΔT=5 K
                </td>
                <td className="py-1.5 px-2 text-right font-mono-data text-[#0E7490] font-semibold">
                  {toDisplayFlux(rttvTermCond, unitSystem).toFixed(fluxDec)}
                </td>
                <td className="py-1.5 px-2 text-right font-mono-data">
                  {rttvTotalSi > 0 ? Math.round((rttvTermCond / rttvTotalSi) * 100) : 0}%
                </td>
              </tr>
              <tr>
                <td className="py-1.5 px-2 font-medium">Radiasi Surya Skylight</td>
                <td className="py-1.5 px-2 font-mono-data text-[#515C55]">
                  SC={rttvSc.toFixed(2)} · SF Atap={rttvSf.toFixed(0)} W/m²
                </td>
                <td className="py-1.5 px-2 text-right font-mono-data text-[#B85D38] font-semibold">
                  {toDisplayFlux(rttvTermRad, unitSystem).toFixed(fluxDec)}
                </td>
                <td className="py-1.5 px-2 text-right font-mono-data">
                  {rttvTotalSi > 0 ? Math.round((rttvTermRad / rttvTotalSi) * 100) : 0}%
                </td>
              </tr>
              <tr className="font-bold bg-[#FAF8F4]">
                <td className="py-2 px-2">Total RTTV Selubung Atap</td>
                <td className="py-2 px-2 font-mono-data">
                  Target SNI ≤ {toDisplayFlux(rttvLimitSi, unitSystem).toFixed(fluxDec)} {lbl.flux}
                </td>
                <td
                  className="py-2 px-2 text-right font-mono-data"
                  style={{ color: rttvPass ? '#1E5643' : '#B85D38' }}
                >
                  {toDisplayFlux(rttvTotalSi, unitSystem).toFixed(fluxDec)}
                </td>
                <td className="py-2 px-2 text-right font-mono-data">100%</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>

      {/* Vector SVG Benchmark Chart */}
      <div className="rounded-lg border border-[#D5CFC4] p-3 mb-4">
        <p className="text-[8.5pt] font-bold text-[#171B18] mb-2">
          {isOttv
            ? `2. Grafik Perbandingan OTTV 8 Arah terhadap Ambang SNI 6389:2020 (${toDisplayFlux(ottvTargetSi, unitSystem).toFixed(fluxDec)} ${lbl.flux})`
            : `2. Grafik Komposisi RTTV terhadap Ambang SNI 6389:2020 (${toDisplayFlux(rttvLimitSi, unitSystem).toFixed(fluxDec)} ${lbl.flux})`}
        </p>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto block">
          {[0.25, 0.5, 0.75, 1].map((frac) => {
            const v = maxChartVal * frac;
            const y = yPos(v);
            return (
              <g key={frac}>
                <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#E4DFD5" strokeWidth="0.7" />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="7.5"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#515C55"
                >
                  {toDisplayFlux(v, unitSystem).toFixed(0)}
                </text>
              </g>
            );
          })}

          {isOttv
            ? ottvRows.map((r, i) => {
                const slotW = plotW / ottvRows.length;
                const barW = Math.min(34, slotW * 0.55);
                const x = padL + i * slotW + (slotW - barW) / 2;
                const y = yPos(r.tot);
                const h = Math.max(1, padT + plotH - y);
                return (
                  <g key={r.short}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx="3"
                      fill={r.pass ? '#1E5643' : '#B85D38'}
                    />
                    <text
                      x={x + barW / 2}
                      y={y - 3}
                      textAnchor="middle"
                      fontSize="7.2"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="600"
                      fill="#171B18"
                    >
                      {toDisplayFlux(r.tot, unitSystem).toFixed(fluxDec)}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={svgH - 7}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontFamily="JetBrains Mono, monospace"
                      fill="#515C55"
                    >
                      {r.short}
                    </text>
                  </g>
                );
              })
            : [
                { label: 'Atap Masif', val: rttvTermOpaque, fill: '#1E5643' },
                { label: 'Kond. Skylight', val: rttvTermCond, fill: '#0E7490' },
                { label: 'Rad. Skylight', val: rttvTermRad, fill: '#B85D38' },
                { label: 'TOTAL RTTV', val: rttvTotalSi, fill: rttvPass ? '#1E5643' : '#B85D38' },
              ].map((b, i, arr) => {
                const slotW = plotW / arr.length;
                const barW = Math.min(54, slotW * 0.45);
                const x = padL + i * slotW + (slotW - barW) / 2;
                const y = yPos(b.val);
                const h = Math.max(1, padT + plotH - y);
                return (
                  <g key={b.label}>
                    <rect x={x} y={y} width={barW} height={h} rx="3" fill={b.fill} />
                    <text
                      x={x + barW / 2}
                      y={y - 3}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="600"
                      fill="#171B18"
                    >
                      {toDisplayFlux(b.val, unitSystem).toFixed(fluxDec)}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={svgH - 7}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontFamily="Inter, sans-serif"
                      fill="#515C55"
                    >
                      {b.label}
                    </text>
                  </g>
                );
              })}

          {/* SNI Target Reference Line */}
          <line
            x1={padL}
            y1={limitY}
            x2={svgW - padR}
            y2={limitY}
            stroke="#B85D38"
            strokeWidth="1.4"
            strokeDasharray="5 3"
          />
          <text
            x={svgW - padR}
            y={limitY - 4}
            textAnchor="end"
            fontSize="7.2"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
            fill="#B85D38"
          >
            Ambang SNI ≤ {toDisplayFlux(limitVal, unitSystem).toFixed(fluxDec)} {lbl.flux}
          </text>
        </svg>
      </div>

      {/* Technical Sign-off Footer */}
      <div className="pt-2.5 border-t border-[#D5CFC4] flex items-end justify-between gap-4 text-[7.5pt] text-[#515C55]">
        <div className="space-y-0.5 max-w-[66%]">
          <p className="font-semibold text-[#171B18]">Dasar Standar &amp; Rumus Acuan</p>
          <p>
            {isOttv
              ? 'OTTVi = α[Uw(1−WWR)TDEk] + (Uf·WWR·ΔT) + (SC·WWR·SF) · SNI 6389:2020 Konservasi Energi Selubung Bangunan & Permen ESDM No. 13/2012.'
              : 'RTTV = [α(Ar·Ur·TDEQ) + (As·Us·ΔT) + (As·SC·SF)] / (Ar+As) · SNI 6389:2020 Pasal 4.4 & Permen ESDM No. 13/2012.'}
          </p>
        </div>
        <div className="text-right">
          <p className="font-semibold text-[#171B18]">GREEN BUILDING LAB — JIMMY JUAN, S.Tr.T., IAI</p>
          <p>Portofolio Arsitektur Berkelanjutan &amp; Audit Selubung</p>
        </div>
      </div>
    </div>,
    document.body
  );
};
