import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { IKE_CRITERIA, type IkeCriteriaItem, type IkeTypeKey } from '../data/sniData';
import {
  evaluateIkeWhatIf,
  formatRupiahCompact,
  IKE_RETROFIT_CATALOG,
} from '../utils/ikeRetrofits';
import {
  getUnitLabels,
  toDisplayArea,
  toDisplayCo2Ton,
  toDisplayFlux,
  toDisplayIke,
  type UnitSystem,
} from '../utils/units';

interface IkePrintReportProps {
  consultantName: string;
  siteCity: string;
  activeType: IkeTypeKey;
  criteria: IkeCriteriaItem;
  areaM2: number;
  tariffRpPerKwh: number;
  emissionFactorKgPerKwh: number;
  acKwh: number;
  lightKwh: number;
  equipKwh: number;
  utilKwh: number;
  ikeMonthSi: number;
  ikeYearSi: number;
  costYearRp: number;
  co2TonYear: number;
  statusLabel: string;
  ottvAvgSi: number;
  ottvTargetSi: number;
  rttvTotalSi: number;
  rttvTargetSi: number;
  selectedRetrofitIds: string[];
  adoptionPct: number;
  unitSystem: UnitSystem;
}

const MONTHS_SEASONAL = [
  { short: 'Jan', ac: 0.9, light: 1.04, other: 0.99 },
  { short: 'Feb', ac: 0.88, light: 1.03, other: 0.98 },
  { short: 'Mar', ac: 0.98, light: 1.01, other: 1.0 },
  { short: 'Apr', ac: 1.06, light: 0.99, other: 1.01 },
  { short: 'Mei', ac: 1.09, light: 0.98, other: 1.01 },
  { short: 'Jun', ac: 1.02, light: 0.97, other: 1.0 },
  { short: 'Jul', ac: 0.97, light: 0.97, other: 0.99 },
  { short: 'Agu', ac: 1.02, light: 0.98, other: 1.0 },
  { short: 'Sep', ac: 1.09, light: 0.98, other: 1.01 },
  { short: 'Okt', ac: 1.15, light: 0.99, other: 1.02 },
  { short: 'Nov', ac: 1.04, light: 1.01, other: 1.0 },
  { short: 'Des', ac: 0.91, light: 1.04, other: 0.99 },
];

export const IkePrintReport: React.FC<IkePrintReportProps> = ({
  consultantName,
  siteCity,
  activeType,
  criteria,
  areaM2,
  tariffRpPerKwh,
  emissionFactorKgPerKwh,
  acKwh,
  lightKwh,
  equipKwh,
  utilKwh,
  ikeMonthSi,
  ikeYearSi,
  costYearRp,
  co2TonYear,
  statusLabel,
  ottvAvgSi,
  ottvTargetSi,
  rttvTotalSi,
  rttvTargetSi,
  selectedRetrofitIds,
  adoptionPct,
  unitSystem,
}) => {
  const lbl = getUnitLabels(unitSystem);
  const fluxDec = unitSystem === 'metric' ? 1 : 2;
  const safeArea = Math.max(1, areaM2);
  const totalKwh = Math.max(1, acKwh + lightKwh + equipKwh + utilKwh);

  const whatIf = useMemo(
    () =>
      evaluateIkeWhatIf(
        {
          criteria,
          areaM2: safeArea,
          tariffRpPerKwh,
          emissionFactorKgPerKwh,
          acKwh,
          lightKwh,
          equipKwh,
          utilKwh,
        },
        selectedRetrofitIds,
        adoptionPct
      ),
    [
      criteria,
      safeArea,
      tariffRpPerKwh,
      emissionFactorKgPerKwh,
      acKwh,
      lightKwh,
      equipKwh,
      utilKwh,
      selectedRetrofitIds,
      adoptionPct,
    ]
  );

  const selectedRetrofitNames = useMemo(
    () =>
      IKE_RETROFIT_CATALOG.filter((r) => selectedRetrofitIds.includes(r.id)).map(
        (r) => r.shortName
      ),
    [selectedRetrofitIds]
  );

  // 12-month seasonal trend data (baseline vs retrofit-projected)
  const monthlySeries = useMemo(() => {
    const baseNonAcOther = equipKwh + utilKwh;
    const retroAc = whatIf.projected.acKwh;
    const retroLight = whatIf.projected.lightKwh;
    const retroOther = whatIf.projected.equipKwh + whatIf.projected.utilKwh;
    const pvOffset = whatIf.projected.pvOffsetKwh;

    return MONTHS_SEASONAL.map((m) => {
      const baseKwh = acKwh * m.ac + lightKwh * m.light + baseNonAcOther * m.other;
      const baseIke = baseKwh / safeArea;
      const projKwh = Math.max(
        0,
        retroAc * m.ac + retroLight * m.light + retroOther * m.other - pvOffset
      );
      const projIke = projKwh / safeArea;
      return {
        short: m.short,
        baseIke,
        projIke,
      };
    });
  }, [acKwh, lightKwh, equipKwh, utilKwh, safeArea, whatIf.projected]);

  if (typeof document === 'undefined') return null;

  const todayStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  // Vector SVG Seasonal Trend Chart geometry (fits compactly inside single-page A4)
  const svgW = 360;
  const svgH = 122;
  const padL = 28;
  const padR = 10;
  const padT = 14;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxChartIke = Math.max(
    criteria.ef * 1.25,
    ...monthlySeries.map((m) => m.baseIke * 1.12),
    4
  );
  const xPos = (i: number) => padL + (i / 11) * plotW;
  const yPos = (v: number) => padT + plotH - (Math.min(v, maxChartIke) / maxChartIke) * plotH;

  const basePath = monthlySeries
    .map((m, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(m.baseIke).toFixed(1)}`)
    .join(' ');
  const projPath = monthlySeries
    .map((m, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(m.projIke).toFixed(1)}`)
    .join(' ');

  const targetY = yPos(criteria.ef);
  const peakMonth = monthlySeries.reduce((a, b) => (b.baseIke > a.baseIke ? b : a), monthlySeries[0]);
  const lowMonth = monthlySeries.reduce((a, b) => (b.baseIke < a.baseIke ? b : a), monthlySeries[0]);

  const loadRows = [
    { label: 'Tata Udara (AC / HVAC)', kwh: acKwh },
    { label: 'Pencahayaan (Lighting)', kwh: lightKwh },
    { label: 'Peralatan & Stop Kontak', kwh: equipKwh },
    { label: 'Utilitas & Pompa / Lift', kwh: utilKwh },
  ];

  const isCompliant = ikeMonthSi <= criteria.ef;

  return createPortal(
    <div
      id="ike-print-report-sheet"
      className="lab-print-sheet ike-print-sheet bg-white text-[#171B18]"
      aria-hidden="true"
    >
      {/* Single-Page A4 Editorial Technical Header */}
      <div className="border-b-2 border-[#1E5643] pb-3 mb-3.5 flex items-start justify-between gap-4">
        <div>
          <p className="font-mono-data text-[8.5pt] uppercase tracking-wider text-[#1E5643] font-bold">
            GREEN BUILDING LAB — JIMMY JUAN, S.Tr.T., IAI
          </p>
          <h1 className="font-serif-display text-[19pt] font-bold text-[#171B18] leading-tight mt-0.5">
            Laporan Kinerja IKE &amp; Selubung Bangunan
          </h1>
          <p className="text-[8.5pt] text-[#4B554F] mt-1">
            Standar: <strong>SNI 6389:2020 &amp; Permen ESDM No. 13/2012</strong> · Tipologi:{' '}
            <strong>{criteria.name}</strong> · Lokasi: <strong>{siteCity}</strong> · Luas:{' '}
            <strong className="font-mono-data">
              {Math.round(toDisplayArea(safeArea, unitSystem)).toLocaleString('id-ID')} {lbl.area}
            </strong>
          </p>
        </div>

        <div className="text-right shrink-0">
          <span
            className="inline-block px-2.5 py-1 rounded-md font-mono-data text-[8.5pt] font-bold border"
            style={{
              backgroundColor: isCompliant ? '#EDF5F1' : '#FDF3EE',
              color: isCompliant ? '#1E5643' : '#B85D38',
              borderColor: isCompliant ? '#1E5643' : '#B85D38',
            }}
          >
            {statusLabel.toUpperCase()}
          </span>
          <p className="font-mono-data text-[7.5pt] text-[#515C55] mt-1.5">Dicetak: {todayStr}</p>
          <p className="text-[7.5pt] text-[#515C55]">{consultantName}</p>
        </div>
      </div>

      {/* Row 1: 4 High-Contrast KPI Cards */}
      <div className="grid grid-cols-4 gap-2.5 mb-3.5">
        <div className="rounded-lg border border-[#D5CFC4] bg-[#FAF8F4] p-2.5">
          <p className="text-[7.5pt] text-[#515C55]">IKE Aktual Bulanan</p>
          <p className="font-mono-data text-[13pt] font-bold text-[#171B18] mt-0.5">
            {toDisplayIke(ikeMonthSi, unitSystem).toFixed(2)}{' '}
            <span className="text-[7.5pt] font-normal text-[#515C55]">{lbl.ikeMonth}</span>
          </p>
          <p className="font-mono-data text-[7.5pt] mt-0.5" style={{ color: isCompliant ? '#1E5643' : '#B85D38' }}>
            Target Efisien ≤ {toDisplayIke(criteria.ef, unitSystem).toFixed(1)}
          </p>
        </div>

        <div className="rounded-lg border border-[#D5CFC4] bg-[#FAF8F4] p-2.5">
          <p className="text-[7.5pt] text-[#515C55]">IKE Tahunan (×12)</p>
          <p className="font-mono-data text-[13pt] font-bold text-[#171B18] mt-0.5">
            {toDisplayIke(ikeYearSi, unitSystem).toFixed(1)}{' '}
            <span className="text-[7.5pt] font-normal text-[#515C55]">{lbl.ikeYear}</span>
          </p>
          <p className="font-mono-data text-[7.5pt] text-[#515C55] mt-0.5">
            {(totalKwh * 12).toLocaleString('id-ID')} kWh/thn
          </p>
        </div>

        <div className="rounded-lg border border-[#D5CFC4] bg-[#FAF8F4] p-2.5">
          <p className="text-[7.5pt] text-[#515C55]">Estimasi Biaya &amp; Karbon</p>
          <p className="font-mono-data text-[12pt] font-bold text-[#171B18] mt-0.5">
            {formatRupiahCompact(costYearRp)}
          </p>
          <p className="font-mono-data text-[7.5pt] text-[#515C55] mt-0.5">
            Emisi {toDisplayCo2Ton(co2TonYear, unitSystem).toFixed(1)} {lbl.co2Ton}/thn
          </p>
        </div>

        <div className="rounded-lg border border-[#D5CFC4] bg-[#FAF8F4] p-2.5">
          <p className="text-[7.5pt] text-[#515C55]">Selubung SNI 6389:2020</p>
          <p className="font-mono-data text-[10.5pt] font-bold text-[#1E5643] mt-0.5">
            OTTV {toDisplayFlux(ottvAvgSi, unitSystem).toFixed(fluxDec)} {lbl.flux}
          </p>
          <p className="font-mono-data text-[7.5pt] text-[#515C55] mt-0.5">
            RTTV {toDisplayFlux(rttvTotalSi, unitSystem).toFixed(fluxDec)} (≤{toDisplayFlux(rttvTargetSi, unitSystem).toFixed(0)}) · Target ≤{toDisplayFlux(ottvTargetSi, unitSystem).toFixed(0)}
          </p>
        </div>
      </div>

      {/* Row 2: 2-Column Energy Breakdown & What-If Results | 12-Month Seasonal Trend SVG */}
      <div className="grid grid-cols-12 gap-3 mb-3.5">
        {/* Left 6 cols: Energy Load Breakdown Table */}
        <div className="col-span-6 rounded-lg border border-[#D5CFC4] p-3">
          <p className="text-[8.5pt] font-bold text-[#171B18] mb-2">
            1. Rincian Beban Energi Listrik Bulanan &amp; Tahunan
          </p>
          <table className="w-full text-[8pt] border-collapse">
            <thead>
              <tr className="border-b border-[#D5CFC4] text-[#515C55]">
                <th className="py-1 text-left font-semibold">Pos Beban</th>
                <th className="py-1 text-right font-semibold font-mono-data">kWh/bln</th>
                <th className="py-1 text-right font-semibold font-mono-data">Porsi</th>
                <th className="py-1 text-right font-semibold font-mono-data">IKE ({lbl.ikeMonth})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE7DD]">
              {loadRows.map((row) => (
                <tr key={row.label}>
                  <td className="py-1 text-[#171B18]">{row.label}</td>
                  <td className="py-1 text-right font-mono-data">
                    {Math.round(row.kwh).toLocaleString('id-ID')}
                  </td>
                  <td className="py-1 text-right font-mono-data">
                    {Math.round((row.kwh / totalKwh) * 100)}%
                  </td>
                  <td className="py-1 text-right font-mono-data">
                    {toDisplayIke(row.kwh / safeArea, unitSystem).toFixed(2)}
                  </td>
                </tr>
              ))}
              <tr className="font-bold bg-[#FAF8F4]">
                <td className="py-1.5 text-[#171B18]">Total Konsumsi</td>
                <td className="py-1.5 text-right font-mono-data">
                  {Math.round(totalKwh).toLocaleString('id-ID')}
                </td>
                <td className="py-1.5 text-right font-mono-data">100%</td>
                <td className="py-1.5 text-right font-mono-data text-[#1E5643]">
                  {toDisplayIke(ikeMonthSi, unitSystem).toFixed(2)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Active What-If Energy-Saving Retrofit Summary */}
          <div className="mt-2.5 pt-2.5 border-t border-[#D5CFC4]">
            <p className="text-[8pt] font-bold text-[#1E5643] mb-1">
              2. Hasil Simulasi Penghematan &ldquo;What-If&rdquo; (Cakupan {adoptionPct}%)
            </p>
            {selectedRetrofitIds.length > 0 && whatIf.delta.savedKwhMonth > 0.5 ? (
              <div className="space-y-1 text-[7.8pt]">
                <p className="text-[#39433D]">
                  Paket Aktif: <strong>{selectedRetrofitNames.join(' · ')}</strong>
                </p>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono-data">
                  <div className="rounded border border-[#D4E6DD] bg-[#EDF5F1] px-2 py-1">
                    <span className="block text-[6.8pt] text-[#515C55]">Proyeksi IKE</span>
                    <strong className="text-[#1E5643]">
                      {toDisplayIke(whatIf.projected.ikeMonth, unitSystem).toFixed(2)} (−
                      {whatIf.delta.savedPct.toFixed(1)}%)
                    </strong>
                  </div>
                  <div className="rounded border border-[#D5CFC4] bg-[#FAF8F4] px-2 py-1">
                    <span className="block text-[6.8pt] text-[#515C55]">Hemat Energi</span>
                    <strong>{Math.round(whatIf.delta.savedKwhYear).toLocaleString('id-ID')} kWh</strong>
                  </div>
                  <div className="rounded border border-[#D5CFC4] bg-[#FAF8F4] px-2 py-1">
                    <span className="block text-[6.8pt] text-[#515C55]">Hemat / Payback</span>
                    <strong>
                      {formatRupiahCompact(whatIf.delta.savedRpYear)} ·{' '}
                      {whatIf.delta.estPaybackYears ? `${whatIf.delta.estPaybackYears.toFixed(1)} thn` : '—'}
                    </strong>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[7.8pt] text-[#515C55]">
                Tidak ada skenario retrofit What-If yang diaktifkan pada saat pencetakan (menampilkan baseline aktual).
              </p>
            )}
          </div>
        </div>

        {/* Right 6 cols: 12-Month Seasonal Energy Trend Vector SVG Chart */}
        <div className="col-span-6 rounded-lg border border-[#D5CFC4] p-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-[8.5pt] font-bold text-[#171B18]">
                3. Tren Proyeksi IKE 12 Bulan (Fluktuasi Musiman Tropis)
              </p>
              <span className="font-mono-data text-[7pt] text-[#515C55]">
                Puncak: {peakMonth.short} ({toDisplayIke(peakMonth.baseIke, unitSystem).toFixed(1)})
              </span>
            </div>

            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto block">
              {/* Horizontal Grid Lines */}
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const v = maxChartIke * frac;
                const y = yPos(v);
                return (
                  <g key={frac}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="#E4DFD5"
                      strokeWidth="0.7"
                    />
                    <text
                      x={padL - 4}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="7"
                      fontFamily="JetBrains Mono, monospace"
                      fill="#515C55"
                    >
                      {toDisplayIke(v, unitSystem).toFixed(0)}
                    </text>
                  </g>
                );
              })}

              {/* Regulated Efisien Target Line */}
              <line
                x1={padL}
                y1={targetY}
                x2={svgW - padR}
                y2={targetY}
                stroke="#B85D38"
                strokeWidth="1.2"
                strokeDasharray="4 3"
              />
              <text
                x={svgW - padR}
                y={targetY - 3}
                textAnchor="end"
                fontSize="6.8"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill="#B85D38"
              >
                Batas Efisien {toDisplayIke(criteria.ef, unitSystem).toFixed(1)}
              </text>

              {/* Baseline Monthly Curve */}
              <path d={basePath} fill="none" stroke="#171B18" strokeWidth="1.8" />
              {monthlySeries.map((m, i) => (
                <circle
                  key={`b-${m.short}`}
                  cx={xPos(i)}
                  cy={yPos(m.baseIke)}
                  r="2.2"
                  fill="#171B18"
                />
              ))}

              {/* What-If Retrofit Projected Curve (if active) */}
              {selectedRetrofitIds.length > 0 && whatIf.delta.savedKwhMonth > 0.5 && (
                <>
                  <path
                    d={projPath}
                    fill="none"
                    stroke="#1E5643"
                    strokeWidth="1.8"
                    strokeDasharray="4 2"
                  />
                  {monthlySeries.map((m, i) => (
                    <circle
                      key={`p-${m.short}`}
                      cx={xPos(i)}
                      cy={yPos(m.projIke)}
                      r="2"
                      fill="#1E5643"
                    />
                  ))}
                </>
              )}

              {/* X-Axis Month Labels */}
              {monthlySeries.map((m, i) => (
                <text
                  key={`x-${m.short}`}
                  x={xPos(i)}
                  y={svgH - 5}
                  textAnchor="middle"
                  fontSize="7"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#515C55"
                >
                  {m.short}
                </text>
              ))}
            </svg>
          </div>

          <div className="flex items-center justify-between text-[7.3pt] text-[#4B554F] pt-2 border-t border-[#ECE7DD]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-0.5 bg-[#171B18] inline-block" /> Baseline Aktual
              </span>
              {selectedRetrofitIds.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[#1E5643] font-semibold">
                  <span className="w-3 h-0.5 bg-[#1E5643] inline-block" /> Proyeksi What-If
                </span>
              )}
            </div>
            <span className="font-mono-data">
              Terendah: {lowMonth.short} ({toDisplayIke(lowMonth.baseIke, unitSystem).toFixed(1)})
            </span>
          </div>
        </div>
      </div>

      {/* Row 3: Full 6-Typology Permen ESDM 13/2012 Benchmark Matrix */}
      <div className="rounded-lg border border-[#D5CFC4] p-3 mb-3.5">
        <p className="text-[8.5pt] font-bold text-[#171B18] mb-2">
          4. Matriks Perbandingan Benchmark 6 Tipologi — Permen ESDM No. 13 Tahun 2012 ({lbl.ikeMonth})
        </p>
        <table className="w-full text-[7.8pt] border-collapse">
          <thead>
            <tr className="border-b border-[#D5CFC4] bg-[#FAF8F4] text-[#515C55]">
              <th className="py-1.5 px-2 text-left font-semibold">Tipologi Bangunan</th>
              <th className="py-1.5 px-2 text-right font-semibold font-mono-data">Sangat Efisien</th>
              <th className="py-1.5 px-2 text-right font-semibold font-mono-data">Efisien</th>
              <th className="py-1.5 px-2 text-right font-semibold font-mono-data">Cukup Efisien</th>
              <th className="py-1.5 px-2 text-right font-semibold font-mono-data">Boros</th>
              <th className="py-1.5 px-2 text-right font-semibold font-mono-data">Δ vs Efisien</th>
              <th className="py-1.5 px-2 text-right font-semibold">Status Proyek</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECE7DD]">
            {IKE_CRITERIA.map((c) => {
              const isAct = c.key === activeType;
              const delta = ikeMonthSi - c.ef;
              const rowStatus =
                ikeMonthSi <= c.se
                  ? 'Sangat Efisien'
                  : ikeMonthSi <= c.ef
                  ? 'Efisien'
                  : ikeMonthSi <= c.ce
                  ? 'Cukup Efisien'
                  : 'Boros';
              return (
                <tr
                  key={c.key}
                  style={isAct ? { backgroundColor: '#EDF5F1', fontWeight: 700 } : undefined}
                >
                  <td className="py-1.5 px-2">
                    {c.name} {isAct ? '★ (Aktif)' : ''}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono-data text-[#1E5643]">
                    ≤ {toDisplayIke(c.se, unitSystem).toFixed(1)}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono-data">
                    {toDisplayIke(c.se, unitSystem).toFixed(1)}–{toDisplayIke(c.ef, unitSystem).toFixed(1)}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono-data">
                    {toDisplayIke(c.ef, unitSystem).toFixed(1)}–{toDisplayIke(c.ce, unitSystem).toFixed(1)}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono-data text-[#B85D38]">
                    &gt; {toDisplayIke(c.ce, unitSystem).toFixed(1)}
                  </td>
                  <td
                    className="py-1.5 px-2 text-right font-mono-data font-semibold"
                    style={{ color: delta <= 0 ? '#1E5643' : '#B85D38' }}
                  >
                    {delta <= 0
                      ? `−${toDisplayIke(Math.abs(delta), unitSystem).toFixed(2)}`
                      : `+${toDisplayIke(delta, unitSystem).toFixed(2)}`}
                  </td>
                  <td className="py-1.5 px-2 text-right font-semibold">{rowStatus}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Sign-Off for Client & Technical Review (Sidang Teknis) */}
      <div className="pt-2.5 border-t border-[#D5CFC4] flex items-end justify-between gap-4 text-[7.5pt] text-[#515C55]">
        <div className="space-y-0.5 max-w-[65%]">
          <p className="font-semibold text-[#171B18]">
            Dasar Standar &amp; Metodologi Perhitungan
          </p>
          <p>
            Permen ESDM No. 13 Tahun 2012 (Penghematan Pemakaian Tenaga Listrik) · SNI 6389:2020 (Konservasi Energi Selubung Bangunan) · Faktor Emisi Grid PLN {emissionFactorKgPerKwh.toFixed(2)} kgCO₂/kWh.
          </p>
        </div>
        <div className="text-right">
          <p className="font-semibold text-[#171B18]">{consultantName}</p>
          <p>Green Building Lab · Portofolio Arsitektur Berkelanjutan</p>
        </div>
      </div>
    </div>,
    document.body
  );
};
