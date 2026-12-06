import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Check,
  Clock,
  Download,
  FileText,
  ImagePlus,
  LayoutTemplate,
  Loader2,
  PenTool,
  Printer,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { formatIdr, type RabCityAhspProfile, type RabRegionKey } from '../data/rabAhspData';
import type { RabBoqLineItem, RabProjectMasterData } from '../utils/rabExcelExport';
import {
  buildRabExecutiveReportData,
  formatJakartaPrintTimestamp,
  type RabExecutiveReportData,
} from '../utils/rabReportBuilder';
import {
  DivisionDistributionBarSvg,
  FloorComparisonBarSvg,
  TkdnProgressVisualSvg,
  UbaCompositionDonutSvg,
  VolumeSketchPreviewSvg,
} from './RabPdfChartsSvg';

export type SignatureMode = 'individual' | 'company';
export type RabPaperSize = 'a4' | 'f4' | 'a3';
export type RabPaperOrientation = 'portrait' | 'landscape';

export interface RabPdfCustomizationState {
  logoDataUrl: string;
  includeSignature: boolean;
  signatureMode: SignatureMode;
  placeDateLabel: string;
  paperSize: RabPaperSize;
  paperOrientation: RabPaperOrientation;
  // Individual (1 Column)
  indTitle: string;
  indName: string;
  indIdNumber: string;
  indSignDataUrl: string;
  // Company / Consultant (2 Columns)
  leftHeader: string;
  leftOrg: string;
  leftTitle: string;
  leftName: string;
  leftIdNumber: string;
  leftSignDataUrl: string;
  rightHeader: string;
  rightOrg: string;
  rightTitle: string;
  rightName: string;
  rightIdNumber: string;
  rightSignDataUrl: string;
}

const GLOBAL_PROFILE_STORAGE_KEY = 'rab-pdf-profile-v2';

const PAPER_SPECS: Record<
  RabPaperSize,
  {
    code: string;
    label: string;
    shortLabel: string;
    dimLabel: string;
    desc: string;
    widthMm: number;
    heightMm: number;
  }
> = {
  a4: {
    code: 'A4',
    label: 'A4',
    shortLabel: 'A4',
    dimLabel: '210 × 297 mm',
    desc: 'Standar dokumen umum',
    widthMm: 210,
    heightMm: 297,
  },
  f4: {
    code: 'F4',
    label: 'F4 / Folio',
    shortLabel: 'F4 / Folio',
    dimLabel: '215 × 330 mm',
    desc: 'Standar dokumen proyek Indonesia',
    widthMm: 215,
    heightMm: 330,
  },
  a3: {
    code: 'A3',
    label: 'A3',
    shortLabel: 'A3',
    dimLabel: '297 × 420 mm',
    desc: 'Untuk tabel detail lebar',
    widthMm: 297,
    heightMm: 420,
  },
};

function getPaperPreviewGeometry(paperSize: RabPaperSize, orientation: RabPaperOrientation) {
  const spec = PAPER_SPECS[paperSize];
  const isPortrait = orientation === 'portrait';
  const pageWidthMm = isPortrait ? spec.widthMm : spec.heightMm;
  const pageHeightMm = isPortrait ? spec.heightMm : spec.widthMm;

  const previewMaxWidthPx =
    paperSize === 'a3'
      ? isPortrait
        ? 920
        : 1220
      : paperSize === 'f4'
        ? isPortrait
          ? 798
          : 1120
        : isPortrait
          ? 780
          : 1040;

  const previewMinHeightPx = Math.round(previewMaxWidthPx * (pageHeightMm / pageWidthMm));
  const captureWindowWidthPx =
    paperSize === 'a3'
      ? isPortrait
        ? 1020
        : 1400
      : paperSize === 'f4'
        ? isPortrait
          ? 880
          : 1240
        : isPortrait
          ? 860
          : 1160;

  return {
    spec,
    pageWidthMm,
    pageHeightMm,
    previewMaxWidthPx,
    previewMinHeightPx,
    captureWindowWidthPx,
  };
}

const SECTION_ANCHORS = [
  { id: 'sec-m', code: 'M', title: 'Master Data' },
  { id: 'sec-v', code: 'V', title: 'Volume & Sketsa' },
  { id: 'sec-duba', code: 'D UBA', title: 'Daftar Harga' },
  { id: 'sec-a', code: 'A', title: 'Analisa AHSP' },
  { id: 'sec-ant', code: 'AnT', title: 'Analisa Terurai' },
  { id: 'sec-da', code: 'DA', title: 'Daftar Analisa' },
  { id: 'sec-ruba', code: 'R UBA', title: 'Rekap UBA' },
  { id: 'sec-tkdn', code: 'TKDN', title: 'Rekap TKDN' },
  { id: 'sec-rab', code: 'RAB', title: 'RAB Pekerjaan' },
  { id: 'sec-lantai', code: 'Rekap Lantai', title: 'Rekap Lantai' },
] as const;

const ALL_SECTION_IDS: string[] = SECTION_ANCHORS.map((s) => s.id);
const SUMMARY_SECTION_IDS: string[] = ['sec-rab', 'sec-lantai'];

function buildDefaultCustomization(
  master: RabProjectMasterData,
  cityLabel: string
): RabPdfCustomizationState {
  const todayId = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return {
    logoDataUrl: '',
    includeSignature: true,
    signatureMode: 'company',
    placeDateLabel: `${cityLabel}, ${todayId}`,
    paperSize: 'a4',
    paperOrientation: 'portrait',
    indTitle: 'Arsitek / Estimator RAB',
    indName: master.pelaksana && master.pelaksana !== '-' ? master.pelaksana : 'Nama Pembuat RAB',
    indIdNumber: 'SKA / STRA: -',
    indSignDataUrl: '',
    leftHeader: 'Mengetahui / Menyetujui,',
    leftOrg: 'Pemberi Tugas / Pemilik Proyek',
    leftTitle: 'Pejabat Pembuat Komitmen',
    leftName: master.ppk && master.ppk !== '-' ? master.ppk : 'Nama Pemberi Tugas / PPK',
    leftIdNumber: master.nipPpk && master.nipPpk !== '-' ? `NIP. ${master.nipPpk}` : 'NIP. -',
    leftSignDataUrl: '',
    rightHeader: 'Dibuat & Dihitung Oleh,',
    rightOrg:
      master.pelaksana && master.pelaksana !== '-'
        ? master.pelaksana
        : 'Konsultan Perencana / Penyusun RAB',
    rightTitle: 'Team Leader / Quantity Surveyor',
    rightName: 'Nama Konsultan Perencana',
    rightIdNumber: 'SKA Madya / STRA: -',
    rightSignDataUrl: '',
  };
}

function readImageFileAsDataUrl(
  file: File,
  maxBytes: number,
  onDone: (dataUrl: string) => void,
  onError: (msg: string) => void
) {
  if (!file.type.startsWith('image/')) {
    onError('Format berkas harus berupa gambar.');
    return;
  }
  if (file.size > maxBytes) {
    onError(`Ukuran gambar maksimal ${(maxBytes / (1024 * 1024)).toFixed(1)} MB.`);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== 'string') return;
    const rawUrl = reader.result;
    // Keep SVG lossless as-is; optimize raster PNG/JPG/WebP to crisp <= 600px PNG for reliable localStorage persistence & transparent signature support
    if (file.type === 'image/svg+xml') {
      onDone(rawUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 600;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          onDone(rawUrl);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const optimized = canvas.toDataURL('image/png');
        onDone(optimized.length < rawUrl.length ? optimized : rawUrl);
      } catch {
        onDone(rawUrl);
      }
    };
    img.onerror = () => onDone(rawUrl);
    img.src = rawUrl;
  };
  reader.onerror = () => {
    onError('Gagal membaca berkas gambar. Silakan coba lagi.');
  };
  reader.readAsDataURL(file);
}

/* ============================================================================
   REUSABLE PROJECT KOP HEADER (SAFE <DIV> MARKUP SO @MEDIA PRINT NEVER HIDES IT)
   ============================================================================ */
const SectionKopHeader: React.FC<{
  report: RabExecutiveReportData;
  sectionIndex: number;
  sectionCode: string;
  sectionTitle: string;
  logoDataUrl: string;
  printedAtWib: string;
}> = ({ report, sectionIndex, sectionCode, sectionTitle, logoDataUrl, printedAtWib }) => {
  return (
    <div className="mb-4 pb-3 border-b-2 border-[#064E3B]">
      <div className="flex items-start justify-between gap-4">
        {/* Left: Optional Project/PT Logo + Project Identity */}
        <div className="flex items-start gap-3 min-w-0">
          {logoDataUrl ? (
            <div className="w-14 h-14 rounded-lg border border-slate-200 bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={logoDataUrl}
                alt="Logo Proyek / Perusahaan"
                className="max-w-full max-h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-11 h-11 rounded-lg bg-[#064E3B] text-white flex flex-col items-center justify-center shrink-0">
              <span className="text-[8px] font-bold tracking-widest text-[#34D399]">RAB</span>
              <span className="text-xs font-extrabold leading-none">{sectionIndex}/10</span>
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
              <span className="px-2 py-0.5 rounded bg-[#064E3B] text-white text-[8.5px] font-bold uppercase tracking-wider">
                BAGIAN {sectionIndex} · {sectionCode}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#064E3B] text-[8.5px] font-semibold">
                {report.master.workspaceLabel}
              </span>
              <span className="text-[8.5px] font-mono-data text-slate-600">
                TA {report.master.tahunAnggaran} · IKK BPS {report.master.ikk.toFixed(2)}
              </span>
            </div>
            <h2 className="text-[14px] font-extrabold text-[#064E3B] leading-tight uppercase tracking-tight">
              {sectionTitle}
            </h2>
            <p className="text-[10.5px] font-semibold text-slate-800 truncate">
              {report.master.namaPekerjaan}
            </p>
            <p className="text-[9px] text-slate-500">
              Lokasi: {report.master.kabupaten}, {report.master.provinsi} · Acuan: {report.master.ahspSource}
            </p>
          </div>
        </div>

        {/* Right: Auto WIB Print Timestamp */}
        <div className="text-right shrink-0 space-y-0.5">
          <p className="text-[8.5px] font-bold uppercase tracking-wider text-[#047857]">
            Dokumen Teknis RAB · SNI AHSP
          </p>
          <p className="text-[9px] font-mono-data text-slate-600">{printedAtWib}</p>
          <p className="text-[8.5px] font-mono-data text-slate-500">
            Luas: {report.master.buildingAreaM2.toLocaleString('id-ID')} m² · Overhead {report.master.overheadPct}%
          </p>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   CONDITIONAL SIGNATURE BLOCK (OFF / 1-COL INDIVIDUAL / 2-COL COMPANY)
   ============================================================================ */
const ExecutiveSignatureBlock: React.FC<{
  custom: RabPdfCustomizationState;
}> = ({ custom }) => {
  if (!custom.includeSignature) return null;

  if (custom.signatureMode === 'individual') {
    return (
      <div
        className="print-avoid-break mt-6 pt-4 border-t border-slate-300 flex justify-end"
        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
      >
        <div className="w-72 text-center space-y-1">
          <p className="text-[10px] text-slate-700">{custom.placeDateLabel}</p>
          <p className="text-[10px] font-bold text-[#064E3B]">{custom.indTitle}</p>
          <div className="h-20 flex items-center justify-center my-1">
            {custom.indSignDataUrl ? (
              <img
                src={custom.indSignDataUrl}
                alt="Tanda Tangan Pembuat RAB"
                className="max-h-18 max-w-44 object-contain"
              />
            ) : (
              <span className="text-[8.5px] text-slate-300 italic"></span>
            )}
          </div>
          <p className="text-[10.5px] font-extrabold text-slate-900 underline underline-offset-4">
            {custom.indName}
          </p>
          {custom.indIdNumber.trim() && (
            <p className="text-[9px] font-mono-data text-slate-600">{custom.indIdNumber}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="print-avoid-break mt-6 pt-4 border-t border-slate-300"
      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
    >
      <div className="text-right mb-2">
        <p className="text-[10px] text-slate-700">{custom.placeDateLabel}</p>
      </div>
      <div className="grid grid-cols-2 gap-8">
        {/* Left: Pemberi Tugas / Pemilik Proyek / PPK */}
        <div className="text-center space-y-0.5">
          <p className="text-[9.5px] text-slate-600">{custom.leftHeader}</p>
          <p className="text-[10px] font-bold text-slate-900">{custom.leftOrg}</p>
          <p className="text-[9.5px] font-semibold text-[#064E3B]">{custom.leftTitle}</p>
          <div className="h-20 flex items-center justify-center my-1">
            {custom.leftSignDataUrl ? (
              <img
                src={custom.leftSignDataUrl}
                alt="Tanda Tangan Pemberi Tugas"
                className="max-h-18 max-w-44 object-contain"
              />
            ) : (
              <span className="text-[8.5px] text-slate-300 italic"></span>
            )}
          </div>
          <p className="text-[10.5px] font-extrabold text-slate-900 underline underline-offset-4">
            {custom.leftName}
          </p>
          {custom.leftIdNumber.trim() && (
            <p className="text-[9px] font-mono-data text-slate-600">{custom.leftIdNumber}</p>
          )}
        </div>

        {/* Right: Konsultan Perencana / Penyusun RAB */}
        <div className="text-center space-y-0.5">
          <p className="text-[9.5px] text-slate-600">{custom.rightHeader}</p>
          <p className="text-[10px] font-bold text-slate-900">{custom.rightOrg}</p>
          <p className="text-[9.5px] font-semibold text-[#064E3B]">{custom.rightTitle}</p>
          <div className="h-20 flex items-center justify-center my-1">
            {custom.rightSignDataUrl ? (
              <img
                src={custom.rightSignDataUrl}
                alt="Tanda Tangan Konsultan Perencana"
                className="max-h-18 max-w-44 object-contain"
              />
            ) : (
              <span className="text-[8.5px] text-slate-300 italic"></span>
            )}
          </div>
          <p className="text-[10.5px] font-extrabold text-slate-900 underline underline-offset-4">
            {custom.rightName}
          </p>
          {custom.rightIdNumber.trim() && (
            <p className="text-[9px] font-mono-data text-slate-600">{custom.rightIdNumber}</p>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   10-SECTION EXECUTIVE DOCUMENT RENDERER (USED FOR BOTH PREVIEW & PRINT PORTAL)
   ============================================================================ */
const RabExecutiveDocument: React.FC<{
  report: RabExecutiveReportData;
  custom: RabPdfCustomizationState;
  printedAtWib: string;
  includedSectionIds: Set<string>;
  previewMinHeightPx?: number;
  isPrintPortal?: boolean;
}> = ({
  report,
  custom,
  printedAtWib,
  includedSectionIds,
  previewMinHeightPx,
  isPrintPortal = false,
}) => {
  const firstVisibleSectionId = useMemo(
    () => SECTION_ANCHORS.find((s) => includedSectionIds.has(s.id))?.id ?? 'sec-m',
    [includedSectionIds]
  );

  const getSectionClass = (secId: string) => {
    const base = isPrintPortal
      ? 'rab-pdf-section bg-white text-slate-900'
      : 'rab-pdf-section bg-white text-slate-900 rounded-sm border border-slate-200/75 shadow-xl p-5 sm:p-7 mb-6 transition-[min-height] duration-300';
    return secId === firstVisibleSectionId ? base : `${base} rab-pdf-section-break`;
  };

  const sectionPaperStyle: React.CSSProperties | undefined =
    !isPrintPortal && previewMinHeightPx ? { minHeight: `${previewMinHeightPx}px` } : undefined;

  const formatNum = (n: number, dec = 2) =>
    n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });

  return (
    <div
      className={`rab-exec-doc-root rab-doc-${custom.paperOrientation} rab-doc-${custom.paperSize} text-slate-900`}
    >
      {/* ====================================================================
          BAGIAN 1: M — MASTER DATA PROYEK & KONTRAK
          ==================================================================== */}
      {includedSectionIds.has('sec-m') && (
      <div
        id={isPrintPortal ? undefined : 'sec-m'}
        data-section-id="sec-m"
        data-section-code="M"
        className={getSectionClass('sec-m')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={1}
          sectionCode="M"
          sectionTitle="Master Data Proyek, Kontrak & Parameter Wilayah"
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        {/* Quick Executive Highlight Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
          <div className="rounded-lg border border-slate-200 border-t-[3px] border-t-[#064E3B] bg-[#F8FAFC] p-2.5">
            <p className="text-[8.5px] uppercase font-bold tracking-wider text-slate-500">
              Estimasi Nilai RAB
            </p>
            <p className="font-mono-data text-xs font-extrabold text-[#064E3B] tabular-nums mt-0.5">
              {formatIdr(report.rab.totalRounded)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 border-t-[3px] border-t-[#10B981] bg-[#F8FAFC] p-2.5">
            <p className="text-[8.5px] uppercase font-bold tracking-wider text-slate-500">
              Indeks Kemahalan
            </p>
            <p className="font-mono-data text-xs font-extrabold text-[#047857] tabular-nums mt-0.5">
              {report.master.ikk.toFixed(2)} · {report.master.kabupaten}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 border-t-[3px] border-t-[#0D9488] bg-[#F8FAFC] p-2.5">
            <p className="text-[8.5px] uppercase font-bold tracking-wider text-slate-500">
              Capaian TKDN Proyek
            </p>
            <p className="font-mono-data text-xs font-extrabold text-[#0F766E] tabular-nums mt-0.5">
              {report.tkdn.tkdnPct.toFixed(1)}% · {report.tkdn.meetsTarget ? 'Memenuhi' : 'Evaluasi'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 border-t-[3px] border-t-[#D97706] bg-[#F8FAFC] p-2.5">
            <p className="text-[8.5px] uppercase font-bold tracking-wider text-slate-500">
              Cakupan Dokumen
            </p>
            <p className="font-mono-data text-xs font-extrabold text-slate-800 tabular-nums mt-0.5">
              10 Bagian · {report.rab.totalItems} Item
            </p>
          </div>
        </div>

        {/* Master Data Table */}
        <table className="w-full border-collapse text-[10px] mb-4">
          <thead>
            <tr className="bg-[#064E3B] text-white">
              <th className="py-2 px-2.5 text-left font-bold uppercase tracking-wider w-10 border border-[#064E3B]">
                No
              </th>
              <th className="py-2 px-2.5 text-left font-bold uppercase tracking-wider w-56 border border-[#064E3B]">
                Parameter Proyek &amp; Kontrak
              </th>
              <th className="py-2 px-2.5 text-left font-bold uppercase tracking-wider border border-[#064E3B]">
                Uraian / Nilai Referensi
              </th>
            </tr>
          </thead>
          <tbody>
            {[
              ['Nama Pekerjaan', report.master.namaPekerjaan],
              ['Paket Pekerjaan', report.master.paketPekerjaan],
              ['Tahun Anggaran', report.master.tahunAnggaran],
              ['Kabupaten / Kota', report.master.kabupaten],
              ['Provinsi', report.master.provinsi],
              ['Luas Bangunan Acuan', `${report.master.buildingAreaM2.toLocaleString('id-ID')} m²`],
              ['Pejabat Pembuat Komitmen', report.master.ppk],
              ['NIP PPK', report.master.nipPpk],
              ['Kontraktor / Pelaksana', report.master.pelaksana],
              ['Konsultan Pengawas', report.master.pengawas],
              ['Nomor Surat Perjanjian / Kontrak', report.master.noSuratPerjanjian],
              ['Tanggal Kontrak', report.master.tanggalKontrak],
              ['Nomor SPK', report.master.noSpk],
              ['Acuan AHSP & Standar Harga', report.master.ahspSource],
              [
                'Indeks Wilayah',
                `Upah ${report.master.wageIndex.toFixed(2)} · Bahan ${report.master.materialIndex.toFixed(2)} · Alat ${report.master.equipmentIndex.toFixed(2)} · IKK BPS ${report.master.ikk.toFixed(2)}`,
              ],
              ['Overhead & Profit', `${report.master.overheadPct}%`],
            ].map(([label, val], i) => (
              <tr key={label} className={i % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                <td className="py-1.5 px-2.5 border border-slate-200 text-center font-mono-data text-slate-500">
                  {i + 1}
                </td>
                <td className="py-1.5 px-2.5 border border-slate-200 font-semibold text-slate-800">
                  {label}
                </td>
                <td className="py-1.5 px-2.5 border border-slate-200 text-slate-900">{val}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* 10-Section Document Index */}
        <div
          className="print-avoid-break rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-3"
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        >
          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#064E3B] mb-2">
            Daftar Bagian Dokumen RAB
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[9px]">
            {SECTION_ANCHORS.map((s, idx) => (
              <div
                key={s.id}
                className="rounded-md bg-white border border-[#A7F3D0] px-2 py-1 flex items-center gap-1.5"
              >
                <span className="font-mono-data font-extrabold text-[#064E3B]">{idx + 1}.</span>
                <span className="font-bold text-[#047857]">{s.code}</span>
                <span className="text-slate-600 truncate">· {s.title}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* ====================================================================
          BAGIAN 2: V — BACK UP PERHITUNGAN VOLUME (+ SKETSA PREVIEW)
          ==================================================================== */}
      {includedSectionIds.has('sec-v') && (
      <div
        id={isPrintPortal ? undefined : 'sec-v'}
        data-section-id="sec-v"
        data-section-code="V"
        className={getSectionClass('sec-v')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={2}
          sectionCode="V"
          sectionTitle="Back Up Perhitungan Volume Pekerjaan & Sketsa Dimensi"
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        <table className="w-full border-collapse text-[9px]">
          <thead>
            <tr className="bg-[#064E3B] text-white">
              <th className="py-2 px-1.5 text-center border border-[#064E3B] w-7">No</th>
              <th className="py-2 px-2 text-left border border-[#064E3B]">Uraian Pekerjaan &amp; Lantai</th>
              <th className="py-2 px-1.5 text-center border border-[#064E3B] w-28">Sketsa Preview</th>
              <th className="py-2 px-1 text-right border border-[#064E3B]">P</th>
              <th className="py-2 px-1 text-right border border-[#064E3B]">L</th>
              <th className="py-2 px-1 text-right border border-[#064E3B]">T</th>
              <th className="py-2 px-1 text-right border border-[#064E3B]">Jml</th>
              <th className="py-2 px-1 text-right border border-[#064E3B]">Faktor</th>
              <th className="py-2 px-1 text-right border border-[#064E3B]">Kurang</th>
              <th className="py-2 px-1.5 text-right border border-[#064E3B]">Volume</th>
              <th className="py-2 px-1.5 text-center border border-[#064E3B]">Sat</th>
            </tr>
          </thead>
          <tbody>
            {report.volumes.map((r, i) => (
              <tr key={r.id} className={i % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                <td className="py-1.5 px-1.5 border border-slate-200 text-center font-mono-data text-slate-600">
                  {r.no}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 align-top">
                  <p className="font-bold text-slate-900 leading-snug">{r.name}</p>
                  <p className="text-[8px] font-mono-data text-[#047857]">
                    {r.code} · {r.floor}
                  </p>
                  <p className="text-[8px] text-slate-500 mt-0.5">{r.sketchNote}</p>
                </td>
                <td className="py-1.5 px-1.5 border border-slate-200">
                  <div className="flex justify-center">
                    <VolumeSketchPreviewSvg row={r} />
                  </div>
                </td>
                <td className="py-1.5 px-1 border border-slate-200 text-right font-mono-data tabular-nums">
                  {r.hasDims && r.p > 0 ? formatNum(r.p) : '-'}
                </td>
                <td className="py-1.5 px-1 border border-slate-200 text-right font-mono-data tabular-nums">
                  {r.hasDims && r.l > 0 ? formatNum(r.l) : '-'}
                </td>
                <td className="py-1.5 px-1 border border-slate-200 text-right font-mono-data tabular-nums">
                  {r.hasDims && r.t > 0 ? formatNum(r.t) : '-'}
                </td>
                <td className="py-1.5 px-1 border border-slate-200 text-right font-mono-data tabular-nums">
                  {formatNum(r.jml, r.hasDims ? 0 : 2)}
                </td>
                <td className="py-1.5 px-1 border border-slate-200 text-right font-mono-data tabular-nums">
                  {formatNum(r.faktor, 2)}
                </td>
                <td className="py-1.5 px-1 border border-slate-200 text-right font-mono-data tabular-nums">
                  {r.pengurang > 0 ? formatNum(r.pengurang, 2) : '-'}
                </td>
                <td className="py-1.5 px-1.5 border border-slate-200 text-right font-mono-data font-extrabold text-[#064E3B] tabular-nums">
                  {formatNum(r.totalVolume, 3)}
                </td>
                <td className="py-1.5 px-1.5 border border-slate-200 text-center font-mono-data text-slate-700">
                  {r.unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      {/* ====================================================================
          BAGIAN 3: D UBA — DAFTAR HARGA UPAH, BAHAN & ALAT
          ==================================================================== */}
      {includedSectionIds.has('sec-duba') && (
      <div
        id={isPrintPortal ? undefined : 'sec-duba'}
        data-section-id="sec-duba"
        data-section-code="D UBA"
        className={getSectionClass('sec-duba')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={3}
          sectionCode="D UBA"
          sectionTitle={`Daftar Harga Satuan Dasar Upah, Bahan & Alat · ${report.master.kabupaten}`}
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        {[
          { code: 'A', title: 'DAFTAR HARGA UPAH TENAGA KERJA', rows: report.duba.upah },
          { code: 'B', title: 'DAFTAR HARGA BAHAN / MATERIAL', rows: report.duba.bahan },
          { code: 'C', title: 'DAFTAR HARGA SEWA / PERALATAN', rows: report.duba.alat },
        ].map((grp) => (
          <div key={grp.code} className="mb-4 last:mb-0">
            <div className="px-2.5 py-1.5 rounded-t-lg bg-[#ECFDF5] border border-b-0 border-[#A7F3D0] flex items-center justify-between">
              <span className="text-[9.5px] font-extrabold text-[#064E3B] tracking-wide">
                {grp.code}. {grp.title}
              </span>
              <span className="text-[8.5px] font-mono-data font-bold text-[#047857]">
                {grp.rows.length} Item
              </span>
            </div>
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="py-1.5 px-2 text-center border border-[#064E3B] w-9">No</th>
                  <th className="py-1.5 px-2 text-left border border-[#064E3B] w-24">Kode</th>
                  <th className="py-1.5 px-2 text-left border border-[#064E3B]">Uraian Komponen</th>
                  <th className="py-1.5 px-2 text-center border border-[#064E3B] w-16">Satuan</th>
                  <th className="py-1.5 px-2 text-right border border-[#064E3B] w-32">Harga Satuan</th>
                  <th className="py-1.5 px-2 text-left border border-[#064E3B]">Spesifikasi / Acuan</th>
                </tr>
              </thead>
              <tbody>
                {grp.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-2 px-2 border border-slate-200 text-center text-slate-400 italic">
                      Tidak ada komponen pada kategori ini.
                    </td>
                  </tr>
                ) : (
                  grp.rows.map((r, i) => (
                    <tr key={r.key} className={i % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data text-slate-500">
                        {i + 1}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 font-mono-data text-[#047857]">
                        {r.code}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 font-medium text-slate-900">
                        {r.name}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data">
                        {r.unit}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data font-bold tabular-nums text-slate-900">
                        {formatIdr(r.unitPrice)}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 text-[8.5px] text-slate-600">
                        {r.note}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      )}

      {/* ====================================================================
          BAGIAN 4: A — ANALISA HARGA SATUAN PEKERJAAN (AHSP)
          ==================================================================== */}
      {includedSectionIds.has('sec-a') && (
      <div
        id={isPrintPortal ? undefined : 'sec-a'}
        data-section-id="sec-a"
        data-section-code="A"
        className={getSectionClass('sec-a')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={4}
          sectionCode="A"
          sectionTitle="Analisa Harga Satuan Pekerjaan"
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        <div className="space-y-4">
          {report.analyses.map((blk, bIdx) => (
            <div
              key={blk.analysisKey}
              className="print-avoid-break rounded-lg border border-slate-300 overflow-hidden"
              style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
            >
              <div className="bg-[#064E3B] text-white px-3 py-1.5 flex items-center justify-between gap-2">
                <span className="text-[9.5px] font-bold">
                  {bIdx + 1}. [{blk.code}] {blk.name}
                </span>
                <span className="font-mono-data text-[9px] text-[#A7F3D0] shrink-0">
                  Satuan: 1 {blk.unit}
                </span>
              </div>
              <table className="w-full border-collapse text-[8.5px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold">
                    <th className="py-1 px-2 text-left border-b border-slate-200 w-16">Kode</th>
                    <th className="py-1 px-2 text-left border-b border-slate-200">Uraian Komponen</th>
                    <th className="py-1 px-1.5 text-center border-b border-slate-200 w-14">Sat</th>
                    <th className="py-1 px-2 text-right border-b border-slate-200 w-20">Koefisien</th>
                    <th className="py-1 px-2 text-right border-b border-slate-200 w-28">Harga Satuan</th>
                    <th className="py-1 px-2 text-right border-b border-slate-200 w-28">Jumlah Harga</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { code: 'A', label: 'TENAGA KERJA', rows: blk.upahRows, sub: blk.subtotalUpah },
                    { code: 'B', label: 'BAHAN / MATERIAL', rows: blk.bahanRows, sub: blk.subtotalBahan },
                    { code: 'C', label: 'PERALATAN', rows: blk.alatRows, sub: blk.subtotalAlat },
                  ].map((sec) => (
                    <React.Fragment key={sec.code}>
                      <tr className="bg-[#ECFDF5]/70 font-bold text-[#064E3B]">
                        <td className="py-1 px-2 border-b border-slate-200 font-mono-data">{sec.code}</td>
                        <td colSpan={4} className="py-1 px-2 border-b border-slate-200">
                          {sec.label}
                        </td>
                        <td className="py-1 px-2 border-b border-slate-200 text-right font-mono-data tabular-nums">
                          {formatIdr(sec.sub)}
                        </td>
                      </tr>
                      {sec.rows.map((c, idx) => (
                        <tr key={`${c.resKey}-${idx}`} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                          <td className="py-1 px-2 border-b border-slate-100 font-mono-data text-slate-500">
                            {c.code}
                          </td>
                          <td className="py-1 px-2 border-b border-slate-100 text-slate-800">{c.name}</td>
                          <td className="py-1 px-1.5 border-b border-slate-100 text-center font-mono-data">
                            {c.unit}
                          </td>
                          <td className="py-1 px-2 border-b border-slate-100 text-right font-mono-data tabular-nums">
                            {c.coef.toFixed(4)}
                          </td>
                          <td className="py-1 px-2 border-b border-slate-100 text-right font-mono-data tabular-nums">
                            {formatIdr(c.unitPrice)}
                          </td>
                          <td className="py-1 px-2 border-b border-slate-100 text-right font-mono-data tabular-nums">
                            {formatIdr(c.amount)}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                  <tr className="bg-slate-50 font-semibold text-slate-800">
                    <td className="py-1 px-2 border-t border-slate-300 font-mono-data">D</td>
                    <td colSpan={4} className="py-1 px-2 border-t border-slate-300">
                      Jumlah Harga Tenaga, Bahan &amp; Peralatan
                    </td>
                    <td className="py-1 px-2 border-t border-slate-300 text-right font-mono-data tabular-nums">
                      {formatIdr(blk.jumlahABC)}
                    </td>
                  </tr>
                  <tr className="bg-slate-50 text-slate-700">
                    <td className="py-1 px-2 font-mono-data">E</td>
                    <td colSpan={4} className="py-1 px-2">
                      Overhead &amp; Profit · {blk.overheadPct}% × D
                    </td>
                    <td className="py-1 px-2 text-right font-mono-data tabular-nums">
                      {formatIdr(blk.overheadAmount)}
                    </td>
                  </tr>
                  <tr className="bg-[#ECFDF5] font-extrabold text-[#064E3B] border-t-2 border-[#064E3B]">
                    <td className="py-1.5 px-2 font-mono-data">F</td>
                    <td colSpan={4} className="py-1.5 px-2">
                      HARGA SATUAN PEKERJAAN per {blk.unit}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono-data tabular-nums">
                      {formatIdr(blk.finalUnitPrice)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* ====================================================================
          BAGIAN 5: AnT — ANALISA TERURAI + CROSSCHECK 1 & 2
          ==================================================================== */}
      {includedSectionIds.has('sec-ant') && (
      <div
        id={isPrintPortal ? undefined : 'sec-ant'}
        data-section-id="sec-ant"
        data-section-code="AnT"
        className={getSectionClass('sec-ant')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={5}
          sectionCode="AnT"
          sectionTitle="Analisa Terurai & Crosscheck 1 vs 2"
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        {/* Crosscheck 1 vs Crosscheck 2 Verification Bar */}
        <div
          className="print-avoid-break grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4 p-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/60"
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        >
          <div>
            <p className="text-[8px] font-bold uppercase text-slate-500">Total Upah</p>
            <p className="font-mono-data text-[10.5px] font-extrabold text-[#064E3B] tabular-nums">
              {formatIdr(report.ant.totalUpah)}
            </p>
          </div>
          <div>
            <p className="text-[8px] font-bold uppercase text-slate-500">Total Bahan</p>
            <p className="font-mono-data text-[10.5px] font-extrabold text-[#064E3B] tabular-nums">
              {formatIdr(report.ant.totalBahan)}
            </p>
          </div>
          <div>
            <p className="text-[8px] font-bold uppercase text-slate-500">Total Alat</p>
            <p className="font-mono-data text-[10.5px] font-extrabold text-[#064E3B] tabular-nums">
              {formatIdr(report.ant.totalAlat)}
            </p>
          </div>
          <div>
            <p className="text-[8px] font-bold uppercase text-[#047857]">
              Crosscheck AnT = R UBA ✓
            </p>
            <p className="font-mono-data text-[10.5px] font-extrabold text-[#064E3B] tabular-nums">
              {formatIdr(report.ant.totalDirect)}
            </p>
          </div>
        </div>

        <table className="w-full border-collapse text-[8.5px]">
          <thead>
            <tr className="bg-[#064E3B] text-white">
              <th className="py-1.5 px-1.5 text-center border border-[#064E3B] w-10">No</th>
              <th className="py-1.5 px-2 text-left border border-[#064E3B]">Uraian Pekerjaan &amp; Komponen</th>
              <th className="py-1.5 px-1 text-center border border-[#064E3B] w-10">Tipe</th>
              <th className="py-1.5 px-1.5 text-right border border-[#064E3B]">Koef</th>
              <th className="py-1.5 px-1.5 text-right border border-[#064E3B]">Vol Total</th>
              <th className="py-1.5 px-1.5 text-center border border-[#064E3B] w-12">Sat</th>
              <th className="py-1.5 px-2 text-right border border-[#064E3B]">Harga Satuan</th>
              <th className="py-1.5 px-2 text-right border border-[#064E3B]">Jumlah Harga</th>
            </tr>
          </thead>
          <tbody>
            {report.ant.blocks.map((blk) => (
              <React.Fragment key={`${blk.noLabel}-${blk.workCode}`}>
                <tr className="bg-[#ECFDF5] font-bold text-[#064E3B]">
                  <td className="py-1.5 px-1.5 border border-slate-300 text-center font-mono-data">
                    {blk.noLabel}
                  </td>
                  <td colSpan={3} className="py-1.5 px-2 border border-slate-300">
                    {blk.workName}{' '}
                    <span className="font-mono-data text-[8px] text-[#047857]">[{blk.workCode}]</span>
                  </td>
                  <td className="py-1.5 px-1.5 border border-slate-300 text-right font-mono-data tabular-nums">
                    {formatNum(blk.workVolume, 3)}
                  </td>
                  <td className="py-1.5 px-1.5 border border-slate-300 text-center font-mono-data">
                    {blk.unit}
                  </td>
                  <td className="py-1.5 px-2 border border-slate-300 text-right text-[8px] text-slate-600">
                    Subtotal Langsung
                  </td>
                  <td className="py-1.5 px-2 border border-slate-300 text-right font-mono-data tabular-nums">
                    {formatIdr(blk.totalDirectCost)}
                  </td>
                </tr>
                {blk.components.map((c, idx) => (
                  <tr key={`${blk.noLabel}-${idx}`} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                    <td className="py-1 px-1.5 border border-slate-200 text-center text-slate-400">·</td>
                    <td className="py-1 px-2 pl-4 border border-slate-200 text-slate-800">{c.name}</td>
                    <td className="py-1 px-1 border border-slate-200 text-center font-mono-data uppercase font-bold text-[#047857]">
                      {c.codeChar}
                    </td>
                    <td className="py-1 px-1.5 border border-slate-200 text-right font-mono-data tabular-nums">
                      {c.coef.toFixed(4)}
                    </td>
                    <td className="py-1 px-1.5 border border-slate-200 text-right font-mono-data tabular-nums">
                      {formatNum(c.volTotal, 3)}
                    </td>
                    <td className="py-1 px-1.5 border border-slate-200 text-center font-mono-data">
                      {c.unit}
                    </td>
                    <td className="py-1 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                      {formatIdr(c.unitPrice)}
                    </td>
                    <td className="py-1 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                      {formatIdr(c.amount)}
                    </td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
            <tr className="bg-[#064E3B] text-white font-extrabold border-t-2 border-[#064E3B]">
              <td colSpan={7} className="py-2 px-2.5 text-right uppercase tracking-wider">
                Total Biaya Langsung Analisa Terurai
              </td>
              <td className="py-2 px-2 text-right font-mono-data tabular-nums">
                {formatIdr(report.ant.totalDirect)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      )}

      {/* ====================================================================
          BAGIAN 6: DA — DAFTAR ANALISA HARGA SATUAN PEKERJAAN
          ==================================================================== */}
      {includedSectionIds.has('sec-da') && (
      <div
        id={isPrintPortal ? undefined : 'sec-da'}
        data-section-id="sec-da"
        data-section-code="DA"
        className={getSectionClass('sec-da')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={6}
          sectionCode="DA"
          sectionTitle="Daftar Analisa Harga Satuan Pekerjaan"
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        <table className="w-full border-collapse text-[9px]">
          <thead>
            <tr className="bg-[#064E3B] text-white">
              <th className="py-2 px-2 text-center border border-[#064E3B] w-9">No</th>
              <th className="py-2 px-2 text-left border border-[#064E3B] w-28">Kode AHSP</th>
              <th className="py-2 px-2 text-left border border-[#064E3B]">Uraian Jenis Pekerjaan</th>
              <th className="py-2 px-2 text-center border border-[#064E3B] w-14">Sat</th>
              <th className="py-2 px-2 text-right border border-[#064E3B]">Biaya Langsung</th>
              <th className="py-2 px-2 text-right border border-[#064E3B]">Overhead · {report.master.overheadPct}%</th>
              <th className="py-2 px-2 text-right border border-[#064E3B]">Harga Satuan</th>
            </tr>
          </thead>
          <tbody>
            {report.analyses.map((a, i) => (
              <tr key={a.analysisKey} className={i % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data text-slate-500">
                  {i + 1}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 font-mono-data text-[#047857]">
                  {a.code}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 font-medium text-slate-900">
                  {a.name}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data">
                  {a.unit}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                  {formatIdr(a.jumlahABC)}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                  {formatIdr(a.overheadAmount)}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data font-extrabold text-[#064E3B] tabular-nums">
                  {formatIdr(a.finalUnitPrice)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      {/* ====================================================================
          BAGIAN 7: R UBA — REKAPITULASI KEBUTUHAN UPAH, BAHAN & ALAT
          ==================================================================== */}
      {includedSectionIds.has('sec-ruba') && (
      <div
        id={isPrintPortal ? undefined : 'sec-ruba'}
        data-section-id="sec-ruba"
        data-section-code="R UBA"
        className={getSectionClass('sec-ruba')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={7}
          sectionCode="R UBA"
          sectionTitle="Rekapitulasi Kebutuhan Upah, Bahan & Peralatan"
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        {[
          {
            code: 'A',
            title: 'REKAPITULASI KEBUTUHAN UPAH TENAGA KERJA',
            rows: report.ruba.upah,
            sub: report.ruba.totalUpah,
            pct: report.ruba.upahPct,
          },
          {
            code: 'B',
            title: 'REKAPITULASI KEBUTUHAN BAHAN / MATERIAL',
            rows: report.ruba.bahan,
            sub: report.ruba.totalBahan,
            pct: report.ruba.bahanPct,
          },
          {
            code: 'C',
            title: 'REKAPITULASI KEBUTUHAN PERALATAN / SEWA',
            rows: report.ruba.alat,
            sub: report.ruba.totalAlat,
            pct: report.ruba.alatPct,
          },
        ].map((grp) => (
          <div key={grp.code} className="mb-4">
            <div className="px-2.5 py-1.5 rounded-t-lg bg-[#ECFDF5] border border-b-0 border-[#A7F3D0] flex items-center justify-between">
              <span className="text-[9.5px] font-extrabold text-[#064E3B]">
                {grp.code}. {grp.title}
              </span>
              <span className="text-[9px] font-mono-data font-bold text-[#047857] tabular-nums">
                {formatIdr(grp.sub)} · {grp.pct.toFixed(1)}%
              </span>
            </div>
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="py-1.5 px-2 text-center border border-[#064E3B] w-9">No</th>
                  <th className="py-1.5 px-2 text-left border border-[#064E3B]">Uraian Sumber Daya</th>
                  <th className="py-1.5 px-2 text-right border border-[#064E3B] w-24">Total Vol</th>
                  <th className="py-1.5 px-2 text-center border border-[#064E3B] w-14">Sat</th>
                  <th className="py-1.5 px-2 text-right border border-[#064E3B] w-28">Harga Satuan</th>
                  <th className="py-1.5 px-2 text-right border border-[#064E3B] w-32">Jumlah Harga</th>
                </tr>
              </thead>
              <tbody>
                {grp.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-2 px-2 border border-slate-200 text-center text-slate-400 italic">
                      Tidak ada kebutuhan pada kelompok ini.
                    </td>
                  </tr>
                ) : (
                  grp.rows.map((r, i) => (
                    <tr key={r.key} className={i % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data text-slate-500">
                        {i + 1}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 font-medium text-slate-900">
                        {r.name}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                        {formatNum(r.totalVolume, 3)}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data">
                        {r.unit}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                        {formatIdr(r.unitPrice)}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data font-bold tabular-nums text-slate-900">
                        {formatIdr(r.totalAmount)}
                      </td>
                    </tr>
                  ))
                )}
                <tr className="bg-[#ECFDF5] font-bold text-[#064E3B]">
                  <td colSpan={5} className="py-1.5 px-2 border border-slate-300 text-right">
                    Subtotal {grp.code} · {grp.pct.toFixed(1)}%
                  </td>
                  <td className="py-1.5 px-2 border border-slate-300 text-right font-mono-data tabular-nums">
                    {formatIdr(grp.sub)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ))}

        {/* Grand Total R UBA */}
        <table className="w-full border-collapse text-[10px]">
          <tbody>
            <tr className="bg-[#064E3B] text-white font-extrabold">
              <td className="py-2 px-3 text-right uppercase tracking-wider">
                GRAND TOTAL KEBUTUHAN UPAH + BAHAN + ALAT
              </td>
              <td className="py-2 px-3 text-right font-mono-data tabular-nums w-44">
                {formatIdr(report.ruba.totalDirect)}
              </td>
            </tr>
            <tr className="bg-[#ECFDF5] text-[#064E3B] font-extrabold border-b-4 border-double border-[#064E3B]">
              <td className="py-2 px-3 text-right uppercase tracking-wider">
                DIBULATKAN
              </td>
              <td className="py-2 px-3 text-right font-mono-data tabular-nums w-44">
                {formatIdr(report.ruba.roundedDirect)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      )}

      {/* ====================================================================
          BAGIAN 8: TKDN — TINGKAT KOMPONEN DALAM NEGERI (+ GRAFIK #4)
          ==================================================================== */}
      {includedSectionIds.has('sec-tkdn') && (
      <div
        id={isPrintPortal ? undefined : 'sec-tkdn'}
        data-section-id="sec-tkdn"
        data-section-code="TKDN"
        className={getSectionClass('sec-tkdn')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={8}
          sectionCode="TKDN"
          sectionTitle="Rekapitulasi Tingkat Komponen Dalam Negeri"
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        {/* Vector Chart #4: TKDN Stacked Progress Visual */}
        <div className="mb-4">
          <TkdnProgressVisualSvg tkdn={report.tkdn} ruba={report.ruba} />
        </div>

        <table className="w-full border-collapse text-[8.5px]">
          <thead>
            <tr className="bg-[#064E3B] text-white">
              <th className="py-2 px-1.5 text-center border border-[#064E3B] w-8">No</th>
              <th className="py-2 px-2 text-left border border-[#064E3B]">Uraian Komponen &amp; Spesifikasi</th>
              <th className="py-2 px-1.5 text-left border border-[#064E3B] w-24">Sertifikat</th>
              <th className="py-2 px-1.5 text-right border border-[#064E3B] w-14">TKDN %</th>
              <th className="py-2 px-1.5 text-right border border-[#064E3B] w-24">Total Biaya</th>
              <th className="py-2 px-1.5 text-right border border-[#064E3B] w-24">KDN</th>
              <th className="py-2 px-1.5 text-right border border-[#064E3B] w-24">KLN</th>
            </tr>
          </thead>
          <tbody>
            {[...report.tkdn.upah, ...report.tkdn.bahan, ...report.tkdn.alat].map((r, i) => (
              <tr key={r.key} className={i % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                <td className="py-1.5 px-1.5 border border-slate-200 text-center font-mono-data text-slate-500">
                  {i + 1}
                </td>
                <td className="py-1.5 px-2 border border-slate-200">
                  <p className="font-semibold text-slate-900 leading-tight">{r.name}</p>
                  <p className="text-[7.8px] text-slate-500">{r.tkdnSpec}</p>
                </td>
                <td className="py-1.5 px-1.5 border border-slate-200 text-[8px] font-mono-data text-slate-600">
                  {r.tkdnCertificate}
                </td>
                <td className="py-1.5 px-1.5 border border-slate-200 text-right font-mono-data font-bold text-[#047857] tabular-nums">
                  {(r.tkdnFraction * 100).toFixed(0)}%
                </td>
                <td className="py-1.5 px-1.5 border border-slate-200 text-right font-mono-data tabular-nums">
                  {formatIdr(r.totalAmount)}
                </td>
                <td className="py-1.5 px-1.5 border border-slate-200 text-right font-mono-data font-semibold text-[#064E3B] tabular-nums">
                  {formatIdr(r.kdnAmount)}
                </td>
                <td className="py-1.5 px-1.5 border border-slate-200 text-right font-mono-data text-slate-600 tabular-nums">
                  {formatIdr(r.klnAmount)}
                </td>
              </tr>
            ))}
            <tr className="bg-[#ECFDF5] font-extrabold text-[#064E3B] border-t-2 border-[#064E3B]">
              <td colSpan={4} className="py-2 px-2 text-right uppercase">
                TOTAL KDN &amp; KLN PROYEK
              </td>
              <td className="py-2 px-1.5 text-right font-mono-data tabular-nums">
                {formatIdr(report.tkdn.totalDirect)}
              </td>
              <td className="py-2 px-1.5 text-right font-mono-data tabular-nums">
                {formatIdr(report.tkdn.totalKdn)}
              </td>
              <td className="py-2 px-1.5 text-right font-mono-data tabular-nums">
                {formatIdr(report.tkdn.totalKln)}
              </td>
            </tr>
            <tr className="bg-[#064E3B] text-white font-extrabold border-b-4 border-double border-[#064E3B]">
              <td colSpan={4} className="py-2 px-2 text-right uppercase tracking-wider">
                CAPAIAN PERSENTASE TKDN GABUNGAN
              </td>
              <td className="py-2 px-1.5 text-right font-mono-data tabular-nums">100.0%</td>
              <td className="py-2 px-1.5 text-right font-mono-data text-[#34D399] tabular-nums">
                {report.tkdn.tkdnPct.toFixed(2)}%
              </td>
              <td className="py-2 px-1.5 text-right font-mono-data text-slate-200 tabular-nums">
                {report.tkdn.klnPct.toFixed(2)}%
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      )}

      {/* ====================================================================
          BAGIAN 9: RAB — REKAPITULASI & DETAIL 13 DIVISI (+ 4 KPI + GRAFIK #1 & #2)
          ==================================================================== */}
      {includedSectionIds.has('sec-rab') && (
      <div
        id={isPrintPortal ? undefined : 'sec-rab'}
        data-section-id="sec-rab"
        data-section-code="RAB"
        className={getSectionClass('sec-rab')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={9}
          sectionCode="RAB"
          sectionTitle="Rencana Anggaran Biaya"
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        {/* 4 EXECUTIVE KPI SUMMARY CARDS WITH COLORED TOP ACCENT BARS */}
        <div
          className="print-avoid-break grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4"
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        >
          <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#064E3B] bg-white p-3">
            <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500">
              Total Biaya Konstruksi
            </p>
            <p className="font-mono-data text-[13.5px] font-extrabold text-[#064E3B] tabular-nums mt-1 leading-tight">
              {formatIdr(report.rab.totalRounded)}
            </p>
            <p className="text-[8.2px] text-slate-500 mt-1">
              Termasuk PPN 11%
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#10B981] bg-white p-3">
            <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500">
              Biaya per m² Bangunan
            </p>
            <p className="font-mono-data text-[13.5px] font-extrabold text-[#047857] tabular-nums mt-1 leading-tight">
              {formatIdr(report.rab.costPerM2)}/m²
            </p>
            <p className="text-[8.2px] text-slate-500 mt-1">
              Luas acuan {report.master.buildingAreaM2.toLocaleString('id-ID')} m²
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#0D9488] bg-white p-3">
            <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500">
              Persentase TKDN
            </p>
            <p className="font-mono-data text-[13.5px] font-extrabold text-[#0F766E] tabular-nums mt-1 leading-tight">
              {report.tkdn.tkdnPct.toFixed(1)}%
            </p>
            <p className="text-[8.2px] font-semibold mt-1 text-[#047857]">
              {report.tkdn.meetsTarget ? '✓ Memenuhi Target ≥ 40%' : '⚠ Di Bawah Target 40%'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#D97706] bg-white p-3">
            <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500">
              Total Bobot Pekerjaan
            </p>
            <p className="font-mono-data text-[13.5px] font-extrabold text-slate-900 tabular-nums mt-1 leading-tight">
              {report.rab.totalWeightPct.toFixed(2)}%
            </p>
            <p className="text-[8.2px] text-slate-500 mt-1">
              {report.rab.divisions.length} Kelompok Pekerjaan · {report.rab.totalItems} Item
            </p>
          </div>
        </div>

        {/* VECTOR CHARTS #1 & #2 ON RAB PAGE */}
        <div className="space-y-3 mb-4">
          <DivisionDistributionBarSvg divisions={report.rab.sortedActiveDivisions} />
          <UbaCompositionDonutSvg ruba={report.ruba} />
        </div>

        {/* COMPLETE 13-DIVISION RAB TABLE */}
        <table className="w-full border-collapse text-[8.8px]">
          <thead>
            <tr className="bg-[#064E3B] text-white">
              <th className="py-2 px-1.5 text-center border border-[#064E3B] w-8">No</th>
              <th className="py-2 px-2 text-left border border-[#064E3B]">Uraian Pekerjaan &amp; Spesifikasi</th>
              <th className="py-2 px-1.5 text-center border border-[#064E3B] w-16">Lantai</th>
              <th className="py-2 px-1.5 text-right border border-[#064E3B] w-16">Vol</th>
              <th className="py-2 px-1.5 text-center border border-[#064E3B] w-12">Sat</th>
              <th className="py-2 px-2 text-right border border-[#064E3B] w-24">Harga Satuan</th>
              <th className="py-2 px-2 text-right border border-[#064E3B] w-28">Jumlah Harga</th>
              <th className="py-2 px-1.5 text-right border border-[#064E3B] w-14">Bobot</th>
            </tr>
          </thead>
          <tbody>
            {report.rab.divisions.map((div) => (
              <React.Fragment key={div.id}>
                {/* Division Header Banner */}
                <tr className="bg-[#064E3B]/10 font-extrabold text-[#064E3B]">
                  <td className="py-1.5 px-1.5 border border-slate-300 text-center font-mono-data">
                    {div.roman}
                  </td>
                  <td colSpan={5} className="py-1.5 px-2 border border-slate-300 uppercase tracking-wide">
                    {div.label}
                  </td>
                  <td className="py-1.5 px-2 border border-slate-300 text-right font-mono-data tabular-nums">
                    {formatIdr(div.subtotal)}
                  </td>
                  <td className="py-1.5 px-1.5 border border-slate-300 text-right font-mono-data tabular-nums">
                    {div.weightPct.toFixed(2)}%
                  </td>
                </tr>

                {/* Concrete 5 Subgroups for Divisi IV or Standard Flat Items */}
                {div.concreteSubGroups && div.concreteSubGroups.length > 0 ? (
                  div.concreteSubGroups.map((sg) => (
                    <React.Fragment key={sg.code}>
                      <tr className="bg-[#ECFDF5]/60 font-bold text-[#047857]">
                        <td className="py-1 px-1.5 border border-slate-200 text-center font-mono-data text-[8px]">
                          {sg.code}
                        </td>
                        <td colSpan={7} className="py-1 px-2 border border-slate-200 text-[8.5px]">
                          {sg.label}
                        </td>
                      </tr>
                      {sg.items.map((it, idx) => (
                        <tr key={it.id} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                          <td className="py-1.5 px-1.5 border border-slate-200 text-center font-mono-data text-slate-500">
                            {it.noLabel}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200">
                            <p className="font-semibold text-slate-900 leading-tight">{it.name}</p>
                            <p className="text-[7.8px] text-slate-500">{it.code} · {it.spec}</p>
                          </td>
                          <td className="py-1.5 px-1.5 border border-slate-200 text-center text-[8px] text-slate-600">
                            {it.floor}
                          </td>
                          <td className="py-1.5 px-1.5 border border-slate-200 text-right font-mono-data tabular-nums">
                            {formatNum(it.volume, 2)}
                          </td>
                          <td className="py-1.5 px-1.5 border border-slate-200 text-center font-mono-data">
                            {it.unit}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                            {formatIdr(it.unitPrice)}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data font-bold tabular-nums">
                            {formatIdr(it.amount)}
                          </td>
                          <td className="py-1.5 px-1.5 border border-slate-200 text-right font-mono-data text-[#047857] tabular-nums">
                            {it.weightPct.toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))
                ) : (
                  div.items.map((it, idx) => (
                    <tr key={it.id} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="py-1.5 px-1.5 border border-slate-200 text-center font-mono-data text-slate-500">
                        {it.noLabel}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200">
                        <p className="font-semibold text-slate-900 leading-tight">{it.name}</p>
                        <p className="text-[7.8px] text-slate-500">{it.code} · {it.spec}</p>
                      </td>
                      <td className="py-1.5 px-1.5 border border-slate-200 text-center text-[8px] text-slate-600">
                        {it.floor}
                      </td>
                      <td className="py-1.5 px-1.5 border border-slate-200 text-right font-mono-data tabular-nums">
                        {formatNum(it.volume, 2)}
                      </td>
                      <td className="py-1.5 px-1.5 border border-slate-200 text-center font-mono-data">
                        {it.unit}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                        {formatIdr(it.unitPrice)}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data font-bold tabular-nums">
                        {formatIdr(it.amount)}
                      </td>
                      <td className="py-1.5 px-1.5 border border-slate-200 text-right font-mono-data text-[#047857] tabular-nums">
                        {it.weightPct.toFixed(2)}%
                      </td>
                    </tr>
                  ))
                )}

                {/* Division Subtotal Row */}
                <tr className="bg-[#ECFDF5]/80 font-bold text-[#064E3B]">
                  <td colSpan={6} className="py-1.5 px-2 border border-slate-300 text-right">
                    Subtotal {div.roman}. {div.shortName}
                  </td>
                  <td className="py-1.5 px-2 border border-slate-300 text-right font-mono-data tabular-nums">
                    {formatIdr(div.subtotal)}
                  </td>
                  <td className="py-1.5 px-1.5 border border-slate-300 text-right font-mono-data tabular-nums">
                    {div.weightPct.toFixed(2)}%
                  </td>
                </tr>
              </React.Fragment>
            ))}

            {/* GRAND TOTAL SUMMARY FOOTER WITH DOUBLE BORDER */}
            <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-[#064E3B]">
              <td colSpan={6} className="py-2 px-2.5 text-right uppercase">
                JUMLAH HARGA PEKERJAAN
              </td>
              <td className="py-2 px-2 text-right font-mono-data tabular-nums">
                {formatIdr(report.rab.totalNetto)}
              </td>
              <td className="py-2 px-1.5 text-right font-mono-data tabular-nums">
                {report.rab.totalWeightPct.toFixed(2)}%
              </td>
            </tr>
            <tr className="bg-white font-semibold text-slate-700">
              <td colSpan={6} className="py-1.5 px-2.5 text-right">
                PPN 11%
              </td>
              <td className="py-1.5 px-2 text-right font-mono-data tabular-nums">
                {formatIdr(report.rab.ppn11)}
              </td>
              <td className="py-1.5 px-1.5 text-right font-mono-data text-slate-400">-</td>
            </tr>
            <tr className="bg-[#ECFDF5] font-extrabold text-[#064E3B] border-t border-[#064E3B]">
              <td colSpan={6} className="py-2 px-2.5 text-right uppercase">
                TOTAL BIAYA KONSTRUKSI
              </td>
              <td className="py-2 px-2 text-right font-mono-data tabular-nums">
                {formatIdr(report.rab.totalBruto)}
              </td>
              <td className="py-2 px-1.5 text-right font-mono-data tabular-nums">100.00%</td>
            </tr>
            <tr className="bg-[#064E3B] text-white font-extrabold border-b-4 border-double border-[#064E3B]">
              <td colSpan={6} className="py-2.5 px-2.5 text-right uppercase tracking-wider">
                NILAI TOTAL RAB DIBULATKAN
              </td>
              <td className="py-2.5 px-2 text-right font-mono-data text-[10.5px] text-[#34D399] tabular-nums">
                {formatIdr(report.rab.totalRounded)}
              </td>
              <td className="py-2.5 px-1.5 text-right font-mono-data text-[8px] text-[#A7F3D0]">
                {formatIdr(report.rab.costPerM2)}/m²
              </td>
            </tr>
          </tbody>
        </table>

        <ExecutiveSignatureBlock custom={custom} />
      </div>
      )}

      {/* ====================================================================
          BAGIAN 10: REKAP LANTAI — PERBANDINGAN PER LANTAI/ZONA (+ GRAFIK #3)
          ==================================================================== */}
      {includedSectionIds.has('sec-lantai') && (
      <div
        id={isPrintPortal ? undefined : 'sec-lantai'}
        data-section-id="sec-lantai"
        data-section-code="REKAP LANTAI"
        className={getSectionClass('sec-lantai')}
        style={sectionPaperStyle}
      >
        <SectionKopHeader
          report={report}
          sectionIndex={10}
          sectionCode="REKAP LANTAI"
          sectionTitle="Rekapitulasi Biaya per Lantai / Zona & Ringkasan Kelompok Pekerjaan"
          logoDataUrl={custom.logoDataUrl}
          printedAtWib={printedAtWib}
        />

        {/* Vector Chart #3: Floor Cost & Cost/m² Comparison */}
        <div className="mb-4">
          <FloorComparisonBarSvg floors={report.rekapLantai.floors} />
        </div>

        {/* Table A: Floor Recap */}
        <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#064E3B] mb-1.5">
          A. Rekapitulasi Anggaran per Lantai / Zona Bangunan
        </p>
        <table className="w-full border-collapse text-[9px] mb-5">
          <thead>
            <tr className="bg-[#064E3B] text-white">
              <th className="py-2 px-2 text-center border border-[#064E3B] w-9">No</th>
              <th className="py-2 px-2 text-left border border-[#064E3B]">Lantai / Zona Bangunan</th>
              <th className="py-2 px-2 text-center border border-[#064E3B] w-16">Item</th>
              <th className="py-2 px-2 text-right border border-[#064E3B] w-24">Est. Luas</th>
              <th className="py-2 px-2 text-right border border-[#064E3B] w-32">Subtotal Netto</th>
              <th className="py-2 px-2 text-right border border-[#064E3B] w-28">Biaya / m²</th>
              <th className="py-2 px-2 text-right border border-[#064E3B] w-16">Porsi %</th>
            </tr>
          </thead>
          <tbody>
            {report.rekapLantai.floors.map((fl, i) => (
              <tr key={fl.floor} className={i % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data text-slate-500">
                  {i + 1}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 font-bold text-slate-900">
                  {fl.floor}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data">
                  {fl.itemCount}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                  {formatNum(fl.estimatedAreaM2, 1)}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data font-bold tabular-nums">
                  {formatIdr(fl.subtotal)}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data text-[#047857] tabular-nums">
                  {formatIdr(fl.costPerM2)}/m²
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data font-bold text-[#064E3B] tabular-nums">
                  {fl.weightPct.toFixed(1)}%
                </td>
              </tr>
            ))}
            <tr className="bg-[#064E3B] text-white font-extrabold border-b-4 border-double border-[#064E3B]">
              <td colSpan={2} className="py-2 px-2 text-right uppercase">
                TOTAL SELURUH LANTAI
              </td>
              <td className="py-2 px-2 text-center font-mono-data">{report.rekapLantai.totalItems}</td>
              <td className="py-2 px-2 text-right font-mono-data tabular-nums">
                {formatNum(report.rekapLantai.totalAreaM2, 1)}
              </td>
              <td className="py-2 px-2 text-right font-mono-data text-[#34D399] tabular-nums">
                {formatIdr(report.rekapLantai.totalNetto)}
              </td>
              <td className="py-2 px-2 text-right font-mono-data tabular-nums">
                {formatIdr(report.rekapLantai.avgCostPerM2)}/m²
              </td>
              <td className="py-2 px-2 text-right font-mono-data tabular-nums">100.0%</td>
            </tr>
          </tbody>
        </table>

        {/* Table B: Full 13-Division WBS Summary */}
        <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#064E3B] mb-1.5">
          B. Ringkasan Rekapitulasi Kelompok Pekerjaan
        </p>
        <table className="w-full border-collapse text-[8.8px]">
          <thead>
            <tr className="bg-[#064E3B] text-white">
              <th className="py-1.5 px-2 text-center border border-[#064E3B] w-12">Kode</th>
              <th className="py-1.5 px-2 text-left border border-[#064E3B]">Nama Kelompok Pekerjaan</th>
              <th className="py-1.5 px-2 text-center border border-[#064E3B] w-16">Item</th>
              <th className="py-1.5 px-2 text-right border border-[#064E3B] w-36">Subtotal Netto</th>
              <th className="py-1.5 px-2 text-right border border-[#064E3B] w-20">Bobot %</th>
            </tr>
          </thead>
          <tbody>
            {report.rab.all13DivisionsSummary.map((d, i) => (
              <tr
                key={d.id}
                className={`${i % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'} ${
                  d.active ? '' : 'text-slate-400'
                }`}
              >
                <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data font-bold">
                  {d.roman}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 font-medium">{d.label}</td>
                <td className="py-1.5 px-2 border border-slate-200 text-center font-mono-data">
                  {d.itemCount > 0 ? d.itemCount : '-'}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data font-semibold tabular-nums">
                  {d.subtotal > 0 ? formatIdr(d.subtotal) : '-'}
                </td>
                <td className="py-1.5 px-2 border border-slate-200 text-right font-mono-data tabular-nums">
                  {d.weightPct > 0 ? `${d.weightPct.toFixed(2)}%` : '0.00%'}
                </td>
              </tr>
            ))}
            <tr className="bg-[#ECFDF5] font-extrabold text-[#064E3B] border-t-2 border-[#064E3B]">
              <td colSpan={3} className="py-2 px-2 text-right uppercase">
                TOTAL NETTO + PPN 11%
              </td>
              <td className="py-2 px-2 text-right font-mono-data tabular-nums">
                {formatIdr(report.rab.totalRounded)}
              </td>
              <td className="py-2 px-2 text-right font-mono-data tabular-nums">100.00%</td>
            </tr>
          </tbody>
        </table>

        <ExecutiveSignatureBlock custom={custom} />
      </div>
      )}
    </div>
  );
};

/* ============================================================================
   MAIN INTERACTIVE MODAL: EXECUTIVE 10-SECTION RAB PDF STUDIO
   ============================================================================ */
export interface RabExecutivePdfModalProps {
  open: boolean;
  onClose: () => void;
  master: RabProjectMasterData;
  region: RabRegionKey;
  cityProfile: RabCityAhspProfile;
  items: RabBoqLineItem[];
  coefOverrides: Record<string, number>;
  floors: string[];
  buildingAreaM2: number;
  workspaceLabel: string;
  onNotify?: (title: string, message: string) => void;
}

export const RabExecutivePdfModal: React.FC<RabExecutivePdfModalProps> = ({
  open,
  onClose,
  master,
  region,
  cityProfile,
  items,
  coefOverrides,
  floors,
  buildingAreaM2,
  workspaceLabel,
  onNotify,
}) => {
  const legacyWorkspaceKey = useMemo(
    () => `rab-pdf-custom-v1:${workspaceLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    [workspaceLabel]
  );

  const [custom, setCustom] = useState<RabPdfCustomizationState>(() => {
    const defaults = buildDefaultCustomization(master, cityProfile.city);
    try {
      const rawGlobal = localStorage.getItem(GLOBAL_PROFILE_STORAGE_KEY);
      if (rawGlobal) {
        const parsed = JSON.parse(rawGlobal) as Partial<RabPdfCustomizationState>;
        return {
          ...defaults,
          ...parsed,
          paperSize: parsed.paperSize && PAPER_SPECS[parsed.paperSize] ? parsed.paperSize : 'a4',
          paperOrientation:
            parsed.paperOrientation === 'landscape' || parsed.paperOrientation === 'portrait'
              ? parsed.paperOrientation
              : 'portrait',
        };
      }
      const rawLegacy = localStorage.getItem(legacyWorkspaceKey);
      if (rawLegacy) {
        const parsed = JSON.parse(rawLegacy) as Partial<RabPdfCustomizationState>;
        return { ...defaults, ...parsed };
      }
    } catch {
      // ignore storage errors
    }
    return defaults;
  });

  const [selectedSections, setSelectedSections] = useState<string[]>(() => [...ALL_SECTION_IDS]);
  const [printedAtWib, setPrintedAtWib] = useState<string>(() => formatJakartaPrintTimestamp());
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<string>('');
  const [activeAnchor, setActiveAnchor] = useState<string>('sec-rab');

  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const captureContainerRef = useRef<HTMLDivElement | null>(null);

  const includedSectionIds = useMemo(() => new Set(selectedSections), [selectedSections]);
  const isAllSelected = selectedSections.length === ALL_SECTION_IDS.length;
  const isSummarySelected =
    selectedSections.length === SUMMARY_SECTION_IDS.length &&
    SUMMARY_SECTION_IDS.every((id) => includedSectionIds.has(id));

  const paperGeo = useMemo(
    () => getPaperPreviewGeometry(custom.paperSize, custom.paperOrientation),
    [custom.paperSize, custom.paperOrientation]
  );

  // Auto-save logo, pengesahan, tanda tangan & paper format to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(GLOBAL_PROFILE_STORAGE_KEY, JSON.stringify(custom));
    } catch {
      // ignore quota errors if browser storage is restricted
    }
  }, [custom]);

  // Synchronize dynamic @page CSS size & orientation for native browser print
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const styleId = 'rab-dynamic-page-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const marginCss = custom.paperOrientation === 'portrait' ? '9mm 9mm' : '8mm 10mm';
    styleEl.textContent = `@media print { @page { size: ${paperGeo.pageWidthMm}mm ${paperGeo.pageHeightMm}mm; margin: ${marginCss}; } }`;

    return () => {
      const existing = document.getElementById(styleId);
      if (existing) existing.remove();
    };
  }, [open, paperGeo.pageWidthMm, paperGeo.pageHeightMm, custom.paperOrientation]);

  // Refresh WIB timestamp whenever modal opens
  useEffect(() => {
    if (open) {
      setPrintedAtWib(formatJakartaPrintTimestamp());
    }
  }, [open]);

  // Escape key, fullscreen body scroll lock & Ctrl+P print isolation class
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('rab-pdf-modal-open');

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !downloadingPdf) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove('rab-pdf-modal-open');
      document.body.classList.remove('printing-rab-report');
    };
  }, [open, onClose, downloadingPdf]);

  // Build read-only 10-section report data (100% identical to Excel 10-sheet math)
  const report = useMemo<RabExecutiveReportData>(
    () =>
      buildRabExecutiveReportData({
        master,
        region,
        cityProfile,
        items,
        coefOverrides,
        floors,
        buildingAreaM2,
        workspaceLabel,
      }),
    [master, region, cityProfile, items, coefOverrides, floors, buildingAreaM2, workspaceLabel]
  );

  // Trigger crisp native vector Print via @media print portal (synced with paper size & orientation)
  const handleVectorPrint = useCallback(() => {
    setPrintedAtWib(formatJakartaPrintTimestamp());
    document.body.classList.add('printing-rab-report');

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('printing-rab-report');
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
        setTimeout(cleanup, 1200);
      }, 90);
    });
  }, []);

  // Primary Action: Automatic .PDF file download matching selected paper size, orientation & sections
  const handleDirectPdfDownload = useCallback(async () => {
    const container = captureContainerRef.current;
    if (!container || downloadingPdf || selectedSections.length === 0) return;
    setDownloadingPdf(true);
    setDownloadProgress(`Menyiapkan ${selectedSections.length} bagian...`);
    const freshTs = formatJakartaPrintTimestamp();
    setPrintedAtWib(freshTs);

    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);

      const sectionEls = Array.from(
        container.querySelectorAll<HTMLElement>('.rab-pdf-section')
      );
      if (sectionEls.length === 0) {
        throw new Error('Pilih minimal satu bagian dokumen untuk diekspor.');
      }

      const { spec, captureWindowWidthPx } = paperGeo;
      const pdf = new jsPDF({
        orientation: custom.paperOrientation,
        unit: 'mm',
        format: [spec.widthMm, spec.heightMm],
      });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const marginX = custom.paperOrientation === 'portrait' ? 8.5 : 9.5;
      const marginY = 8.5;
      const printableW = pageW - marginX * 2;
      const printableH = pageH - marginY * 2;

      for (let idx = 0; idx < sectionEls.length; idx++) {
        const el = sectionEls[idx];
        const secLabel = el.dataset.sectionCode || `Bagian ${idx + 1}`;
        setDownloadProgress(`Merender ${idx + 1}/${sectionEls.length} (${secLabel})...`);

        if (idx > 0) {
          pdf.addPage([spec.widthMm, spec.heightMm], custom.paperOrientation);
        }

        // Temporarily drop preview min-height so short sections don't export trailing empty whitespace
        const prevMinHeight = el.style.minHeight;
        el.style.minHeight = '0px';
        let canvas: HTMLCanvasElement;
        try {
          canvas = await html2canvas(el, {
            scale: 2,
            useCORS: true,
            backgroundColor: '#FFFFFF',
            logging: false,
            windowWidth: captureWindowWidthPx,
          });
        } finally {
          el.style.minHeight = prevMinHeight;
        }

        const imgWidthMm = printableW;
        const pxPerMm = canvas.width / imgWidthMm;
        const pageSliceHeightPx = Math.floor(printableH * pxPerMm);

        if (canvas.height <= pageSliceHeightPx) {
          const imgHeightMm = canvas.height / pxPerMm;
          pdf.addImage(
            canvas.toDataURL('image/jpeg', 0.94),
            'JPEG',
            marginX,
            marginY,
            imgWidthMm,
            imgHeightMm,
            undefined,
            'FAST'
          );
        } else {
          // Slice tall sections cleanly across continuation pages without breaking section page boundaries
          let yOffsetPx = 0;
          let sliceIndex = 0;
          while (yOffsetPx < canvas.height) {
            if (sliceIndex > 0) {
              pdf.addPage([spec.widthMm, spec.heightMm], custom.paperOrientation);
            }
            const remainingPx = canvas.height - yOffsetPx;
            const currentSliceH = Math.min(pageSliceHeightPx, remainingPx);
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = currentSliceH;
            const ctx = sliceCanvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
              ctx.drawImage(
                canvas,
                0,
                yOffsetPx,
                canvas.width,
                currentSliceH,
                0,
                0,
                canvas.width,
                currentSliceH
              );
              const sliceHeightMm = currentSliceH / pxPerMm;
              pdf.addImage(
                sliceCanvas.toDataURL('image/jpeg', 0.94),
                'JPEG',
                marginX,
                marginY,
                imgWidthMm,
                sliceHeightMm,
                undefined,
                'FAST'
              );
            }
            yOffsetPx += currentSliceH;
            sliceIndex += 1;
          }
        }
      }

      const safeName =
        (report.master.namaPekerjaan || 'Proyek')
          .trim()
          .replace(/[^a-zA-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 44) || 'Proyek';
      const orientTag = custom.paperOrientation === 'portrait' ? 'Vertikal' : 'Horizontal';
      const fileName = `RAB_${safeName}_${spec.code}_${orientTag}.pdf`;
      pdf.save(fileName);
      onNotify?.('Dokumen PDF Diunduh', `${fileName} berhasil disimpan.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat berkas PDF.';
      setUploadError(`Gagal mengekspor PDF: ${msg}. Anda dapat menggunakan opsi Cetak Langsung.`);
    } finally {
      setDownloadingPdf(false);
      setDownloadProgress('');
    }
  }, [
    downloadingPdf,
    selectedSections.length,
    paperGeo,
    custom.paperOrientation,
    report.master.namaPekerjaan,
    onNotify,
  ]);

  const toggleSectionIncluded = (secId: string) => {
    setSelectedSections((prev) => {
      if (prev.includes(secId)) {
        if (prev.length <= 1) return prev; // Keep at least 1 section active
        const next = prev.filter((id) => id !== secId);
        if (activeAnchor === secId && next.length > 0) {
          setActiveAnchor(next[0]);
        }
        return next;
      }
      return ALL_SECTION_IDS.filter((id) => prev.includes(id) || id === secId);
    });
  };

  const selectAllSections = () => {
    setSelectedSections([...ALL_SECTION_IDS]);
  };

  const selectSummarySections = () => {
    setSelectedSections([...SUMMARY_SECTION_IDS]);
    setActiveAnchor('sec-rab');
    requestAnimationFrame(() => {
      previewScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  const jumpToSection = (secId: string) => {
    if (!includedSectionIds.has(secId)) {
      setSelectedSections((prev) =>
        ALL_SECTION_IDS.filter((id) => prev.includes(id) || id === secId)
      );
    }
    setActiveAnchor(secId);
    requestAnimationFrame(() => {
      const root = previewScrollRef.current;
      if (!root) return;
      const target = root.querySelector<HTMLElement>(`#${secId}`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const handleResetSavedProfile = () => {
    const defaults = buildDefaultCustomization(master, cityProfile.city);
    setCustom({
      ...defaults,
      paperSize: custom.paperSize,
      paperOrientation: custom.paperOrientation,
    });
    setUploadError(null);
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* CURVED GLASSMORPHISM RAB PDF PREVIEW & EXPORT MODAL — FULLSCREEN PORTAL */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pratinjau dan Ekspor Dokumen RAB"
        onClick={() => {
          if (!downloadingPdf) onClose();
        }}
        className="no-print rab-pdf-modal-chrome fixed inset-0 z-[99999] w-screen h-screen overflow-hidden bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[1440px] h-[94vh] rounded-[28px] bg-white/85 dark:bg-[#0F1C16]/90 backdrop-blur-2xl border border-white/60 dark:border-emerald-400/20 shadow-[0_24px_60px_-15px_rgba(6,78,59,0.18)] flex flex-col overflow-hidden"
        >
          {/* Translucent Glass Modal Header */}
          <div className="px-6 sm:px-7 py-4 bg-white/60 dark:bg-[#0C1712]/70 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-800/10 dark:bg-emerald-400/15 border border-emerald-700/15 dark:border-emerald-400/20 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5 text-emerald-800 dark:text-emerald-300" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <h3 className="font-serif-display text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-emerald-50 truncate">
                  Dokumen Rencana Anggaran Biaya
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-2 mt-0.5">
                  <span className="truncate">{report.master.namaPekerjaan}</span>
                  <span>·</span>
                  <span className="shrink-0">{report.master.kabupaten}</span>
                  <span className="hidden sm:inline">·</span>
                  <span className="hidden sm:inline-flex items-center gap-1 font-mono-data text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                    <Clock className="w-3 h-3" />
                    {printedAtWib}
                  </span>
                </p>
              </div>
            </div>

            {/* Unified Primary Action Pill ("Ekspor PDF") + Discreet "Cetak Langsung" + Close X */}
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-end gap-1">
                <button
                  type="button"
                  onClick={handleDirectPdfDownload}
                  disabled={downloadingPdf || selectedSections.length === 0}
                  className="rounded-full bg-emerald-800 hover:bg-emerald-900 text-white font-medium px-6 py-2.5 shadow-sm text-xs inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {downloadingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{downloadingPdf ? downloadProgress || 'Menyiapkan PDF...' : 'Ekspor PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleVectorPrint}
                  disabled={downloadingPdf || selectedSections.length === 0}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-emerald-800 dark:text-slate-400 dark:hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50 pr-1.5"
                >
                  <Printer className="w-3 h-3" />
                  <span>Cetak Langsung</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={downloadingPdf}
                aria-label="Tutup jendela pratinjau"
                className="w-9 h-9 rounded-full bg-slate-100/80 hover:bg-slate-200/80 dark:bg-white/10 dark:hover:bg-white/15 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main 2-Column Body: Glass Control Sidebar + Live Dynamic-Paper Preview */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* LEFT SIDEBAR: PAPER FORMAT, LOGO & SIGNATURE CONTROLS */}
            <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200/70 dark:border-white/10 bg-white/45 dark:bg-[#0D1813]/55 overflow-y-auto p-5 space-y-4">
              {uploadError && (
                <div className="p-3 rounded-2xl bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-200 flex items-start justify-between gap-2">
                  <span>{uploadError}</span>
                  <button
                    type="button"
                    onClick={() => setUploadError(null)}
                    aria-label="Tutup pesan kesalahan"
                    className="shrink-0 p-0.5 hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* 1. Format Kertas (Orientasi & Ukuran Kertas) */}
              <div className="rounded-2xl bg-white/70 dark:bg-[#13221B]/75 border border-slate-200/60 dark:border-white/10 p-4 shadow-xs space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <LayoutTemplate
                      className="w-4 h-4 text-emerald-800 dark:text-emerald-300"
                      strokeWidth={1.75}
                    />
                    <span className="text-xs font-semibold text-slate-900 dark:text-emerald-50">
                      Format Kertas
                    </span>
                  </div>
                  <span className="font-mono-data text-[10px] font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-700/15 dark:border-emerald-400/20">
                    {paperGeo.pageWidthMm} × {paperGeo.pageHeightMm} mm
                  </span>
                </div>

                {/* Orientasi Kertas: Segmented Control 2 Pilihan */}
                <div className="space-y-1.5">
                  <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300">
                    Orientasi Kertas
                  </p>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-black/30 border border-slate-200/60 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() =>
                        setCustom((prev) => ({ ...prev, paperOrientation: 'portrait' }))
                      }
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        custom.paperOrientation === 'portrait'
                          ? 'bg-emerald-800 dark:bg-emerald-500 text-white dark:text-[#041A12] shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <RectangleVertical className="w-3.5 h-3.5 shrink-0" />
                      <span>Vertikal</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCustom((prev) => ({ ...prev, paperOrientation: 'landscape' }))
                      }
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        custom.paperOrientation === 'landscape'
                          ? 'bg-emerald-800 dark:bg-emerald-500 text-white dark:text-[#041A12] shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <RectangleHorizontal className="w-3.5 h-3.5 shrink-0" />
                      <span>Horizontal</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {custom.paperOrientation === 'portrait'
                      ? 'Vertikal · Skala tabel otomatis menyesuaikan lebar halaman.'
                      : 'Horizontal · Ruang ekstra untuk kolom tabel detail.'}
                  </p>
                </div>

                {/* Ukuran Kertas: Clean Selection Chips */}
                <div className="space-y-1.5">
                  <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300">
                    Ukuran Kertas
                  </p>
                  <div className="space-y-1.5">
                    {(['a4', 'f4', 'a3'] as RabPaperSize[]).map((sizeKey) => {
                      const spec = PAPER_SPECS[sizeKey];
                      const active = custom.paperSize === sizeKey;
                      return (
                        <button
                          key={sizeKey}
                          type="button"
                          onClick={() => setCustom((prev) => ({ ...prev, paperSize: sizeKey }))}
                          className={`w-full text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-700/50 dark:border-emerald-400/50 text-emerald-950 dark:text-emerald-100 shadow-xs'
                              : 'bg-white/80 dark:bg-[#0F1B16]/70 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-emerald-600/35'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-[11.5px] font-semibold leading-tight">
                              {spec.label}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {spec.desc}
                            </p>
                          </div>
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-emerald-800 border-emerald-800 dark:bg-emerald-500 dark:border-emerald-500 text-white dark:text-[#041A12]'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {active && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 2. Logo Proyek / Perusahaan */}
              <div className="rounded-2xl bg-white/70 dark:bg-[#13221B]/75 border border-slate-200/60 dark:border-white/10 p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-800 dark:text-emerald-300" strokeWidth={1.75} />
                    <span className="text-xs font-semibold text-slate-900 dark:text-emerald-50">
                      Logo Proyek / Perusahaan
                    </span>
                  </div>
                  {custom.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setCustom((prev) => ({ ...prev, logoDataUrl: '' }))}
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Hapus
                    </button>
                  )}
                </div>

                {custom.logoDataUrl ? (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-[#0F1B16] border border-slate-200/70 dark:border-white/10 flex items-center gap-3">
                    <img
                      src={custom.logoDataUrl}
                      alt="Pratinjau logo"
                      className="w-11 h-11 object-contain rounded-lg border border-slate-100 dark:border-white/10"
                    />
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      <p className="font-semibold text-emerald-800 dark:text-emerald-300">Logo terpasang</p>
                      <p className="text-slate-500 dark:text-slate-400">Tampil pada kop setiap bagian.</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Format PNG, JPG, atau SVG
                  </p>
                )}

                <label className="w-full px-3.5 py-2 rounded-xl border border-dashed border-emerald-700/35 dark:border-emerald-400/35 bg-emerald-50/50 dark:bg-emerald-950/30 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <ImagePlus className="w-4 h-4" />
                  <span>{custom.logoDataUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      readImageFileAsDataUrl(
                        f,
                        2 * 1024 * 1024,
                        (url) => {
                          setUploadError(null);
                          setCustom((prev) => ({ ...prev, logoDataUrl: url }));
                        },
                        (err) => setUploadError(err)
                      );
                    }}
                  />
                </label>
              </div>

              {/* 3. Kolom Pengesahan */}
              <div className="rounded-2xl bg-white/70 dark:bg-[#13221B]/75 border border-slate-200/60 dark:border-white/10 p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PenTool className="w-4 h-4 text-emerald-800 dark:text-emerald-300" strokeWidth={1.75} />
                    <span className="text-xs font-semibold text-slate-900 dark:text-emerald-50">
                      Kolom Pengesahan
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={custom.includeSignature}
                    onClick={() =>
                      setCustom((prev) => ({
                        ...prev,
                        includeSignature: !prev.includeSignature,
                      }))
                    }
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                      custom.includeSignature ? 'bg-emerald-700 dark:bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                        custom.includeSignature ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {custom.includeSignature
                    ? 'Ditampilkan pada bagian RAB dan Rekap Lantai.'
                    : 'Dokumen dicetak tanpa kolom tanda tangan.'}
                </p>

                {custom.includeSignature && (
                  <div className="space-y-3 pt-1">
                    {/* Curved Pill Mode Selector */}
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-black/30 border border-slate-200/60 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() =>
                          setCustom((prev) => ({ ...prev, signatureMode: 'individual' }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          custom.signatureMode === 'individual'
                            ? 'bg-emerald-800 dark:bg-emerald-500 text-white dark:text-[#041A12] shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                        }`}
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>Perorangan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCustom((prev) => ({ ...prev, signatureMode: 'company' }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          custom.signatureMode === 'company'
                            ? 'bg-emerald-800 dark:bg-emerald-500 text-white dark:text-[#041A12] shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Konsultan / PT</span>
                      </button>
                    </div>

                    {/* Place & Date */}
                    <div>
                      <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Kota &amp; Tanggal
                      </label>
                      <input
                        type="text"
                        value={custom.placeDateLabel}
                        onChange={(e) =>
                          setCustom((prev) => ({ ...prev, placeDateLabel: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#0F1B16] border border-slate-200/80 dark:border-white/15 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>

                    {custom.signatureMode === 'individual' ? (
                      <div className="space-y-2 p-3 rounded-xl bg-white/80 dark:bg-[#0F1B16]/80 border border-slate-200/70 dark:border-white/10">
                        <p className="text-[10.5px] font-semibold text-emerald-800 dark:text-emerald-300">
                          Pembuat RAB
                        </p>
                        <input
                          type="text"
                          value={custom.indTitle}
                          onChange={(e) =>
                            setCustom((prev) => ({ ...prev, indTitle: e.target.value }))
                          }
                          placeholder="Jabatan"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-xs"
                        />
                        <input
                          type="text"
                          value={custom.indName}
                          onChange={(e) =>
                            setCustom((prev) => ({ ...prev, indName: e.target.value }))
                          }
                          placeholder="Nama Lengkap"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-xs font-medium"
                        />
                        <input
                          type="text"
                          value={custom.indIdNumber}
                          onChange={(e) =>
                            setCustom((prev) => ({ ...prev, indIdNumber: e.target.value }))
                          }
                          placeholder="NIP / SKA / STRA"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-xs font-mono-data"
                        />
                        <div className="flex items-center gap-2 pt-1">
                          <label className="flex-1 px-2.5 py-1.5 rounded-lg border border-dashed border-emerald-700/35 dark:border-emerald-400/35 text-[11px] font-medium text-emerald-900 dark:text-emerald-300 text-center cursor-pointer hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40 transition-colors">
                            {custom.indSignDataUrl ? 'Ganti Tanda Tangan' : 'Unggah Tanda Tangan'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                if (!f) return;
                                readImageFileAsDataUrl(
                                  f,
                                  1.5 * 1024 * 1024,
                                  (url) => setCustom((prev) => ({ ...prev, indSignDataUrl: url })),
                                  (err) => setUploadError(err)
                                );
                              }}
                            />
                          </label>
                          {custom.indSignDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setCustom((prev) => ({ ...prev, indSignDataUrl: '' }))
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-[11px] font-medium cursor-pointer"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {/* Left Column Inputs */}
                        <div className="space-y-1.5 p-3 rounded-xl bg-white/80 dark:bg-[#0F1B16]/80 border border-slate-200/70 dark:border-white/10">
                          <p className="text-[10.5px] font-semibold text-emerald-800 dark:text-emerald-300">
                            Pemberi Tugas / PPK
                          </p>
                          <input
                            type="text"
                            value={custom.leftOrg}
                            onChange={(e) =>
                              setCustom((prev) => ({ ...prev, leftOrg: e.target.value }))
                            }
                            placeholder="Instansi / Pemilik Proyek"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-[11px]"
                          />
                          <input
                            type="text"
                            value={custom.leftTitle}
                            onChange={(e) =>
                              setCustom((prev) => ({ ...prev, leftTitle: e.target.value }))
                            }
                            placeholder="Jabatan"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-[11px]"
                          />
                          <input
                            type="text"
                            value={custom.leftName}
                            onChange={(e) =>
                              setCustom((prev) => ({ ...prev, leftName: e.target.value }))
                            }
                            placeholder="Nama Lengkap"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-[11px] font-medium"
                          />
                          <input
                            type="text"
                            value={custom.leftIdNumber}
                            onChange={(e) =>
                              setCustom((prev) => ({ ...prev, leftIdNumber: e.target.value }))
                            }
                            placeholder="NIP / Identitas"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-[11px] font-mono-data"
                          />
                          <div className="flex items-center gap-1.5 pt-1">
                            <label className="flex-1 px-2.5 py-1.5 rounded-lg border border-dashed border-emerald-700/35 dark:border-emerald-400/35 text-[10.5px] font-medium text-emerald-900 dark:text-emerald-300 text-center cursor-pointer hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40 transition-colors">
                              {custom.leftSignDataUrl ? 'Ganti Tanda Tangan' : 'Unggah Tanda Tangan'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!f) return;
                                  readImageFileAsDataUrl(
                                    f,
                                    1.5 * 1024 * 1024,
                                    (url) =>
                                      setCustom((prev) => ({ ...prev, leftSignDataUrl: url })),
                                    (err) => setUploadError(err)
                                  );
                                }}
                              />
                            </label>
                            {custom.leftSignDataUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCustom((prev) => ({ ...prev, leftSignDataUrl: '' }))
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-[10.5px] font-medium cursor-pointer"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Right Column Inputs */}
                        <div className="space-y-1.5 p-3 rounded-xl bg-white/80 dark:bg-[#0F1B16]/80 border border-slate-200/70 dark:border-white/10">
                          <p className="text-[10.5px] font-semibold text-emerald-800 dark:text-emerald-300">
                            Konsultan / PT
                          </p>
                          <input
                            type="text"
                            value={custom.rightOrg}
                            onChange={(e) =>
                              setCustom((prev) => ({ ...prev, rightOrg: e.target.value }))
                            }
                            placeholder="Nama PT / Konsultan"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-[11px]"
                          />
                          <input
                            type="text"
                            value={custom.rightTitle}
                            onChange={(e) =>
                              setCustom((prev) => ({ ...prev, rightTitle: e.target.value }))
                            }
                            placeholder="Jabatan"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-[11px]"
                          />
                          <input
                            type="text"
                            value={custom.rightName}
                            onChange={(e) =>
                              setCustom((prev) => ({ ...prev, rightName: e.target.value }))
                            }
                            placeholder="Nama Lengkap"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-[11px] font-medium"
                          />
                          <input
                            type="text"
                            value={custom.rightIdNumber}
                            onChange={(e) =>
                              setCustom((prev) => ({ ...prev, rightIdNumber: e.target.value }))
                            }
                            placeholder="SKA / STRA / Identitas"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-[#0B1410] border border-slate-200/80 dark:border-white/10 text-[11px] font-mono-data"
                          />
                          <div className="flex items-center gap-1.5 pt-1">
                            <label className="flex-1 px-2.5 py-1.5 rounded-lg border border-dashed border-emerald-700/35 dark:border-emerald-400/35 text-[10.5px] font-medium text-emerald-900 dark:text-emerald-300 text-center cursor-pointer hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40 transition-colors">
                              {custom.rightSignDataUrl ? 'Ganti Tanda Tangan' : 'Unggah Tanda Tangan'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!f) return;
                                  readImageFileAsDataUrl(
                                    f,
                                    1.5 * 1024 * 1024,
                                    (url) =>
                                      setCustom((prev) => ({ ...prev, rightSignDataUrl: url })),
                                    (err) => setUploadError(err)
                                  );
                                }}
                              />
                            </label>
                            {custom.rightSignDataUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCustom((prev) => ({ ...prev, rightSignDataUrl: '' }))
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-[10.5px] font-medium cursor-pointer"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Auto-save indicator & Reset */}
                <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                  <span>Profil &amp; logo tersimpan otomatis</span>
                  <button
                    type="button"
                    onClick={handleResetSavedProfile}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            </aside>

            {/* RIGHT MAIN AREA: SECTION FILTER PILLS + LIVE PROPORTIONAL PAPER PREVIEW */}
            <div className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 bg-slate-100/70 dark:bg-[#09110E]">
              {/* Section Filter & Navigation Bar */}
              <div className="px-5 py-3 bg-white/55 dark:bg-[#0E1914]/70 border-b border-slate-200/60 dark:border-white/10 space-y-2.5 shrink-0">
                {/* Quick Scope Toggles + Active Paper Badge */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectAllSections}
                      className={`px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                        isAllSelected
                          ? 'bg-emerald-800 dark:bg-emerald-500 text-white dark:text-[#041A12] shadow-xs'
                          : 'bg-white/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10 hover:text-emerald-900'
                      }`}
                    >
                      Semua Bagian
                    </button>
                    <button
                      type="button"
                      onClick={selectSummarySections}
                      className={`px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                        isSummarySelected
                          ? 'bg-emerald-800 dark:bg-emerald-500 text-white dark:text-[#041A12] shadow-xs'
                          : 'bg-white/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10 hover:text-emerald-900'
                      }`}
                    >
                      Ringkasan RAB
                    </button>
                    <span className="text-[11px] font-mono-data text-slate-500 dark:text-slate-400 pl-1">
                      {selectedSections.length}/10 dipilih
                    </span>
                  </div>

                  <span className="text-[11px] font-mono-data text-slate-500 dark:text-slate-400">
                    {paperGeo.spec.shortLabel} · {paperGeo.pageWidthMm}×{paperGeo.pageHeightMm} mm ·{' '}
                    {custom.paperOrientation === 'portrait' ? 'Vertikal' : 'Horizontal'}
                  </span>
                </div>

                {/* Per-Section Checkable Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {SECTION_ANCHORS.map((sec) => {
                    const included = includedSectionIds.has(sec.id);
                    const isActive = activeAnchor === sec.id && included;
                    return (
                      <div
                        key={sec.id}
                        className={`inline-flex items-center rounded-full border transition-colors ${
                          isActive
                            ? 'bg-emerald-800 dark:bg-emerald-500 border-emerald-800 dark:border-emerald-500 text-white dark:text-[#041A12] shadow-xs'
                            : included
                              ? 'bg-white/85 dark:bg-white/10 border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-emerald-700/40'
                              : 'bg-slate-100/70 dark:bg-white/5 border-dashed border-slate-300/80 dark:border-white/10 text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={included}
                          aria-label={`${included ? 'Kecualikan' : 'Sertakan'} bagian ${sec.code}`}
                          title={
                            included
                              ? `Klik untuk mengecualikan bagian ${sec.code}`
                              : `Klik untuk menyertakan bagian ${sec.code}`
                          }
                          onClick={() => toggleSectionIncluded(sec.id)}
                          className="pl-2 pr-1 py-1.5 flex items-center justify-center cursor-pointer"
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center transition-colors ${
                              included
                                ? isActive
                                  ? 'bg-white/20 border-white/60 text-white dark:bg-[#041A12]/20 dark:border-[#041A12]/50 dark:text-[#041A12]'
                                  : 'bg-emerald-700 border-emerald-700 dark:bg-emerald-400 dark:border-emerald-400 text-white dark:text-[#041A12]'
                                : 'border-slate-300 dark:border-slate-600 bg-transparent'
                            }`}
                          >
                            {included && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpToSection(sec.id)}
                          className={`pl-0.5 pr-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                            included ? '' : 'line-through'
                          }`}
                        >
                          {sec.code}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Live Proportional Paper Sheet Preview */}
              <div ref={previewScrollRef} className="flex-1 overflow-auto p-4 sm:p-7">
                <div
                  ref={captureContainerRef}
                  className="mx-auto transition-[max-width] duration-300"
                  style={{ maxWidth: `${paperGeo.previewMaxWidthPx}px` }}
                >
                  <RabExecutiveDocument
                    report={report}
                    custom={custom}
                    printedAtWib={printedAtWib}
                    includedSectionIds={includedSectionIds}
                    previewMinHeightPx={paperGeo.previewMinHeightPx}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* DEDICATED PORTAL FOR RAZOR-SHARP NATIVE @MEDIA PRINT VECTOR PDF */}
      <div className="rab-executive-print-sheet" aria-hidden="true">
        <RabExecutiveDocument
          report={report}
          custom={custom}
          printedAtWib={printedAtWib}
          includedSectionIds={includedSectionIds}
          isPrintPortal
        />
      </div>
    </>,
    document.body
  );
};

export default RabExecutivePdfModal;
