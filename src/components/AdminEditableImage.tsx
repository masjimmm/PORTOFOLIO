import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImagePlus, Link2, Loader2, RotateCcw, UploadCloud, X } from 'lucide-react';
import {
  compressImageFileForFirestore,
  isValidCustomImageUrl,
  loadLocalImageCache,
  resetCustomImageSlot,
  sanitizeSlotId,
  saveCustomImageSlot,
  subscribeCustomImages,
} from '../utils/customImageStore';
import { isDummyPhotoUrl, sanitizeLegacyAssetUrl } from '../data/sniData';
import { LoadingImage } from './LoadingImage';

interface ActiveSlotRequest {
  slotId: string;
  label: string;
  currentUrl: string;
  defaultUrl: string;
}

interface CustomImagesContextValue {
  isAdmin: boolean;
  /** Cloud customImages sudah menjawab (bukan sekadar cache perangkat). */
  imagesSettled: boolean;
  overrides: Record<string, string>;
  resolveImage: (slotId: string, defaultUrl: string) => string;
  hasOverride: (slotId: string) => boolean;
  openImageImporter: (slotId: string, label: string, defaultUrl: string) => void;
  setCustomImageDirect: (slotId: string, imageUrl: string, label: string) => Promise<void>;
  resetImageSlot: (slotId: string, label: string) => Promise<void>;
}

const CustomImagesContext = createContext<CustomImagesContextValue>({
  isAdmin: false,
  imagesSettled: false,
  overrides: {},
  resolveImage: (_slotId, defaultUrl) => defaultUrl,
  hasOverride: () => false,
  openImageImporter: () => {},
  setCustomImageDirect: async () => {},
  resetImageSlot: async () => {},
});

export const useCustomImages = () => useContext(CustomImagesContext);

interface CustomImagesProviderProps {
  isAdmin: boolean;
  adminEmail: string | null;
  onNotify?: (title: string, msg: string) => void;
  children: React.ReactNode;
}

export const CustomImagesProvider: React.FC<CustomImagesProviderProps> = ({
  isAdmin,
  adminEmail,
  onNotify,
  children,
}) => {
  const [overrides, setOverrides] = useState<Record<string, string>>(() => loadLocalImageCache());
  const [imagesSettled, setImagesSettled] = useState(false);
  const [modalSlot, setModalSlot] = useState<ActiveSlotRequest | null>(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeCustomImages(
      (nextMap) => {
        setOverrides(nextMap);
      },
      () => setImagesSettled(true)
    );
    return () => unsub();
  }, []);

  const resolveImage = useCallback(
    (slotId: string, defaultUrl: string) => {
      const cleanId = sanitizeSlotId(slotId);
      const overrideVal = overrides[cleanId];
      if (overrideVal && !overrideVal.startsWith('/src/assets/') && !isDummyPhotoUrl(overrideVal)) {
        return overrideVal;
      }
      return sanitizeLegacyAssetUrl(defaultUrl, defaultUrl);
    },
    [overrides]
  );

  const hasOverride = useCallback(
    (slotId: string) => {
      const cleanId = sanitizeSlotId(slotId);
      const val = overrides[cleanId];
      return Boolean(val && !val.startsWith('/src/assets/') && !isDummyPhotoUrl(val));
    },
    [overrides]
  );

  const openImageImporter = useCallback(
    (slotId: string, label: string, defaultUrl: string) => {
      if (!isAdmin) return;
      const cleanId = sanitizeSlotId(slotId);
      const current = resolveImage(cleanId, defaultUrl);
      setModalSlot({ slotId: cleanId, label, currentUrl: current, defaultUrl });
      setUrlDraft(current.startsWith('https://') ? current : '');
      setPreviewUrl(current);
      setErrorMsg(null);
    },
    [isAdmin, resolveImage]
  );

  const setCustomImageDirect = useCallback(
    async (slotId: string, imageUrl: string, label: string) => {
      if (!isAdmin || !adminEmail) {
        throw new Error('Hanya administrator terverifikasi yang dapat mengubah gambar.');
      }
      const cleanId = sanitizeSlotId(slotId);
      if (!isValidCustomImageUrl(imageUrl)) {
        throw new Error('Format gambar tidak valid. Gunakan file gambar atau tautan https://.');
      }
      await saveCustomImageSlot({
        slotId: cleanId,
        imageUrl,
        label,
        adminEmail,
      });
      setOverrides((prev) => ({ ...prev, [cleanId]: imageUrl }));
      onNotify?.(
        'Foto Tersimpan Permanen',
        `${label} telah diperbarui dan disinkronkan langsung ke Beranda & Panel Monitor.`
      );
    },
    [isAdmin, adminEmail, onNotify]
  );

  const resetImageSlot = useCallback(
    async (slotId: string, label: string) => {
      if (!isAdmin) return;
      const cleanId = sanitizeSlotId(slotId);
      try {
        await resetCustomImageSlot(cleanId);
        setOverrides((prev) => {
          const next = { ...prev };
          delete next[cleanId];
          return next;
        });
        onNotify?.('Gambar Dikembalikan', `Gambar "${label}" dikembalikan ke visual bawaan.`);
      } catch (err) {
        onNotify?.(
          'Gagal Mengembalikan Gambar',
          err instanceof Error ? err.message : 'Pastikan Anda masuk sebagai Admin terverifikasi.'
        );
      }
    },
    [isAdmin, onNotify]
  );

  const handleFileChange = async (file: File) => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const compressedDataUrl = await compressImageFileForFirestore(file);
      setPreviewUrl(compressedDataUrl);
      setUrlDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses berkas gambar.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalSlot || !isAdmin || !adminEmail) return;
    setErrorMsg(null);

    const candidate = urlDraft.trim() || previewUrl || '';
    if (!isValidCustomImageUrl(candidate)) {
      setErrorMsg('Pilih file gambar dari perangkat Anda atau masukkan URL gambar https:// yang valid.');
      return;
    }

    setSaving(true);
    try {
      await saveCustomImageSlot({
        slotId: modalSlot.slotId,
        imageUrl: candidate,
        label: modalSlot.label,
        adminEmail,
      });
      setOverrides((prev) => ({ ...prev, [modalSlot.slotId]: candidate }));
      onNotify?.(
        'Gambar Berhasil Diperbarui',
        `Visual "${modalSlot.label}" kini tampil secara real-time untuk seluruh pengunjung.`
      );
      setModalSlot(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan gambar ke database.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <CustomImagesContext.Provider
      value={{
        isAdmin,
        imagesSettled,
        overrides,
        resolveImage,
        hasOverride,
        openImageImporter,
        setCustomImageDirect,
        resetImageSlot,
      }}
    >
      {children}

      {modalSlot &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/72 p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-img-modal-title"
            onClick={() => !saving && setModalSlot(null)}
          >
            <div
              className="ios-glass-modal w-full max-w-lg rounded-3xl overflow-hidden text-[#171B18] dark:text-[#EEF1EF]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#E4DFD5]/80 dark:border-white/10 flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-mono-data text-[#1E5643] dark:text-[#34D399]">
                    Admin Impor Gambar · Sinkron Cloud Publik
                  </p>
                  <h3
                    id="admin-img-modal-title"
                    className="font-serif-display text-2xl font-semibold leading-tight mt-0.5"
                  >
                    {modalSlot.label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => !saving && setModalSlot(null)}
                  aria-label="Tutup dialog impor gambar"
                  className="w-9 h-9 rounded-xl border border-[#DFDDD6] dark:border-white/15 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmSave} className="p-6 space-y-4">
                {/* Drag & drop / Click Upload Zone */}
                <div
                  onDragEnter={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void handleFileChange(f);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`relative rounded-2xl border-2 border-dashed p-4 text-center cursor-pointer transition-all ${
                    dragActive
                      ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1]/80 dark:bg-[#152821]/80'
                      : 'border-[#D5CEC2] dark:border-[#2E3C35] bg-[#F7F5F0]/75 dark:bg-[#0D110F]/75 hover:border-[#1E5643] dark:hover:border-[#34D399]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileChange(f);
                    }}
                  />

                  {previewUrl && (
                    <div className="aspect-[16/9] w-full rounded-xl overflow-hidden bg-[#171B18] border border-[#E4DFD5] dark:border-white/15 mb-3">
                      <LoadingImage
                        src={urlDraft.trim().startsWith('https://') ? urlDraft.trim() : previewUrl}
                        alt={modalSlot.label}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5643] dark:text-[#34D399]">
                    <UploadCloud className="w-4 h-4" />
                    <span>Pilih atau seret gambar dari perangkat Anda</span>
                  </div>
                  <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] mt-1">
                    JPG, PNG, WebP · Otomatis dioptimalkan agar tampil tajam dan cepat di semua perangkat
                  </p>
                </div>

                {/* Optional Direct HTTPS URL */}
                <label className="block space-y-1.5 text-xs">
                  <span className="font-medium text-[#424D46] dark:text-[#B9C4BD] inline-flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                    <span>Atau tempel URL gambar HTTPS langsung</span>
                  </span>
                  <input
                    type="url"
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    placeholder="https://domain-anda.com/render-arsitektur.jpg"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-[#0D110F] border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-mono-data"
                  />
                </label>

                {errorMsg && (
                  <p className="text-xs text-[#B85D38] dark:text-[#F09A79] font-medium">{errorMsg}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4DFD5]/80 dark:border-white/10">
                  {hasOverride(modalSlot.slotId) ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={async () => {
                        await resetImageSlot(modalSlot.slotId, modalSlot.label);
                        setModalSlot(null);
                      }}
                      className="px-3.5 py-2 rounded-xl border border-[#B85D38]/40 text-[#B85D38] dark:text-[#F09A79] hover:bg-[#B85D38]/10 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Kembalikan Bawaan</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                      Slot: {modalSlot.slotId}
                    </span>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setModalSlot(null)}
                      className="px-3.5 py-2 rounded-xl text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Menyimpan...</span>
                        </>
                      ) : (
                        <>
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Simpan Gambar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </CustomImagesContext.Provider>
  );
};

interface AdminImageEditTriggerProps {
  slotId: string;
  label: string;
  defaultUrl: string;
  position?: 'top-right' | 'bottom-right' | 'top-left';
  compact?: boolean;
  inline?: boolean;
  textLabel?: string;
}

/**
 * Floating iOS-glass Admin button overlaid on any image so verified admin
 * can import/replace that specific image with 1 click without triggering card navigation.
 */
export const AdminImageEditTrigger: React.FC<AdminImageEditTriggerProps> = ({
  slotId,
  label,
  defaultUrl,
  position = 'top-right',
  compact = false,
  inline = false,
  textLabel,
}) => {
  const { isAdmin, hasOverride, openImageImporter } = useCustomImages();
  if (!isAdmin) return null;

  const posClass =
    position === 'top-left'
      ? 'top-3 left-3'
      : position === 'bottom-right'
      ? 'bottom-3 right-3'
      : 'top-3 right-3';

  const customized = hasOverride(slotId);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openImageImporter(slotId, label, defaultUrl);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation();
        }
      }}
      title={`Impor / ganti gambar: ${label}`}
      aria-label={`Impor atau ganti gambar untuk ${label}`}
      className={`${inline ? 'relative' : `absolute ${posClass}`} z-30 inline-flex items-center gap-1.5 rounded-full border shadow-md transition-transform duration-200 cursor-pointer active:scale-95 ${
        compact ? 'px-2.5 py-1 text-[10.5px]' : 'px-3 py-1.5 text-[11px]'
      } ${
        customized
          ? 'bg-[#1E5643]/92 hover:bg-[#164233] text-white border-white/40'
          : 'bg-[#171B18]/86 hover:bg-[#1E5643]/92 text-white border-white/35'
      }`}
    >
      <ImagePlus className="w-3.5 h-3.5 shrink-0" />
      <span className="font-medium whitespace-nowrap">
        {textLabel ?? (customized ? 'Ganti Gambar' : 'Impor Gambar')}
      </span>
    </button>
  );
};
