import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Download, FileText, Loader2, X } from 'lucide-react';

export interface UnifiedExportModalProps {
  open: boolean;
  title: string;
  subtitle?: React.ReactNode;
  ariaLabel?: string;
  exporting?: boolean;
  exportLabel?: string;
  exportProgressLabel?: string;
  exportDisabled?: boolean;
  onExport: () => void;
  onClose: () => void;
  sidebarContent: React.ReactNode;
  previewToolbar?: React.ReactNode;
  previewContent: React.ReactNode;
  printPortalContent?: React.ReactNode;
  extraPortalContent?: React.ReactNode;
  bodyClassName?: string;
}

export const UnifiedExportModal: React.FC<UnifiedExportModalProps> = ({
  open,
  title,
  subtitle,
  ariaLabel,
  exporting = false,
  exportLabel = 'Ekspor PDF',
  exportProgressLabel = 'Menyiapkan PDF...',
  exportDisabled = false,
  onExport,
  onClose,
  sidebarContent,
  previewToolbar,
  previewContent,
  printPortalContent,
  extraPortalContent,
  bodyClassName,
}) => {
  const prefersReducedMotion = useReducedMotion();

  // Lock body scroll, toggle print-isolation body classes, and support Escape key
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('unified-export-modal-open');
    if (bodyClassName) {
      document.body.classList.add(bodyClassName);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove('unified-export-modal-open');
      if (bodyClassName) {
        document.body.classList.remove(bodyClassName);
      }
    };
  }, [open, exporting, onClose, bodyClassName]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="unified-export-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel || title}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => {
              if (!exporting) onClose();
            }}
            className="no-print unified-export-modal-chrome rab-pdf-modal-chrome fixed inset-0 z-[99999] w-screen h-screen overflow-hidden bg-slate-900/45 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 md:p-6"
          >
            <motion.div
              key="unified-export-panel"
              initial={
                prefersReducedMotion
                  ? { opacity: 1, scale: 1, y: 0 }
                  : { opacity: 0, scale: 0.97, y: 10 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0, scale: 1, y: 0 }
                  : { opacity: 0, scale: 0.97, y: 10 }
              }
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[1440px] h-[94vh] rounded-[28px] bg-white/80 dark:bg-[#0F1C16]/90 backdrop-blur-2xl border border-white/80 dark:border-emerald-400/20 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.18)] flex flex-col overflow-hidden"
            >
              {/* UNIFIED CURVED GLASS MODAL HEADER — SINGLE PRIMARY "EKSPOR PDF" PILL + CLOSE X */}
              <div className="px-5 sm:px-7 py-4 bg-white/65 dark:bg-[#0C1712]/75 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-800/10 dark:bg-emerald-400/15 border border-emerald-700/15 dark:border-emerald-400/20 flex items-center justify-center shrink-0">
                    <FileText
                      className="w-5 h-5 text-emerald-800 dark:text-emerald-300"
                      strokeWidth={1.75}
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-serif-display text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-emerald-50 truncate">
                      {title}
                    </h2>
                    {subtitle && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-2 mt-0.5">
                        {subtitle}
                      </div>
                    )}
                  </div>
                </div>

                {/* ONLY 1 PRIMARY ACTION PILL ("Ekspor PDF") + CLOSE BUTTON */}
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={onExport}
                    disabled={exporting || exportDisabled}
                    className="rounded-full bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#041A12] font-medium px-6 py-2.5 shadow-sm text-xs inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {exporting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>{exporting ? exportProgressLabel : exportLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={exporting}
                    aria-label="Tutup jendela ekspor PDF"
                    className="w-9 h-9 rounded-full bg-white/80 hover:bg-slate-200/80 dark:bg-white/10 dark:hover:bg-white/15 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* UNIFIED 2-COLUMN BODY: LEFT GLASS CONTROLS SIDEBAR + RIGHT LIVE PREVIEW */}
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
                <aside className="no-print lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200/70 dark:border-white/10 bg-white/45 dark:bg-[#0D1813]/55 overflow-y-auto p-5 space-y-4">
                  {sidebarContent}
                </aside>

                <div className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 bg-slate-100/70 dark:bg-[#09110E]">
                  {previewToolbar && (
                    <div className="no-print px-5 py-3 bg-white/60 dark:bg-[#0E1914]/75 border-b border-slate-200/60 dark:border-white/10 shrink-0">
                      {previewToolbar}
                    </div>
                  )}
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    {previewContent}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Off-screen capture stages or helper portals */}
      {open && extraPortalContent}

      {/* Dedicated clean @media print portal (outside modal chrome) */}
      {open && printPortalContent}
    </>,
    document.body
  );
};

export default UnifiedExportModal;
