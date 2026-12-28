import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, Lightbulb, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { LabModule } from './GreenBuildingLab';

export interface TourStep {
  id: string;
  target: string;
  module?: LabModule;
  badge: string;
  title: string;
  description: string;
  tip: string;
}

export const LAB_TOUR_STEPS: TourStep[] = [
  {
    id: 'module',
    target: 'lab-modules',
    module: 'ottv',
    badge: 'Modul',
    title: 'Pilih modul',
    description: 'OTTV, RTTV, IKE, Thermal, PLTS, Karbon, atau Daylight.',
    tip: '',
  },
  {
    id: 'units',
    target: 'lab-units',
    module: 'ottv',
    badge: 'Satuan',
    title: 'Pilih satuan',
    description: 'Metrik untuk m² dan W/m², atau Imperial bila perlu.',
    tip: '',
  },
  {
    id: 'climate',
    target: 'lab-climate',
    module: 'ottv',
    badge: 'Lokasi',
    title: 'Tentukan lokasi & iklim',
    description: 'Klik peta atau cari kota, lalu ambil iklimnya.',
    tip: '',
  },
  {
    id: 'input',
    target: 'ottv-facade-card',
    module: 'ottv',
    badge: 'Data bangunan',
    title: 'Isi data bangunan',
    description: 'Lengkapi selubung: arah, luas, kaca, dinding, dan peneduh.',
    tip: '',
  },
  {
    id: 'results',
    target: 'ottv-results',
    module: 'ottv',
    badge: 'Hasil',
    title: 'Lihat hasil & SNI',
    description: 'Cek nilai hasil dan apakah sudah lulus batas SNI.',
    tip: '',
  },
  {
    id: 'rab',
    target: 'lab-rab',
    module: 'ottv',
    badge: 'RAB',
    title: 'Hitung RAB bila perlu',
    description: 'Buka RAB untuk estimasi biaya selubung.',
    tip: '',
  },
  {
    id: 'save',
    target: 'lab-save',
    module: 'ottv',
    badge: 'Simpan',
    title: 'Simpan & sinkron',
    description: 'Masuk akun, lalu Simpan agar data tersinkron antarperangkat.',
    tip: '',
  },
  {
    id: 'export',
    target: 'lab-export',
    module: 'ottv',
    badge: 'Ekspor',
    title: 'Ekspor hasil',
    description: 'Unduh hasil sebagai Cetak, CSV, Excel, atau PDF.',
    tip: '',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface LabTourOverlayProps {
  open: boolean;
  activeModule: LabModule;
  onChangeModule: (mod: LabModule) => void;
  onClose: () => void;
}

export const LabTourOverlay: React.FC<LabTourOverlayProps> = ({
  open,
  activeModule,
  onChangeModule,
  onClose,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  const step = LAB_TOUR_STEPS[stepIndex] || LAB_TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === LAB_TOUR_STEPS.length - 1;

  // Reset to step 0 when opened
  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  // Ensure the required calculator module is active for the current step
  useEffect(() => {
    if (!open) return;
    if (step.module && step.module !== activeModule) {
      onChangeModule(step.module);
    }
  }, [open, step.module, activeModule, onChangeModule]);

  const measureTarget = useCallback(
    (shouldScroll: boolean) => {
      if (!open) return;
      const el = document.querySelector(`[data-tour="${step.target}"]`) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }

      if (shouldScroll) {
        const raw = el.getBoundingClientRect();
        const topOffset = 88;
        const targetScrollY = Math.max(0, window.scrollY + raw.top - topOffset);
        window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
      }

      const b = el.getBoundingClientRect();
      const pad = 8;
      // Clamp height if element is taller than viewport so spotlight remains clean
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const clampedTop = Math.max(68, b.top - pad);
      const clampedBottom = Math.min(vh - 16, b.bottom + pad);
      const clampedLeft = Math.max(8, b.left - pad);
      const clampedRight = Math.min(vw - 8, b.right + pad);

      setRect({
        top: clampedTop,
        left: clampedLeft,
        width: Math.max(40, clampedRight - clampedLeft),
        height: Math.max(40, clampedBottom - clampedTop),
      });
    },
    [open, step.target]
  );

  // Measure on step change (with short delay to allow AnimatePresence module switch)
  useEffect(() => {
    if (!open) return;
    const t1 = window.setTimeout(() => measureTarget(true), 240);
    const t2 = window.setTimeout(() => measureTarget(false), 580);

    const handleReposition = () => measureTarget(false);
    window.addEventListener('scroll', handleReposition, { passive: true });
    window.addEventListener('resize', handleReposition);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('scroll', handleReposition);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open, stepIndex, activeModule, measureTarget]);

  // Keyboard navigation (Escape, ArrowRight, ArrowLeft)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        if (isLast) onClose();
        else setStepIndex((i) => Math.min(LAB_TOUR_STEPS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isLast, onClose]);

  if (!open) return null;

  // Smart popover card positioning: place below spotlight, above spotlight, or docked bottom-right
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const cardWidth = Math.min(410, vw - 24);
  const estimatedCardHeight = 210;

  const dockBottom = vw < 768 ? 96 : 20;
  let popoverStyle: React.CSSProperties = {
    bottom: dockBottom,
    right: vw < 768 ? 12 : 20,
    width: cardWidth,
  };

  if (rect) {
    const spaceBelow = vh - (rect.top + rect.height);
    const spaceAbove = rect.top - 64;
    const preferredLeft = Math.min(
      Math.max(12, rect.left + rect.width / 2 - cardWidth / 2),
      vw - cardWidth - 12
    );

    if (spaceBelow >= estimatedCardHeight + 16) {
      popoverStyle = {
        top: rect.top + rect.height + 14,
        left: preferredLeft,
        width: cardWidth,
      };
    } else if (spaceAbove >= estimatedCardHeight + 16) {
      popoverStyle = {
        bottom: vh - rect.top + 14,
        left: preferredLeft,
        width: cardWidth,
      };
    } else {
      // Spotlight fills most of viewport height -> dock cleanly at bottom-right
      popoverStyle = {
        bottom: dockBottom,
        right: vw < 768 ? 12 : 20,
        width: cardWidth,
      };
    }
  }

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[90] pointer-events-none"
        role="dialog"
        aria-modal="true"
        aria-label="Panduan Lab"
      >
        {/* 4-Panel Spotlight Backdrop (leaves highlighted area bright & crisp) */}
        {rect ? (
          <>
            <div
              onClick={onClose}
              className="fixed left-0 right-0 top-0 bg-black/62 pointer-events-auto transition-opacity duration-200"
              style={{ height: Math.max(0, rect.top) }}
            />
            <div
              onClick={onClose}
              className="fixed left-0 right-0 bottom-0 bg-black/62 pointer-events-auto transition-opacity duration-200"
              style={{ top: rect.top + rect.height }}
            />
            <div
              onClick={onClose}
              className="fixed left-0 bg-black/62 pointer-events-auto transition-opacity duration-200"
              style={{
                top: rect.top,
                height: rect.height,
                width: Math.max(0, rect.left),
              }}
            />
            <div
              onClick={onClose}
              className="fixed right-0 bg-black/62 pointer-events-auto transition-opacity duration-200"
              style={{
                top: rect.top,
                height: rect.height,
                left: rect.left + rect.width,
              }}
            />
            {/* Illuminated Focus Frame */}
            <div
              className="fixed rounded-xl ring-2 ring-[#34D399] shadow-[0_0_0_4px_rgba(31,92,70,0.28)] pointer-events-none transition-opacity duration-200"
              style={{
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
              }}
            />
          </>
        ) : (
          <div
            onClick={onClose}
            className="fixed inset-0 bg-black/62 pointer-events-auto"
          />
        )}

        {/* Interactive Guide Popover Card */}
        <motion.div
          key={step.id}
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.98 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          style={popoverStyle}
          className="fixed z-[95] pointer-events-auto max-h-[calc(100dvh-120px)] overflow-y-auto rounded-2xl border border-[#DFDDD6] dark:border-[#2A352F] bg-white dark:bg-[#141A17] shadow-2xl overflow-hidden"
        >
          {/* Thin top progress bar */}
          <div className="h-1 w-full bg-[#ECEAE3] dark:bg-[#1E2722]">
            <div
              className="h-full bg-[#1F5C46] dark:bg-[#34D399] transition-all duration-300"
              style={{ width: `${((stepIndex + 1) / LAB_TOUR_STEPS.length) * 100}%` }}
            />
          </div>

          <div className="p-4 space-y-3">
            {/* Header row */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                  <Compass className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Langkah {stepIndex + 1} / {LAB_TOUR_STEPS.length} · {step.badge}
                  </span>
                </div>
                <h2 className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug">
                  {step.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Lewati panduan"
                className="p-1.5 rounded-lg text-[#647068] hover:text-[#171B18] dark:hover:text-[#EEF1EF] hover:bg-[#F7F6F3] dark:hover:bg-[#1E2722] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body explanation */}
            <p className="text-xs sm:text-[13px] text-[#424D46] dark:text-[#B9C4BD] leading-relaxed">
              {step.description}
            </p>

            {/* Step Dots & Controls */}
            <div className="pt-2 border-t border-[#ECEAE3] dark:border-[#222B26] flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {LAB_TOUR_STEPS.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Ke langkah ${idx + 1}`}
                    onClick={() => setStepIndex(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === stepIndex
                        ? 'w-5 bg-[#1F5C46] dark:bg-[#34D399]'
                        : 'w-1.5 bg-[#D4D1C7] dark:bg-[#2F3B34] hover:bg-[#9CA59F]'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isFirst}
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-default"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali</span>
                </button>
                {!isLast && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-2 py-1.5 text-xs text-[#647068] dark:text-[#8E9B93] cursor-pointer"
                  >
                    Lewati
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (isLast) onClose();
                    else setStepIndex((i) => Math.min(LAB_TOUR_STEPS.length - 1, i + 1));
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isLast ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Selesai</span>
                    </>
                  ) : (
                    <>
                      <span>Berikutnya</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
