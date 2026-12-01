import { jsPDF } from 'jspdf';
import { formatIdr } from '../data/rabAhspData';

export interface DailyReportPdfInput {
  projectName: string;
  cityLabel: string;
  reportDate: string;
  dayNumber: number;
  weekNumber: number;
  effectiveHours: number;
  weatherMorning: string;
  weatherNoon: string;
  weatherAfternoon: string;
  k3Notes: string;
  fieldIssues: string;
  supervisorNote: string;
  k3Checklist: { label: string; checked: boolean }[];
  progressEntries: {
    floor: string;
    code: string;
    name: string;
    unit: string;
    rabVolume: number;
    prevVolume: number;
    todayVolume: number;
    cumVolume: number;
    remainingVolume: number;
    weightContributionPct: number;
  }[];
  workforce: { role: string; count: number; note?: string }[];
  equipment: { name: string; qty: number; unit: string; status: string }[];
  materials: {
    name: string;
    volume: number;
    unit: string;
    supplier: string;
    qcStatus: string;
  }[];
  photos: {
    dataUrl: string;
    caption: string;
    floor: string;
    takenAt: string;
  }[];
}

export interface KurvaSPdfInput {
  projectName: string;
  cityLabel: string;
  totalWeeks: number;
  evalWeek: number;
  totalRabNetto: number;
  planCumPct: number;
  actualCumPct: number;
  deviationPct: number;
  statusLabel: string;
  divisions: {
    roman: string;
    label: string;
    subtotal: number;
    weightPct: number;
    startWeek: number;
    endWeek: number;
    actualCompletionPct: number;
    actualWeightPct: number;
  }[];
  weeks: {
    week: number;
    planWeeklyPct: number;
    planCumPct: number;
    actualWeeklyPct: number;
    actualCumPct: number;
    deviationPct: number;
  }[];
}

function sanitizeFileSlug(text: string): string {
  return (text || 'Proyek')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function ensureSpace(doc: jsPDF, y: number, needed: number, marginTop = 18): number {
  const pageH = doc.internal.pageSize.getHeight();
  if (y + needed > pageH - 16) {
    doc.addPage();
    return marginTop;
  }
  return y;
}

function drawSectionHeading(doc: jsPDF, title: string, y: number): number {
  const nextY = ensureSpace(doc, y, 14);
  doc.setFillColor(30, 86, 67);
  doc.rect(14, nextY, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(title, 17, nextY + 4.9);
  doc.setTextColor(23, 27, 24);
  return nextY + 10;
}

export function exportDailyFieldReportPdf(input: DailyReportPdfInput): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = 14;

  // Header Banner
  doc.setFillColor(30, 86, 67);
  doc.roundedRect(14, y, 182, 22, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('LAPORAN HARIAN PELAKSANAAN KONSTRUKSI', 18, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(`${input.projectName}  |  ${input.cityLabel}`, 18, y + 14);
  doc.text(
    `Tanggal: ${input.reportDate}   ·   Hari ke-${input.dayNumber}   ·   Minggu ke-${input.weekNumber}   ·   Jam Kerja Efektif: ${input.effectiveHours} Jam`,
    18,
    y + 19.2
  );
  y += 27;

  // Weather Summary Box
  doc.setFillColor(244, 243, 239);
  doc.setDrawColor(216, 213, 205);
  doc.roundedRect(14, y, 182, 13, 2, 2, 'FD');
  doc.setTextColor(23, 27, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('KONDISI CUACA LAPANGAN:', 18, y + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Pagi (07-11): ${input.weatherMorning}     |     Siang (11-15): ${input.weatherNoon}     |     Sore (15-18): ${input.weatherAfternoon}`,
    18,
    y + 10.2
  );
  y += 18;

  // 1. Progres Volume Harian per Lantai
  y = drawSectionHeading(doc, '1. PROGRES VOLUME PEKERJAAN HARIAN PER LANTAI (SINKRON KURVA S)', y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setFillColor(235, 240, 237);
  doc.rect(14, y, 182, 6.5, 'F');
  doc.text('Lantai', 16, y + 4.4);
  doc.text('Uraian Pekerjaan', 40, y + 4.4);
  doc.text('Vol RAB', 120, y + 4.4, { align: 'right' });
  doc.text('Hari Ini', 140, y + 4.4, { align: 'right' });
  doc.text('Kumulatif', 161, y + 4.4, { align: 'right' });
  doc.text('Sisa', 177, y + 4.4, { align: 'right' });
  doc.text('Bobot', 194, y + 4.4, { align: 'right' });
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  if (input.progressEntries.length === 0) {
    doc.setTextColor(100, 112, 104);
    doc.text('Belum ada progres volume pekerjaan tercatat pada tanggal ini.', 16, y + 2);
    doc.setTextColor(23, 27, 24);
    y += 7;
  } else {
    input.progressEntries.forEach((row) => {
      y = ensureSpace(doc, y, 7);
      const shortName = `${row.code} ${row.name}`.slice(0, 44);
      doc.text(row.floor.slice(0, 14), 16, y + 3);
      doc.text(shortName, 40, y + 3);
      doc.text(`${row.rabVolume.toFixed(1)} ${row.unit}`, 120, y + 3, { align: 'right' });
      doc.text(`+${row.todayVolume.toFixed(2)}`, 140, y + 3, { align: 'right' });
      doc.text(row.cumVolume.toFixed(2), 161, y + 3, { align: 'right' });
      doc.text(row.remainingVolume.toFixed(2), 177, y + 3, { align: 'right' });
      doc.text(`${row.weightContributionPct.toFixed(2)}%`, 194, y + 3, { align: 'right' });
      doc.setDrawColor(232, 229, 222);
      doc.line(14, y + 4.8, 196, y + 4.8);
      y += 6;
    });
  }
  y += 4;

  // 2. Tenaga Kerja & Peralatan
  y = drawSectionHeading(doc, '2. REKAPITULASI TENAGA KERJA & PERALATAN LAPANGAN', y);
  const totalCrew = input.workforce.reduce((s, w) => s + (w.count || 0), 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`Tenaga Kerja (Total ${totalCrew} Orang)`, 16, y + 2);
  doc.text(`Peralatan Kerja (${input.equipment.length} Jenis)`, 110, y + 2);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  const maxRows = Math.max(input.workforce.length, input.equipment.length, 1);
  for (let i = 0; i < maxRows; i++) {
    y = ensureSpace(doc, y, 5.5);
    const wf = input.workforce[i];
    const eq = input.equipment[i];
    if (wf) {
      doc.text(`• ${wf.role}`, 16, y + 2.5);
      doc.text(`${wf.count} Org`, 98, y + 2.5, { align: 'right' });
    }
    if (eq) {
      doc.text(`• ${eq.name} (${eq.qty} ${eq.unit})`, 110, y + 2.5);
      doc.text(eq.status, 194, y + 2.5, { align: 'right' });
    }
    y += 4.8;
  }
  y += 4;

  // 3. Log Material Masuk
  y = drawSectionHeading(doc, '3. LOG MATERIAL MASUK & STATUS KUALITAS (QC)', y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  if (input.materials.length === 0) {
    doc.setTextColor(100, 112, 104);
    doc.text('Tidak ada pengiriman material masuk pada hari ini.', 16, y + 2);
    doc.setTextColor(23, 27, 24);
    y += 7;
  } else {
    input.materials.forEach((m, idx) => {
      y = ensureSpace(doc, y, 6);
      doc.text(`${idx + 1}. ${m.name}`, 16, y + 2.8);
      doc.text(`${m.volume} ${m.unit}`, 115, y + 2.8, { align: 'right' });
      doc.text((m.supplier || '-').slice(0, 24), 122, y + 2.8);
      doc.text(m.qcStatus, 194, y + 2.8, { align: 'right' });
      y += 5.2;
    });
  }
  y += 4;

  // 4. Catatan K3 & Kendala Lapangan
  y = drawSectionHeading(doc, '4. INSPEKSI K3 KONSTRUKSI, KENDALA & INSTRUKSI PENGAWAS', y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  const k3Line = input.k3Checklist
    .map((c) => `[${c.checked ? 'OK' : '  '}] ${c.label}`)
    .join('   ');
  const k3Wrapped = doc.splitTextToSize(k3Line, 178);
  y = ensureSpace(doc, y, k3Wrapped.length * 4.5 + 16);
  doc.text(k3Wrapped, 16, y + 2);
  y += k3Wrapped.length * 4.5 + 3;

  const notesList = [
    { label: 'Catatan K3:', val: input.k3Notes || 'Tidak ada insiden K3 (Zero Accident).' },
    { label: 'Kendala Lapangan:', val: input.fieldIssues || 'Tidak ada kendala signifikan.' },
    { label: 'Instruksi Pengawas:', val: input.supervisorNote || '-' },
  ];
  notesList.forEach((n) => {
    const lines = doc.splitTextToSize(`${n.label} ${n.val}`, 178);
    y = ensureSpace(doc, y, lines.length * 4.3 + 2);
    doc.text(lines, 16, y + 2);
    y += lines.length * 4.3 + 2;
  });
  y += 3;

  // 5. Dokumentasi Foto Lapangan (if uploaded)
  if (input.photos.length > 0) {
    y = drawSectionHeading(doc, `5. DOKUMENTASI FOTO LAPANGAN (${input.photos.length} FOTO)`, y);
    const imgW = 86;
    const imgH = 54;
    for (let i = 0; i < input.photos.length; i += 2) {
      y = ensureSpace(doc, y, imgH + 14);
      const pair = [input.photos[i], input.photos[i + 1]].filter(Boolean);
      pair.forEach((ph, colIdx) => {
        const x = colIdx === 0 ? 14 : 106;
        try {
          const fmt = ph.dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
          doc.addImage(ph.dataUrl, fmt, x, y, imgW, imgH, undefined, 'FAST');
        } catch {
          doc.setDrawColor(190, 190, 190);
          doc.rect(x, y, imgW, imgH);
          doc.text('Foto terlampir', x + 4, y + 26);
        }
        doc.setFontSize(7.2);
        doc.text(
          `${ph.floor} (${ph.takenAt}) — ${ph.caption.slice(0, 38)}`,
          x,
          y + imgH + 4.2
        );
      });
      y += imgH + 10;
    }
  }

  // Signature Footer
  y = ensureSpace(doc, y, 28);
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Dibuat Oleh (Pelaksana)', 36, y, { align: 'center' });
  doc.text('Diperiksa Oleh (Pengawas/MK)', 105, y, { align: 'center' });
  doc.text('Disetujui Oleh (PPK / Owner)', 170, y, { align: 'center' });
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.text('( ______________________ )', 36, y, { align: 'center' });
  doc.text('( ______________________ )', 105, y, { align: 'center' });
  doc.text('( ______________________ )', 170, y, { align: 'center' });

  const fileName = `Laporan_Harian_${sanitizeFileSlug(input.projectName)}_H${input.dayNumber}_M${input.weekNumber}_${input.reportDate}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function exportKurvaSPdf(input: KurvaSPdfInput): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = 14;

  // Header Banner
  doc.setFillColor(30, 86, 67);
  doc.roundedRect(14, y, 182, 22, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('JADWAL PELAKSANAAN & KURVA S (RENCANA VS REALISASI)', 18, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(`${input.projectName}  |  ${input.cityLabel}`, 18, y + 14);
  doc.text(
    `Total RAB Netto: ${formatIdr(input.totalRabNetto)}   ·   Durasi: ${input.totalWeeks} Minggu   ·   Evaluasi: Minggu ke-${input.evalWeek}`,
    18,
    y + 19.2
  );
  y += 27;

  // 4 KPI Cards Row
  const kpis = [
    { label: `Rencana (M${input.evalWeek})`, val: `${input.planCumPct.toFixed(2)}%` },
    { label: 'Realisasi Aktual', val: `${input.actualCumPct.toFixed(2)}%` },
    {
      label: 'Deviasi Progres',
      val: `${input.deviationPct >= 0 ? '+' : ''}${input.deviationPct.toFixed(2)}%`,
    },
    { label: 'Status Jadwal', val: input.statusLabel },
  ];
  kpis.forEach((k, idx) => {
    const x = 14 + idx * 46.5;
    doc.setFillColor(244, 243, 239);
    doc.setDrawColor(216, 213, 205);
    doc.roundedRect(x, y, 42.5, 16, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(81, 92, 85);
    doc.text(k.label, x + 3, y + 5.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 27, 24);
    doc.text(k.val.slice(0, 18), x + 3, y + 12.2);
  });
  y += 21;

  // Vector Kurva S Chart
  y = drawSectionHeading(doc, '1. GRAFIK KURVA S KUMULATIF (0% - 100%)', y);
  const chartX = 24;
  const chartY = y + 2;
  const chartW = 166;
  const chartH = 58;

  doc.setDrawColor(210, 214, 210);
  doc.rect(chartX, chartY, chartW, chartH);
  doc.setFontSize(6.8);
  doc.setTextColor(100, 112, 104);
  for (let pct = 0; pct <= 100; pct += 25) {
    const gy = chartY + chartH - (pct / 100) * chartH;
    doc.setDrawColor(232, 234, 232);
    doc.line(chartX, gy, chartX + chartW, gy);
    doc.text(`${pct}%`, chartX - 2, gy + 1.5, { align: 'right' });
  }

  const pts = input.weeks;
  if (pts.length > 0) {
    const stepX = pts.length > 1 ? chartW / (pts.length - 1) : chartW;
    // Planned S-Curve (Forest Green)
    doc.setDrawColor(30, 86, 67);
    doc.setLineWidth(0.8);
    for (let i = 1; i < pts.length; i++) {
      const x1 = chartX + (i - 1) * stepX;
      const y1 = chartY + chartH - (Math.min(100, pts[i - 1].planCumPct) / 100) * chartH;
      const x2 = chartX + i * stepX;
      const y2 = chartY + chartH - (Math.min(100, pts[i].planCumPct) / 100) * chartH;
      doc.line(x1, y1, x2, y2);
    }
    // Actual S-Curve (Terracotta)
    doc.setDrawColor(184, 93, 56);
    doc.setLineWidth(0.9);
    for (let i = 1; i < pts.length; i++) {
      const x1 = chartX + (i - 1) * stepX;
      const y1 = chartY + chartH - (Math.min(100, pts[i - 1].actualCumPct) / 100) * chartH;
      const x2 = chartX + i * stepX;
      const y2 = chartY + chartH - (Math.min(100, pts[i].actualCumPct) / 100) * chartH;
      doc.line(x1, y1, x2, y2);
    }
    doc.setLineWidth(0.2);

    // X-axis labels
    const stride = Math.max(1, Math.ceil(pts.length / 12));
    pts.forEach((p, idx) => {
      if (idx % stride === 0 || idx === pts.length - 1) {
        const lx = chartX + idx * stepX;
        doc.text(`M${p.week}`, lx, chartY + chartH + 4.5, { align: 'center' });
      }
    });
  }

  // Legend
  doc.setFillColor(30, 86, 67);
  doc.rect(chartX, chartY + chartH + 7.5, 5, 2, 'F');
  doc.setTextColor(23, 27, 24);
  doc.text('Kurva S Rencana Kumulatif (%)', chartX + 7, chartY + chartH + 9.2);
  doc.setFillColor(184, 93, 56);
  doc.rect(chartX + 68, chartY + chartH + 7.5, 5, 2, 'F');
  doc.text('Kurva S Realisasi Aktual (%)', chartX + 75, chartY + chartH + 9.2);
  y = chartY + chartH + 15;

  // 2. Bobot & Jadwal 13 Divisi
  y = drawSectionHeading(doc, '2. BOBOT (%) & JADWAL PELAKSANAAN 13 DIVISI', y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setFillColor(235, 240, 237);
  doc.rect(14, y, 182, 6.2, 'F');
  doc.text('Divisi', 16, y + 4.3);
  doc.text('Subtotal Biaya', 118, y + 4.3, { align: 'right' });
  doc.text('Bobot (%)', 138, y + 4.3, { align: 'right' });
  doc.text('Jadwal', 158, y + 4.3, { align: 'center' });
  doc.text('Realisasi', 194, y + 4.3, { align: 'right' });
  y += 7.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  input.divisions.forEach((d) => {
    y = ensureSpace(doc, y, 6);
    doc.text(`${d.roman}. ${d.label}`.slice(0, 48), 16, y + 3);
    doc.text(formatIdr(d.subtotal), 118, y + 3, { align: 'right' });
    doc.text(`${d.weightPct.toFixed(2)}%`, 138, y + 3, { align: 'right' });
    doc.text(`M${d.startWeek} - M${d.endWeek}`, 158, y + 3, { align: 'center' });
    doc.text(`${d.actualCompletionPct.toFixed(1)}% (${d.actualWeightPct.toFixed(2)}%)`, 194, y + 3, {
      align: 'right',
    });
    doc.setDrawColor(232, 229, 222);
    doc.line(14, y + 4.6, 196, y + 4.6);
    y += 5.8;
  });

  const fileName = `Kurva_S_${sanitizeFileSlug(input.projectName)}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
  return fileName;
}

export interface Project13DivisionsPdfItem {
  code: string;
  name: string;
  division: string;
  divisionRoman: string;
  divisionLabel: string;
  concreteSubGroupLabel?: string;
  floor: string;
  unit: string;
  volume: number;
  unitPrice: number;
  subtotal: number;
  weightPct: number;
}

export interface Project13DivisionsPdfInput {
  projectName: string;
  cityLabel: string;
  provinceLabel: string;
  fiscalYear: string;
  ppkName?: string;
  contractorName?: string;
  overheadPct: number;
  buildingAreaM2?: number;
  floors: string[];
  divisionSummaries: {
    id: string;
    roman: string;
    label: string;
    shortName: string;
    itemCount: number;
    subtotal: number;
    weightPct: number;
  }[];
  floorSummaries: {
    floor: string;
    itemCount: number;
    subtotal: number;
    weightPct: number;
  }[];
  items: Project13DivisionsPdfItem[];
  totalNetto: number;
  ppn11: number;
  totalBruto: number;
  totalRounded: number;
}

export function exportProject13DivisionsPdf(input: Project13DivisionsPdfInput): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  let y = 14;

  // Header Banner
  doc.setFillColor(30, 86, 67);
  doc.roundedRect(14, y, 182, 26, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text('LAPORAN DETAIL PROYEK RAB — 13 DIVISI PER LANTAI', 18, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(`${input.projectName}`, 18, y + 14);
  doc.text(
    `Acuan AHSP: ${input.cityLabel}, ${input.provinceLabel}  ·  TA ${input.fiscalYear}  ·  Overhead ${input.overheadPct}%`,
    18,
    y + 19
  );
  const metaLine = [
    input.buildingAreaM2 ? `Luas: ${input.buildingAreaM2} m²` : null,
    input.ppkName ? `PPK: ${input.ppkName}` : null,
    input.contractorName ? `Pelaksana: ${input.contractorName}` : null,
    `Cetak: ${new Date().toISOString().slice(0, 10)}`,
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.setFontSize(7.6);
  doc.text(metaLine, 18, y + 23.6);
  y += 31;

  // 4 Executive KPI Cards
  const kpis = [
    { label: 'Total RAB Netto', val: formatIdr(input.totalNetto) },
    { label: 'PPN 11%', val: formatIdr(input.ppn11) },
    { label: 'Total Bruto (Bulat)', val: formatIdr(input.totalRounded) },
    {
      label: 'Cakupan Proyek',
      val: `${input.items.length} Item · ${input.floorSummaries.filter((f) => f.itemCount > 0).length || input.floors.length} Lantai`,
    },
  ];
  kpis.forEach((k, idx) => {
    const x = 14 + idx * 46.5;
    doc.setFillColor(244, 243, 239);
    doc.setDrawColor(216, 213, 205);
    doc.roundedRect(x, y, 42.5, 16, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(81, 92, 85);
    doc.text(k.label, x + 2.8, y + 5.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(23, 27, 24);
    doc.text(k.val.slice(0, 21), x + 2.8, y + 12);
  });
  y += 21;

  // SECTION 1: REKAPITULASI PER LANTAI / ZONA
  y = drawSectionHeading(doc, '1. REKAPITULASI BIAYA PROYEK PER LANTAI / ZONA', y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.7);
  doc.setFillColor(235, 240, 237);
  doc.rect(14, y, 182, 6.2, 'F');
  doc.text('No', 16, y + 4.3);
  doc.text('Lantai / Zona Bangunan', 26, y + 4.3);
  doc.text('Item', 112, y + 4.3, { align: 'right' });
  doc.text('Subtotal Netto (Rp)', 164, y + 4.3, { align: 'right' });
  doc.text('Porsi (%)', 194, y + 4.3, { align: 'right' });
  y += 7.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  input.floorSummaries.forEach((fl, idx) => {
    y = ensureSpace(doc, y, 6);
    doc.text(String(idx + 1), 16, y + 3);
    doc.text(fl.floor.slice(0, 36), 26, y + 3);
    doc.text(String(fl.itemCount), 112, y + 3, { align: 'right' });
    doc.text(formatIdr(fl.subtotal), 164, y + 3, { align: 'right' });
    doc.text(`${fl.weightPct.toFixed(2)}%`, 194, y + 3, { align: 'right' });
    doc.setDrawColor(232, 229, 222);
    doc.line(14, y + 4.6, 196, y + 4.6);
    y += 5.8;
  });
  doc.setFont('helvetica', 'bold');
  doc.setFillColor(244, 243, 239);
  doc.rect(14, y, 182, 6, 'F');
  doc.text('TOTAL PER LANTAI (NETTO)', 26, y + 4.1);
  doc.text(String(input.items.length), 112, y + 4.1, { align: 'right' });
  doc.text(formatIdr(input.totalNetto), 164, y + 4.1, { align: 'right' });
  doc.text(input.totalNetto > 0 ? '100.00%' : '0.00%', 194, y + 4.1, { align: 'right' });
  y += 10;

  // SECTION 2: REKAPITULASI 13 DIVISI PEKERJAAN (I - XIII)
  y = drawSectionHeading(doc, '2. REKAPITULASI 13 DIVISI PEKERJAAN (PERSIAPAN HINGGA FINISHING)', y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.7);
  doc.setFillColor(235, 240, 237);
  doc.rect(14, y, 182, 6.2, 'F');
  doc.text('Divisi', 16, y + 4.3);
  doc.text('Uraian Divisi Pekerjaan', 30, y + 4.3);
  doc.text('Item', 112, y + 4.3, { align: 'right' });
  doc.text('Subtotal Netto (Rp)', 164, y + 4.3, { align: 'right' });
  doc.text('Bobot (%)', 194, y + 4.3, { align: 'right' });
  y += 7.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  input.divisionSummaries.forEach((div) => {
    y = ensureSpace(doc, y, 6);
    doc.setFont('helvetica', 'bold');
    doc.text(div.roman, 16, y + 3);
    doc.setFont('helvetica', 'normal');
    doc.text(div.label.slice(0, 44), 30, y + 3);
    doc.text(String(div.itemCount), 112, y + 3, { align: 'right' });
    doc.text(formatIdr(div.subtotal), 164, y + 3, { align: 'right' });
    doc.text(`${div.weightPct.toFixed(2)}%`, 194, y + 3, { align: 'right' });
    doc.setDrawColor(232, 229, 222);
    doc.line(14, y + 4.6, 196, y + 4.6);
    y += 5.7;
  });

  // Grand total summary rows
  y = ensureSpace(doc, y, 22);
  const totalsRows = [
    { label: 'JUMLAH TOTAL NETTO (13 DIVISI)', val: formatIdr(input.totalNetto), pct: input.totalNetto > 0 ? '100.00%' : '0.00%' },
    { label: 'PPN 11%', val: formatIdr(input.ppn11), pct: '' },
    { label: 'TOTAL BRUTO (TERMASUK PPN 11%)', val: formatIdr(input.totalBruto), pct: '' },
    { label: 'TOTAL DIBULATKAN', val: formatIdr(input.totalRounded), pct: '' },
  ];
  totalsRows.forEach((row, idx) => {
    doc.setFillColor(idx === 3 ? 30 : 244, idx === 3 ? 86 : 243, idx === 3 ? 67 : 239);
    doc.rect(14, y, 182, 5.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(idx === 3 ? 255 : 23, idx === 3 ? 255 : 27, idx === 3 ? 255 : 24);
    doc.text(row.label, 30, y + 4);
    doc.text(row.val, 164, y + 4, { align: 'right' });
    if (row.pct) doc.text(row.pct, 194, y + 4, { align: 'right' });
    y += 6;
  });
  doc.setTextColor(23, 27, 24);
  y += 6;

  // SECTION 3: RINCIAN DETAIL PEKERJAAN 13 DIVISI PER LANTAI
  y = drawSectionHeading(doc, '3. RINCIAN DETAIL ITEM PEKERJAAN PER LANTAI & 13 DIVISI', y);

  const floorsWithItems = input.floorSummaries.filter((f) => f.itemCount > 0);
  if (floorsWithItems.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 112, 104);
    doc.text('Belum ada item pekerjaan pada daftar RAB.', 16, y + 3);
    doc.setTextColor(23, 27, 24);
    y += 10;
  } else {
    floorsWithItems.forEach((flSummary) => {
      const floorItems = input.items.filter((it) => it.floor === flSummary.floor);
      y = ensureSpace(doc, y, 22);

      // Floor Sub-Banner
      doc.setFillColor(235, 243, 239);
      doc.setDrawColor(190, 212, 202);
      doc.roundedRect(14, y, 182, 7.2, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(30, 86, 67);
      doc.text(`LANTAI / ZONA: ${flSummary.floor.toUpperCase()}`, 17, y + 4.9);
      doc.text(
        `Subtotal: ${formatIdr(flSummary.subtotal)} (${flSummary.weightPct.toFixed(2)}%)`,
        193,
        y + 4.9,
        { align: 'right' }
      );
      doc.setTextColor(23, 27, 24);
      y += 9;

      // Table column headers
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setFillColor(246, 245, 241);
      doc.rect(14, y, 182, 5.5, 'F');
      doc.text('Kode', 16, y + 3.8);
      doc.text('Uraian Pekerjaan', 36, y + 3.8);
      doc.text('Vol', 120, y + 3.8, { align: 'right' });
      doc.text('Sat', 126, y + 3.8);
      doc.text('Harga Satuan', 156, y + 3.8, { align: 'right' });
      doc.text('Jumlah (Rp)', 182, y + 3.8, { align: 'right' });
      doc.text('% Lt', 195, y + 3.8, { align: 'right' });
      y += 6.8;

      // Group floor items by the 13 divisions in order with accurate subtotal & % per floor
      input.divisionSummaries.forEach((divMeta) => {
        const divFloorItems = floorItems.filter((it) => it.division === divMeta.id);
        if (divFloorItems.length === 0) return;

        y = ensureSpace(doc, y, 11);
        const divFloorSubtotal = divFloorItems.reduce((s, it) => s + it.subtotal, 0);
        const divFloorWeightPct =
          flSummary.subtotal > 0 ? (divFloorSubtotal / flSummary.subtotal) * 100 : 0;
        doc.setFillColor(240, 244, 242);
        doc.rect(14, y, 182, 5.2, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(30, 86, 67);
        doc.text(`${divMeta.roman}. ${divMeta.shortName}`, 16, y + 3.6);
        doc.text(formatIdr(divFloorSubtotal), 182, y + 3.6, { align: 'right' });
        doc.text(`${divFloorWeightPct.toFixed(1)}%`, 195, y + 3.6, { align: 'right' });
        doc.setTextColor(23, 27, 24);
        y += 6;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        divFloorItems.forEach((item) => {
          y = ensureSpace(doc, y, 5.8);
          const itemFloorPct =
            flSummary.subtotal > 0 ? (item.subtotal / flSummary.subtotal) * 100 : 0;
          const nameWithSub = item.concreteSubGroupLabel
            ? `[${item.concreteSubGroupLabel}] ${item.name}`
            : item.name;
          doc.text(item.code.slice(0, 12), 16, y + 3);
          doc.text(nameWithSub.slice(0, 46), 36, y + 3);
          doc.text(item.volume.toFixed(2), 120, y + 3, { align: 'right' });
          doc.text(item.unit.slice(0, 5), 126, y + 3);
          doc.text(formatIdr(item.unitPrice).replace('Rp ', ''), 156, y + 3, { align: 'right' });
          doc.text(formatIdr(item.subtotal).replace('Rp ', ''), 182, y + 3, { align: 'right' });
          doc.text(`${itemFloorPct.toFixed(1)}%`, 195, y + 3, { align: 'right' });
          doc.setDrawColor(236, 234, 228);
          doc.line(14, y + 4.4, 196, y + 4.4);
          y += 5.4;
        });
      });

      // Floor subtotal verification row
      y = ensureSpace(doc, y, 8);
      doc.setFillColor(244, 243, 239);
      doc.rect(14, y, 182, 5.6, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(23, 27, 24);
      doc.text(
        `SUBTOTAL ${flSummary.floor.toUpperCase()} (${flSummary.weightPct.toFixed(2)}% thd Total Proyek)`,
        16,
        y + 3.9
      );
      doc.text(formatIdr(flSummary.subtotal), 182, y + 3.9, { align: 'right' });
      doc.text('100.0%', 195, y + 3.9, { align: 'right' });
      y += 9;
    });
  }

  // Signature Footer
  y = ensureSpace(doc, y, 28);
  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Disusun Oleh (Estimator / QS)', 38, y, { align: 'center' });
  doc.text('Diperiksa Oleh (Konsultan / MK)', 105, y, { align: 'center' });
  doc.text('Disetujui Oleh (PPK / Pemilik)', 170, y, { align: 'center' });
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.text('( _______________________ )', 38, y, { align: 'center' });
  doc.text('( _______________________ )', 105, y, { align: 'center' });
  doc.text('( _______________________ )', 170, y, { align: 'center' });

  // Page numbers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(120, 128, 122);
    doc.text(
      `Laporan RAB 13 Divisi per Lantai · ${input.projectName.slice(0, 42)}`,
      14,
      doc.internal.pageSize.getHeight() - 7
    );
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageW - 14,
      doc.internal.pageSize.getHeight() - 7,
      { align: 'right' }
    );
  }

  const fileName = `Laporan_RAB_13Divisi_PerLantai_${sanitizeFileSlug(input.projectName)}_${sanitizeFileSlug(input.cityLabel)}_${input.fiscalYear}.pdf`;
  doc.save(fileName);
  return fileName;
}

