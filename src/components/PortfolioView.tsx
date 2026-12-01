import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  ImagePlus,
  Images,
  Link2,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  PORTFOLIO_PROJECTS,
  type PortfolioProject,
  type ProjectPhotoPhase,
} from '../data/sniData';
import {
  compressImageFileToPreview,
  deleteCloudPortfolioMedia,
  generateMediaId,
  isValidDatabaseImageUrl,
  loadPreviewCache,
  removePreviewFromCache,
  resolveRenderableMediaUrl,
  saveCloudPortfolioMedia,
  savePreviewToCache,
  subscribePublicPortfolioMedia,
  toProjectGalleryPhoto,
  type CustomPortfolioMediaRecord,
} from '../utils/portfolioMediaStore';
import { ProjectPhotoGalleryModal } from './ProjectPhotoGalleryModal';
import { AdminImageEditTrigger, useCustomImages } from './AdminEditableImage';

const CATEGORIES = [
  'Semua',
  'Pendidikan',
  'Publik',
  'Komersial',
  'Residensial',
  'Interior',
  'Masterplan',
] as const;

interface PortfolioViewProps {
  lang: 'id' | 'en';
  user?: User | null;
  isAdmin?: boolean;
  onOpenAuth?: () => void;
  onNotify?: (title: string, msg: string) => void;
}

function getStatusPillStyle(status: string): string {
  const lower = status.toLowerCase();
  if (lower.includes('sudah terbangun')) {
    return 'bg-[#1E5643]/85 text-white border-white/25';
  }
  if (lower.includes('sebagian') || lower.includes('konstruksi')) {
    return 'bg-[#B85D38]/88 text-white border-white/25';
  }
  if (lower.includes('tidak terbangun')) {
    return 'bg-[#424D46]/85 text-white border-white/20';
  }
  return 'bg-[#171B18]/78 text-white border-white/20';
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  lang,
  user = null,
  isAdmin = false,
  onOpenAuth,
  onNotify,
}) => {
  const { resolveImage } = useCustomImages();
  const [activeCat, setActiveCat] = useState<(typeof CATEGORIES)[number]>('Semua');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Admin-Only Custom Project Image Uploader State
  const [uploadPanelOpen, setUploadPanelOpen] = useState(false);
  const [customRecords, setCustomRecords] = useState<CustomPortfolioMediaRecord[]>([]);
  const [runtimePreviews, setRuntimePreviews] = useState<Record<string, string>>(() =>
    loadPreviewCache()
  );
  const [dragActive, setDragActive] = useState(false);
  const [draftProjectId, setDraftProjectId] = useState<string>(
    PORTFOLIO_PROJECTS[0] ? String(PORTFOLIO_PROJECTS[0].id) : '1'
  );
  const [draftPhase, setDraftPhase] = useState<ProjectPhotoPhase>('render');
  const [draftStageLabel, setDraftStageLabel] = useState('');
  const [draftCaption, setDraftCaption] = useState('');
  const [draftDbUrl, setDraftDbUrl] = useState('');
  const [draftFileName, setDraftFileName] = useState('');
  const [draftPreviewUrl, setDraftPreviewUrl] = useState<string | null>(null);
  const [draftCompressedDataUrl, setDraftCompressedDataUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isEn = lang === 'en';

  // Close upload studio automatically if admin signs out
  useEffect(() => {
    if (!isAdmin && uploadPanelOpen) {
      setUploadPanelOpen(false);
    }
  }, [isAdmin, uploadPanelOpen]);

  // Subscribe to public admin-managed portfolio media so all visitors see published photos
  useEffect(() => {
    const unsub = subscribePublicPortfolioMedia((rows) => {
      setCustomRecords(rows);
    });
    return () => unsub();
  }, []);

  // Clean up object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (draftPreviewUrl && draftPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(draftPreviewUrl);
      }
    };
  }, [draftPreviewUrl]);

  // Merge custom uploaded media into portfolio projects seamlessly
  const mergedProjects = useMemo<PortfolioProject[]>(() => {
    if (customRecords.length === 0) return PORTFOLIO_PROJECTS;
    const byProject = new Map<string, CustomPortfolioMediaRecord[]>();
    for (const rec of customRecords) {
      const arr = byProject.get(rec.projectId) || [];
      arr.push(rec);
      byProject.set(rec.projectId, arr);
    }

    return PORTFOLIO_PROJECTS.map((proj) => {
      const extras = byProject.get(String(proj.id));
      if (!extras || extras.length === 0) return proj;

      const customPhotos = extras
        .map((rec) => {
          const resolved = resolveRenderableMediaUrl(rec, runtimePreviews);
          return resolved ? toProjectGalleryPhoto(rec, resolved) : null;
        })
        .filter((p): p is NonNullable<typeof p> => Boolean(p));

      if (customPhotos.length === 0) return proj;

      return {
        ...proj,
        gallery: [...customPhotos, ...(proj.gallery || [])],
      };
    });
  }, [customRecords, runtimePreviews]);

  // Live project counts per category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { Semua: mergedProjects.length };
    for (const cat of CATEGORIES) {
      if (cat === 'Semua') continue;
      counts[cat] = mergedProjects.filter((p) => p.category === cat).length;
    }
    return counts;
  }, [mergedProjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedProjects.filter((p) => {
      const catOk = activeCat === 'Semua' || p.category === activeCat;
      const qOk =
        !q ||
        `${p.title} ${p.location} ${p.category} ${p.tools} ${p.desc}`
          .toLowerCase()
          .includes(q);
      return catOk && qOk;
    });
  }, [mergedProjects, activeCat, search]);

  const selectedProject = useMemo(
    () => (selectedId ? mergedProjects.find((p) => p.id === selectedId) || null : null),
    [mergedProjects, selectedId]
  );

  const customPhotoIdSet = useMemo(
    () => new Set(customRecords.map((r) => r.id)),
    [customRecords]
  );

  const handleImageFileSelected = useCallback(async (file: File) => {
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Harap pilih berkas gambar (JPG, PNG, atau WebP).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setUploadError('Ukuran gambar melebihi batas 12 MB.');
      return;
    }

    // Immediate client-side ObjectURL preview
    const instantUrl = URL.createObjectURL(file);
    setDraftPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return instantUrl;
    });
    setDraftFileName(file.name);
    if (!draftStageLabel.trim()) {
      const cleanStem = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim();
      setDraftStageLabel(cleanStem.slice(0, 64) || 'Dokumentasi Proyek Kustom');
    }

    try {
      const compressed = await compressImageFileToPreview(file);
      setDraftCompressedDataUrl(compressed);
    } catch {
      setUploadError('Gagal memproses pratinjau gambar di browser.');
    }
  }, [draftStageLabel]);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        void handleImageFileSelected(file);
      }
    },
    [handleImageFileSelected]
  );

  const resetDraft = () => {
    setDraftStageLabel('');
    setDraftCaption('');
    setDraftDbUrl('');
    setDraftFileName('');
    setDraftCompressedDataUrl(null);
    setUploadError(null);
    setDraftPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSaveCustomPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    if (!isAdmin || !user) {
      setUploadError('Hanya administrator terverifikasi yang dapat mengubah isi portofolio.');
      return;
    }

    const trimmedUrl = draftDbUrl.trim();
    if (!draftCompressedDataUrl && !trimmedUrl) {
      setUploadError(
        'Seret/pilih gambar dari perangkat Anda atau masukkan URL HTTPS gambar terlebih dahulu.'
      );
      return;
    }

    const mediaId = generateMediaId();
    const databaseUrl = trimmedUrl || `local://portfolio-media/${mediaId}`;

    if (!isValidDatabaseImageUrl(databaseUrl)) {
      setUploadError(
        'URL database tidak valid. Gunakan tautan https://... atau unggah berkas gambar lokal.'
      );
      return;
    }

    const now = new Date();
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
      'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
    ];
    const takenDate = `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
    const targetProject = PORTFOLIO_PROJECTS.find((p) => String(p.id) === draftProjectId);

    const record: CustomPortfolioMediaRecord = {
      id: mediaId,
      userId: user.uid,
      projectId: draftProjectId,
      imageUrl: databaseUrl,
      phase: draftPhase,
      stageLabel: (draftStageLabel.trim() || 'Dokumentasi Kustom').slice(0, 120),
      caption: (
        draftCaption.trim() ||
        `Foto tambahan proyek ${targetProject?.title || ''} diunggah oleh administrator.`
      ).slice(0, 400),
      fileName: (draftFileName || 'external-url-image').slice(0, 180),
      takenDate,
      createdAtIso: now.toISOString(),
    };

    setUploading(true);
    try {
      const previewSource =
        draftCompressedDataUrl || (trimmedUrl.startsWith('https://') ? trimmedUrl : '');
      if (previewSource) {
        if (draftCompressedDataUrl) {
          savePreviewToCache(mediaId, draftCompressedDataUrl);
        }
        setRuntimePreviews((prev) => ({ ...prev, [mediaId]: previewSource }));
      }

      await saveCloudPortfolioMedia(record);
      onNotify?.(
        'Foto Portofolio Dipublikasikan',
        `Ditambahkan ke galeri "${targetProject?.title || draftProjectId}" (hanya dapat dikelola Admin).`
      );
      resetDraft();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Gagal menyimpan referensi foto ke database.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteCustomPhoto = useCallback(
    async (mediaId: string) => {
      if (!isAdmin) return;
      removePreviewFromCache(mediaId);
      setRuntimePreviews((prev) => {
        const next = { ...prev };
        delete next[mediaId];
        return next;
      });

      await deleteCloudPortfolioMedia(mediaId);
      onNotify?.('Foto Portofolio Dihapus', 'Dokumentasi tambahan telah dihapus dari galeri publik.');
    },
    [isAdmin, onNotify]
  );

  return (
    <section className="space-y-8">
      {/* Header & Search */}
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#E4DFD5] dark:border-[#242D28] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono-data uppercase tracking-wider text-[#1E5643] dark:text-[#34D399]">
            {isEn
              ? 'Selected Architectural & Engineering Works'
              : 'Karya Pilihan Arsitektur & Rekayasa'}
          </p>
          <h1 className="font-serif-display text-4xl sm:text-5xl font-semibold text-[#171B18] dark:text-[#EEF1EF] tracking-tight">
            {isEn ? 'Architectural Portfolio' : 'Portofolio Karya'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-[#737F78] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isEn ? 'Search project, city, tools...' : 'Cari proyek, kota, perangkat lunak...'
              }
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#2A352F] text-sm text-[#171B18] dark:text-[#EEF1EF] shadow-xs focus:border-[#1E5643] dark:focus:border-[#34D399]"
            />
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setUploadPanelOpen((v) => !v)}
              className={`px-4 py-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                uploadPanelOpen
                  ? 'bg-[#1E5643] border-[#1E5643] text-white dark:bg-[#34D399] dark:border-[#34D399] dark:text-[#0B1411]'
                  : 'bg-white/80 dark:bg-[#141A17]/80 border-[#E4DFD5] dark:border-[#2A352F] hover:border-[#1E5643] dark:hover:border-[#34D399] text-[#171B18] dark:text-[#EEF1EF] shadow-xs'
              }`}
            >
              <ImagePlus className="w-4 h-4" />
              <span>{isEn ? 'Manage Photos (Admin)' : 'Kelola Foto (Admin)'}</span>
              {customRecords.length > 0 && (
                <span className="font-mono-data px-1.5 py-0.5 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
                  {customRecords.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Admin-Only Drag-and-Drop / Click-to-Upload Custom Project Image Studio */}
      {isAdmin && uploadPanelOpen && (
        <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 sm:p-7 shadow-sm space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4DFD5] dark:border-[#222B26] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                <UploadCloud className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                <span>
                  {isEn
                    ? 'Admin Portfolio Media Studio (Public Cloud Sync)'
                    : 'Studio Media Portofolio Admin (Sinkron Publik)'}
                </span>
              </div>
              <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                Hanya Anda (Admin) yang dapat menambah atau menghapus dokumentasi foto proyek. Perubahan langsung tampil untuk seluruh pengunjung.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EDF5F1] dark:bg-[#152821] text-[11px] font-medium text-[#1E5643] dark:text-[#6EE7B7]">
                <Cloud className="w-3.5 h-3.5" />
                <span>Mode Admin Aktif</span>
              </span>
              {!user && onOpenAuth && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-3 py-1.5 rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] text-[11px] font-medium text-[#1E5643] dark:text-[#34D399] cursor-pointer"
                >
                  Masuk Admin
                </button>
              )}
              <button
                type="button"
                onClick={() => setUploadPanelOpen(false)}
                aria-label="Tutup panel unggah foto"
                className="w-8 h-8 rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] flex items-center justify-center text-[#647068] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveCustomPhoto} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Dropzone & Instant Client Preview */}
            <div className="lg:col-span-5 space-y-3">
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
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                aria-label="Seret dan lepas gambar atau klik untuk memilih berkas"
                className={`relative rounded-2xl border-2 border-dashed transition-all cursor-pointer overflow-hidden min-h-[215px] flex flex-col items-center justify-center p-5 text-center ${
                  dragActive
                    ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821]'
                    : 'border-[#D5CEC2] dark:border-[#2E3C35] bg-[#F7F5F0] dark:bg-[#0D110F] hover:border-[#1E5643] dark:hover:border-[#34D399]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImageFileSelected(f);
                  }}
                />

                {draftPreviewUrl || (draftDbUrl.trim().startsWith('https://') && !uploadError) ? (
                  <div className="w-full space-y-2.5">
                    <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#171B18] border border-[#E4DFD5] dark:border-[#242D28]">
                      <img
                        src={draftPreviewUrl || draftDbUrl.trim()}
                        alt="Pratinjau gambar proyek"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
                      <span className="truncate font-mono-data">
                        {draftFileName || 'Pratinjau URL HTTPS'}
                      </span>
                      <span className="text-[#1E5643] dark:text-[#34D399] font-medium shrink-0">
                        Ganti gambar
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <span className="w-11 h-11 rounded-2xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] shadow-xs flex items-center justify-center mx-auto text-[#1E5643] dark:text-[#34D399]">
                      <UploadCloud className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        Seret &amp; lepas foto proyek di sini, atau klik untuk memilih
                      </p>
                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] mt-1">
                        Format JPG, PNG, WebP (maks. 12 MB) · Otomatis dikompresi untuk pratinjau cepat
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Form Fields */}
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                    Proyek Tujuan
                  </span>
                  <select
                    value={draftProjectId}
                    onChange={(e) => setDraftProjectId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  >
                    {PORTFOLIO_PROJECTS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.year})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                    Fase Dokumentasi
                  </span>
                  <select
                    value={draftPhase}
                    onChange={(e) => setDraftPhase(e.target.value as ProjectPhotoPhase)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  >
                    <option value="render">Render Akhir / Visualisasi</option>
                    <option value="construction">Fase Konstruksi / Lapangan</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                    Judul Sudut Pandang / Tahapan
                  </span>
                  <input
                    type="text"
                    value={draftStageLabel}
                    onChange={(e) => setDraftStageLabel(e.target.value)}
                    placeholder="Mis. Perspektif Fasad Timur · Pagi"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-medium text-[#39433D] dark:text-[#C5D0C9] inline-flex items-center gap-1">
                    <Link2 className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                    <span>URL Database Gambar (Opsional, HTTPS)</span>
                  </span>
                  <input
                    type="url"
                    value={draftDbUrl}
                    onChange={(e) => setDraftDbUrl(e.target.value)}
                    placeholder="https://cdn.domain.com/foto-proyek.jpg"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </label>
              </div>

              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                  Keterangan Teknis / Narasi Sudut Pandang
                </span>
                <textarea
                  rows={2}
                  value={draftCaption}
                  onChange={(e) => setDraftCaption(e.target.value)}
                  placeholder="Jelaskan orientasi fasad, material peneduh, atau progres struktur yang terlihat..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF] resize-none"
                />
              </label>

              {uploadError && (
                <p className="text-xs text-[#B85D38] dark:text-[#F09A79] font-medium">
                  {uploadError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={resetDraft}
                  className="px-3 py-2 rounded-xl text-xs font-medium text-[#647068] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
                >
                  Bersihkan formulir
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-5 py-2.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Simpan ke Galeri Proyek</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Saved Custom Photos Management Strip */}
          {customRecords.length > 0 && (
            <div className="pt-4 border-t border-[#E4DFD5] dark:border-[#222B26] space-y-2.5">
              <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                Foto Kustom Tersimpan ({customRecords.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {customRecords.map((rec) => {
                  const thumb = resolveRenderableMediaUrl(rec, runtimePreviews);
                  const proj = PORTFOLIO_PROJECTS.find((p) => String(p.id) === rec.projectId);
                  return (
                    <div
                      key={rec.id}
                      className="flex items-center gap-3 p-2.5 rounded-xl border border-[#E4DFD5] dark:border-[#242D28] bg-[#F7F5F0] dark:bg-[#0D110F]"
                    >
                      <div className="w-16 aspect-[16/10] rounded-lg overflow-hidden bg-[#171B18] shrink-0">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={rec.stageLabel}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#8E9B93]">
                            <Images className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                          {rec.stageLabel}
                        </p>
                        <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93] truncate">
                          {proj?.title || rec.projectId}
                        </p>
                        <p className="text-[10px] font-mono-data text-[#1E5643] dark:text-[#34D399] truncate">
                          {rec.imageUrl}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCustomPhoto(rec.id)}
                        aria-label={`Hapus foto ${rec.stageLabel}`}
                        className="p-1.5 rounded-lg text-[#647068] hover:text-[#B85D38] hover:bg-white dark:hover:bg-[#171E1B] transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Clean Category Filter Pill Bar with Project Count Indicators (Horizontal Swipe on Mobile) */}
      <div
        role="tablist"
        aria-label="Filter kategori portofolio"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap pb-1 -mx-1 px-1"
      >
        {CATEGORIES.map((cat) => {
          const active = activeCat === cat;
          const count = categoryCounts[cat] ?? 0;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveCat(cat)}
              className={`px-4 py-2 rounded-full text-xs font-medium inline-flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer border ${
                active
                  ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] border-[#1E5643] dark:border-[#34D399] shadow-sm'
                  : 'bg-white dark:bg-[#141A17] border-[#E4DFD5] dark:border-[#242D28] text-[#424D46] dark:text-[#A4B0A9] hover:border-[#1E5643]/60 hover:text-[#171B18] dark:hover:text-white'
              }`}
            >
              <span>{cat}</span>
              <span
                className={`font-mono-data tabular-nums text-[10.5px] px-1.5 py-0.5 rounded-full ${
                  active
                    ? 'bg-white/20 dark:bg-black/15 text-white dark:text-[#0B1411]'
                    : 'bg-[#F7F5F0] dark:bg-[#0D110F] text-[#647068] dark:text-[#8E9B93]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Editorial 16:10 Project Grid */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center rounded-2xl border border-dashed border-[#D5CEC2] dark:border-[#2A352F] bg-white/60 dark:bg-[#141A17] text-sm text-[#647068] dark:text-[#8E9B93]">
          {isEn
            ? 'No projects match your search criteria.'
            : 'Tidak ada karya yang cocok dengan pencarian Anda.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((project, idx) => {
            const photoCount = project.gallery?.length || (project.image ? 1 : 0);
            const coverSrc = project.gallery?.[0]?.url || project.image;
            const coverSlotId = `portfolio-cover-${project.id}`;
            const resolvedCoverSrc = coverSrc ? resolveImage(coverSlotId, coverSrc) : undefined;

            return (
              <article
                key={project.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedId(project.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(project.id);
                  }
                }}
                aria-label={`${project.title} — ${
                  isEn
                    ? `Open project detail & gallery (${photoCount} photos)`
                    : `Buka detail proyek & galeri (${photoCount} foto)`
                }`}
                className="group ios-glass-card rounded-2xl hover:-translate-y-1 hover:border-blue-400/70 hover:shadow-[0_14px_36px_rgba(37,99,235,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all duration-300 cursor-pointer flex flex-col justify-between overflow-hidden"
              >
                <div>
                  {resolvedCoverSrc && coverSrc && (
                    <div className="p-3 pb-0">
                      <div className="relative aspect-[16/10] w-full h-full overflow-hidden rounded-xl bg-slate-200/70 dark:bg-slate-800/70">
                        <img
                          src={resolvedCoverSrc}
                          alt={project.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                        />
                        <div className="rab-sheen-layer" />

                        {/* Semi-Transparent Realization Status Badge (Top-Left, z-20) */}
                        <span
                          className={`absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur-md border shadow-xs ${getStatusPillStyle(
                            project.status
                          )}`}
                        >
                          {project.status}
                        </span>

                        {/* Admin-Only In-Place Cover Image Importer (Top-Right, z-20) */}
                        <AdminImageEditTrigger
                          slotId={coverSlotId}
                          label={`Sampul ${project.title}`}
                          defaultUrl={coverSrc}
                          position="top-right"
                          compact
                        />

                        {/* Authentic iOS Frosted Hover Scrim + Floating Glass Pill */}
                        <div className="ios-img-hover-scrim absolute inset-0 z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-end justify-center p-3">
                          <span className="ios-frosted-pill px-3.5 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 tracking-wide">
                            <Images className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isEn
                                ? `Inspect Gallery (${photoCount}) →`
                                : `Lihat Galeri & Konsep (${photoCount}) →`}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="p-6 space-y-3">
                    <div className="flex items-center gap-2 text-xs text-[#647068] dark:text-[#8E9B93]">
                      <span className="font-mono-data tabular-nums text-[#1E5643] dark:text-[#34D399] font-medium">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{project.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-data tabular-nums">{project.year}</span>
                    </div>

                    <h2 className="font-serif-display text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF] group-hover:text-[#1E5643] dark:group-hover:text-[#34D399] transition-colors leading-snug">
                      {project.title}
                    </h2>

                    <p className="text-sm text-[#424D46] dark:text-[#A4B0A9] leading-[1.7] line-clamp-3">
                      {project.desc}
                    </p>
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-[#ECE7DD] dark:border-[#202924] flex items-center justify-between text-xs text-[#647068] dark:text-[#8E9B93]">
                  <span className="truncate pr-2">{project.location}</span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#1E5643] dark:text-[#34D399] whitespace-nowrap shrink-0">
                    <span>
                      {isEn ? `Detail (${photoCount})` : `Detail (${photoCount})`}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Large 2-Column Project Detail & Interactive Photo Gallery Modal */}
      <ProjectPhotoGalleryModal
        project={selectedProject}
        lang={lang}
        onClose={() => setSelectedId(null)}
        customPhotoIds={isAdmin ? customPhotoIdSet : undefined}
        onDeleteCustomPhoto={isAdmin ? (mediaId) => void handleDeleteCustomPhoto(mediaId) : undefined}
      />
    </section>
  );
};
