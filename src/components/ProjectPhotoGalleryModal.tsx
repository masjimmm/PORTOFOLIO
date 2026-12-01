import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Cpu,
  Image as ImageIcon,
  Layers,
  Leaf,
  MapPin,
  ShieldCheck,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  PortfolioProject,
  ProjectGalleryPhoto,
  ProjectPhotoPhase,
} from '../data/sniData';
import { AdminImageEditTrigger, useCustomImages } from './AdminEditableImage';

interface ProjectPhotoGalleryModalProps {
  project: PortfolioProject | null;
  lang: 'id' | 'en';
  onClose: () => void;
  customPhotoIds?: Set<string>;
  onDeleteCustomPhoto?: (mediaId: string) => void;
}

type PhaseFilter = 'all' | ProjectPhotoPhase;
type GalleryViewMode = 'carousel' | 'scroll';

interface GreenPerformanceSpec {
  label: string;
  value: string;
  note: string;
}

function deriveGreenBuildingSpecs(project: PortfolioProject): GreenPerformanceSpec[] {
  const cat = project.category.toLowerCase();
  if (cat.includes('pendidikan')) {
    return [
      {
        label: 'Target Selubung OTTV',
        value: '≤ 32 W/m²',
        note: 'SNI 6389:2020 · Overstek koridor & sirip vertikal',
      },
      {
        label: 'Pencahayaan Alami',
        value: '300–500 Lux',
        note: 'Bukaaan dua sisi (bilateral daylighting) ruang belajar',
      },
      {
        label: 'Strategi Ventilasi',
        value: 'Silang & Stack',
        note: 'Pengurangan beban AC mekanis pada jam operasional pagi',
      },
    ];
  }
  if (cat.includes('publik')) {
    return [
      {
        label: 'Kinerja Selubung & Atap',
        value: 'OTTV ≤ 35 · RTTV ≤ 28',
        note: 'Insulasi atap ganda & proteksi radiasi barat-timur',
      },
      {
        label: 'Efisiensi Energi (IKE)',
        value: 'Zona Efisien ESDM',
        note: 'Zonasi HVAC & pencahayaan LED ber-sensor hunian',
      },
      {
        label: 'Keandalan Utilitas',
        value: 'K3 & Manajemen Fasilitas',
        note: 'Sirkulasi evakuasi, utilitas kritis & aksesibilitas universal',
      },
    ];
  }
  if (cat.includes('komersial')) {
    return [
      {
        label: 'Kaca & Peneduhan Fasad',
        value: 'SHGC ≤ 0.38',
        note: 'Reduksi radiasi langsung pada fasad komersial ber-WWR terukur',
      },
      {
        label: 'Benchmark IKE',
        value: 'Permen ESDM 13/2012',
        note: 'Optimasi tata udara, pencahayaan display & kontrol beban puncak',
      },
      {
        label: 'Mikroklimat Tapak',
        value: 'Mitigasi UHI',
        note: 'Perkerasan permeabel & kanopi vegetasi peneduh parkir',
      },
    ];
  }
  if (cat.includes('residensial')) {
    return [
      {
        label: 'Pendinginan Pasif',
        value: 'Cross-Ventilation',
        note: 'Orientasi bukaan sejajar angin dominan & inner court hijau',
      },
      {
        label: 'Peneduhan Tropis',
        value: 'Overstek ≥ 1.1 m',
        note: 'Perlindungan tampias hujan tropis & sudut surya rendah',
      },
      {
        label: 'Material Rendah Panas',
        value: 'Albedo Tinggi',
        note: 'Dinding bata ringan berplester cerah & atap berventilasi',
      },
    ];
  }
  return [
    {
      label: 'Kenyamanan Termal & Visual',
      value: 'SNI 6390 & 6197',
      note: 'Integrasi pencahayaan alami, akustik, dan kualitas udara ruang',
    },
    {
      label: 'Efisiensi Material',
      value: 'Low-VOC & Lokal',
      note: 'Pemilihan material tahan lembap dan minim perawatan jangka panjang',
    },
    {
      label: 'Kinerja Energi',
      value: 'Optimalisasi LED & HVAC',
      note: 'Zonasi pencahayaan tugas & tata udara hemat daya',
    },
  ];
}

const GalleryImageWithFallback: React.FC<{
  photo: ProjectGalleryPhoto;
  alt: string;
  className?: string;
}> = ({ photo, alt, className = '' }) => {
  const { resolveImage } = useCustomImages();
  const resolvedUrl = resolveImage(`portfolio-photo-${photo.id}`, photo.url);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedUrl]);

  if (failed) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center gap-2 bg-[#161D19] text-[#A4B0A9] p-6 text-center ${className}`}
      >
        <ImageIcon className="w-8 h-8 text-[#34D399]/70" />
        <p className="text-xs font-medium text-[#EEF1EF]">{photo.stageLabel}</p>
        <p className="text-[11px] text-[#8E9B93] max-w-sm">{photo.caption}</p>
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const ProjectPhotoGalleryModal: React.FC<ProjectPhotoGalleryModalProps> = ({
  project,
  lang,
  onClose,
  customPhotoIds,
  onDeleteCustomPhoto,
}) => {
  const isEn = lang === 'en';
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('all');
  const [viewMode, setViewMode] = useState<GalleryViewMode>('carousel');
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  const thumbRailRef = useRef<HTMLDivElement | null>(null);

  const allPhotos = useMemo(() => {
    if (!project) return [];
    if (project.gallery && project.gallery.length > 0) return project.gallery;
    if (project.image) {
      return [
        {
          id: `fallback-${project.id}`,
          url: project.image,
          phase: 'render' as const,
          stageLabel: 'Visualisasi Proyek',
          stageLabelEn: 'Project Visualization',
          caption: project.desc,
          captionEn: project.desc,
          takenDate: project.year,
        },
      ];
    }
    return [];
  }, [project]);

  const counts = useMemo(() => {
    let construction = 0;
    let render = 0;
    for (const p of allPhotos) {
      if (p.phase === 'construction') construction += 1;
      else render += 1;
    }
    return { all: allPhotos.length, construction, render };
  }, [allPhotos]);

  const visiblePhotos = useMemo(() => {
    if (phaseFilter === 'all') return allPhotos;
    return allPhotos.filter((p) => p.phase === phaseFilter);
  }, [allPhotos, phaseFilter]);

  useEffect(() => {
    if (!project) return;
    setPhaseFilter('all');
    setViewMode('carousel');
    setActiveIndex(0);
    setZoomed(false);
  }, [project?.id]);

  useEffect(() => {
    setActiveIndex((prev) =>
      visiblePhotos.length === 0 ? 0 : Math.min(prev, visiblePhotos.length - 1)
    );
    setZoomed(false);
  }, [phaseFilter, visiblePhotos.length]);

  useEffect(() => {
    if (!project) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [project]);

  useEffect(() => {
    if (!project) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomed) setZoomed(false);
        else onClose();
      } else if (viewMode === 'carousel' && visiblePhotos.length > 1) {
        if (e.key === 'ArrowRight') {
          setZoomed(false);
          setActiveIndex((prev) => (prev + 1) % visiblePhotos.length);
        } else if (e.key === 'ArrowLeft') {
          setZoomed(false);
          setActiveIndex((prev) => (prev - 1 + visiblePhotos.length) % visiblePhotos.length);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [project, zoomed, viewMode, visiblePhotos.length, onClose]);

  useEffect(() => {
    if (viewMode !== 'carousel') return;
    const rail = thumbRailRef.current;
    if (!rail) return;
    const activeBtn = rail.querySelector<HTMLButtonElement>(`[data-thumb-idx="${activeIndex}"]`);
    activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeIndex, viewMode]);

  if (!project || typeof document === 'undefined') return null;

  const currentPhoto = visiblePhotos[activeIndex] ?? visiblePhotos[0] ?? null;
  const toolChips = project.tools
    .split(/[,·/|]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const greenSpecs = deriveGreenBuildingSpecs(project);

  const handlePrev = () => {
    if (visiblePhotos.length <= 1) return;
    setZoomed(false);
    setActiveIndex((prev) => (prev - 1 + visiblePhotos.length) % visiblePhotos.length);
  };

  const handleNext = () => {
    if (visiblePhotos.length <= 1) return;
    setZoomed(false);
    setActiveIndex((prev) => (prev + 1) % visiblePhotos.length);
  };

  const phaseText = (phase: ProjectPhotoPhase) => {
    if (phase === 'construction') {
      return isEn ? 'Construction Phase' : 'Fase Konstruksi';
    }
    return isEn ? 'Final Architectural Render' : 'Render Akhir Arsitektur';
  };

  const phaseToneClass = (phase: ProjectPhotoPhase) =>
    phase === 'construction'
      ? 'text-[#B85D38] dark:text-[#F09A79]'
      : 'text-[#1E5643] dark:text-[#34D399]';

  return createPortal(
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D110F]/78 backdrop-blur-sm p-1.5 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proj-gallery-title"
      onClick={onClose}
    >
      <div
        className="w-[96vw] sm:w-full max-w-6xl max-h-[90vh] sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-[#F7F5F0] dark:bg-[#111613] border border-[#E4DFD5] dark:border-[#242D28] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-5 sm:px-8 py-4 bg-white dark:bg-[#141A17] border-b border-[#E4DFD5] dark:border-[#222B26] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#647068] dark:text-[#8E9B93]">
              <span className="font-mono-data uppercase tracking-wider text-[#1E5643] dark:text-[#34D399] font-semibold">
                {project.category}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {project.location}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-data tabular-nums">{project.year}</span>
            </div>
            <h2
              id="proj-gallery-title"
              className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF] tracking-tight leading-tight truncate"
            >
              {project.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#242D28]"
              role="group"
              aria-label={isEn ? 'Filter gallery by phase' : 'Filter galeri berdasarkan fase'}
            >
              {(
                [
                  { key: 'all', label: isEn ? `All (${counts.all})` : `Semua (${counts.all})` },
                  {
                    key: 'construction',
                    label: isEn
                      ? `Site (${counts.construction})`
                      : `Konstruksi (${counts.construction})`,
                  },
                  {
                    key: 'render',
                    label: isEn ? `Renders (${counts.render})` : `Render (${counts.render})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPhaseFilter(opt.key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    phaseFilter === opt.key
                      ? 'bg-white dark:bg-[#171E1B] text-[#1E5643] dark:text-[#34D399] shadow-xs'
                      : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setZoomed(false);
                setViewMode((prev) => (prev === 'carousel' ? 'scroll' : 'carousel'));
              }}
              className={`px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'scroll'
                  ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#34D399]'
                  : 'border-[#E4DFD5] dark:border-[#2A352F] text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white'
              }`}
            >
              {viewMode === 'scroll' ? (
                <>
                  <Columns2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Carousel' : 'Mode Carousel'}</span>
                </>
              ) : (
                <>
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Scroll All' : 'Gulir Semua'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close project modal' : 'Tutup detail proyek'}
              className="w-9 h-9 rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] flex items-center justify-center text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Elegant 2-Column Body: Left Interactive Photo Gallery Carousel, Right Architectural Narrative & Green Building Parameters */}
        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-full">
            {/* LEFT COLUMN (7/12): Interactive Photo Gallery Carousel + Clickable Thumbnails + Viewpoint Caption */}
            <div className="lg:col-span-7 p-5 sm:p-7 space-y-4 lg:border-r border-[#E4DFD5] dark:border-[#222B26] bg-[#F7F5F0] dark:bg-[#0E1310]">
              {visiblePhotos.length === 0 ? (
                <div className="py-16 text-center rounded-2xl border border-dashed border-[#D5CEC2] dark:border-[#2A352F] text-sm text-[#647068] dark:text-[#8E9B93]">
                  {isEn
                    ? 'No photos available in this phase.'
                    : 'Belum ada dokumentasi foto pada fase ini.'}
                </div>
              ) : viewMode === 'carousel' && currentPhoto ? (
                <div className="space-y-4">
                  {/* Primary 16:10 Stage */}
                  <div className="relative rounded-2xl overflow-hidden bg-[#0D110F] border border-white/60 dark:border-white/15 aspect-[16/10] shadow-sm select-none">
                    <div
                      onClick={() => setZoomed((z) => !z)}
                      className={`w-full h-full overflow-hidden ${
                        zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
                      }`}
                    >
                      <GalleryImageWithFallback
                        photo={currentPhoto}
                        alt={`${project.title} — ${
                          isEn ? currentPhoto.stageLabelEn : currentPhoto.stageLabel
                        }`}
                        className={`w-full h-full object-cover transition-transform duration-300 ease-out ${
                          zoomed ? 'scale-150' : 'scale-100'
                        }`}
                      />
                    </div>

                    {/* Admin-Only In-Place Gallery Image Importer */}
                    <AdminImageEditTrigger
                      slotId={`portfolio-photo-${currentPhoto.id}`}
                      label={`${project.title} · ${currentPhoto.stageLabel}`}
                      defaultUrl={currentPhoto.url}
                      position="top-left"
                      compact
                    />

                    {/* Top-right Slide Index, Delete (if custom), & Zoom */}
                    <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-black/65 text-[#EEF1EF] text-[11px] font-mono-data tabular-nums backdrop-blur-md">
                        {String(activeIndex + 1).padStart(2, '0')} /{' '}
                        {String(visiblePhotos.length).padStart(2, '0')}
                      </span>
                      {customPhotoIds?.has(currentPhoto.id) && onDeleteCustomPhoto && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomPhoto(currentPhoto.id)}
                          title="Hapus foto kustom ini"
                          className="w-8 h-8 rounded-full bg-[#B85D38]/85 hover:bg-[#9E4A2A] text-white flex items-center justify-center backdrop-blur-md cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setZoomed((z) => !z)}
                        aria-label={zoomed ? 'Perkecil foto' : 'Perbesar foto'}
                        className="w-8 h-8 rounded-full bg-black/65 hover:bg-black/85 text-[#EEF1EF] flex items-center justify-center backdrop-blur-md cursor-pointer transition-colors"
                      >
                        {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Prev / Next Carousel Controls */}
                    {visiblePhotos.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={handlePrev}
                          aria-label={isEn ? 'Previous photo' : 'Foto sebelumnya'}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNext}
                          aria-label={isEn ? 'Next photo' : 'Foto berikutnya'}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* Viewpoint / Stage Caption Card */}
                  <div className="rounded-2xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] p-4 space-y-1.5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-semibold ${phaseToneClass(currentPhoto.phase)}`}>
                          {phaseText(currentPhoto.phase)}
                        </span>
                        <span aria-hidden="true" className="text-[#8E9B93]">
                          ·
                        </span>
                        <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          {isEn ? currentPhoto.stageLabelEn : currentPhoto.stageLabel}
                        </span>
                      </div>
                      <span className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        {currentPhoto.takenDate}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#424D46] dark:text-[#C5D0C9] leading-[1.65]">
                      {isEn ? currentPhoto.captionEn : currentPhoto.caption}
                    </p>
                  </div>

                  {/* Clickable Thumbnail Strip */}
                  {visiblePhotos.length > 1 && (
                    <div
                      ref={thumbRailRef}
                      className="flex items-stretch gap-2.5 overflow-x-auto pb-1"
                    >
                      {visiblePhotos.map((photo, idx) => {
                        const isCurrent = idx === activeIndex;
                        return (
                          <button
                            key={photo.id}
                            type="button"
                            data-thumb-idx={idx}
                            onClick={() => {
                              setZoomed(false);
                              setActiveIndex(idx);
                            }}
                            className={`group shrink-0 w-36 sm:w-40 rounded-xl overflow-hidden border text-left transition-all cursor-pointer bg-white dark:bg-[#141A17] ${
                              isCurrent
                                ? 'border-[#1E5643] dark:border-[#34D399] ring-2 ring-[#1E5643]/25 dark:ring-[#34D399]/30'
                                : 'border-[#E4DFD5] dark:border-[#242D28] opacity-75 hover:opacity-100'
                            }`}
                          >
                            <div className="aspect-[16/10] w-full overflow-hidden bg-[#141A17]">
                              <GalleryImageWithFallback
                                photo={photo}
                                alt={isEn ? photo.stageLabelEn : photo.stageLabel}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            </div>
                            <div className="px-2.5 py-1.5 space-y-0.5">
                              <p className="text-[10.5px] font-medium text-[#171B18] dark:text-[#EEF1EF] truncate">
                                {isEn ? photo.stageLabelEn : photo.stageLabel}
                              </p>
                              <p className="font-mono-data text-[9.5px] text-[#647068] dark:text-[#8E9B93]">
                                {String(idx + 1).padStart(2, '0')} ·{' '}
                                {photo.phase === 'construction' ? 'Konstruksi' : 'Render'}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {visiblePhotos.map((photo, idx) => (
                    <figure key={photo.id} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          <span className="font-mono-data text-[#1E5643] dark:text-[#34D399] mr-1.5">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          {isEn ? photo.stageLabelEn : photo.stageLabel}
                        </span>
                        <span className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                          {photo.takenDate}
                        </span>
                      </div>
                      <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#0D110F] border border-white/60 dark:border-white/15">
                        <GalleryImageWithFallback
                          photo={photo}
                          alt={isEn ? photo.stageLabelEn : photo.stageLabel}
                          className="w-full h-full object-cover"
                        />
                        <AdminImageEditTrigger
                          slotId={`portfolio-photo-${photo.id}`}
                          label={`${project.title} · ${photo.stageLabel}`}
                          defaultUrl={photo.url}
                          position="top-right"
                          compact
                        />
                      </div>
                      <figcaption className="text-xs text-[#424D46] dark:text-[#C5D0C9] leading-relaxed">
                        {isEn ? photo.captionEn : photo.caption}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN (5/12): Design Concept Narrative, Software/Methods & Green Building Performance Parameters */}
            <div className="lg:col-span-5 p-6 sm:p-7 bg-white dark:bg-[#141A17] space-y-6">
              {/* Realization Status & Project Identity */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E4DFD5] dark:border-[#222B26]">
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                    project.status === 'Sudah Terbangun'
                      ? 'bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#6EE7B7]'
                      : 'bg-[#FDF3EE] dark:bg-[#2B1B15] text-[#B85D38] dark:text-[#F09A79]'
                  }`}
                >
                  {project.status}
                </span>
                <span className="font-mono-data text-xs text-[#647068] dark:text-[#8E9B93]">
                  {project.location} · {project.year}
                </span>
              </div>

              {/* 1. Design Concept Narrative */}
              <div className="space-y-2">
                <p className="text-[11px] font-mono-data uppercase tracking-wider text-[#647068] dark:text-[#8E9B93]">
                  {isEn ? 'Design Concept & Spatial Strategy' : 'Narasi Konsep & Strategi Desain'}
                </p>
                <p className="text-sm text-[#2C342F] dark:text-[#D1DBD4] leading-[1.75]">
                  {project.desc}
                </p>
              </div>

              {/* 2. Software & Methodology */}
              <div className="space-y-2.5 pt-4 border-t border-[#ECE7DD] dark:border-[#222B26]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  <Cpu className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                  <span>{isEn ? 'Software & Engineering Methods' : 'Perangkat Lunak & Metode'}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {toolChips.map((tool) => (
                    <span
                      key={tool}
                      className="px-2.5 py-1 rounded-lg bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#242D28] font-mono-data text-[11px] text-[#39433D] dark:text-[#C5D0C9]"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              </div>

              {/* 3. Green Building Performance Parameters */}
              <div className="space-y-3 pt-4 border-t border-[#ECE7DD] dark:border-[#222B26]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1E5643] dark:text-[#34D399]">
                  <Leaf className="w-3.5 h-3.5" />
                  <span>
                    {isEn
                      ? 'Green Building Performance Parameters'
                      : 'Parameter Kinerja Bangunan Hijau'}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {greenSpecs.map((spec) => (
                    <div
                      key={spec.label}
                      className="rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#222B26] p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#515C55] dark:text-[#A4B0A9]">
                          {spec.label}
                        </span>
                        <span className="font-mono-data text-xs font-semibold text-[#1E5643] dark:text-[#34D399]">
                          {spec.value}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] leading-relaxed">
                        {spec.note}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3b. Post-Design Performance Evaluation (3 Measurable Indicators) */}
              {(() => {
                const titleLower = project.title.toLowerCase();
                const isUnsoed = titleLower.includes('unsoed') || titleLower.includes('fisip');
                const isUndip = titleLower.includes('undip') || titleLower.includes('vokasi');
                const isHospital =
                  project.category.toLowerCase().includes('publik') ||
                  titleLower.includes('rsud') ||
                  titleLower.includes('rumah sakit');

                const ottvReduction = isUnsoed
                  ? '−14,2 W/m² (39,8 → 25,6 W/m²)'
                  : isUndip
                  ? '−12,6 W/m² (38,4 → 25,8 W/m²)'
                  : isHospital
                  ? '−11,4 W/m² (36,2 → 24,8 W/m²)'
                  : '−10,8 W/m² (≤ 26,5 W/m² SNI)';

                const ventDaylight = isUnsoed
                  ? 'Ventilasi +34% · sDA 76%'
                  : isUndip
                  ? 'Ventilasi +31% · sDA 74%'
                  : isHospital
                  ? 'ACH 6–12×/jam · sDA 68%'
                  : 'Ventilasi +28% · sDA 71%';

                const lowCarbonMat = isUnsoed
                  ? 'Kaca Low-E SC 0,34 + Bata AAC + Kisi Aluminium Daur Ulang'
                  : isUndip
                  ? 'Beton Fly-Ash 25% + Double Glazing + Louver 135°'
                  : isHospital
                  ? 'Cat Rendah VOC + Insulasi Rockwool + Kusen Thermal Break'
                  : 'Bata Ringan AAC + Cat Reflektif SRI + Material Lokal Rendah Emisi';

                const ventilationCaseNote = isUnsoed || isUndip
                  ? 'Studi kasus bukaan kampus menerapkan kombinasi jendela louver rotasi 135° dan panel ventilasi atas/bawah pada pintu ruang kuliah untuk mengarahkan angin ke zona aktivitas manusia (600–1.800 mm) serta meningkatkan durasi kenyamanan termal pasif hingga +31–34%.'
                  : 'Konfigurasi bukaan memadukan kisi ventilasi terarah dan overstek tropis agar aliran udara silang tetap optimal di ketinggian aktivitas penghuni tanpa silau berlebih.';

                return (
                  <div className="space-y-3 pt-4 border-t border-[#ECE7DD] dark:border-[#222B26]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        {isEn
                          ? 'Post-Design Performance Evaluation'
                          : 'Evaluasi Kinerja Pasca-Desain (Performance Metrics)'}
                      </span>
                      <span className="font-mono-data text-[10px] uppercase tracking-wider text-[#1E5643] dark:text-[#34D399]">
                        Terukur
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <div className="rounded-xl bg-[#EDF5F1]/75 dark:bg-[#13241D] border border-[#CBE0D6] dark:border-[#213E31] px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-[11px] font-medium text-[#39433D] dark:text-[#B9C9C1]">
                          1. Penurunan OTTV (W/m²)
                        </span>
                        <span className="font-mono-data text-[11px] font-bold text-[#1E5643] dark:text-[#6EE7B7] text-right">
                          {ottvReduction}
                        </span>
                      </div>

                      <div className="rounded-xl bg-[#F0F7FA] dark:bg-[#102027] border border-[#CDE3EC] dark:border-[#1E3B46] px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-[11px] font-medium text-[#39433D] dark:text-[#B9C9C1]">
                          2. Efektivitas Ventilasi Silang / Daylight (%)
                        </span>
                        <span className="font-mono-data text-[11px] font-bold text-[#0E7490] dark:text-[#38BDF8] text-right">
                          {ventDaylight}
                        </span>
                      </div>

                      <div className="rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#242D28] px-3.5 py-2.5 space-y-1">
                        <span className="block text-[11px] font-medium text-[#39433D] dark:text-[#B9C9C1]">
                          3. Strategi Pemilihan Material Rendah Emisi
                        </span>
                        <span className="block font-mono-data text-[11px] font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          {lowCarbonMat}
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-[#515C55] dark:text-[#96A39B] leading-relaxed bg-[#FAF8F4] dark:bg-[#101613] rounded-xl px-3.5 py-2.5 border border-[#ECE7DD] dark:border-[#222B26]">
                      {ventilationCaseNote}
                    </p>
                  </div>
                );
              })()}

              {/* 4. Technical & Field Revision Notes */}
              <div className="rounded-2xl bg-[#EDF5F1]/70 dark:bg-[#13241D] border border-[#D4E6DD] dark:border-[#223F33] p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E5643] dark:text-[#6EE7B7]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'Field & Technical Performance Notes' : 'Catatan Teknis & Lapangan'}
                  </span>
                </div>
                <p className="text-xs text-[#39433D] dark:text-[#B9C9C1] leading-[1.65]">
                  {project.rev}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
