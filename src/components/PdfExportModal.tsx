import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  FileText,
  ImagePlus,
  LayoutTemplate,
  Palette,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  exportGreenBuildingPdfFallback,
  exportReportElementToPdf,
  PDF_THEME_PRESETS,
  REPORT_PAPER_MM,
  type PdfReportBranding,
  type PdfReportData,
  type PdfThemeId,
  type ReportPaperOrientation,
  type ReportPaperSize,
} from '../utils/exportPdfReport';
import { PdfReportDocument } from './PdfReportDocument';
import { UnifiedExportModal } from './UnifiedExportModal';
import { LoadingImage } from './LoadingImage';

const PDF_BRANDING_STORAGE_KEY = 'gbl_pdf_branding_v2';

interface PdfExportModalProps {
  open: boolean;
  defaultAuthor: string;
  unitSystemLabel: string;
  reportData: Omit<PdfReportData, 'branding'>;
  onClose: () => void;
  onExportSuccess: (fileName: string) => void;
}

function loadSavedBranding(defaultAuthor: string): PdfReportBranding {
  const fallback: PdfReportBranding = {
    themeId: 'emerald',
    customPrimaryHex: '#1F5C46',
    projectTitle: '',
    clientName: '',
    preparedBy: defaultAuthor,
    logoDataUrl: null,
    logoAspectRatio: 1,
    includeRecommendations: true,
    includeSiteClimate: true,
    paperSize: 'a4',
    paperOrientation: 'portrait',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw =
      window.localStorage.getItem(PDF_BRANDING_STORAGE_KEY) ||
      window.localStorage.getItem('gbl_pdf_branding_v1');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PdfReportBranding>;
    const paperSize: ReportPaperSize =
      parsed.paperSize === 'f4' || parsed.paperSize === 'a3' ? parsed.paperSize : 'a4';
    const paperOrientation: ReportPaperOrientation =
      parsed.paperOrientation === 'landscape' ? 'landscape' : 'portrait';
    return {
      themeId: parsed.themeId || 'emerald',
      customPrimaryHex: parsed.customPrimaryHex || '#1F5C46',
      projectTitle: typeof parsed.projectTitle === 'string' ? parsed.projectTitle : '',
      clientName: typeof parsed.clientName === 'string' ? parsed.clientName : '',
      preparedBy:
        typeof parsed.preparedBy === 'string' && parsed.preparedBy.trim()
          ? parsed.preparedBy
          : defaultAuthor,
      logoDataUrl: typeof parsed.logoDataUrl === 'string' ? parsed.logoDataUrl : null,
      logoAspectRatio:
        typeof parsed.logoAspectRatio === 'number' && parsed.logoAspectRatio > 0
          ? parsed.logoAspectRatio
          : 1,
      includeRecommendations: parsed.includeRecommendations !== false,
      includeSiteClimate: parsed.includeSiteClimate !== false,
      paperSize,
      paperOrientation,
    };
  } catch {
    return fallback;
  }
}

function saveBrandingLocally(branding: PdfReportBranding): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PDF_BRANDING_STORAGE_KEY, JSON.stringify(branding));
  } catch {
    try {
      window.localStorage.setItem(
        PDF_BRANDING_STORAGE_KEY,
        JSON.stringify({ ...branding, logoDataUrl: null })
      );
    } catch {
      // Ignore storage quota issues
    }
  }
}

function normalizeLogoToPng(file: File): Promise<{ dataUrl: string; aspectRatio: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar logo.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Berkas gambar logo kosong.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const natW = img.naturalWidth || 240;
        const natH = img.naturalHeight || 240;
        const maxSide = 480;
        const scale = Math.min(1, maxSide / Math.max(natW, natH));
        const outW = Math.max(1, Math.round(natW * scale));
        const outH = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas browser tidak tersedia untuk memproses logo.'));
          return;
        }
        ctx.clearRect(0, 0, outW, outH);
        ctx.drawImage(img, 0, 0, outW, outH);
        const pngDataUrl = canvas.toDataURL('image/png');
        resolve({ dataUrl: pngDataUrl, aspectRatio: natW / natH });
      };
      img.onerror = () =>
        reject(new Error('Format logo tidak didukung. Gunakan PNG, JPG, WebP, atau SVG.'));
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  open,
  defaultAuthor,
  unitSystemLabel,
  reportData,
  onClose,
  onExportSuccess,
}) => {
  const [branding, setBranding] = useState<PdfReportBranding>(() =>
    loadSavedBranding(defaultAuthor)
  );
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoProcessing, setLogoProcessing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [previewPage, setPreviewPage] = useState<1 | 2 | 'all'>(1);
  const [previewScale, setPreviewScale] = useState(0.66);
  const [snapshotDate, setSnapshotDate] = useState<Date>(() => new Date());

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const captureStageRef = useRef<HTMLDivElement | null>(null);

  const activePaperKey: ReportPaperSize = branding.paperSize || 'a4';
  const activeOrientation: ReportPaperOrientation = branding.paperOrientation || 'portrait';
  const paperSpec = REPORT_PAPER_MM[activePaperKey] || REPORT_PAPER_MM.a4;
  const pageWidthMm = activeOrientation === 'landscape' ? paperSpec.height : paperSpec.width;
  const pageHeightMm = activeOrientation === 'landscape' ? paperSpec.width : paperSpec.height;

  // Refresh report timestamp when modal opens
  useEffect(() => {
    if (open) {
      setSnapshotDate(new Date());
      setExportError(null);
    }
  }, [open]);

  // Synchronize dynamic @page size & orientation for native browser print
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const styleId = 'gbl-dynamic-page-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: ${pageWidthMm}mm ${pageHeightMm}mm; margin: 8mm; } }`;
    return () => {
      const existing = document.getElementById(styleId);
      if (existing) existing.remove();
    };
  }, [open, pageWidthMm, pageHeightMm]);

  // Keep live technical report preview neatly scaled to fit the right preview column
  useEffect(() => {
    if (!open) return;
    const el = previewContainerRef.current;
    if (!el) return;

    const updateScale = () => {
      const availW = Math.max(260, el.clientWidth - 40);
      const next = Math.min(0.86, Math.max(0.32, availW / 794));
      setPreviewScale(next);
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  const fullReportData: PdfReportData = useMemo(
    () => ({
      ...reportData,
      branding,
    }),
    [reportData, branding]
  );

  const handleSelectTheme = (themeId: PdfThemeId) => {
    setBranding((prev) => ({ ...prev, themeId }));
  };

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return;
    setLogoError(null);
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Ukuran berkas logo melebihi batas 2 MB.');
      return;
    }
    setLogoProcessing(true);
    try {
      const { dataUrl, aspectRatio } = await normalizeLogoToPng(file);
      setBranding((prev) => ({
        ...prev,
        logoDataUrl: dataUrl,
        logoAspectRatio: aspectRatio,
      }));
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal memuat logo proyek.');
    } finally {
      setLogoProcessing(false);
    }
  };

  const handleResetDefaults = () => {
    setLogoError(null);
    setExportError(null);
    setBranding({
      themeId: 'emerald',
      customPrimaryHex: '#1F5C46',
      projectTitle: '',
      clientName: '',
      preparedBy: defaultAuthor,
      logoDataUrl: null,
      logoAspectRatio: 1,
      includeRecommendations: true,
      includeSiteClimate: true,
      paperSize: 'a4',
      paperOrientation: 'portrait',
    });
  };

  const handleExportPdf = async () => {
    if (exporting || logoProcessing) return;

    saveBrandingLocally(branding);
    setExporting(true);
    setExportError(null);

    try {
      const stageEl = captureStageRef.current;
      let fileName: string;
      if (stageEl) {
        fileName = await exportReportElementToPdf(stageEl, fullReportData);
      } else {
        fileName = exportGreenBuildingPdfFallback(fullReportData);
      }
      onExportSuccess(fileName);
      onClose();
    } catch (err) {
      try {
        const fallbackName = exportGreenBuildingPdfFallback(fullReportData);
        onExportSuccess(fallbackName);
        onClose();
      } catch {
        setExportError(
          err instanceof Error
            ? `Gagal merender laporan PDF: ${err.message}`
            : 'Gagal merender laporan PDF. Silakan coba lagi.'
        );
      }
    } finally {
      setExporting(false);
    }
  };

  const pageCount = previewPage === 'all' ? 2 : 1;
  const scaledW = Math.round(794 * previewScale);
  const scaledH = Math.round((pageCount * 1123 + (pageCount === 2 ? 24 : 0)) * previewScale);

  return (
    <UnifiedExportModal
      open={open}
      title="Dokumen Analisis OTTV, RTTV & IKE"
      ariaLabel="Pratinjau dan Ekspor Dokumen Analisis Bangunan Hijau"
      subtitle={
        <>
          <span>{paperSpec.label}</span>
          <span>·</span>
          <span>{activeOrientation === 'portrait' ? 'Vertikal' : 'Horizontal'}</span>
          <span>·</span>
          <span>Satuan {unitSystemLabel}</span>
        </>
      }
      exporting={exporting}
      exportLabel="Ekspor PDF"
      exportProgressLabel="Merender PDF..."
      exportDisabled={logoProcessing}
      onExport={() => {
        void handleExportPdf();
      }}
      onClose={onClose}
      sidebarContent={
        <>
          {exportError && (
            <div className="p-3 rounded-2xl bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-200">
              {exportError}
            </div>
          )}

          {/* 1. Format Kertas (Orientasi & Ukuran Kertas) */}
          <div className="rounded-2xl bg-white/75 dark:bg-[#13221B]/75 border border-slate-200/60 dark:border-white/10 p-4 shadow-xs space-y-3.5">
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
                {pageWidthMm} × {pageHeightMm} mm
              </span>
            </div>

            {/* Orientasi */}
            <div className="space-y-1.5">
              <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300">
                Orientasi Kertas
              </p>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-black/30 border border-slate-200/60 dark:border-white/10">
                <button
                  type="button"
                  onClick={() =>
                    setBranding((prev) => ({ ...prev, paperOrientation: 'portrait' }))
                  }
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    activeOrientation === 'portrait'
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
                    setBranding((prev) => ({ ...prev, paperOrientation: 'landscape' }))
                  }
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    activeOrientation === 'landscape'
                      ? 'bg-emerald-800 dark:bg-emerald-500 text-white dark:text-[#041A12] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <RectangleHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Horizontal</span>
                </button>
              </div>
            </div>

            {/* Ukuran Kertas */}
            <div className="space-y-1.5">
              <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300">
                Ukuran Kertas
              </p>
              <div className="space-y-1.5">
                {(['a4', 'f4', 'a3'] as ReportPaperSize[]).map((sizeKey) => {
                  const spec = REPORT_PAPER_MM[sizeKey];
                  const active = activePaperKey === sizeKey;
                  return (
                    <button
                      key={sizeKey}
                      type="button"
                      onClick={() => setBranding((prev) => ({ ...prev, paperSize: sizeKey }))}
                      className={`w-full text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-700/50 dark:border-emerald-400/50 text-emerald-950 dark:text-emerald-100 shadow-xs'
                          : 'bg-white/80 dark:bg-[#0F1B16]/70 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-emerald-600/35'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold leading-tight">{spec.label}</p>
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

          {/* 2. Tema Warna Laporan */}
          <div className="rounded-2xl bg-white/75 dark:bg-[#13221B]/75 border border-slate-200/60 dark:border-white/10 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <Palette
                className="w-4 h-4 text-emerald-800 dark:text-emerald-300"
                strokeWidth={1.75}
              />
              <span className="text-xs font-semibold text-slate-900 dark:text-emerald-50">
                Tema Warna Laporan
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {PDF_THEME_PRESETS.map((preset) => {
                const selected = branding.themeId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectTheme(preset.id)}
                    className={`px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-700/60 dark:border-emerald-400/60 bg-emerald-50/90 dark:bg-emerald-950/45'
                        : 'border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-[#0F1B16]/70 hover:border-emerald-600/40'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center border border-black/10"
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected && <Check className="w-2.5 h-2.5 text-white" />}
                    </span>
                    <span className="text-[11px] font-medium text-slate-800 dark:text-emerald-50 truncate">
                      {preset.name}
                    </span>
                  </button>
                );
              })}

              {/* Custom Color */}
              <div
                onClick={() => handleSelectTheme('custom')}
                className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-2 transition-colors cursor-pointer ${
                  branding.themeId === 'custom'
                    ? 'border-emerald-700/60 dark:border-emerald-400/60 bg-emerald-50/90 dark:bg-emerald-950/45'
                    : 'border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-[#0F1B16]/70 hover:border-emerald-600/40'
                }`}
              >
                <input
                  type="color"
                  aria-label="Pilih warna kustom PDF"
                  value={branding.customPrimaryHex || '#1F5C46'}
                  onChange={(e) =>
                    setBranding((prev) => ({
                      ...prev,
                      themeId: 'custom',
                      customPrimaryHex: e.target.value.toUpperCase(),
                    }))
                  }
                  className="w-5 h-5 rounded-full border-0 bg-transparent p-0 cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-slate-800 dark:text-emerald-50 leading-tight">
                    Kustom
                  </span>
                  <span className="block text-[9.5px] font-mono-data text-slate-500 dark:text-slate-400">
                    {(branding.customPrimaryHex || '#1F5C46').toUpperCase()}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Identitas Proyek & Penyusun */}
          <div className="rounded-2xl bg-white/75 dark:bg-[#13221B]/75 border border-slate-200/60 dark:border-white/10 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <FileText
                className="w-4 h-4 text-emerald-800 dark:text-emerald-300"
                strokeWidth={1.75}
              />
              <span className="text-xs font-semibold text-slate-900 dark:text-emerald-50">
                Identitas Proyek &amp; Penyusun
              </span>
            </div>

            <div>
              <label
                htmlFor="pdf-project-title"
                className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Judul Proyek
              </label>
              <input
                id="pdf-project-title"
                type="text"
                maxLength={90}
                value={branding.projectTitle || ''}
                onChange={(e) =>
                  setBranding((prev) => ({ ...prev, projectTitle: e.target.value }))
                }
                placeholder="Menara Perkantoran Hijau Semarang"
                className="w-full px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#0F1B16] border border-slate-200/80 dark:border-white/15 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label
                htmlFor="pdf-client-name"
                className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Klien / Lokasi Bangunan
              </label>
              <input
                id="pdf-client-name"
                type="text"
                maxLength={80}
                value={branding.clientName || ''}
                onChange={(e) =>
                  setBranding((prev) => ({ ...prev, clientName: e.target.value }))
                }
                placeholder="PT Nusantara Properti · Jawa Tengah"
                className="w-full px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#0F1B16] border border-slate-200/80 dark:border-white/15 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label
                htmlFor="pdf-prepared-by"
                className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Disusun Oleh / Studio
              </label>
              <input
                id="pdf-prepared-by"
                type="text"
                maxLength={80}
                value={branding.preparedBy || ''}
                onChange={(e) =>
                  setBranding((prev) => ({ ...prev, preparedBy: e.target.value }))
                }
                placeholder={defaultAuthor}
                className="w-full px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#0F1B16] border border-slate-200/80 dark:border-white/15 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          {/* 4. Logo Proyek / Biro */}
          <div className="rounded-2xl bg-white/75 dark:bg-[#13221B]/75 border border-slate-200/60 dark:border-white/10 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2
                  className="w-4 h-4 text-emerald-800 dark:text-emerald-300"
                  strokeWidth={1.75}
                />
                <span className="text-xs font-semibold text-slate-900 dark:text-emerald-50">
                  Logo Proyek / Biro
                </span>
              </div>
              {branding.logoDataUrl && (
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() =>
                    setBranding((prev) => ({
                      ...prev,
                      logoDataUrl: null,
                      logoAspectRatio: 1,
                    }))
                  }
                  className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Hapus
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={(e) => {
                void handleLogoFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="hidden"
            />

            {branding.logoDataUrl ? (
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0F1B16] border border-slate-200/70 dark:border-white/10 flex items-center gap-3">
                <LoadingImage
                  src={branding.logoDataUrl}
                  alt="Logo terunggah"
                  loading="lazy"
                  decoding="async"
                  className="w-11 h-11 object-contain rounded-lg border border-slate-100 dark:border-white/10"
                />
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                    Logo terpasang
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Tampil pada kop laporan.
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Format PNG, JPG, WebP, atau SVG
              </p>
            )}

            <button
              type="button"
              disabled={logoProcessing || exporting}
              onClick={() => fileInputRef.current?.click()}
              className="w-full px-3.5 py-2 rounded-xl border border-dashed border-emerald-700/35 dark:border-emerald-400/35 bg-emerald-50/50 dark:bg-emerald-950/30 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
            >
              <ImagePlus className="w-4 h-4" />
              <span>
                {logoProcessing
                  ? 'Memproses...'
                  : branding.logoDataUrl
                    ? 'Ganti Logo'
                    : 'Unggah Logo'}
              </span>
            </button>

            {logoError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400">{logoError}</p>
            )}
          </div>

          {/* 5. Bagian Tambahan Laporan & Reset */}
          <div className="rounded-2xl bg-white/75 dark:bg-[#13221B]/75 border border-slate-200/60 dark:border-white/10 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal
                className="w-4 h-4 text-emerald-800 dark:text-emerald-300"
                strokeWidth={1.75}
              />
              <span className="text-xs font-semibold text-slate-900 dark:text-emerald-50">
                Bagian Laporan
              </span>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={branding.includeRecommendations !== false}
                onChange={(e) =>
                  setBranding((prev) => ({
                    ...prev,
                    includeRecommendations: e.target.checked,
                  }))
                }
                className="rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
              />
              <span>Sertakan rekomendasi optimasi desain</span>
            </label>

            {reportData.siteClimate && (
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={branding.includeSiteClimate !== false}
                  onChange={(e) =>
                    setBranding((prev) => ({
                      ...prev,
                      includeSiteClimate: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
                />
                <span>Metadata iklim tapak · {reportData.siteClimate.locationName}</span>
              </label>
            )}

            <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
              <span>Pengaturan tersimpan otomatis</span>
              <button
                type="button"
                disabled={exporting}
                onClick={handleResetDefaults}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </>
      }
      previewToolbar={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 1, label: 'Hal. 1 · OTTV' },
                { key: 2, label: 'Hal. 2 · RTTV & IKE' },
                { key: 'all', label: 'Semua Halaman' },
              ] as const
            ).map((tab) => (
              <button
                key={String(tab.key)}
                type="button"
                onClick={() => setPreviewPage(tab.key)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  previewPage === tab.key
                    ? 'bg-emerald-800 dark:bg-emerald-500 text-white dark:text-[#041A12] shadow-xs'
                    : 'bg-white/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10 hover:text-emerald-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-[11px] font-mono-data text-slate-500 dark:text-slate-400">
            {paperSpec.label} · {pageWidthMm}×{pageHeightMm} mm ·{' '}
            {activeOrientation === 'portrait' ? 'Vertikal' : 'Horizontal'}
          </span>
        </div>
      }
      previewContent={
        <div
          ref={previewContainerRef}
          className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-7 flex justify-center items-start"
        >
          <div
            style={{
              width: `${scaledW}px`,
              height: `${scaledH}px`,
              position: 'relative',
            }}
          >
            <div
              className="origin-top-left shadow-[0_20px_50px_-15px_rgba(15,23,42,0.16)] rounded-sm overflow-hidden"
              style={{
                width: '794px',
                transform: `scale(${previewScale})`,
              }}
            >
              <PdfReportDocument
                data={fullReportData}
                visiblePages={previewPage}
                generatedAt={snapshotDate}
              />
            </div>
          </div>
        </div>
      }
      extraPortalContent={
        <div
          aria-hidden="true"
          className="no-print fixed -left-[12000px] top-0 pointer-events-none select-none"
        >
          <div ref={captureStageRef}>
            <PdfReportDocument
              data={fullReportData}
              visiblePages="all"
              generatedAt={snapshotDate}
            />
          </div>
        </div>
      }
      printPortalContent={
        <div className="unified-export-print-sheet" aria-hidden="true">
          <PdfReportDocument
            data={fullReportData}
            visiblePages="all"
            generatedAt={snapshotDate}
          />
        </div>
      }
    />
  );
};
