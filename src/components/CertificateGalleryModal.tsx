import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileBadge2,
  ImagePlus,
  Loader2,
  Save,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  CERTIFICATE_DEFINITIONS,
  compressCertificateImage,
  persistCertificateRecord,
  removeCertificateEvidence,
  type CertificateLoadStatus,
  type CertificateRecord,
  type CertificateSlotId,
} from '../utils/certificateStore';

export interface CertificateGalleryModalProps {
  open: boolean;
  initialMode: 'preview' | 'manage';
  initialCertId: CertificateSlotId;
  certificates: Record<CertificateSlotId, CertificateRecord>;
  certificateStatus?: Record<CertificateSlotId, CertificateLoadStatus>;
  onRetryCertificate?: (certId: CertificateSlotId) => void;
  isAdmin: boolean;
  adminEmail: string | null;
  onUpdateCertificates: (next: Record<CertificateSlotId, CertificateRecord>) => void;
  onNotify?: (title: string, message: string) => void;
  onClose: () => void;
}

interface SlotDraft {
  title: string;
  registrationNumber: string;
  imageUrl: string;
}

export const CertificateGalleryModal: React.FC<CertificateGalleryModalProps> = ({
  open,
  initialMode,
  initialCertId,
  certificates,
  certificateStatus,
  onRetryCertificate,
  isAdmin,
  adminEmail,
  onUpdateCertificates,
  onNotify,
  onClose,
}) => {
  const [mode, setMode] = useState<'preview' | 'manage'>(
    initialMode === 'manage' && isAdmin ? 'manage' : 'preview'
  );
  const [activeId, setActiveId] = useState<CertificateSlotId>(initialCertId);
  const [zoomed, setZoomed] = useState(false);

  const [drafts, setDrafts] = useState<Record<CertificateSlotId, SlotDraft>>(() => {
    const init = {} as Record<CertificateSlotId, SlotDraft>;
    for (const def of CERTIFICATE_DEFINITIONS) {
      const c = certificates[def.id];
      init[def.id] = {
        title: c.title,
        registrationNumber: c.registrationNumber,
        imageUrl: c.imageUrl,
      };
    }
    return init;
  });

  const [busySlot, setBusySlot] = useState<CertificateSlotId | null>(null);
  const [slotErrors, setSlotErrors] = useState<Partial<Record<CertificateSlotId, string>>>({});

  // Sync initial props when opened. `certificates` sengaja bukan dependensi:
  // dokumen yang masuk satu per satu saat preload tidak boleh me-reset draf
  // admin yang sedang diketik.
  const certificatesRef = React.useRef(certificates);
  certificatesRef.current = certificates;
  useEffect(() => {
    if (!open) return;
    setMode(initialMode === 'manage' && isAdmin ? 'manage' : 'preview');
    setActiveId(initialCertId);
    setZoomed(false);
    const nextDrafts = {} as Record<CertificateSlotId, SlotDraft>;
    for (const def of CERTIFICATE_DEFINITIONS) {
      const c = certificatesRef.current[def.id];
      nextDrafts[def.id] = {
        title: c.title,
        registrationNumber: c.registrationNumber,
        imageUrl: c.imageUrl,
      };
    }
    setDrafts(nextDrafts);
    setSlotErrors({});
  }, [open, initialMode, initialCertId, isAdmin]);

  // Dokumen yang baru selesai dimuat mengisi draf kosongnya saja.
  useEffect(() => {
    if (!open) return;
    setDrafts((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const def of CERTIFICATE_DEFINITIONS) {
        const c = certificates[def.id];
        if (c.imageUrl && !prev[def.id].imageUrl) {
          next[def.id] = {
            title: prev[def.id].title || c.title,
            registrationNumber: prev[def.id].registrationNumber || c.registrationNumber,
            imageUrl: c.imageUrl,
          };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [open, certificates]);

  // Keyboard navigation (Escape, Left, Right)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (mode !== 'preview') return;
      const idx = CERTIFICATE_DEFINITIONS.findIndex((d) => d.id === activeId);
      if (e.key === 'ArrowRight') {
        const nextIdx = (idx + 1) % CERTIFICATE_DEFINITIONS.length;
        setActiveId(CERTIFICATE_DEFINITIONS[nextIdx].id);
        setZoomed(false);
      } else if (e.key === 'ArrowLeft') {
        const prevIdx =
          (idx - 1 + CERTIFICATE_DEFINITIONS.length) % CERTIFICATE_DEFINITIONS.length;
        setActiveId(CERTIFICATE_DEFINITIONS[prevIdx].id);
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, mode, activeId, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const selectCertificate = (id: CertificateSlotId) => {
    setActiveId(id);
    setZoomed(false);
    // Dokumen yang dipilih menyela antrean preload agar tampil duluan.
    if (!certificates[id]?.imageUrl) onRetryCertificate?.(id);
  };

  const activeCert = certificates[activeId];
  const activeStatus: CertificateLoadStatus =
    certificateStatus?.[activeId] ?? (activeCert.imageUrl ? 'ready' : 'loading');
  const activeIndex = CERTIFICATE_DEFINITIONS.findIndex((d) => d.id === activeId);
  const uploadedCount = CERTIFICATE_DEFINITIONS.filter(
    (d) => Boolean(certificates[d.id]?.imageUrl)
  ).length;

  const handleFileSelect = async (slotId: CertificateSlotId, file: File) => {
    if (!isAdmin) return;
    setSlotErrors((prev) => ({ ...prev, [slotId]: undefined }));
    setBusySlot(slotId);
    try {
      const compressed = await compressCertificateImage(file);
      setDrafts((prev) => ({
        ...prev,
        [slotId]: {
          ...prev[slotId],
          imageUrl: compressed,
        },
      }));
    } catch (err) {
      setSlotErrors((prev) => ({
        ...prev,
        [slotId]: err instanceof Error ? err.message : 'Gagal memproses gambar sertifikat.',
      }));
    } finally {
      setBusySlot(null);
    }
  };

  const handleSaveSlot = async (slotId: CertificateSlotId) => {
    if (!isAdmin || !adminEmail) return;
    const draft = drafts[slotId];
    setSlotErrors((prev) => ({ ...prev, [slotId]: undefined }));
    setBusySlot(slotId);
    try {
      const updatedMap = await persistCertificateRecord({
        slotId,
        title: draft.title,
        registrationNumber: draft.registrationNumber,
        imageUrl: draft.imageUrl,
        adminEmail,
        currentMap: certificates,
      });
      onUpdateCertificates(updatedMap);
      onNotify?.(
        'Sertifikat Tersimpan',
        draft.imageUrl
          ? `${draft.title || 'Sertifikat'} tersinkron ke galeri publik secara permanen.`
          : `Data judul & nomor registrasi tersimpan. Unggah gambar sertifikat agar tampil ke seluruh pengunjung.`
      );
    } catch (err) {
      setSlotErrors((prev) => ({
        ...prev,
        [slotId]: err instanceof Error ? err.message : 'Gagal menyimpan bukti sertifikat.',
      }));
    } finally {
      setBusySlot(null);
    }
  };

  const handleRemoveImage = async (slotId: CertificateSlotId) => {
    if (!isAdmin) return;
    setSlotErrors((prev) => ({ ...prev, [slotId]: undefined }));
    setBusySlot(slotId);
    try {
      const updatedMap = await removeCertificateEvidence({
        slotId,
        currentMap: certificates,
      });
      setDrafts((prev) => ({
        ...prev,
        [slotId]: { ...prev[slotId], imageUrl: '' },
      }));
      onUpdateCertificates(updatedMap);
      onNotify?.('Gambar Sertifikat Dihapus', 'Slot gambar sertifikat telah dikosongkan.');
    } catch (err) {
      setSlotErrors((prev) => ({
        ...prev,
        [slotId]: err instanceof Error ? err.message : 'Gagal menghapus gambar sertifikat.',
      }));
    } finally {
      setBusySlot(null);
    }
  };

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau & Pengelolaan Bukti Sertifikat Resmi"
      onClick={onClose}
      className="no-print fixed inset-0 z-[115] bg-slate-900/45 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] rounded-[28px] bg-white/80 dark:bg-[#0F1C16]/90 backdrop-blur-2xl border border-white/80 dark:border-emerald-400/20 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.18)] flex flex-col overflow-hidden text-[#171B18] dark:text-[#EEF1EF]"
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#10B981]/18 dark:border-[#34D399]/18 bg-[#F4FAF7] dark:bg-[#0A1410] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#064E3B] text-[#34D399] flex items-center justify-center shrink-0">
              <FileBadge2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10.5px] font-mono-data font-semibold uppercase tracking-[0.14em] text-[#047857] dark:text-[#34D399]">
                {mode === 'manage' ? 'Kelola Sertifikat' : 'Sertifikasi & Lisensi'}
              </p>
              <h3 className="text-base sm:text-lg font-bold leading-snug text-[#171B18] dark:text-[#EEF1EF]">
                {mode === 'manage' ? 'Kelola Dokumen Sertifikat' : 'Sertifikasi & Hak Cipta'}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <div className="inline-flex rounded-full p-1 bg-[#E6F4EE] dark:bg-[#15261F] border border-[#10B981]/25">
                <button
                  type="button"
                  onClick={() => setMode('preview')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'preview'
                      ? 'bg-[#064E3B] text-white'
                      : 'text-[#064E3B] dark:text-[#A7F3D0]'
                  }`}
                >
                  Pratinjau · {uploadedCount}/4
                </button>
                <button
                  type="button"
                  onClick={() => setMode('manage')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    mode === 'manage'
                      ? 'bg-[#064E3B] text-white'
                      : 'text-[#064E3B] dark:text-[#A7F3D0]'
                  }`}
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Upload Admin</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup galeri sertifikat"
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#13221B] hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* BODY */}
        {mode === 'preview' ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Certificate Selector Strip */}
            <div className="px-4 sm:px-6 py-3 border-b border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0F1B16] flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
              {CERTIFICATE_DEFINITIONS.map((def, idx) => {
                const rec = certificates[def.id];
                const isSelected = def.id === activeId;
                const hasImg = Boolean(rec.imageUrl);
                return (
                  <button
                    key={def.id}
                    type="button"
                    onClick={() => selectCertificate(def.id)}
                    className={`px-3 py-1.5 rounded-xl border text-left text-xs font-semibold transition-colors shrink-0 inline-flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-xs'
                        : 'bg-[#F8FAF9] dark:bg-[#14231D] text-[#28352E] dark:text-[#D5E3DC] border-slate-200 dark:border-white/10 hover:border-[#10B981]/50'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        hasImg
                          ? 'bg-[#34D399]'
                          : certificateStatus?.[def.id] === 'loading' ||
                              certificateStatus?.[def.id] === 'idle'
                            ? 'bg-amber-400 animate-pulse'
                            : isSelected
                              ? 'bg-white/40'
                              : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    />
                    <span>
                      {idx + 1}. {def.badge}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Certificate Lightbox Viewer */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <div className="rounded-2xl border border-[#10B981]/20 dark:border-[#34D399]/20 bg-[#F8FAF9] dark:bg-[#0A130F] overflow-hidden">
                {/* Metadata Header */}
                <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B]/60 border border-[#10B981]/30 text-[10.5px] font-mono-data font-bold text-[#064E3B] dark:text-[#34D399]">
                        {activeCert.badge}
                      </span>
                      <span className="text-xs text-[#515C55] dark:text-[#A4B0A9]">
                        {activeCert.issuer}
                      </span>
                    </div>
                    <h4 className="text-sm sm:text-base font-bold text-[#171B18] dark:text-[#EEF1EF] whitespace-normal break-words">
                      {activeCert.title}
                    </h4>
                    {activeCert.registrationNumber ? (
                      <p className="text-xs font-mono-data text-[#047857] dark:text-[#6EE7B7]">
                        No. Registrasi: {activeCert.registrationNumber}
                      </p>
                    ) : (
                      <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                        Pemegang: Jimmy Juan Rubino Lamia, S.Tr.T., IAI
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeCert.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setZoomed((z) => !z)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#13221B] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#10B981] cursor-pointer"
                      >
                        {zoomed ? (
                          <>
                            <ZoomOut className="w-3.5 h-3.5" />
                            <span>Normal</span>
                          </>
                        ) : (
                          <>
                            <ZoomIn className="w-3.5 h-3.5" />
                            <span>Perbesar</span>
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const prevIdx =
                          (activeIndex - 1 + CERTIFICATE_DEFINITIONS.length) %
                          CERTIFICATE_DEFINITIONS.length;
                        setActiveId(CERTIFICATE_DEFINITIONS[prevIdx].id);
                        setZoomed(false);
                      }}
                      aria-label="Sertifikat sebelumnya"
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#13221B] flex items-center justify-center hover:border-[#10B981] cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = (activeIndex + 1) % CERTIFICATE_DEFINITIONS.length;
                        setActiveId(CERTIFICATE_DEFINITIONS[nextIdx].id);
                        setZoomed(false);
                      }}
                      aria-label="Sertifikat berikutnya"
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#13221B] flex items-center justify-center hover:border-[#10B981] cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Image Frame or Dignified Empty State */}
                <div className="p-4 sm:p-6 flex items-center justify-center min-h-[300px] sm:min-h-[380px] bg-[#EEF3F0] dark:bg-[#070E0B] overflow-auto">
                  {activeCert.imageUrl ? (
                    <img
                      src={activeCert.imageUrl}
                      alt={activeCert.title}
                      decoding="async"
                      fetchPriority="high"
                      referrerPolicy="no-referrer"
                      className={`rounded-xl shadow-lg border border-white/80 dark:border-white/15 bg-white transition-transform duration-200 ${
                        zoomed
                          ? 'w-full max-w-none h-auto'
                          : 'max-h-[460px] w-auto max-w-full object-contain'
                      }`}
                    />
                  ) : activeStatus === 'loading' || activeStatus === 'idle' ? (
                    <div
                      role="status"
                      aria-label="Memuat dokumen sertifikat"
                      className="w-full max-w-md text-center space-y-4 py-10 px-4"
                    >
                      <Loader2 className="w-9 h-9 mx-auto text-[#059669] dark:text-[#34D399] animate-spin" />
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-[#171B18] dark:text-[#EEF1EF]">
                          Memuat dokumen sertifikat...
                        </p>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                          Dokumen asli sedang diambil, mohon tunggu sebentar.
                        </p>
                      </div>
                      <div className="space-y-2" aria-hidden="true">
                        <div className="h-3 rounded-full bg-[#10B981]/15 animate-pulse" />
                        <div className="h-3 w-2/3 mx-auto rounded-full bg-[#10B981]/15 animate-pulse" />
                        <div className="h-3 w-1/2 mx-auto rounded-full bg-[#10B981]/15 animate-pulse" />
                      </div>
                    </div>
                  ) : activeStatus === 'error' ? (
                    <div className="max-w-md text-center space-y-3 py-8 px-4">
                      <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 flex items-center justify-center text-amber-600 dark:text-amber-300">
                        <ShieldCheck className="w-7 h-7" />
                      </div>
                      <p className="text-sm font-bold text-[#171B18] dark:text-[#EEF1EF]">
                        Dokumen belum dapat dimuat
                      </p>
                      <p className="text-xs text-[#647068] dark:text-[#8E9B93] leading-relaxed">
                        Koneksi atau layanan data sedang bermasalah. Dokumennya
                        tidak hilang — coba muat lagi.
                      </p>
                      {onRetryCertificate && (
                        <button
                          type="button"
                          onClick={() => onRetryCertificate(activeId)}
                          className="px-4 py-2 rounded-xl bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                        >
                          Coba lagi
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="max-w-md text-center space-y-3 py-8 px-4">
                      <div className="w-14 h-14 mx-auto rounded-2xl bg-[#ECFDF5] dark:bg-[#064E3B]/45 border border-[#10B981]/30 flex items-center justify-center text-[#064E3B] dark:text-[#34D399]">
                        {activeCert.id === 'cert_hki_ottv' ? (
                          <Award className="w-7 h-7" />
                        ) : (
                          <ShieldCheck className="w-7 h-7" />
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-[#171B18] dark:text-[#EEF1EF] whitespace-normal break-words">
                          {activeCert.title}
                        </p>
                        <p className="text-xs text-[#515C55] dark:text-[#A4B0A9]">
                          Penerbit: {activeCert.issuer}
                        </p>
                        {activeCert.registrationNumber && (
                          <p className="text-xs font-mono-data font-semibold text-[#047857] dark:text-[#6EE7B7]">
                            No. Registrasi: {activeCert.registrationNumber}
                          </p>
                        )}
                      </div>
                      <p className="text-xs text-[#647068] dark:text-[#8E9B93] leading-relaxed">
                        Pratinjau pindaian dokumen sertifikat resmi untuk slot ini belum diunggah.
                      </p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setMode('manage')}
                          className="px-4 py-2 rounded-xl bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <UploadCloud className="w-4 h-4" />
                          <span>Upload Bukti Sertifikat Sekarang</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Thumbnail Strip of All 4 Certificates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {CERTIFICATE_DEFINITIONS.map((def, idx) => {
                  const rec = certificates[def.id];
                  const isSelected = def.id === activeId;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => selectCertificate(def.id)}
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer space-y-1.5 ${
                        isSelected
                          ? 'bg-[#ECFDF5] dark:bg-[#064E3B]/35 border-[#10B981] dark:border-[#34D399]'
                          : 'bg-white dark:bg-[#13221B] border-slate-200 dark:border-white/10 hover:border-[#10B981]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono-data font-bold text-[#047857] dark:text-[#34D399]">
                          0{idx + 1} · {def.badge}
                        </span>
                        {rec.imageUrl ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                        ) : certificateStatus?.[def.id] === 'loading' ||
                          certificateStatus?.[def.id] === 'idle' ? (
                          <Loader2 className="w-3.5 h-3.5 text-amber-500 animate-spin shrink-0" />
                        ) : null}
                      </div>
                      <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] whitespace-normal break-words leading-snug">
                        {rec.title}
                      </p>
                      {rec.registrationNumber && (
                        <p className="text-[10.5px] font-mono-data text-[#647068] dark:text-[#96A39B] whitespace-normal break-words">
                          {rec.registrationNumber}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* ADMIN-ONLY UPLOAD & MANAGEMENT PANEL */
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="rounded-2xl border border-[#10B981]/25 bg-[#ECFDF5]/70 dark:bg-[#064E3B]/25 px-4 py-3 text-xs text-[#064E3B] dark:text-[#A7F3D0] flex flex-wrap items-center justify-between gap-2">
              <span>
                Unggah foto/pindaian sertifikat beserta judul dan nomor registrasi.
  Data tersimpan otomatis dan langsung tampil ketika pengunjung publik mengklik kartu
  sertifikasi.
              </span>
              <span className="font-mono-data font-bold shrink-0">
                {uploadedCount} / 4 Terunggah
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {CERTIFICATE_DEFINITIONS.map((def, idx) => {
                const draft = drafts[def.id];
                const isBusy = busySlot === def.id;
                const errText = slotErrors[def.id];
                return (
                  <div
                    key={def.id}
                    className="rounded-2xl border border-slate-200 dark:border-emerald-400/20 bg-[#F8FAF9] dark:bg-[#0B1511] p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-block px-2 py-0.5 rounded bg-[#064E3B] text-white text-[10px] font-mono-data font-bold">
                            SLOT {idx + 1} · {def.badge}
                          </span>
                          <p className="text-[11px] text-[#515C55] dark:text-[#96A39B] mt-1">
                            {def.issuer}
                          </p>
                        </div>
                        {draft.imageUrl && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#047857] dark:text-[#34D399]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Siap Tampil
                          </span>
                        )}
                      </div>

                      {/* Image Preview Box */}
                      <div className="relative h-40 rounded-xl border border-dashed border-[#10B981]/35 bg-white dark:bg-[#111E18] flex items-center justify-center overflow-hidden p-2">
                        {draft.imageUrl ? (
                          <img
                            src={draft.imageUrl}
                            alt={draft.title}
                            loading="lazy"
                            decoding="async"
                            className="max-h-full max-w-full object-contain rounded"
                          />
                        ) : (
                          <div className="text-center space-y-1 text-[#647068] dark:text-[#8E9B93]">
                            <ImagePlus className="w-6 h-6 mx-auto opacity-70" />
                            <p className="text-[11px]">Belum ada gambar bukti sertifikat</p>
                          </div>
                        )}
                      </div>

                      {/* Editable Title */}
                      <div>
                        <label className="block text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                          Judul Sertifikat
                        </label>
                        <input
                          type="text"
                          value={draft.title}
                          maxLength={96}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [def.id]: { ...prev[def.id], title: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#13221B] border border-slate-300 dark:border-white/15 text-xs text-[#171B18] dark:text-[#EEF1EF]"
                        />
                      </div>

                      {/* Editable Registration Number */}
                      <div>
                        <label className="block text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                          Nomor Registrasi / Sertifikat
                        </label>
                        <input
                          type="text"
                          value={draft.registrationNumber}
                          maxLength={56}
                          placeholder="cth. EC002020xxxx / No. Reg. BNSP"
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [def.id]: {
                                ...prev[def.id],
                                registrationNumber: e.target.value,
                              },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#13221B] border border-slate-300 dark:border-white/15 text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                        />
                      </div>

                      {errText && (
                        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {errText}
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-white/10">
                      <div className="flex items-center gap-1.5">
                        <label className="px-3 py-1.5 rounded-xl border border-[#10B981]/40 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/70 text-[#064E3B] dark:text-[#34D399] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>{draft.imageUrl ? 'Ganti Gambar' : 'Pilih Gambar'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            disabled={isBusy}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) void handleFileSelect(def.id, file);
                            }}
                          />
                        </label>

                        {draft.imageUrl && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRemoveImage(def.id)}
                            className="px-2.5 py-1.5 rounded-xl border border-rose-300 dark:border-rose-500/35 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveSlot(def.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#064E3B] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#34D399] text-white dark:text-[#041A12] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>{isBusy ? 'Menyimpan...' : 'Simpan'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>,
    document.body
  );
};

export default CertificateGalleryModal;
