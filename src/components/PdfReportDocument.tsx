import React, { useMemo } from 'react';
import {
  resolvePdfTheme,
  type PdfReportData,
} from '../utils/exportPdfReport';
import {
  getUnitLabels,
  toDisplayArea,
  toDisplayCo2Ton,
  toDisplayDeltaT,
  toDisplayFlux,
  toDisplayIke,
  toDisplayMass,
  toDisplayTemp,
  toDisplayThickness,
  toDisplayU,
} from '../utils/units';

interface PdfReportDocumentProps {
  data: PdfReportData;
  visiblePages?: 'all' | 1 | 2;
  generatedAt?: Date;
}

function buildRecommendations(data: PdfReportData): { title: string; body: string }[] {
  const recs: { title: string; body: string }[] = [];
  const u = data.unitSystem;
  const lbl = getUnitLabels(u);
  const fluxDec = u === 'metric' ? 1 : 2;
  const ottvLimitSi = data.ottv.limit ?? 35;
  const sni35 = toDisplayFlux(ottvLimitSi, u).toFixed(fluxDec);
  const typoTag = data.ottv.typologyName ? ` · Tipologi ${data.ottv.typologyName}` : '';

  // 1. OTTV assessment
  const activeRows = data.ottv.rows.filter((r) => r.areaM2 > 0);
  const evalRows = activeRows.length > 0 ? activeRows : data.ottv.rows;
  const avgRg = evalRows.reduce((s, r) => s + r.rg, 0) / Math.max(1, evalRows.length);
  const avgTot = evalRows.reduce((s, r) => s + r.tot, 0) / Math.max(1, evalRows.length);
  const radSharePct = avgTot > 0 ? Math.round((avgRg / avgTot) * 100) : 0;

  if (!data.ottv.pass) {
    recs.push({
      title: `Optimasi Selubung Fasad Kritis (${data.ottv.maxDir})`,
      body: `OTTV terbobot (${toDisplayFlux(data.ottv.avg, u).toFixed(fluxDec)} ${lbl.flux}) melebihi target SNI 6389:2020 (${sni35} ${lbl.flux}${typoTag}), dengan beban tertinggi di tampak ${data.ottv.maxDir} (${toDisplayFlux(data.ottv.maxVal, u).toFixed(fluxDec)} ${lbl.flux}). Radiasi surya kaca menyumbang ±${radSharePct}% perolehan panas; turunkan WWR, gunakan kaca low-E ber-SC lebih rendah, atau tambah sirip peneduh eksternal.`,
    });
  } else if (data.ottv.passCount < data.ottv.activeCount) {
    recs.push({
      title: `Penyesuaian Lokal pada Tampak ${data.ottv.maxDir}`,
      body: `OTTV keseluruhan lulus SNI (${toDisplayFlux(data.ottv.avg, u).toFixed(fluxDec)} ${lbl.flux}), namun ${data.ottv.activeCount - data.ottv.passCount} tampak masih di atas batas. Penambahan overhang atau pengurangan WWR pada tampak ${data.ottv.maxDir} akan menstabilkan kenyamanan termal ruang tepi.`,
    });
  } else {
    recs.push({
      title: 'Kinerja Selubung Vertikal (OTTV) Optimal',
      body: `Seluruh ${data.ottv.activeCount} tampak aktif memenuhi standar SNI 6389:2020 dengan rata-rata terbobot ${toDisplayFlux(data.ottv.avg, u).toFixed(fluxDec)} ${lbl.flux} (kontribusi radiasi kaca ${radSharePct}%). Pertahankan spesifikasi kaca & peneduh saat tahap DED.`,
    });
  }

  // 2. RTTV assessment
  const rttvLimDisp = toDisplayFlux(data.rttv.limit, u).toFixed(fluxDec);
  if (!data.rttv.pass) {
    recs.push({
      title: 'Reduksi Beban Termal Atap & Skylight (RTTV)',
      body: `Nilai RTTV (${toDisplayFlux(data.rttv.total, u).toFixed(fluxDec)} ${lbl.flux}) melampaui batas ${rttvLimDisp} ${lbl.flux}. Kurangi rasio skylight (saat ini ${data.rttv.srr.toFixed(1)}%), tambahkan insulasi atap untuk menurunkan Ur (${toDisplayU(data.rttv.ur, u).toFixed(2)} ${lbl.uVal}), atau terapkan pelapis atap reflektif (cool roof).`,
    });
  } else {
    recs.push({
      title: 'Selubung Atap Memenuhi Standar RTTV',
      body: `RTTV sebesar ${toDisplayFlux(data.rttv.total, u).toFixed(fluxDec)} ${lbl.flux} berada di bawah batas ${rttvLimDisp} ${lbl.flux} dengan rasio skylight ${data.rttv.srr.toFixed(1)}%. Pastikan detail insulasi menerus di sekitar rangka skylight untuk menghindari jembatan termal.`,
    });
  }

  // 3. IKE assessment
  const acShare =
    data.ike.totalKwh > 0 ? Math.round((data.ike.ac / data.ike.totalKwh) * 100) : 0;
  const lightShare =
    data.ike.totalKwh > 0 ? Math.round((data.ike.light / data.ike.totalKwh) * 100) : 0;
  recs.push({
    title: `Strategi Efisiensi Energi Operasional (${data.ike.status})`,
    body: `IKE bulanan tercatat ${toDisplayIke(data.ike.ikeMonth, u).toFixed(2)} ${lbl.ikeMonth} untuk tipologi ${data.ike.typologyName}. Sistem tata udara (AC) menyumbang ${acShare}% dan pencahayaan ${lightShare}% dari total beban; optimalkan setpoint 25 °C, chiller/VRF ber-COP tinggi, serta integrasi sensor daylight & okupansi.`,
  });

  // 4. Optional geocoded site climate insight
  if (data.siteClimate && data.branding?.includeSiteClimate !== false) {
    recs.push({
      title: `Konteks Iklim Tapak (${data.siteClimate.locationName})`,
      body: data.siteClimate.guidance,
    });
  }

  return recs;
}

/**
 * Print-friendly 2-page A4 portrait technical summary report designed specifically
 * for crisp 2x html2canvas + jsPDF capture (explicit hex colors, zero Tailwind v4 oklch).
 */
export const PdfReportDocument: React.FC<PdfReportDocumentProps> = ({
  data,
  visiblePages = 'all',
  generatedAt,
}) => {
  const u = data.unitSystem;
  const lbl = getUnitLabels(u);
  const fluxDec = u === 'metric' ? 1 : 2;
  const ottvLimitSi = data.ottv.limit ?? 35;
  const sni35 = toDisplayFlux(ottvLimitSi, u);
  const rttvLimDisp = toDisplayFlux(data.rttv.limit, u);
  const areaUnit = u === 'metric' ? 'm²' : 'ft²';
  const theme = resolvePdfTheme(data.branding);

  const now = useMemo(() => generatedAt ?? new Date(), [generatedAt]);
  const dateStr = now.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const docCode = `GBL-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const projectTitle =
    data.branding?.projectTitle?.trim() ||
    'Laporan Ringkasan Teknis Kinerja Bangunan Hijau';
  const clientName = data.branding?.clientName?.trim();
  const authorLine = data.branding?.preparedBy?.trim() || data.generatedBy;
  const showClimate = Boolean(data.siteClimate && data.branding?.includeSiteClimate !== false);
  const showRecs = data.branding?.includeRecommendations !== false;

  const co2Disp = Math.round(toDisplayCo2Ton(data.ike.co2Ton, u)).toLocaleString('id-ID');
  const recommendations = useMemo(() => buildRecommendations(data), [data]);

  // ===== SVG 1: OTTV 8-ORIENTATION STACKED BAR CHART GEOMETRY =====
  const ottvBars = useMemo(() => {
    const vals = data.ottv.rows.map((r) => ({
      short: r.short,
      name: r.name,
      cw: toDisplayFlux(r.cw, u),
      cg: toDisplayFlux(r.cg, u),
      rg: toDisplayFlux(r.rg, u),
      tot: toDisplayFlux(r.tot, u),
      pass: r.pass,
      active: r.areaM2 > 0,
    }));
    const maxVal = Math.max(sni35 * 1.28, ...vals.map((v) => v.tot * 1.14));
    return { vals, maxVal };
  }, [data.ottv.rows, u, sni35]);

  const barChartW = 698;
  const barChartH = 186;
  const bPadL = 38;
  const bPadR = 16;
  const bPadT = 22;
  const bPadB = 26;
  const bInnerW = barChartW - bPadL - bPadR;
  const bInnerH = barChartH - bPadT - bPadB;
  const barScaleY = (val: number) => bPadT + bInnerH - (val / ottvBars.maxVal) * bInnerH;
  const barSlotW = bInnerW / 8;
  const barW = 38;

  // ===== SVG 2: RTTV SKYLIGHT RATIO SENSITIVITY CURVE =====
  const rttvCurve = useMemo(() => {
    const pts =
      data.rttv.curvePts && data.rttv.curvePts.length > 0
        ? data.rttv.curvePts
        : Array.from({ length: 16 }, (_, idx) => {
            const p = idx * 2;
            const f = p / 100;
            const v =
              data.rttv.alpha * (1 - f) * data.rttv.ur * data.rttv.tdeq +
              f * data.rttv.us * 5 +
              f * data.rttv.sc * data.rttv.sf;
            return { p, v };
          });
    const dispPts = pts.map((pt) => ({ p: pt.p, v: toDisplayFlux(pt.v, u) }));
    const maxV = Math.max(
      toDisplayFlux(48, u),
      ...dispPts.map((x) => x.v * 1.1),
      toDisplayFlux(data.rttv.total, u) * 1.15
    );
    return { dispPts, maxV };
  }, [data.rttv, u]);

  const rSvgW = 336;
  const rSvgH = 190;
  const rPadL = 38;
  const rPadR = 14;
  const rPadT = 18;
  const rPadB = 28;
  const rW = rSvgW - rPadL - rPadR;
  const rH = rSvgH - rPadT - rPadB;
  const rX = (p: number) => rPadL + (Math.min(30, Math.max(0, p)) / 30) * rW;
  const rY = (v: number) => rPadT + rH - (Math.min(rttvCurve.maxV, Math.max(0, v)) / rttvCurve.maxV) * rH;
  const rPath = rttvCurve.dispPts
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${rX(pt.p).toFixed(1)},${rY(pt.v).toFixed(1)}`)
    .join(' ');
  const curSrr = Math.min(30, Math.max(0, data.rttv.srr));
  const curRttvDisp = toDisplayFlux(data.rttv.total, u);

  // ===== SVG 3: IKE ENERGY DONUT CHART =====
  const ikeParts = [
    { label: 'Tata Udara (AC)', val: data.ike.ac, color: theme.primaryHex },
    { label: 'Pencahayaan', val: data.ike.light, color: '#0E7490' },
    { label: 'Peralatan', val: data.ike.equip, color: '#C98A2C' },
    { label: 'Utilitas', val: data.ike.util, color: '#9E4A2A' },
  ];
  const ikeSum = Math.max(1, data.ike.totalKwh);
  const donutR = 46;
  const donutCirc = 2 * Math.PI * donutR;

  const ikeCrit = data.ike.criteria || { se: 8.5, ef: 14, ce: 18.5 };
  const ikeScaleMax = Math.max(ikeCrit.ce * 1.32, data.ike.ikeMonth * 1.15);
  const ikePosPct = Math.min(97, Math.max(3, (data.ike.ikeMonth / ikeScaleMax) * 100));

  const showPage1 = visiblePages === 'all' || visiblePages === 1;
  const showPage2 = visiblePages === 'all' || visiblePages === 2;

  return (
    <div
      className="flex flex-col gap-6 bg-[#FFFFFF] text-[#171B18]"
      style={{ fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif' }}
    >
      {/* ===================================================================== */}
      {/* PAGE 1: EXECUTIVE SUMMARY & OTTV BUILDING ENVELOPE (SNI 6389:2020)    */}
      {/* ===================================================================== */}
      {showPage1 && (
        <section
          data-pdf-page="1"
          className="w-[794px] h-[1123px] bg-[#FFFFFF] text-[#171B18] flex flex-col justify-between overflow-hidden box-border"
        >
          <div>
            {/* Editorial Architectural Masthead */}
            <div
              className="px-11 pt-8 pb-6 flex items-center justify-between gap-6"
              style={{ backgroundColor: theme.primaryHex }}
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[10px] font-medium tracking-[0.12em] uppercase text-[#E4EFEA]">
                  Green Building Lab · Evaluasi Kinerja Termal &amp; Energi Bangunan
                </p>
                <h1
                  className="text-[22px] leading-[1.2] font-semibold text-[#FFFFFF] break-words"
                  style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
                >
                  {projectTitle}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[#EDF5F2] pt-0.5">
                  <span>SNI 6389:2020 &amp; Permen ESDM 13/2012</span>
                  <span>·</span>
                  <span>Sistem Satuan: {lbl.systemName}</span>
                  <span>·</span>
                  <span className="font-mono-data">{docCode}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#D8E7E1]">
                  <span>Disusun oleh: {authorLine}</span>
                  {clientName && (
                    <>
                      <span>·</span>
                      <span>Klien / Proyek: {clientName}</span>
                    </>
                  )}
                  <span>·</span>
                  <span>
                    {dateStr}, {timeStr} WIB
                  </span>
                </div>
              </div>

              {data.branding?.logoDataUrl && (
                <div className="w-[84px] h-[62px] rounded-md bg-[#FFFFFF] p-2 flex items-center justify-center shrink-0 border border-[#DFDDD6]">
                  <img
                    src={data.branding.logoDataUrl}
                    alt="Logo proyek"
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              )}
            </div>

            {/* Body Padding Wrapper */}
            <div className="px-11 pt-5 pb-4 space-y-5">
              {/* Optional Geocoded Site Climate Strip */}
              {showClimate && data.siteClimate && (
                <div
                  className="rounded-md px-3.5 py-2.5 border flex items-center justify-between gap-4 text-[10px]"
                  style={{
                    backgroundColor: theme.surfaceHex,
                    borderColor: theme.borderTintHex,
                  }}
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#171B18] truncate">
                      Metadata Iklim Tapak: {data.siteClimate.locationName}
                    </p>
                    <p className="text-[#525E57] font-mono-data">
                      {data.siteClimate.latitude.toFixed(4)}°, {data.siteClimate.longitude.toFixed(4)}° · Acuan SNI: {data.siteClimate.matchedSniCity}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 font-mono-data text-[#171B18]">
                    <span>
                      Suhu {toDisplayTemp(data.siteClimate.avgTempC, u).toFixed(1)} {lbl.temp}
                    </span>
                    <span>RH {Math.round(data.siteClimate.avgHumidityPct)}%</span>
                    <span>Radiasi {data.siteClimate.avgSolarMj.toFixed(1)} MJ/m²</span>
                    {typeof data.siteClimate.elevationM === 'number' && (
                      <span>Elev. {Math.round(data.siteClimate.elevationM)} m</span>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION 1: EXECUTIVE SUMMARY KPI STRIP */}
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between border-b border-[#DFDDD6] pb-1.5">
                  <h2 className="text-[12px] font-bold tracking-tight text-[#171B18]">
                    01. Ringkasan Eksekutif Kepatuhan Bangunan
                  </h2>
                  <span className="text-[9.5px] text-[#647068]">
                    Target SNI 6389:2020{data.ottv.typologyName ? ` (${data.ottv.typologyName})` : ''}: OTTV ≤ {sni35.toFixed(fluxDec)} {lbl.flux} · RTTV ≤ {rttvLimDisp.toFixed(fluxDec)} {lbl.flux}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3.5">
                  {/* KPI 1: OTTV */}
                  <div
                    className="rounded-md border border-[#DFDDD6] p-3.5 space-y-1"
                    style={{ backgroundColor: theme.surfaceHex }}
                  >
                    <p className="text-[9.5px] font-medium text-[#525E57]">
                      OTTV Selubung Terbobot
                    </p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono-data text-[21px] font-bold text-[#171B18] leading-none">
                        {toDisplayFlux(data.ottv.avg, u).toFixed(fluxDec)}
                      </span>
                      <span className="font-mono-data text-[10px] text-[#647068]">{lbl.flux}</span>
                    </div>
                    <p
                      className="text-[10px] font-semibold pt-0.5"
                      style={{ color: data.ottv.pass ? theme.primaryHex : '#9E4A2A' }}
                    >
                      {data.ottv.pass ? '✓ LULUS SNI 6389:2020' : '✕ MELEBIHI BATAS SNI'}
                    </p>
                    <p className="text-[9.5px] text-[#525E57]">
                      {data.ottv.city} · {data.ottv.passCount}/{data.ottv.activeCount} tampak lulus
                    </p>
                  </div>

                  {/* KPI 2: RTTV */}
                  <div
                    className="rounded-md border border-[#DFDDD6] p-3.5 space-y-1"
                    style={{ backgroundColor: theme.surfaceHex }}
                  >
                    <p className="text-[9.5px] font-medium text-[#525E57]">
                      RTTV Selubung Atap
                    </p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono-data text-[21px] font-bold text-[#171B18] leading-none">
                        {toDisplayFlux(data.rttv.total, u).toFixed(fluxDec)}
                      </span>
                      <span className="font-mono-data text-[10px] text-[#647068]">{lbl.flux}</span>
                    </div>
                    <p
                      className="text-[10px] font-semibold pt-0.5"
                      style={{ color: data.rttv.pass ? theme.primaryHex : '#9E4A2A' }}
                    >
                      {data.rttv.pass
                        ? `✓ LULUS (≤ ${rttvLimDisp.toFixed(fluxDec)})`
                        : `✕ MELEBIHI (> ${rttvLimDisp.toFixed(fluxDec)})`}
                    </p>
                    <p className="text-[9.5px] text-[#525E57]">
                      {data.rttv.city} · Rasio skylight {data.rttv.srr.toFixed(1)}%
                    </p>
                  </div>

                  {/* KPI 3: IKE */}
                  <div
                    className="rounded-md border border-[#DFDDD6] p-3.5 space-y-1"
                    style={{ backgroundColor: theme.surfaceHex }}
                  >
                    <p className="text-[9.5px] font-medium text-[#525E57]">
                      IKE Bulanan (ESDM)
                    </p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono-data text-[21px] font-bold text-[#171B18] leading-none">
                        {toDisplayIke(data.ike.ikeMonth, u).toFixed(2)}
                      </span>
                      <span className="font-mono-data text-[9.5px] text-[#647068]">
                        {lbl.ikeMonth}
                      </span>
                    </div>
                    <p
                      className="text-[10px] font-semibold pt-0.5"
                      style={{
                        color: data.ike.status === 'Boros' ? '#9E4A2A' : theme.primaryHex,
                      }}
                    >
                      {data.ike.status === 'Boros' ? '▲' : '✓'} {data.ike.status.toUpperCase()}
                    </p>
                    <p className="text-[9.5px] text-[#525E57]">
                      {data.ike.costLabel}/thn · {co2Disp} {lbl.co2Ton}
                    </p>
                  </div>
                </div>
              </div>

              {/* SECTION 2: OTTV 8-ORIENTATION BREAKDOWN & VECTOR CHART */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between border-b border-[#DFDDD6] pb-1.5">
                  <h2 className="text-[12px] font-bold tracking-tight text-[#171B18]">
                    02. Analisis OTTV Selubung Vertikal — 8 Arah Mata Angin
                  </h2>
                  <span className="text-[9.5px] text-[#647068] font-mono-data">
                    Total Luas Fasad: {toDisplayArea(data.ottv.totalAreaM2, u).toLocaleString('id-ID')} {areaUnit}
                  </span>
                </div>

                {/* Active Facade Technical Spec Summary */}
                <div className="grid grid-cols-4 gap-2.5 text-[9.5px] bg-[#FAF9F6] border border-[#E6E4DD] rounded-md px-3.5 py-2">
                  <div>
                    <span className="block text-[#647068]">Tampak Acuan ({data.ottv.activeFacadeName})</span>
                    <span className="font-semibold text-[#171B18] block truncate">
                      {data.ottv.glassName}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#647068]">Peneduh Eksternal</span>
                    <span className="font-semibold text-[#171B18] block truncate">
                      {data.ottv.shadingName}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#647068]">Transmitansi Termal</span>
                    <span className="font-mono-data font-semibold text-[#171B18]">
                      Uw {toDisplayU(data.ottv.uw, u).toFixed(2)} · Uf {toDisplayU(data.ottv.ufSys, u).toFixed(2)} {lbl.uVal}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#647068]">Dinding Masif (α / TDEk)</span>
                    <span className="font-mono-data font-semibold text-[#171B18]">
                      α {data.ottv.alphaEff.toFixed(2)} · {toDisplayDeltaT(data.ottv.tdek, u).toFixed(0)} {lbl.deltaT} · {toDisplayThickness(data.ottv.totalThick, u)} {lbl.thickness}
                    </span>
                  </div>
                </div>

                {/* Vector SVG Stacked Bar Chart */}
                <div className="rounded-md border border-[#DFDDD6] bg-[#FFFFFF] px-3 pt-2.5 pb-1.5">
                  <div className="flex items-center justify-between mb-1 px-1">
                    <span className="text-[10px] font-semibold text-[#171B18]">
                      Komposisi Perolehan Panas per Orientasi ({lbl.flux})
                    </span>
                    <div className="flex items-center gap-3.5 text-[9px] text-[#525E57]">
                      <span className="inline-flex items-center gap-1">
                        <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[#647068]" />
                        Kond. Dinding
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[#0E7490]" />
                        Kond. Kaca
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-[2px]"
                          style={{ backgroundColor: theme.primaryHex }}
                        />
                        Radiasi Surya Kaca
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#9E4A2A] font-medium">
                        <span className="inline-block w-3 border-t border-dashed border-[#9E4A2A]" />
                        Target SNI ({sni35.toFixed(fluxDec)})
                      </span>
                    </div>
                  </div>

                  <svg
                    width={barChartW}
                    height={barChartH}
                    viewBox={`0 0 ${barChartW} ${barChartH}`}
                    className="block w-full h-auto"
                  >
                    {/* Horizontal Gridlines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                      const val = ottvBars.maxVal * t;
                      const gy = barScaleY(val);
                      return (
                        <g key={t}>
                          <line
                            x1={bPadL}
                            y1={gy}
                            x2={barChartW - bPadR}
                            y2={gy}
                            stroke="#ECEAE3"
                            strokeWidth="1"
                          />
                          <text
                            x={bPadL - 6}
                            y={gy + 3}
                            textAnchor="end"
                            fontSize="8.5"
                            fill="#647068"
                            fontFamily='"JetBrains Mono", monospace'
                          >
                            {val.toFixed(u === 'metric' ? 0 : 1)}
                          </text>
                        </g>
                      );
                    })}

                    {/* Stacked Bars */}
                    {ottvBars.vals.map((bar, idx) => {
                      const cx = bPadL + idx * barSlotW + barSlotW / 2;
                      const bx = cx - barW / 2;
                      const y0 = barScaleY(0);
                      const y1 = barScaleY(bar.cw);
                      const y2 = barScaleY(bar.cw + bar.cg);
                      const y3 = barScaleY(bar.tot);
                      const opacity = bar.active ? 1 : 0.35;

                      return (
                        <g key={bar.short} opacity={opacity}>
                          <rect
                            x={bx}
                            y={y1}
                            width={barW}
                            height={Math.max(0, y0 - y1)}
                            fill="#647068"
                          />
                          <rect
                            x={bx}
                            y={y2}
                            width={barW}
                            height={Math.max(0, y1 - y2)}
                            fill="#0E7490"
                          />
                          <rect
                            x={bx}
                            y={y3}
                            width={barW}
                            height={Math.max(0, y2 - y3)}
                            fill={bar.pass ? theme.primaryHex : '#B9502C'}
                          />
                          <text
                            x={cx}
                            y={Math.max(11, y3 - 4)}
                            textAnchor="middle"
                            fontSize="8.5"
                            fontWeight="600"
                            fill={bar.pass ? '#171B18' : '#9E4A2A'}
                            fontFamily='"JetBrains Mono", monospace'
                          >
                            {bar.tot.toFixed(fluxDec)}
                          </text>
                          <text
                            x={cx}
                            y={barChartH - 8}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="600"
                            fill="#39433D"
                          >
                            {bar.short}
                          </text>
                        </g>
                      );
                    })}

                    {/* SNI 35 W/m² Reference Line */}
                    <line
                      x1={bPadL}
                      y1={barScaleY(sni35)}
                      x2={barChartW - bPadR}
                      y2={barScaleY(sni35)}
                      stroke="#9E4A2A"
                      strokeWidth="1.25"
                      strokeDasharray="4 3"
                    />
                  </svg>
                </div>

                {/* 8-Orientation Engineering Table */}
                <table className="w-full border-collapse text-[9.5px]">
                  <thead>
                    <tr style={{ backgroundColor: theme.primaryHex, color: '#FFFFFF' }}>
                      <th className="text-left py-1.5 px-2.5 font-semibold">Tampak</th>
                      <th className="text-right py-1.5 px-2 font-semibold">Luas ({areaUnit})</th>
                      <th className="text-right py-1.5 px-2 font-semibold">WWR</th>
                      <th className="text-left py-1.5 px-2 font-semibold">Kusen</th>
                      <th className="text-right py-1.5 px-2 font-semibold">SF</th>
                      <th className="text-right py-1.5 px-2 font-semibold">Kond. Dind.</th>
                      <th className="text-right py-1.5 px-2 font-semibold">Kond. Kaca</th>
                      <th className="text-right py-1.5 px-2 font-semibold">Rad. Kaca</th>
                      <th className="text-right py-1.5 px-2 font-semibold">OTTVi</th>
                      <th className="text-center py-1.5 px-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.ottv.rows.map((row, idx) => {
                      const active = row.areaM2 > 0;
                      return (
                        <tr
                          key={row.short}
                          className="border-b border-[#E6E4DD]"
                          style={{
                            backgroundColor: idx % 2 === 1 ? theme.surfaceHex : '#FFFFFF',
                            color: active ? '#171B18' : '#8A948D',
                          }}
                        >
                          <td className="py-1.5 px-2.5 font-medium">
                            {row.name} ({row.short})
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-data">
                            {active ? toDisplayArea(row.areaM2, u).toLocaleString('id-ID') : '0'}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-data">{row.wwrPct}%</td>
                          <td className="py-1.5 px-2">{row.frameShort}</td>
                          <td className="py-1.5 px-2 text-right font-mono-data">
                            {toDisplayFlux(row.sf, u).toFixed(u === 'metric' ? 0 : 1)}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-data">
                            {toDisplayFlux(row.cw, u).toFixed(fluxDec)}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-data">
                            {toDisplayFlux(row.cg, u).toFixed(fluxDec)}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-data">
                            {toDisplayFlux(row.rg, u).toFixed(fluxDec)}
                          </td>
                          <td
                            className="py-1.5 px-2 text-right font-mono-data font-bold"
                            style={{
                              color: !active
                                ? '#8A948D'
                                : row.pass
                                ? theme.primaryHex
                                : '#9E4A2A',
                            }}
                          >
                            {toDisplayFlux(row.tot, u).toFixed(fluxDec)}
                          </td>
                          <td
                            className="py-1.5 px-2 text-center font-semibold"
                            style={{
                              color: !active
                                ? '#8A948D'
                                : row.pass
                                ? theme.primaryHex
                                : '#9E4A2A',
                            }}
                          >
                            {!active ? 'Nonaktif' : row.pass ? 'Lulus' : 'Kritis'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="flex items-center justify-between text-[9.5px] text-[#525E57] pt-0.5">
                  <span>
                    Fasad kritis:{' '}
                    <strong className="text-[#171B18]">
                      {data.ottv.maxDir} ({toDisplayFlux(data.ottv.maxVal, u).toFixed(fluxDec)} {lbl.flux})
                    </strong>
                    {' · '}
                    Terendah:{' '}
                    <strong className="text-[#171B18]">
                      {data.ottv.minDir} ({toDisplayFlux(data.ottv.minVal, u).toFixed(fluxDec)} {lbl.flux})
                    </strong>
                  </span>
                  <span className="font-mono-data">
                    Massa dinding acuan: {Math.round(toDisplayMass(data.ottv.mass, u))} {lbl.mass}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Page 1 Footer */}
          <div className="px-11 pb-6 pt-3 border-t border-[#E6E4DD] flex items-center justify-between text-[9px] text-[#647068]">
            <span>
              {authorLine} · SNI 6389:2020 (Konservasi Energi Selubung Bangunan)
            </span>
            <span className="font-mono-data">Halaman 1 dari 2</span>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* PAGE 2: RTTV ROOF ENVELOPE, IKE ENERGY & TECHNICAL RECOMMENDATIONS    */}
      {/* ===================================================================== */}
      {showPage2 && (
        <section
          data-pdf-page="2"
          className="w-[794px] h-[1123px] bg-[#FFFFFF] text-[#171B18] flex flex-col justify-between overflow-hidden box-border"
        >
          <div>
            {/* Compact Running Header */}
            <div className="px-11 pt-7 pb-3.5 border-b-2 flex items-center justify-between gap-4" style={{ borderColor: theme.primaryHex }}>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#171B18] truncate">{projectTitle}</p>
                <p className="text-[9.5px] text-[#647068]">
                  Analisis RTTV Selubung Atap, Intensitas Konsumsi Energi (IKE) &amp; Rekomendasi Teknis
                </p>
              </div>
              <div className="text-right shrink-0 text-[9.5px] text-[#647068] font-mono-data">
                <span className="block text-[#171B18] font-semibold">{docCode}</span>
                <span>{dateStr}</span>
              </div>
            </div>

            <div className="px-11 pt-6 pb-4 space-y-6">
              {/* SECTION 3: RTTV ROOF ENVELOPE */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between border-b border-[#DFDDD6] pb-1.5">
                  <h2 className="text-[12px] font-bold tracking-tight text-[#171B18]">
                    03. Analisis RTTV Selubung Atap (SNI 6389:2020 Pasal 4.4)
                  </h2>
                  <span
                    className="text-[10px] font-semibold"
                    style={{ color: data.rttv.pass ? theme.primaryHex : '#9E4A2A' }}
                  >
                    {data.rttv.pass
                      ? `✓ LULUS (≤ ${rttvLimDisp.toFixed(fluxDec)} ${lbl.flux})`
                      : `✕ MELEBIHI BATAS (> ${rttvLimDisp.toFixed(fluxDec)} ${lbl.flux})`}
                  </span>
                </div>

                <div className="grid grid-cols-12 gap-5 items-stretch">
                  {/* RTTV Specification Table */}
                  <div className="col-span-6 rounded-md border border-[#DFDDD6] overflow-hidden">
                    <table className="w-full border-collapse text-[9.5px]">
                      <tbody>
                        {[
                          [
                            'Kota Acuan & SF Atap',
                            `${data.rttv.city} · ${toDisplayFlux(data.rttv.sf, u).toFixed(u === 'metric' ? 0 : 1)} ${lbl.flux}`,
                          ],
                          [
                            'Luas Atap Masif (Ar) / Skylight (As)',
                            `${toDisplayArea(data.rttv.ar, u).toLocaleString('id-ID')} / ${toDisplayArea(data.rttv.as, u).toLocaleString('id-ID')} ${areaUnit}`,
                          ],
                          ['Rasio Luas Skylight (SRR)', `${data.rttv.srr.toFixed(1)}%`],
                          [
                            'Absorptansi Atap (α) & TDEQ',
                            `${data.rttv.alpha.toFixed(2)} · ${toDisplayDeltaT(data.rttv.tdeq, u).toFixed(0)} ${lbl.deltaT}`,
                          ],
                          [
                            'Ur Atap / Us Skylight',
                            `${toDisplayU(data.rttv.ur, u).toFixed(2)} / ${toDisplayU(data.rttv.us, u).toFixed(2)} ${lbl.uVal}`,
                          ],
                          ['Koefisien Peneduh Skylight (SC)', data.rttv.sc.toFixed(2)],
                          [
                            'Kontribusi Radiasi Skylight',
                            `${toDisplayFlux(data.rttv.termRad, u).toFixed(fluxDec)} ${lbl.flux}`,
                          ],
                          [
                            'Nilai RTTV Total',
                            `${curRttvDisp.toFixed(fluxDec)} ${lbl.flux} (batas ≤ ${rttvLimDisp.toFixed(fluxDec)})`,
                          ],
                        ].map(([k, v], idx, arr) => {
                          const isLast = idx === arr.length - 1;
                          return (
                            <tr
                              key={k}
                              className={idx < arr.length - 1 ? 'border-b border-[#ECEAE3]' : ''}
                              style={{
                                backgroundColor: isLast
                                  ? theme.tintHex
                                  : idx % 2 === 1
                                  ? theme.surfaceHex
                                  : '#FFFFFF',
                              }}
                            >
                              <td
                                className={`py-2 px-3 ${
                                  isLast ? 'font-bold text-[#171B18]' : 'text-[#525E57]'
                                }`}
                              >
                                {k}
                              </td>
                              <td
                                className="py-2 px-3 text-right font-mono-data font-semibold"
                                style={{
                                  color: isLast
                                    ? data.rttv.pass
                                      ? theme.primaryHex
                                      : '#9E4A2A'
                                    : '#171B18',
                                }}
                              >
                                {v}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* RTTV Skylight Ratio Sensitivity Curve SVG */}
                  <div className="col-span-6 rounded-md border border-[#DFDDD6] bg-[#FFFFFF] p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-semibold text-[#171B18]">
                        Kurva Sensitivitas RTTV terhadap Rasio Skylight (0–30%)
                      </span>
                    </div>
                    <svg
                      width={rSvgW}
                      height={rSvgH}
                      viewBox={`0 0 ${rSvgW} ${rSvgH}`}
                      className="block w-full h-auto"
                    >
                      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                        const v = rttvCurve.maxV * t;
                        const gy = rY(v);
                        return (
                          <g key={t}>
                            <line
                              x1={rPadL}
                              y1={gy}
                              x2={rSvgW - rPadR}
                              y2={gy}
                              stroke="#ECEAE3"
                              strokeWidth="1"
                            />
                            <text
                              x={rPadL - 5}
                              y={gy + 3}
                              textAnchor="end"
                              fontSize="8"
                              fill="#647068"
                              fontFamily='"JetBrains Mono", monospace'
                            >
                              {v.toFixed(u === 'metric' ? 0 : 1)}
                            </text>
                          </g>
                        );
                      })}

                      {[0, 5, 10, 15, 20, 25, 30].map((p) => (
                        <text
                          key={p}
                          x={rX(p)}
                          y={rSvgH - 9}
                          textAnchor="middle"
                          fontSize="8"
                          fill="#647068"
                          fontFamily='"JetBrains Mono", monospace'
                        >
                          {p}%
                        </text>
                      ))}

                      {/* Limit Line */}
                      <line
                        x1={rPadL}
                        y1={rY(rttvLimDisp)}
                        x2={rSvgW - rPadR}
                        y2={rY(rttvLimDisp)}
                        stroke="#9E4A2A"
                        strokeWidth="1.2"
                        strokeDasharray="4 3"
                      />
                      <text
                        x={rSvgW - rPadR - 2}
                        y={Math.max(12, rY(rttvLimDisp) - 4)}
                        textAnchor="end"
                        fontSize="8"
                        fill="#9E4A2A"
                        fontWeight="600"
                      >
                        Batas SNI ({rttvLimDisp.toFixed(fluxDec)})
                      </text>

                      {/* RTTV Curve */}
                      <path
                        d={rPath}
                        fill="none"
                        stroke={theme.primaryHex}
                        strokeWidth="2.2"
                      />

                      {/* Active Design Point */}
                      <line
                        x1={rX(curSrr)}
                        y1={rY(curRttvDisp)}
                        x2={rX(curSrr)}
                        y2={rPadT + rH}
                        stroke={theme.primaryHex}
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                      <circle
                        cx={rX(curSrr)}
                        cy={rY(curRttvDisp)}
                        r="4.5"
                        fill={data.rttv.pass ? theme.primaryHex : '#9E4A2A'}
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                      <text
                        x={Math.min(rSvgW - 76, rX(curSrr) + 7)}
                        y={Math.max(14, rY(curRttvDisp) - 6)}
                        fontSize="8.5"
                        fontWeight="700"
                        fill="#171B18"
                        fontFamily='"JetBrains Mono", monospace'
                      >
                        {curSrr.toFixed(1)}% → {curRttvDisp.toFixed(fluxDec)}
                      </text>
                    </svg>
                    <p className="text-[8.5px] text-[#647068]">
                      Titik desain aktif ditunjukkan pada SRR {data.rttv.srr.toFixed(1)}% dengan RTTV {curRttvDisp.toFixed(fluxDec)} {lbl.flux}.
                    </p>
                  </div>
                </div>
              </div>

              {/* SECTION 4: IKE ENERGY INTENSITY */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between border-b border-[#DFDDD6] pb-1.5">
                  <h2 className="text-[12px] font-bold tracking-tight text-[#171B18]">
                    04. Analisis Intensitas Konsumsi Energi — IKE (Permen ESDM No. 13/2012)
                  </h2>
                  <span
                    className="text-[10px] font-semibold"
                    style={{
                      color: data.ike.status === 'Boros' ? '#9E4A2A' : theme.primaryHex,
                    }}
                  >
                    Klasifikasi: {data.ike.status.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-12 gap-5 items-stretch">
                  {/* Left: Donut Chart + ESDM Efficiency Benchmark Scale */}
                  <div className="col-span-6 rounded-md border border-[#DFDDD6] bg-[#FFFFFF] p-3.5 flex flex-col justify-between gap-3">
                    <div className="flex items-center gap-4">
                      <svg width="118" height="118" viewBox="0 0 118 118" className="shrink-0">
                        {(() => {
                          let accum = 0;
                          return ikeParts.map((part) => {
                            const frac = Math.max(0, part.val) / ikeSum;
                            const dash = frac * donutCirc;
                            const offset = -accum * donutCirc;
                            accum += frac;
                            return (
                              <circle
                                key={part.label}
                                cx="59"
                                cy="59"
                                r={donutR}
                                fill="none"
                                stroke={part.color}
                                strokeWidth="14"
                                strokeDasharray={`${dash} ${donutCirc}`}
                                strokeDashoffset={offset}
                                transform="rotate(-90 59 59)"
                              />
                            );
                          });
                        })()}
                        <text
                          x="59"
                          y="55"
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="700"
                          fill="#171B18"
                          fontFamily='"JetBrains Mono", monospace'
                        >
                          {toDisplayIke(data.ike.ikeMonth, u).toFixed(1)}
                        </text>
                        <text
                          x="59"
                          y="68"
                          textAnchor="middle"
                          fontSize="7.5"
                          fill="#647068"
                        >
                          {lbl.ikeMonth}
                        </text>
                      </svg>

                      <div className="flex-1 space-y-1.5 text-[9.5px]">
                        <p className="font-semibold text-[#171B18] text-[10px]">
                          Proporsi Beban Listrik Bulanan
                        </p>
                        {ikeParts.map((part) => {
                          const share = Math.round((Math.max(0, part.val) / ikeSum) * 100);
                          return (
                            <div
                              key={part.label}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="inline-flex items-center gap-1.5 text-[#525E57]">
                                <span
                                  className="inline-block w-2.5 h-2.5 rounded-[2px] shrink-0"
                                  style={{ backgroundColor: part.color }}
                                />
                                {part.label}
                              </span>
                              <span className="font-mono-data font-semibold text-[#171B18]">
                                {share}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* ESDM Benchmark Linear Scale */}
                    <div className="pt-2 border-t border-[#ECEAE3] space-y-1.5">
                      <div className="flex items-center justify-between text-[9px] text-[#525E57]">
                        <span>Skala Benchmark ESDM ({data.ike.typologyName})</span>
                        <span className="font-mono-data font-semibold text-[#171B18]">
                          {toDisplayIke(data.ike.ikeMonth, u).toFixed(2)} {lbl.ikeMonth}
                        </span>
                      </div>
                      <div className="relative h-3 rounded-sm overflow-hidden flex border border-[#DFDDD6]">
                        <div
                          style={{
                            width: `${(ikeCrit.se / ikeScaleMax) * 100}%`,
                            backgroundColor: '#1F5C46',
                          }}
                        />
                        <div
                          style={{
                            width: `${((ikeCrit.ef - ikeCrit.se) / ikeScaleMax) * 100}%`,
                            backgroundColor: '#0E7490',
                          }}
                        />
                        <div
                          style={{
                            width: `${((ikeCrit.ce - ikeCrit.ef) / ikeScaleMax) * 100}%`,
                            backgroundColor: '#C98A2C',
                          }}
                        />
                        <div className="flex-1" style={{ backgroundColor: '#9E4A2A' }} />
                        <div
                          className="absolute top-0 bottom-0 w-[3px] bg-[#171B18] border-x border-[#FFFFFF]"
                          style={{ left: `calc(${ikePosPct}% - 1.5px)` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[8px] text-[#647068] font-mono-data">
                        <span>Sangat Ef. ≤{toDisplayIke(ikeCrit.se, u).toFixed(1)}</span>
                        <span>Efisien ≤{toDisplayIke(ikeCrit.ef, u).toFixed(1)}</span>
                        <span>Cukup ≤{toDisplayIke(ikeCrit.ce, u).toFixed(1)}</span>
                        <span>Boros &gt;{toDisplayIke(ikeCrit.ce, u).toFixed(1)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: IKE Technical Table */}
                  <div className="col-span-6 rounded-md border border-[#DFDDD6] overflow-hidden">
                    <table className="w-full border-collapse text-[9.5px]">
                      <tbody>
                        {[
                          ['Tipologi Bangunan', data.ike.typologyName],
                          [
                            'Luas Lantai Bruto',
                            `${toDisplayArea(data.ike.area, u).toLocaleString('id-ID')} ${areaUnit}`,
                          ],
                          [
                            'Beban Tata Udara (AC)',
                            `${Math.round(data.ike.ac).toLocaleString('id-ID')} kWh/bln`,
                          ],
                          [
                            'Beban Pencahayaan',
                            `${Math.round(data.ike.light).toLocaleString('id-ID')} kWh/bln`,
                          ],
                          [
                            'Peralatan & Utilitas',
                            `${Math.round(data.ike.equip + data.ike.util).toLocaleString('id-ID')} kWh/bln`,
                          ],
                          [
                            'Total Konsumsi Listrik',
                            `${Math.round(data.ike.totalKwh).toLocaleString('id-ID')} kWh/bln`,
                          ],
                          [
                            'IKE Bulanan / Tahunan',
                            `${toDisplayIke(data.ike.ikeMonth, u).toFixed(2)} / ${toDisplayIke(data.ike.ikeYear, u).toFixed(1)} ${lbl.ikeBase}`,
                          ],
                          [
                            'Biaya Energi & Emisi CO₂/Thn',
                            `${data.ike.costLabel} · ${co2Disp} ${lbl.co2Ton}`,
                          ],
                        ].map(([k, v], idx, arr) => {
                          const isHighlight = idx === 6;
                          return (
                            <tr
                              key={k}
                              className={idx < arr.length - 1 ? 'border-b border-[#ECEAE3]' : ''}
                              style={{
                                backgroundColor: isHighlight
                                  ? theme.tintHex
                                  : idx % 2 === 1
                                  ? theme.surfaceHex
                                  : '#FFFFFF',
                              }}
                            >
                              <td
                                className={`py-2 px-3 ${
                                  isHighlight ? 'font-bold text-[#171B18]' : 'text-[#525E57]'
                                }`}
                              >
                                {k}
                              </td>
                              <td
                                className="py-2 px-3 text-right font-mono-data font-semibold"
                                style={{
                                  color: isHighlight
                                    ? data.ike.status === 'Boros'
                                      ? '#9E4A2A'
                                      : theme.primaryHex
                                    : '#171B18',
                                }}
                              >
                                {v}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* SECTION 5: TECHNICAL OBSERVATIONS & RECOMMENDATIONS */}
              {showRecs && (
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between border-b border-[#DFDDD6] pb-1.5">
                    <h2 className="text-[12px] font-bold tracking-tight text-[#171B18]">
                      05. Catatan Teknis &amp; Rekomendasi Optimasi Desain
                    </h2>
                    <span className="text-[9.5px] text-[#647068]">
                      Dihasilkan dari parameter aktif kalkulator
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {recommendations.slice(0, 4).map((rec, idx) => (
                      <div
                        key={rec.title}
                        className="rounded-md border border-[#DFDDD6] p-3 space-y-1"
                        style={{ backgroundColor: theme.surfaceHex }}
                      >
                        <p className="text-[10px] font-bold text-[#171B18]">
                          {idx + 1}. {rec.title}
                        </p>
                        <p className="text-[9px] leading-[1.5] text-[#424D46]">{rec.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Verification / Sign-off Strip */}
              <div className="pt-2 grid grid-cols-2 gap-6 text-[9.5px]">
                <div className="rounded-md border border-[#E6E4DD] p-3 space-y-1">
                  <p className="font-semibold text-[#171B18]">Dasar Perhitungan &amp; Regulasi</p>
                  <p className="text-[8.5px] leading-relaxed text-[#525E57]">
                    Perhitungan OTTV &amp; RTTV menggunakan metode SNI 6389:2020 (Konservasi Energi Selubung Bangunan pada Bangunan Gedung). Klasifikasi IKE mengacu pada Permen ESDM No. 13 Tahun 2012.
                  </p>
                </div>
                <div className="rounded-md border border-[#E6E4DD] p-3 flex flex-col justify-between">
                  <p className="font-semibold text-[#171B18]">Disusun &amp; Diverifikasi Oleh</p>
                  <div className="pt-4 border-b border-dashed border-[#C9C6BC]" />
                  <div className="flex items-center justify-between text-[8.5px] text-[#525E57] pt-1">
                    <span className="font-medium text-[#171B18]">{authorLine}</span>
                    <span className="font-mono-data">{dateStr}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Page 2 Footer */}
          <div className="px-11 pb-6 pt-3 border-t border-[#E6E4DD] flex items-center justify-between text-[9px] text-[#647068]">
            <span>
              Green Building Lab · Laporan Teknis OTTV, RTTV &amp; IKE ({lbl.systemName})
            </span>
            <span className="font-mono-data">Halaman 2 dari 2</span>
          </div>
        </section>
      )}
    </div>
  );
};
