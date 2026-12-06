import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  FileDown,
  FileText,
  ImagePlus,
  Loader2,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  exportGreenBuildingPdfFallback,
  exportReportElementToPdf,
  PDF_THEME_PRESETS,
  type PdfReportBranding,
  type PdfReportData,
  type PdfThemeId,
} from '../utils/exportPdfReport';
import { PdfReportDocument } from './PdfReportDocument';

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
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw =
      window.localStorage.getItem(PDF_BRANDING_STORAGE_KEY) ||
      window.localStorage.getItem('gbl_pdf_branding_v1');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PdfReportBranding>;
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
  const [previewScale, setPreviewScale] = useState(0.62);
  const [snapshotDate, setSnapshotDate] = useState<Date>(() => new Date());

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const captureStageRef = useRef<HTMLDivElement | null>(null);

  // Refresh report timestamp when modal opens
  useEffect(() => {
    if (open) {
      setSnapshotDate(new Date());
      setExportError(null);
    }
  }, [open]);

  // Close on Escape and lock body scroll while fullscreen modal is open
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exporting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, exporting, onClose]);

  // Keep live A4 preview neatly scaled to fit the right preview column without horizontal clipping
  useEffect(() => {
    if (!open) return;
    const el = previewContainerRef.current;
    if (!el) return;

    const updateScale = () => {
      const availW = Math.max(260, el.clientWidth - 36);
      const next = Math.min(0.82, Math.max(0.32, availW / 794));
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

  if (!open) return null;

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
    });
  };

  const handleExportPdf = async (e: React.FormEvent) => {
    e.preventDefault();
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
      // Resilient fallback to vector jsPDF if canvas capture encounters browser security/memory issues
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

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="no-print pdf-export-modal-chrome fixed inset-0 z-[99999] w-screen h-screen overflow-hidden flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-config-modal-title"
      onClick={() => {
        if (!exporting) onClose();
      }}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] rounded-[28px] border border-white/60 dark:border-emerald-400/20 bg-white/90 dark:bg-[#141A17]/95 backdrop-blur-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#ECEAE3] dark:border-[#222B26] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <FileText className="w-4 h-4 text-[#1F5C46] dark:text-[#34D399] shrink-0" />
            <div className="min-w-0">
              <h2
                id="pdf-config-modal-title"
                className="font-serif-display text-base font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate"
              >
                Dokumen Analisis OTTV, RTTV &amp; IKE
              </h2>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate">
                Format A4 · Satuan {unitSystemLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            aria-label="Tutup konfigurasi PDF"
            className="w-8 h-8 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] flex items-center justify-center text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-Column Body: Left Controls + Right Live A4 Preview */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT: CONFIGURATION FORM */}
          <form
            onSubmit={handleExportPdf}
            className="w-full lg:w-[375px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#ECEAE3] dark:border-[#222B26] flex flex-col min-h-0"
          >
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* 1. Theme Color Presets */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  1. Tema Warna Laporan
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {PDF_THEME_PRESETS.map((preset) => {
                    const selected = branding.themeId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectTheme(preset.id)}
                        className={`px-2.5 py-2 rounded-lg border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821]'
                            : 'border-[#DFDDD6] dark:border-[#242D28] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46]/50'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-sm shrink-0 flex items-center justify-center border border-black/10"
                          style={{ backgroundColor: preset.hex }}
                        >
                          {selected && <Check className="w-2.5 h-2.5 text-white" />}
                        </span>
                        <span className="text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] truncate">
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}

                  {/* Custom Hex Picker */}
                  <div
                    onClick={() => handleSelectTheme('custom')}
                    className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-2 transition-colors cursor-pointer ${
                      branding.themeId === 'custom'
                        ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821]'
                        : 'border-[#DFDDD6] dark:border-[#242D28] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46]/50'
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
                      className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="block text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] leading-tight">
                        Kustom
                      </span>
                      <span className="block text-[9.5px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                        {(branding.customPrimaryHex || '#1F5C46').toUpperCase()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Project Identity */}
              <div className="space-y-3">
                <span className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  2. Identitas Proyek &amp; Penyusun
                </span>

                <div>
                  <label
                    htmlFor="pdf-project-title"
                    className="block text-[11px] font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1"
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
                    placeholder="cth. Menara Perkantoran Hijau Semarang"
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pdf-client-name"
                    className="block text-[11px] font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1"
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
                    placeholder="cth. PT Nusantara Properti · Jawa Tengah"
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pdf-prepared-by"
                    className="block text-[11px] font-medium text-[#515C55] dark:text-[#A4B0A9] mb-1"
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
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </div>
              </div>

              {/* 3. Studio / Project Logo Upload */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  3. Logo Proyek / Biro
                </span>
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

                <div className="flex items-center justify-between gap-2.5 p-3 rounded-xl border border-dashed border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-lg border border-[#DFDDD6] dark:border-[#242D28] bg-white flex items-center justify-center p-1 shrink-0">
                      {branding.logoDataUrl ? (
                        <img
                          src={branding.logoDataUrl}
                          alt="Logo terunggah"
                          loading="lazy"
                          decoding="async"
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <ImagePlus className="w-4 h-4 text-[#8A948D]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] truncate">
                        {branding.logoDataUrl ? 'Logo terpasang' : 'Unggah logo'}
                      </p>
                      <p className="text-[10px] text-[#647068] dark:text-[#8E9B93]">
                        PNG, JPG, WebP, SVG
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={logoProcessing || exporting}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {logoProcessing ? 'Memproses...' : branding.logoDataUrl ? 'Ganti' : 'Pilih'}
                    </button>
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
                        aria-label="Hapus logo proyek"
                        className="p-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-[#9E4A2A] dark:text-[#F09A79] hover:border-[#9E4A2A] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {logoError && (
                  <p className="text-[11px] text-[#9E4A2A] dark:text-[#F09A79]">{logoError}</p>
                )}
              </div>

              {/* 4. Report Sections */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  4. Bagian Tambahan Laporan
                </span>
                <label className="flex items-center gap-2.5 text-xs text-[#39433D] dark:text-[#C5D0C9] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={branding.includeRecommendations !== false}
                    onChange={(e) =>
                      setBranding((prev) => ({
                        ...prev,
                        includeRecommendations: e.target.checked,
                      }))
                    }
                    className="rounded border-[#D8D5CD] text-[#1F5C46] focus:ring-[#1F5C46]"
                  />
                  <span>Sertakan catatan &amp; rekomendasi optimasi desain</span>
                </label>
                {reportData.siteClimate && (
                  <label className="flex items-center gap-2.5 text-xs text-[#39433D] dark:text-[#C5D0C9] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={branding.includeSiteClimate !== false}
                      onChange={(e) =>
                        setBranding((prev) => ({
                          ...prev,
                          includeSiteClimate: e.target.checked,
                        }))
                      }
                      className="rounded border-[#D8D5CD] text-[#1F5C46] focus:ring-[#1F5C46]"
                    />
                    <span>
                      Sertakan metadata iklim tapak · {reportData.siteClimate.locationName}
                    </span>
                  </label>
                )}
              </div>

              {exportError && (
                <p className="text-xs text-[#9E4A2A] dark:text-[#F09A79]">{exportError}</p>
              )}
            </div>

            {/* Left Footer Actions */}
            <div className="px-5 py-3.5 border-t border-[#ECEAE3] dark:border-[#222B26] flex items-center justify-between gap-2 shrink-0 bg-[#FAF9F6] dark:bg-[#101613]">
              <button
                type="button"
                disabled={exporting}
                onClick={handleResetDefaults}
                className="px-2.5 py-2 rounded-lg text-xs font-medium text-[#647068] dark:text-[#8E9B93] hover:text-[#171B18] dark:hover:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={onClose}
                  className="px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={logoProcessing || exporting}
                  className="px-4 py-2 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {exporting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Merender PDF...</span>
                    </>
                  ) : (
                    <>
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Unduh PDF</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* RIGHT: LIVE SCALED A4 TECHNICAL REPORT PREVIEW */}
          <div className="flex-1 min-w-0 flex flex-col bg-[#EAE8E1] dark:bg-[#0B0F0D] min-h-[340px]">
            {/* Preview Toolbar */}
            <div className="px-5 py-2.5 border-b border-[#DFDDD6] dark:border-[#202924] bg-[#F7F6F3] dark:bg-[#121815] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] font-medium text-[#515C55] dark:text-[#A4B0A9]">
                Pratinjau Cetak A4
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#E6E4DD] dark:bg-[#1A221E]">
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
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      previewPage === tab.key
                        ? 'bg-white dark:bg-[#141A17] text-[#171B18] dark:text-[#EEF1EF] shadow-xs'
                        : 'text-[#647068] dark:text-[#8E9B93] hover:text-[#171B18] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Drafting Table Surface */}
            <div
              ref={previewContainerRef}
              className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 flex justify-center items-start"
            >
              <div
                style={{
                  width: `${scaledW}px`,
                  height: `${scaledH}px`,
                  position: 'relative',
                }}
              >
                <div
                  className="origin-top-left shadow-lg"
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
          </div>
        </div>
      </div>

      {/* Off-screen native 1:1 (794px A4) capture stage for crisp 2x html2canvas -> jsPDF export */}
      <div
        aria-hidden="true"
        className="fixed -left-[12000px] top-0 pointer-events-none select-none"
      >
        <div ref={captureStageRef}>
          <PdfReportDocument
            data={fullReportData}
            visiblePages="all"
            generatedAt={snapshotDate}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};
