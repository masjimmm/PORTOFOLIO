import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Image as ImageIcon,
  ImagePlus,
  Leaf,
  Link2,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  sanitizePhotoUrl,
  type GreenPerformanceSpec,
  PerformanceMetricItem,
  PortfolioProject,
  ProjectGalleryPhoto,
  ProjectPhotoPhase,
} from '../data/sniData';
import {
  compressPortfolioSlideImage,
  normalizePortfolioStatus,
  PORTFOLIO_CATEGORY_SUGGESTIONS,
  PORTFOLIO_STATUSES,
  removeDeletedPortfolioSlides,
} from '../utils/portfolioProjectStore';
import { AdminImageEditTrigger, useCustomImages } from './AdminEditableImage';
import { ImageLoadingSkeleton, LoadingImage } from './LoadingImage';

interface ProjectPhotoGalleryModalProps {
  project: PortfolioProject | null;
  lang: 'id' | 'en';
  onClose: () => void;
  canEdit?: boolean;
  startInEditMode?: boolean;
  onSaveProject?: (updated: PortfolioProject) => Promise<void> | void;
  onDeleteProject?: (project: PortfolioProject) => Promise<void> | void;
  customPhotoIds?: Set<string>;
  /** Foto cloud proyek masih dalam perjalanan (reload belum settle). */
  imagesPending?: boolean;
  onDeleteCustomPhoto?: (mediaId: string) => void;
}

type PhaseFilter = 'all' | ProjectPhotoPhase;
type GalleryViewMode = 'carousel' | 'scroll';

const SLIDE_CATEGORY_SUGGESTIONS = [
  'Konstruksi',
  'Render',
  'Shop Drawing',
  'Hasil Jadi',
  'Interior',
  'Eksterior',
  'Tapak & Lanskap',
];

const PERF_BADGE_SUGGESTIONS = ['TERUKUR', 'SIMULASI', 'TARGET', 'AUDIT LAPANGAN'];

export function getRealizationStatusBadgeClass(status: string): string {
  const lower = status.toLowerCase();
  if (lower.includes('desain') || lower.includes('visualisasi') || lower.includes('tidak terbangun') || lower.includes('konsep') || lower.includes('skripsi')) {
    return 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700';
  }
  if (lower.includes('sebagian') || lower.includes('konstruksi') || lower.includes('progres')) {
    return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60';
  }
  if (lower.includes('terbangun') || lower.includes('selesai')) {
    return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60';
  }
  return 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700';
}

export function deriveGreenBuildingSpecs(project: PortfolioProject): GreenPerformanceSpec[] {
  const cat = project.category.toLowerCase();
  if (cat.includes('pendidikan')) {
    return [
      {
        id: 'gs-edu-1',
        label: 'Target Selubung OTTV',
        value: '≤ 32 W/m²',
        note: 'SNI 6389:2020 · Overstek koridor & sirip vertikal',
      },
      {
        id: 'gs-edu-2',
        label: 'Pencahayaan Alami',
        value: '300–500 Lux',
        note: 'Bukaan dua sisi ruang belajar',
      },
      {
        id: 'gs-edu-3',
        label: 'Strategi Ventilasi',
        value: 'Silang & Stack',
        note: 'Pengurangan beban AC mekanis pada jam operasional pagi',
      },
    ];
  }
  if (cat.includes('publik') || cat.includes('kesehatan')) {
    return [
      {
        id: 'gs-pub-1',
        label: 'Kinerja Selubung & Atap',
        value: 'OTTV ≤ 35 · RTTV ≤ 28',
        note: 'Insulasi atap ganda & proteksi radiasi barat-timur',
      },
      {
        id: 'gs-pub-2',
        label: 'Efisiensi Energi IKE',
        value: 'Zona Efisien ESDM',
        note: 'Zonasi HVAC & pencahayaan LED ber-sensor hunian',
      },
      {
        id: 'gs-pub-3',
        label: 'Keandalan Utilitas',
        value: 'K3 & Manajemen Fasilitas',
        note: 'Sirkulasi evakuasi, utilitas kritis & aksesibilitas universal',
      },
    ];
  }
  if (cat.includes('komersial')) {
    return [
      {
        id: 'gs-com-1',
        label: 'Kaca & Peneduhan Fasad',
        value: 'SHGC ≤ 0.38',
        note: 'Reduksi radiasi langsung pada fasad komersial ber-WWR terukur',
      },
      {
        id: 'gs-com-2',
        label: 'Benchmark IKE',
        value: 'Permen ESDM 13/2012',
        note: 'Optimasi tata udara, pencahayaan display & kontrol beban puncak',
      },
      {
        id: 'gs-com-3',
        label: 'Mikroklimat Tapak',
        value: 'Mitigasi UHI',
        note: 'Perkerasan permeabel & kanopi vegetasi peneduh parkir',
      },
    ];
  }
  if (cat.includes('residensial') || cat.includes('hunian')) {
    return [
      {
        id: 'gs-res-1',
        label: 'Pendinginan Pasif',
        value: 'Cross-Ventilation',
        note: 'Orientasi bukaan sejajar angin dominan & inner court hijau',
      },
      {
        id: 'gs-res-2',
        label: 'Peneduhan Tropis',
        value: 'Overstek ≥ 1.1 m',
        note: 'Perlindungan tampias hujan tropis & sudut surya rendah',
      },
      {
        id: 'gs-res-3',
        label: 'Material Rendah Panas',
        value: 'Albedo Tinggi',
        note: 'Dinding bata ringan berplester cerah & atap berventilasi',
      },
    ];
  }
  return [
    {
      id: 'gs-gen-1',
      label: 'Kenyamanan Termal & Visual',
      value: 'SNI 6390 & 6197',
      note: 'Integrasi pencahayaan alami, akustik, dan kualitas udara ruang',
    },
    {
      id: 'gs-gen-2',
      label: 'Efisiensi Material',
      value: 'Low-VOC & Lokal',
      note: 'Pemilihan material tahan lembap dan minim perawatan jangka panjang',
    },
    {
      id: 'gs-gen-3',
      label: 'Kinerja Energi',
      value: 'Optimalisasi LED & HVAC',
      note: 'Zonasi pencahayaan tugas & tata udara hemat daya',
    },
  ];
}

function deriveDefaultPerformanceEvaluation(project: PortfolioProject): {
  badge: string;
  metrics: PerformanceMetricItem[];
  note: string;
} {
  const titleLower = project.title.toLowerCase();
  const isUnsoed = titleLower.includes('unsoed') || titleLower.includes('fisip');
  const isUndip = titleLower.includes('undip') || titleLower.includes('vokasi');
  const isHospital =
    project.category.toLowerCase().includes('publik') ||
    project.category.toLowerCase().includes('kesehatan') ||
    titleLower.includes('rsud') ||
    titleLower.includes('rumah sakit');

  const ottvReduction = isUnsoed
    ? '−14,2 W/m²'
    : isUndip
      ? '−12,6 W/m²'
      : isHospital
        ? '−11,4 W/m²'
        : '−10,8 W/m²';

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

  const note =
    isUnsoed || isUndip
      ? 'Studi kasus bukaan kampus menerapkan kombinasi jendela louver rotasi 135° dan panel ventilasi atas/bawah pada pintu ruang kuliah untuk mengarahkan angin ke zona aktivitas manusia 600–1.800 mm serta meningkatkan durasi kenyamanan termal pasif hingga +31–34%.'
      : 'Konfigurasi bukaan memadukan kisi ventilasi terarah dan overstek tropis agar aliran udara silang tetap optimal di ketinggian aktivitas penghuni tanpa silau berlebih.';

  return {
    badge: 'TERUKUR',
    metrics: [
      { id: 'pm-1', label: '1. Penurunan OTTV', value: ottvReduction },
      { id: 'pm-2', label: '2. Efektivitas Ventilasi Silang / Daylight', value: ventDaylight },
      { id: 'pm-3', label: '3. Strategi Pemilihan Material Rendah Emisi', value: lowCarbonMat },
    ],
    note,
  };
}

function buildEditableDraft(project: PortfolioProject): PortfolioProject {
  const defaultPerf = deriveDefaultPerformanceEvaluation(project);
  const keptGallery = removeDeletedPortfolioSlides(
    project.id,
    project.title,
    project.gallery
  );
  const initialGallery: ProjectGalleryPhoto[] =
    keptGallery && keptGallery.length > 0
      ? keptGallery.map((g) => ({
          ...g,
          url: sanitizePhotoUrl(g.url),
          categoryLabel:
            g.categoryLabel || (g.phase === 'construction' ? 'Konstruksi' : 'Render'),
        }))
      : sanitizePhotoUrl(project.image)
        ? [
          {
            id: `slide-${project.id}-1`,
            url: sanitizePhotoUrl(project.image),
            phase: 'render',
            categoryLabel: 'Render',
            stageLabel: `${project.title} — Tampak Utama`,
            stageLabelEn: `${project.title} — Primary View`,
            caption: project.desc,
            captionEn: project.desc,
            takenDate: `${project.status} · ${project.year}`,
          },
        ]
        : [];

  return {
    ...project,
    gallery: initialGallery,
    greenSpecs:
      project.greenSpecs !== undefined
        ? project.greenSpecs.map((s, idx) => ({ ...s, id: s.id || `gs-${idx + 1}` }))
        : deriveGreenBuildingSpecs(project),
    performanceBadge:
      project.performanceBadge !== undefined ? project.performanceBadge : defaultPerf.badge,
    performanceMetrics:
      project.performanceMetrics !== undefined
        ? project.performanceMetrics.map((m, idx) => ({ ...m, id: m.id || `pm-${idx + 1}` }))
        : defaultPerf.metrics,
    performanceNote:
      project.performanceNote !== undefined ? project.performanceNote : defaultPerf.note,
  };
}

const GalleryImageWithFallback: React.FC<{
  photo: ProjectGalleryPhoto;
  alt: string;
  className?: string;
}> = ({ photo, alt, className = '' }) => {
  const { resolveImage, imagesSettled } = useCustomImages();
  const resolvedUrl = resolveImage(`portfolio-photo-${photo.id}`, photo.url);

  if (!resolvedUrl) {
    // Slot foto ada tetapi URL-nya masih menunggu cloud: animasi loading.
    // Sudah settle dan memang kosong: keterangan teks seperti semula.
    if (!imagesSettled) {
      return (
        <span className="relative block h-full w-full overflow-hidden">
          <ImageLoadingSkeleton label={`Memuat foto ${photo.stageLabel}...`} showLabel />
        </span>
      );
    }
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
    <LoadingImage
      src={resolvedUrl}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      loadingLabel={`Memuat foto ${photo.stageLabel}...`}
      className={className}
    />
  );
};

export const ProjectPhotoGalleryModal: React.FC<ProjectPhotoGalleryModalProps> = ({
  project,
  lang,
  onClose,
  canEdit = false,
  startInEditMode = false,
  onSaveProject,
  onDeleteProject,
  customPhotoIds,
  onDeleteCustomPhoto,
  imagesPending = false,
}) => {
  const isEn = lang === 'en';
  // Proyek terakhir tetap dirender selama animasi geser keluar (slide back),
  // jadi tombol back HP/browser menutup detail dengan efek geser ke kanan.
  const [renderProject, setRenderProject] = useState(project);
  const [isClosing, setIsClosing] = useState(false);
  useEffect(() => {
    if (project) {
      setRenderProject(project);
      setIsClosing(false);
      return;
    }
    if (!renderProject) return;
    setIsClosing(true);
    const t = window.setTimeout(() => {
      setRenderProject(null);
      setIsClosing(false);
    }, 340);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('all');
  const [viewMode, setViewMode] = useState<GalleryViewMode>('scroll');
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  // Admin Edit Mode state
  const [isEditMode, setIsEditMode] = useState(false);
  const [draft, setDraft] = useState<PortfolioProject | null>(null);
  const [newToolInput, setNewToolInput] = useState('');
  const [slideUrlDraft, setSlideUrlDraft] = useState('');
  const [showAddSlideUrl, setShowAddSlideUrl] = useState(false);
  const [slideBusy, setSlideBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const thumbRailRef = useRef<HTMLDivElement | null>(null);
  const addSlideFileRef = useRef<HTMLInputElement | null>(null);
  const replaceSlideFileRef = useRef<HTMLInputElement | null>(null);

  // Sync draft & reset when opening another project
  useEffect(() => {
    if (!project) {
      setIsEditMode(false);
      setDraft(null);
      setConfirmDelete(false);
      setEditError(null);
      return;
    }
    setPhaseFilter('all');
    setViewMode(canEdit && startInEditMode ? 'carousel' : 'scroll');
    setActiveIndex(0);
    setZoomed(false);
    setConfirmDelete(false);
    setEditError(null);
    setNewToolInput('');
    setSlideUrlDraft('');
    setShowAddSlideUrl(false);

    if (canEdit && startInEditMode) {
      setDraft(buildEditableDraft(project));
      setIsEditMode(true);
    } else {
      setIsEditMode(false);
      setDraft(null);
    }
  }, [project?.id, canEdit, startInEditMode]);

  // Force exit edit mode if admin logs out while modal is open
  useEffect(() => {
    if (!canEdit && isEditMode) {
      setViewMode('scroll');
      setIsEditMode(false);
      setDraft(null);
      setConfirmDelete(false);
    }
  }, [canEdit, isEditMode]);

  const activeData = isEditMode && draft ? draft : renderProject;

  const allPhotos = useMemo(() => {
    if (!activeData) return [];
    const keptGallery = removeDeletedPortfolioSlides(
      activeData.id,
      activeData.title,
      activeData.gallery
    );
    if (keptGallery && keptGallery.length > 0) return keptGallery;
    if (sanitizePhotoUrl(activeData.image)) {
      return [
        {
          id: `fallback-${activeData.id}`,
          url: sanitizePhotoUrl(activeData.image),
          phase: 'render' as const,
          categoryLabel: 'Render',
          stageLabel: 'Visualisasi Proyek',
          stageLabelEn: 'Project Visualization',
          caption: activeData.desc,
          captionEn: activeData.desc,
          takenDate: activeData.year,
        },
      ];
    }
    return [];
  }, [activeData]);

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
    if (isEditMode || phaseFilter === 'all') return allPhotos;
    return allPhotos.filter((p) => p.phase === phaseFilter);
  }, [allPhotos, phaseFilter, isEditMode]);

  useEffect(() => {
    setActiveIndex((prev) =>
      visiblePhotos.length === 0 ? 0 : Math.min(prev, visiblePhotos.length - 1)
    );
    setZoomed(false);
  }, [phaseFilter, visiblePhotos.length]);

  useEffect(() => {
    if (!renderProject) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [renderProject]);

  useEffect(() => {
    if (!project) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (zoomed) setZoomed(false);
        else if (!isTyping) onClose();
      } else if (!isTyping && viewMode === 'carousel' && visiblePhotos.length > 1) {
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
    if (!activeBtn) return;
    // Geser hanya strip thumbnail-nya. scrollIntoView ikut menggeser
    // kontainer modal/halaman di HP sehingga modal tampak bergeser
    // ke kanan dan terpotong mulai foto ketiga.
    const railRect = rail.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const target =
      rail.scrollLeft +
      (btnRect.left - railRect.left) -
      (rail.clientWidth - btnRect.width) / 2;
    rail.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  }, [activeIndex, viewMode]);

  if (!renderProject || !activeData || typeof document === 'undefined') return null;

  const currentPhoto = visiblePhotos[activeIndex] ?? visiblePhotos[0] ?? null;
  const toolChips = activeData.tools
    .split(/[,·/|]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const displayGreenSpecs =
    activeData.greenSpecs !== undefined
      ? activeData.greenSpecs
      : deriveGreenBuildingSpecs(activeData);

  const defaultPerf = deriveDefaultPerformanceEvaluation(activeData);
  const displayPerfBadge =
    activeData.performanceBadge !== undefined ? activeData.performanceBadge : defaultPerf.badge;
  const displayPerfMetrics =
    activeData.performanceMetrics !== undefined
      ? activeData.performanceMetrics
      : defaultPerf.metrics;
  const displayPerfNote =
    activeData.performanceNote !== undefined ? activeData.performanceNote : defaultPerf.note;

  // =========================================================================
  // EDIT MODE HANDLERS (ADMIN ONLY)
  // =========================================================================
  const enterEditMode = () => {
    if (!canEdit || !project) return;
    setDraft(buildEditableDraft(project));
    setPhaseFilter('all');
    setViewMode('carousel');
    setZoomed(false);
    setConfirmDelete(false);
    setEditError(null);
    setIsEditMode(true);
  };

  const cancelEditMode = () => {
    setViewMode('scroll');
    setIsEditMode(false);
    setDraft(null);
    setConfirmDelete(false);
    setEditError(null);
    setShowAddSlideUrl(false);
  };

  const updateDraftField = <K extends keyof PortfolioProject>(
    key: K,
    value: PortfolioProject[K]
  ) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const updateActiveSlide = (patch: Partial<ProjectGalleryPhoto>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const slides = [...prev.gallery];
      if (!slides[activeIndex]) return prev;
      const merged: ProjectGalleryPhoto = {
        ...slides[activeIndex],
        ...patch,
      };
      if (patch.stageLabel !== undefined) merged.stageLabelEn = patch.stageLabel;
      if (patch.caption !== undefined) merged.captionEn = patch.caption;
      slides[activeIndex] = merged;
      return {
        ...prev,
        gallery: slides,
        image: slides[0]?.url || prev.image,
      };
    });
  };

  const handleAddSlideFile = async (file: File) => {
    if (!canEdit) return;
    setEditError(null);
    if (!file.type.startsWith('image/')) {
      setEditError('Harap pilih berkas gambar JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setEditError('Ukuran gambar melebihi 12 MB.');
      return;
    }
    setSlideBusy(true);
    try {
      const compressed = await compressPortfolioSlideImage(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim();
      setDraft((prev) => {
        if (!prev) return prev;
        if (prev.gallery.length >= 12) {
          setEditError('Maksimal 12 slide foto per proyek agar tetap ringan di perangkat mobile.');
          return prev;
        }
        const nextSlide: ProjectGalleryPhoto = {
          id: `slide-${prev.id}-${Date.now()}`,
          url: compressed,
          phase: 'render',
          categoryLabel: 'Render',
          stageLabel: cleanName || `Slide ${String(prev.gallery.length + 1).padStart(2, '0')}`,
          stageLabelEn: cleanName || `Slide ${String(prev.gallery.length + 1).padStart(2, '0')}`,
          caption: 'Dokumentasi visual proyek arsitektur.',
          captionEn: 'Architectural project visual documentation.',
          takenDate: `${prev.year}`,
        };
        const nextGallery = [...prev.gallery, nextSlide];
        setActiveIndex(nextGallery.length - 1);
        return {
          ...prev,
          gallery: nextGallery,
          image: nextGallery[0]?.url || prev.image,
        };
      });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal memproses gambar slide.');
    } finally {
      setSlideBusy(false);
      if (addSlideFileRef.current) addSlideFileRef.current.value = '';
    }
  };

  const handleAddSlideByUrl = () => {
    const trimmed = slideUrlDraft.trim();
    if (!trimmed.startsWith('https://')) {
      setEditError('URL gambar slide harus diawali dengan https://');
      return;
    }
    setEditError(null);
    setDraft((prev) => {
      if (!prev) return prev;
      if (prev.gallery.length >= 12) {
        setEditError('Maksimal 12 slide foto per proyek.');
        return prev;
      }
      const nextSlide: ProjectGalleryPhoto = {
        id: `slide-${prev.id}-${Date.now()}`,
        url: trimmed,
        phase: 'render',
        categoryLabel: 'Render',
        stageLabel: `Dokumentasi ${String(prev.gallery.length + 1).padStart(2, '0')}`,
        stageLabelEn: `Documentation ${String(prev.gallery.length + 1).padStart(2, '0')}`,
        caption: 'Dokumentasi visual proyek.',
        captionEn: 'Project visual documentation.',
        takenDate: prev.year,
      };
      const nextGallery = [...prev.gallery, nextSlide];
      setActiveIndex(nextGallery.length - 1);
      return {
        ...prev,
        gallery: nextGallery,
        image: nextGallery[0]?.url || prev.image,
      };
    });
    setSlideUrlDraft('');
    setShowAddSlideUrl(false);
  };

  const handleReplaceSlideFile = async (file: File) => {
    if (!canEdit) return;
    setEditError(null);
    if (!file.type.startsWith('image/')) {
      setEditError('Harap pilih berkas gambar JPG, PNG, atau WebP.');
      return;
    }
    setSlideBusy(true);
    try {
      const compressed = await compressPortfolioSlideImage(file);
      // Assign a fresh slide ID so any legacy customImages slot override never masks the newly uploaded photo
      setDraft((prev) => {
        if (!prev) return prev;
        const slides = [...prev.gallery];
        if (!slides[activeIndex]) return prev;
        slides[activeIndex] = {
          ...slides[activeIndex],
          id: `slide-${prev.id}-${Date.now()}`,
          url: compressed,
        };
        return {
          ...prev,
          gallery: slides,
          image: slides[0]?.url || prev.image,
        };
      });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal mengganti gambar slide.');
    } finally {
      setSlideBusy(false);
      if (replaceSlideFileRef.current) replaceSlideFileRef.current.value = '';
    }
  };

  const handleDeleteSlide = (idx: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextGallery = prev.gallery.filter((_, i) => i !== idx);
      setActiveIndex((cur) =>
        nextGallery.length === 0 ? 0 : Math.min(cur, nextGallery.length - 1)
      );
      return {
        ...prev,
        gallery: nextGallery,
        image: nextGallery[0]?.url || prev.image,
      };
    });
  };

  const handleMoveSlide = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.gallery.length) return prev;
      const nextGallery = [...prev.gallery];
      const [moved] = nextGallery.splice(idx, 1);
      nextGallery.splice(target, 0, moved);
      setActiveIndex(target);
      return {
        ...prev,
        gallery: nextGallery,
        image: nextGallery[0]?.url || prev.image,
      };
    });
  };

  const handleMakeSlideCover = (idx: number) => {
    if (idx <= 0) return;
    setDraft((prev) => {
      if (!prev || idx >= prev.gallery.length) return prev;
      const nextGallery = [...prev.gallery];
      const [chosen] = nextGallery.splice(idx, 1);
      nextGallery.unshift(chosen);
      setActiveIndex(0);
      return {
        ...prev,
        gallery: nextGallery,
        image: nextGallery[0]?.url || prev.image,
      };
    });
  };

  const handleAddToolChip = () => {
    const clean = newToolInput.trim();
    if (!clean || !draft) return;
    const existing = draft.tools
      .split(/[,·/|]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (!existing.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      existing.push(clean);
    }
    updateDraftField('tools', existing.join(' · '));
    setNewToolInput('');
  };

  const handleRemoveToolChip = (chipToRemove: string) => {
    if (!draft) return;
    const remaining = draft.tools
      .split(/[,·/|]+/)
      .map((t) => t.trim())
      .filter((t) => t && t !== chipToRemove);
    updateDraftField('tools', remaining.join(' · '));
  };

  const handleAddGreenSpec = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      const list = prev.greenSpecs || [];
      if (list.length >= 12) return prev;
      return {
        ...prev,
        greenSpecs: [
          ...list,
          {
            id: `gs-${Date.now()}`,
            label: 'Parameter Kinerja Baru',
            value: 'Target Terukur',
            note: 'Deskripsi singkat strategi green building.',
          },
        ],
      };
    });
  };

  const handleUpdateGreenSpec = (idx: number, patch: Partial<GreenPerformanceSpec>) => {
    setDraft((prev) => {
      if (!prev || !prev.greenSpecs) return prev;
      const next = prev.greenSpecs.map((item, i) => (i === idx ? { ...item, ...patch } : item));
      return { ...prev, greenSpecs: next };
    });
  };

  const handleRemoveGreenSpec = (idx: number) => {
    setDraft((prev) => {
      if (!prev || !prev.greenSpecs) return prev;
      return { ...prev, greenSpecs: prev.greenSpecs.filter((_, i) => i !== idx) };
    });
  };

  const handleAddPerfMetric = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      const list = prev.performanceMetrics || [];
      if (list.length >= 12) return prev;
      return {
        ...prev,
        performanceMetrics: [
          ...list,
          {
            id: `pm-${Date.now()}`,
            label: `${list.length + 1}. Indikator Kinerja Baru`,
            value: 'Nilai / Target',
          },
        ],
      };
    });
  };

  const handleUpdatePerfMetric = (idx: number, patch: Partial<PerformanceMetricItem>) => {
    setDraft((prev) => {
      if (!prev || !prev.performanceMetrics) return prev;
      const next = prev.performanceMetrics.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      );
      return { ...prev, performanceMetrics: next };
    });
  };

  const handleRemovePerfMetric = (idx: number) => {
    setDraft((prev) => {
      if (!prev || !prev.performanceMetrics) return prev;
      return {
        ...prev,
        performanceMetrics: prev.performanceMetrics.filter((_, i) => i !== idx),
      };
    });
  };

  const handleCommitSave = async () => {
    if (!canEdit || !draft || !onSaveProject) return;
    setEditError(null);
    if (!draft.title.trim()) {
      setEditError('Judul proyek tidak boleh kosong.');
      return;
    }
    setSaving(true);
    try {
      const cleanedProject: PortfolioProject = {
        ...draft,
        title: draft.title.trim(),
        category: draft.category.trim() || 'Publik',
        location: draft.location.trim() || 'Indonesia',
        year: draft.year.trim() || String(new Date().getFullYear()),
        status: normalizePortfolioStatus(draft.status),
        tools: draft.tools.trim() || 'Arsitektur',
        desc: draft.desc.trim(),
        rev: draft.rev.trim(),
        image: sanitizePhotoUrl(draft.gallery[0]?.url || draft.image),
        greenSpecs: (draft.greenSpecs || []).map((s) => ({
          ...s,
          label: s.label.trim() || 'Parameter',
          value: s.value.trim() || '—',
          note: s.note.trim(),
        })),
        performanceBadge: (draft.performanceBadge || '').trim(),
        performanceMetrics: (draft.performanceMetrics || []).map((m) => ({
          ...m,
          label: m.label.trim() || 'Metrik',
          value: m.value.trim() || '—',
        })),
        performanceNote: (draft.performanceNote || '').trim(),
      };
      await onSaveProject(cleanedProject);
      setViewMode('scroll');
      setIsEditMode(false);
      setDraft(null);
      setConfirmDelete(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan proyek.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!canEdit || !project || !onDeleteProject) return;
    setSaving(true);
    try {
      await onDeleteProject(project);
      setIsEditMode(false);
      setDraft(null);
      setConfirmDelete(false);
      onClose();
    } finally {
      setSaving(false);
    }
  };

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

  const slideCategoryText = (photo: ProjectGalleryPhoto) => {
    if (photo.categoryLabel && photo.categoryLabel.trim()) return photo.categoryLabel;
    if (photo.phase === 'construction') {
      return isEn ? 'Construction Phase' : 'Fase Konstruksi';
    }
    return isEn ? 'Final Architectural Render' : 'Render Akhir Arsitektur';
  };

  const phaseToneClass = (phase: ProjectPhotoPhase) =>
    phase === 'construction'
      ? 'text-[#B85D38] dark:text-[#F09A79]'
      : 'text-[#1E5643] dark:text-[#34D399]';

  const inputClass =
    'w-full px-3 py-2 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#DDD7CB] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF] focus:outline-none focus:border-[#1E5643] dark:focus:border-[#34D399] transition-colors';

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: isClosing ? 0 : 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={`no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-md p-2 sm:p-5 ${isClosing ? 'pointer-events-none' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="proj-gallery-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, x: '100%' }}
        animate={{ opacity: isClosing ? 0.6 : 1, x: isClosing ? '100%' : 0 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="w-[96vw] sm:w-full max-w-6xl max-h-[92vh] rounded-t-[28px] sm:rounded-[28px] bg-white/80 dark:bg-[#0F1C16]/90 backdrop-blur-2xl border border-white/80 dark:border-emerald-400/20 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.18)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hidden file inputs for Admin multi-slide upload / replace */}
        {canEdit && (
          <>
            <input
              ref={addSlideFileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleAddSlideFile(file);
              }}
            />
            <input
              ref={replaceSlideFileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleReplaceSlideFile(file);
              }}
            />
            <datalist id="portfolio-cat-suggestions">
              {PORTFOLIO_CATEGORY_SUGGESTIONS.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
            <datalist id="portfolio-status-suggestions">
              {PORTFOLIO_STATUSES.map((st) => (
                <option key={st} value={st} />
              ))}
            </datalist>
            <datalist id="portfolio-slide-cat-suggestions">
              {SLIDE_CATEGORY_SUGGESTIONS.map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>
            <datalist id="portfolio-perf-badge-suggestions">
              {PERF_BADGE_SUGGESTIONS.map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>
          </>
        )}

        {/* Top Modal Header */}
        <div className="px-5 sm:px-8 py-4 bg-white dark:bg-[#141A17] border-b border-[#E4DFD5] dark:border-[#222B26] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Back to project list' : 'Kembali ke daftar proyek'}
            className="hidden md:inline-flex min-h-[44px] px-4 py-2.5 rounded-full bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#041A12] text-sm font-semibold items-center gap-1.5 shadow-sm transition-all whitespace-nowrap cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{isEn ? 'Back' : 'Kembali'}</span>
          </button>
          {isEditMode && draft ? (
            <div className="flex-1 min-w-[260px] space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  list="portfolio-cat-suggestions"
                  value={draft.category}
                  onChange={(e) => updateDraftField('category', e.target.value)}
                  placeholder="Kategori proyek"
                  maxLength={48}
                  aria-label="Kategori proyek"
                  className="w-36 sm:w-40 px-2.5 py-1.5 rounded-lg bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#1E5643]/35 dark:border-[#34D399]/35 text-xs font-mono-data uppercase tracking-wider text-[#1E5643] dark:text-[#34D399] font-semibold focus:outline-none"
                />
                <input
                  type="text"
                  value={draft.location}
                  onChange={(e) => updateDraftField('location', e.target.value)}
                  placeholder="Lokasi / Kota"
                  maxLength={120}
                  aria-label="Lokasi proyek"
                  className="w-36 sm:w-44 px-2.5 py-1.5 rounded-lg bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#DDD7CB] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF] focus:outline-none"
                />
                <input
                  type="text"
                  value={draft.year}
                  onChange={(e) => updateDraftField('year', e.target.value)}
                  placeholder="Tahun"
                  maxLength={20}
                  aria-label="Tahun proyek"
                  className="w-24 px-2.5 py-1.5 rounded-lg bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#DDD7CB] dark:border-[#2A352F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF] focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => updateDraftField('title', e.target.value)}
                placeholder="Judul Proyek"
                maxLength={160}
                aria-label="Judul proyek"
                className="w-full px-3 py-2 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#1E5643]/40 dark:border-[#34D399]/40 font-serif-display text-xl sm:text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF] focus:outline-none"
              />
            </div>
          ) : (
            <div className="w-full min-w-0 space-y-0.5 sm:w-auto sm:flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#647068] dark:text-[#8E9B93]">
                <span className="font-mono-data uppercase tracking-wider text-[#1E5643] dark:text-[#34D399] font-semibold">
                  {activeData.category}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {activeData.location}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-data tabular-nums">{activeData.year}</span>
              </div>
              <h2
                id="proj-gallery-title"
                className="break-words font-serif-display text-2xl sm:text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF] tracking-tight leading-tight"
              >
                {activeData.title}
              </h2>
            </div>
          )}

          {/* Header Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isEditMode && (
              <>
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

              </>
            )}

            {/* Admin-Only Edit / Save / Cancel Controls */}
            {canEdit && !isEditMode && (
              <button
                type="button"
                onClick={enterEditMode}
                className="px-4 py-2 rounded-full bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#041A12] text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Edit Project' : 'Edit Proyek'}</span>
              </button>
            )}

            {canEdit && isEditMode && (
              <>
                <button
                  type="button"
                  onClick={cancelEditMode}
                  disabled={saving}
                  className="px-3.5 py-2 rounded-full border border-[#D8D3C8] dark:border-[#2A352F] text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void handleCommitSave()}
                  disabled={saving || slideBusy}
                  className="px-4 py-2 rounded-full bg-emerald-800 hover:bg-emerald-900 dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#041A12] text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close project modal' : 'Tutup detail proyek'}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-[#E4DFD5] dark:border-[#2A352F] flex items-center justify-center text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Edit Error Banner */}
        {isEditMode && editError && (
          <div className="px-5 sm:px-8 py-2.5 bg-[#FDF3EF] dark:bg-[#2A1914] border-b border-[#F0C8B8] dark:border-[#4A2C21] text-xs text-[#B85D38] dark:text-[#F09A79] flex items-center justify-between gap-2">
            <span>{editError}</span>
            <button
              type="button"
              onClick={() => setEditError(null)}
              className="p-1 cursor-pointer"
              aria-label="Tutup pesan kesalahan"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 2-Column Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-full">
            {/* LEFT COLUMN (7/12): Interactive Photo Gallery Carousel + Multi-Slide CRUD (Admin Edit Mode) */}
            {(allPhotos.length > 0 || (canEdit && isEditMode)) && (
            <div className="lg:col-span-7 p-5 sm:p-7 space-y-4 lg:border-r border-[#E4DFD5] dark:border-[#222B26] bg-[#F7F5F0] dark:bg-[#0E1310]">
              {/* Admin Edit Mode Slide Toolbar */}
              {canEdit && isEditMode && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] px-3.5 py-2.5">
                  <span className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5">
                    <ImagePlus className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                    <span>Kelola Slide Galeri · {allPhotos.length}/12</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={slideBusy || allPhotos.length >= 12}
                      onClick={() => addSlideFileRef.current?.click()}
                      className="px-3 py-1.5 rounded-full bg-emerald-800 hover:bg-emerald-900 dark:bg-[#34D399] text-white dark:text-[#041A12] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {slideBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Plus className="w-3 h-3" />
                      )}
                      <span>Tambah Slide Foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddSlideUrl((v) => !v)}
                      className="px-2.5 py-1.5 rounded-full border border-[#DDD7CB] dark:border-[#2A352F] text-[11px] font-medium text-[#424D46] dark:text-[#C5D0C9] hover:border-[#1E5643] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Link2 className="w-3 h-3" />
                      <span>Via URL</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Optional Add Slide via URL Bar */}
              {canEdit && isEditMode && showAddSlideUrl && (
                <div className="flex items-center gap-2 rounded-2xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] p-2.5">
                  <input
                    type="url"
                    value={slideUrlDraft}
                    onChange={(e) => setSlideUrlDraft(e.target.value)}
                    placeholder="https://... (URL gambar slide baru)"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={handleAddSlideByUrl}
                    className="px-3.5 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Tambahkan
                  </button>
                </div>
              )}

              {visiblePhotos.length === 0 && imagesPending && !isEditMode ? (
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#10B981]/25 dark:border-[#34D399]/25">
                  <ImageLoadingSkeleton
                    label={isEn ? 'Loading project photos...' : 'Memuat foto proyek...'}
                    showLabel
                  />
                </div>
              ) : visiblePhotos.length === 0 ? (
                <div className="py-16 text-center rounded-2xl border border-dashed border-[#D5CEC2] dark:border-[#2A352F] text-sm text-[#647068] dark:text-[#8E9B93] space-y-3">
                  <p>
                    {isEn
                      ? 'No photos available in this phase.'
                      : 'Belum ada dokumentasi foto pada fase ini.'}
                  </p>
                  {canEdit && isEditMode && (
                    <button
                      type="button"
                      onClick={() => addSlideFileRef.current?.click()}
                      className="px-4 py-2 rounded-full bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Unggah Slide Pertama</span>
                    </button>
                  )}
                </div>
              ) : viewMode === 'carousel' && currentPhoto ? (
                <div className="space-y-4">
                  {/* Primary 16:10 Stage */}
                  <div className="relative rounded-2xl overflow-hidden bg-[#0D110F] border border-white/60 dark:border-white/15 aspect-[16/10] shadow-sm select-none">
                    <div
                      onClick={() => {
                        if (!isEditMode) setZoomed((z) => !z);
                      }}
                      className={`w-full h-full overflow-hidden ${
                        isEditMode ? '' : zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
                      }`}
                    >
                      <GalleryImageWithFallback
                        photo={currentPhoto}
                        alt={`${activeData.title} — ${
                          isEn ? currentPhoto.stageLabelEn : currentPhoto.stageLabel
                        }`}
                        className={`w-full h-full object-cover transition-transform duration-300 ease-out ${
                          zoomed && !isEditMode ? 'scale-150' : 'scale-100'
                        }`}
                      />
                    </div>

                    {/* In-Place Image Replace when in View Mode (Admin Only) */}
                    {!isEditMode && (
                      <AdminImageEditTrigger
                        slotId={`portfolio-photo-${currentPhoto.id}`}
                        label={`${activeData.title} · ${currentPhoto.stageLabel}`}
                        defaultUrl={currentPhoto.url}
                        position="top-left"
                        compact
                      />
                    )}

                    {/* Edit Mode Stage Controls (Top-Left: Replace / Set Cover / Reorder / Delete) */}
                    {canEdit && isEditMode && (
                      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-10">
                        <button
                          type="button"
                          onClick={() => replaceSlideFileRef.current?.click()}
                          className="px-2.5 py-1.5 rounded-full bg-black/80 hover:bg-black/95 text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <UploadCloud className="w-3 h-3 text-[#34D399]" />
                          <span>Ganti Foto</span>
                        </button>
                        {activeIndex === 0 ? (
                          <span className="px-2.5 py-1.5 rounded-full bg-[#1E5643]/95 text-white text-[10.5px] font-semibold inline-flex items-center gap-1">
                            <Check className="w-3 h-3" />
                            <span>Sampul Kartu</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleMakeSlideCover(activeIndex)}
                            title="Pindahkan ke slide 1 agar tampil sebagai sampul kartu portofolio"
                            className="px-2.5 py-1.5 rounded-full bg-[#1E5643]/92 hover:bg-[#164233] text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ImageIcon className="w-3 h-3" />
                            <span>Jadikan Sampul</span>
                          </button>
                        )}
                        {visiblePhotos.length > 1 && (
                          <>
                            <button
                              type="button"
                              disabled={activeIndex === 0}
                              onClick={() => handleMoveSlide(activeIndex, -1)}
                              title="Geser slide ke kiri"
                              className="w-7 h-7 rounded-full bg-black/78 hover:bg-black text-white flex items-center justify-center cursor-pointer disabled:opacity-35"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={activeIndex === visiblePhotos.length - 1}
                              onClick={() => handleMoveSlide(activeIndex, 1)}
                              title="Geser slide ke kanan"
                              className="w-7 h-7 rounded-full bg-black/78 hover:bg-black text-white flex items-center justify-center cursor-pointer disabled:opacity-35"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteSlide(activeIndex)}
                          title="Hapus slide ini"
                          className="px-2.5 py-1.5 rounded-full bg-[#B85D38]/92 hover:bg-[#9E4A2A] text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    )}

                    {/* Top-right Slide Index, Delete (if legacy custom), & Zoom */}
                    <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-black/78 text-[#EEF1EF] text-[11px] font-mono-data tabular-nums">
                        {String(activeIndex + 1).padStart(2, '0')} /{' '}
                        {String(visiblePhotos.length).padStart(2, '0')}
                      </span>
                      {!isEditMode &&
                        canEdit &&
                        customPhotoIds?.has(currentPhoto.id) &&
                        onDeleteCustomPhoto && (
                          <button
                            type="button"
                            onClick={() => onDeleteCustomPhoto(currentPhoto.id)}
                            title="Hapus foto kustom ini"
                            className="w-8 h-8 rounded-full bg-[#B85D38]/92 hover:bg-[#9E4A2A] text-white flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      {!isEditMode && (
                        <button
                          type="button"
                          onClick={() => setZoomed((z) => !z)}
                          aria-label={zoomed ? 'Perkecil foto' : 'Perbesar foto'}
                          className="w-8 h-8 rounded-full bg-black/78 hover:bg-black/90 text-[#EEF1EF] flex items-center justify-center cursor-pointer transition-colors"
                        >
                          {zoomed ? (
                            <ZoomOut className="w-4 h-4" />
                          ) : (
                            <ZoomIn className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>

                    {/* Prev / Next Carousel Controls */}
                    {visiblePhotos.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={handlePrev}
                          aria-label={isEn ? 'Previous photo' : 'Foto sebelumnya'}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/72 hover:bg-black/88 text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNext}
                          aria-label={isEn ? 'Next photo' : 'Foto berikutnya'}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/72 hover:bg-black/88 text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* Viewpoint / Stage Caption Card (View vs Admin Edit Mode) */}
                  {canEdit && isEditMode ? (
                    <div className="rounded-2xl bg-white dark:bg-[#141A17] border border-[#1E5643]/35 dark:border-[#34D399]/35 p-4 space-y-3 shadow-xs">
                      <div className="flex items-center justify-between text-[11px] font-mono-data text-[#1E5643] dark:text-[#34D399] font-semibold">
                        <span>EDIT METADATA SLIDE {String(activeIndex + 1).padStart(2, '0')}</span>
                        <span className="text-[#647068] dark:text-[#8E9B93]">
                          Setiap slide memiliki caption sendiri
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <label className="space-y-1 text-[11px]">
                          <span className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
                            Kategori Slide
                          </span>
                          <input
                            type="text"
                            list="portfolio-slide-cat-suggestions"
                            value={currentPhoto.categoryLabel || ''}
                            onChange={(e) =>
                              updateActiveSlide({
                                categoryLabel: e.target.value,
                                phase: e.target.value.toLowerCase().includes('konstruksi')
                                  ? 'construction'
                                  : currentPhoto.phase,
                              })
                            }
                            placeholder="Konstruksi / Render / Shop Drawing"
                            className={inputClass}
                          />
                        </label>
                        <label className="space-y-1 text-[11px]">
                          <span className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
                            Filter Fase
                          </span>
                          <select
                            value={currentPhoto.phase}
                            onChange={(e) =>
                              updateActiveSlide({
                                phase: e.target.value as ProjectPhotoPhase,
                              })
                            }
                            className={inputClass}
                          >
                            <option value="render">Render / Visualisasi</option>
                            <option value="construction">Konstruksi / Lapangan</option>
                          </select>
                        </label>
                        <label className="space-y-1 text-[11px]">
                          <span className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
                            Label Waktu / Sub-status
                          </span>
                          <input
                            type="text"
                            value={currentPhoto.takenDate}
                            onChange={(e) => updateActiveSlide({ takenDate: e.target.value })}
                            placeholder="Progres Lapangan · Q1 2025"
                            className={inputClass}
                          />
                        </label>
                      </div>

                      <label className="block space-y-1 text-[11px]">
                        <span className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
                          Judul Slide / Fase
                        </span>
                        <input
                          type="text"
                          value={currentPhoto.stageLabel}
                          onChange={(e) => updateActiveSlide({ stageLabel: e.target.value })}
                          placeholder="Mis. Perspektif Fasad Timur · Pagi"
                          className={inputClass}
                        />
                      </label>

                      <label className="block space-y-1 text-[11px]">
                        <span className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
                          Deskripsi Singkat Slide
                        </span>
                        <textarea
                          rows={2}
                          value={currentPhoto.caption}
                          onChange={(e) => updateActiveSlide({ caption: e.target.value })}
                          placeholder="Jelaskan detail arsitektur, struktur, atau progres lapangan pada slide ini..."
                          className={`${inputClass} resize-none`}
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] p-4 space-y-1.5 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <span className={`font-semibold ${phaseToneClass(currentPhoto.phase)}`}>
                            {slideCategoryText(currentPhoto)}
                          </span>
                          <span aria-hidden="true" className="text-[#8E9B93]">
                            ·
                          </span>
                          <span className="min-w-0 break-words font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                            {isEn ? currentPhoto.stageLabelEn : currentPhoto.stageLabel}
                          </span>
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                          {currentPhoto.takenDate}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#424D46] dark:text-[#C5D0C9] leading-[1.65] whitespace-pre-line">
                        {isEn ? currentPhoto.captionEn : currentPhoto.caption}
                      </p>
                    </div>
                  )}

                  {/* Clickable Thumbnail Strip */}
                  {(visiblePhotos.length > 1 || (canEdit && isEditMode)) && (
                    <div
                      ref={thumbRailRef}
                      className="flex items-stretch gap-2.5 overflow-x-auto pb-1"
                    >
                      {visiblePhotos.map((photo, idx) => {
                        const isCurrent = idx === activeIndex;
                        return (
                          <div
                            key={photo.id}
                            className={`relative shrink-0 w-36 sm:w-40 rounded-xl overflow-hidden border transition-all bg-white dark:bg-[#141A17] ${
                              isCurrent
                                ? 'border-[#1E5643] dark:border-[#34D399] ring-2 ring-[#1E5643]/25 dark:ring-[#34D399]/30'
                                : 'border-[#E4DFD5] dark:border-[#242D28] opacity-80 hover:opacity-100'
                            }`}
                          >
                            <button
                              type="button"
                              data-thumb-idx={idx}
                              onClick={() => {
                                setZoomed(false);
                                setActiveIndex(idx);
                              }}
                              className="group w-full text-left cursor-pointer"
                            >
                              <div className="aspect-[16/10] w-full overflow-hidden bg-[#141A17]">
                                <GalleryImageWithFallback
                                  photo={photo}
                                  alt={isEn ? photo.stageLabelEn : photo.stageLabel}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              </div>
                              <div className="px-2.5 py-1.5 space-y-0.5">
                                <p className="break-words text-[10.5px] font-medium leading-snug text-[#171B18] dark:text-[#EEF1EF]">
                                  {isEn ? photo.stageLabelEn : photo.stageLabel}
                                </p>
                                <p className="break-words font-mono-data text-[9.5px] leading-snug text-[#647068] dark:text-[#8E9B93]">
                                  {String(idx + 1).padStart(2, '0')} ·{' '}
                                  {photo.categoryLabel ||
                                    (photo.phase === 'construction' ? 'Konstruksi' : 'Render')}
                                </p>
                              </div>
                            </button>
                            {canEdit && isEditMode && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteSlide(idx);
                                }}
                                aria-label={`Hapus slide ${idx + 1}`}
                                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 hover:bg-[#B85D38] text-white flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {canEdit && isEditMode && visiblePhotos.length < 12 && (
                        <button
                          type="button"
                          onClick={() => addSlideFileRef.current?.click()}
                          className="shrink-0 w-32 rounded-xl border-2 border-dashed border-[#CBE0D6] dark:border-[#2A3F35] hover:border-[#1E5643] dark:hover:border-[#34D399] bg-white/60 dark:bg-[#141A17]/60 flex flex-col items-center justify-center gap-1.5 p-3 text-[#1E5643] dark:text-[#34D399] cursor-pointer transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                          <span className="text-[11px] font-semibold text-center leading-tight">
                            Tambah Slide
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {visiblePhotos.map((photo, idx) => (
                    <figure key={photo.id} className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3 text-xs">
                        <span className="min-w-0 flex-1 break-words font-semibold leading-relaxed text-[#171B18] dark:text-[#EEF1EF]">
                          <span className="font-mono-data text-[#1E5643] dark:text-[#34D399] mr-1.5">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          {isEn ? photo.stageLabelEn : photo.stageLabel}
                        </span>
                        <span className="shrink-0 whitespace-nowrap pt-0.5 text-right font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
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
                          label={`${activeData.title} · ${photo.stageLabel}`}
                          defaultUrl={photo.url}
                          position="top-right"
                          compact
                        />
                      </div>
                      <figcaption className="text-xs text-[#424D46] dark:text-[#C5D0C9] leading-relaxed whitespace-pre-line">
                        {isEn ? photo.captionEn : photo.caption}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </div>

            )}
            {/* RIGHT COLUMN (5/12): Identity Status, Narrative, Tools, Green Building Parameters, Evaluation & Technical Notes */}
            <div className={`${allPhotos.length > 0 || (canEdit && isEditMode) ? 'lg:col-span-5' : 'lg:col-span-12'} p-6 sm:p-7 bg-white dark:bg-[#141A17] space-y-6`}>
              {/* Realization Status & Project Identity */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E4DFD5] dark:border-[#222B26]">
                {canEdit && isEditMode && draft ? (
                  <div className="w-full space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-mono-data uppercase tracking-wider text-[#647068] dark:text-[#8E9B93]">
                        Status Realisasi
                      </label>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${getRealizationStatusBadgeClass(
                          draft.status
                        )}`}
                      >
                        {draft.status || 'Status'}
                      </span>
                    </div>
                    <input
                      type="text"
                      list="portfolio-status-suggestions"
                      value={draft.status}
                      onChange={(e) => updateDraftField('status', e.target.value)}
                      placeholder="Terbangun / Desain/Visualisasi / Terbangun Sebagian"
                      maxLength={48}
                      className={inputClass}
                    />
                  </div>
                ) : (
                  <>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold ${getRealizationStatusBadgeClass(
                        activeData.status
                      )}`}
                    >
                      {activeData.status}
                    </span>
                    <span className="font-mono-data text-xs text-[#647068] dark:text-[#8E9B93]">
                      {activeData.location} · {activeData.year}
                    </span>
                  </>
                )}
              </div>

              {/* 1. Design Concept Narrative */}
              <div className="space-y-2">
                <p className="text-[11px] font-mono-data uppercase tracking-wider text-[#647068] dark:text-[#8E9B93]">
                  {isEn ? 'Design Concept & Spatial Strategy' : 'Narasi Konsep & Strategi Desain'}
                </p>
                {canEdit && isEditMode && draft ? (
                  <textarea
                    rows={5}
                    maxLength={2500}
                    value={draft.desc}
                    onChange={(e) => updateDraftField('desc', e.target.value)}
                    placeholder="Tuliskan narasi konsep arsitektur, konteks tapak, dan strategi ruang..."
                    className={`${inputClass} leading-relaxed`}
                  />
                ) : (
                  <p className="text-sm text-[#2C342F] dark:text-[#D1DBD4] leading-[1.75] whitespace-pre-line">
                    {activeData.desc}
                  </p>
                )}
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#242D28] font-mono-data text-[11px] text-[#39433D] dark:text-[#C5D0C9]"
                    >
                      <span>{tool}</span>
                      {canEdit && isEditMode && (
                        <button
                          type="button"
                          onClick={() => handleRemoveToolChip(tool)}
                          aria-label={`Hapus tag ${tool}`}
                          className="text-[#8E9B93] hover:text-[#B85D38] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                {canEdit && isEditMode && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newToolInput}
                      onChange={(e) => setNewToolInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddToolChip();
                        }
                      }}
                      placeholder="+ Tambah Software / Metode · tekan Enter"
                      className={inputClass}
                    />
                    <button
                      type="button"
                      onClick={handleAddToolChip}
                      className="px-3 py-2 rounded-xl bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#34D399] text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* 3. Green Building Performance Parameters (Dynamic CRUD Cards) */}
              <div className="space-y-3 pt-4 border-t border-[#ECE7DD] dark:border-[#222B26]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1E5643] dark:text-[#34D399]">
                    <Leaf className="w-3.5 h-3.5" />
                    <span>
                      {isEn
                        ? 'Green Building Performance Parameters'
                        : 'Parameter Kinerja Bangunan Hijau'}
                    </span>
                  </div>
                  {canEdit && isEditMode && (
                    <button
                      type="button"
                      onClick={handleAddGreenSpec}
                      className="px-2.5 py-1 rounded-full bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#34D399] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Tambah Parameter</span>
                    </button>
                  )}
                </div>

                {displayGreenSpecs.length === 0 ? (
                  <p className="text-xs text-[#647068] dark:text-[#8E9B93] italic">
                    Belum ada parameter kinerja ditambahkan.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {displayGreenSpecs.map((spec, idx) =>
                      canEdit && isEditMode ? (
                        <div
                          key={spec.id || idx}
                          className="rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#DDD7CB] dark:border-[#2A352F] p-3 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={spec.label}
                              onChange={(e) =>
                                handleUpdateGreenSpec(idx, { label: e.target.value })
                              }
                              placeholder="Judul Parameter"
                              className={`${inputClass} flex-1`}
                            />
                            <input
                              type="text"
                              value={spec.value}
                              onChange={(e) =>
                                handleUpdateGreenSpec(idx, { value: e.target.value })
                              }
                              placeholder="Nilai · mis. ≤ 32 W/m²"
                              className={`${inputClass} w-36 font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]`}
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveGreenSpec(idx)}
                              aria-label="Hapus parameter"
                              className="p-1.5 rounded-lg text-[#647068] hover:text-[#B85D38] cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={spec.note}
                            onChange={(e) => handleUpdateGreenSpec(idx, { note: e.target.value })}
                            placeholder="Catatan standar / strategi teknis..."
                            className={inputClass}
                          />
                        </div>
                      ) : (
                        <div
                          key={spec.id || `${spec.label}-${idx}`}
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
                          {spec.note && (
                            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] leading-relaxed">
                              {spec.note}
                            </p>
                          )}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>

              {/* 3b. Post-Design Performance Evaluation (Dynamic CRUD Metrics) */}
              <div className="space-y-3 pt-4 border-t border-[#ECE7DD] dark:border-[#222B26]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    {isEn
                      ? 'Post-Design Performance Evaluation'
                      : 'Evaluasi Kinerja Pasca-Desain'}
                  </span>
                  {canEdit && isEditMode && draft ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        list="portfolio-perf-badge-suggestions"
                        value={draft.performanceBadge || ''}
                        onChange={(e) => updateDraftField('performanceBadge', e.target.value)}
                        placeholder="TERUKUR / SIMULASI"
                        maxLength={40}
                        className="w-28 px-2 py-1 rounded-lg bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#1E5643]/35 font-mono-data text-[10px] uppercase tracking-wider text-[#1E5643] dark:text-[#34D399]"
                      />
                      <button
                        type="button"
                        onClick={handleAddPerfMetric}
                        className="px-2.5 py-1 rounded-full bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#34D399] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Tambah Metrik</span>
                      </button>
                    </div>
                  ) : (
                    displayPerfBadge && (
                      <span className="font-mono-data text-[10px] uppercase tracking-wider text-[#1E5643] dark:text-[#34D399]">
                        {displayPerfBadge}
                      </span>
                    )
                  )}
                </div>

                {displayPerfMetrics.length > 0 && (
                  <div className="grid grid-cols-1 gap-2">
                    {displayPerfMetrics.map((metric, idx) => {
                      const tone =
                        idx % 3 === 0
                          ? 'bg-[#EDF5F1]/75 dark:bg-[#13241D] border-[#CBE0D6] dark:border-[#213E31]'
                          : idx % 3 === 1
                            ? 'bg-[#F0F7FA] dark:bg-[#102027] border-[#CDE3EC] dark:border-[#1E3B46]'
                            : 'bg-[#F7F5F0] dark:bg-[#0D110F] border-[#E4DFD5] dark:border-[#242D28]';
                      const valueColor =
                        idx % 3 === 0
                          ? 'text-[#1E5643] dark:text-[#6EE7B7]'
                          : idx % 3 === 1
                            ? 'text-[#0E7490] dark:text-[#38BDF8]'
                            : 'text-[#171B18] dark:text-[#EEF1EF]';

                      if (canEdit && isEditMode) {
                        return (
                          <div
                            key={metric.id || idx}
                            className={`rounded-xl border p-2.5 space-y-2 ${tone}`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={metric.label}
                                onChange={(e) =>
                                  handleUpdatePerfMetric(idx, { label: e.target.value })
                                }
                                placeholder="Nama metrik kinerja"
                                className={`${inputClass} flex-1`}
                              />
                              <button
                                type="button"
                                onClick={() => handleRemovePerfMetric(idx)}
                                aria-label="Hapus metrik"
                                className="p-1.5 rounded-lg text-[#647068] hover:text-[#B85D38] cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={metric.value}
                              onChange={(e) =>
                                handleUpdatePerfMetric(idx, { value: e.target.value })
                              }
                              placeholder="Nilai metrik · mis. −14,2 W/m²"
                              className={`${inputClass} font-mono-data font-semibold`}
                            />
                          </div>
                        );
                      }

                      const isLongValue = metric.value.length > 36;
                      return (
                        <div
                          key={metric.id || `${metric.label}-${idx}`}
                          className={`rounded-xl border px-3.5 py-2.5 ${tone} ${
                            isLongValue
                              ? 'space-y-1'
                              : 'flex items-center justify-between gap-3'
                          }`}
                        >
                          <span className="block text-[11px] font-medium text-[#39433D] dark:text-[#B9C9C1]">
                            {metric.label}
                          </span>
                          <span
                            className={`block font-mono-data text-[11px] font-bold ${valueColor} ${
                              isLongValue ? '' : 'text-right'
                            }`}
                          >
                            {metric.value}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {canEdit && isEditMode && draft ? (
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={draft.performanceNote || ''}
                    onChange={(e) => updateDraftField('performanceNote', e.target.value)}
                    placeholder="Catatan ringkasan evaluasi kinerja pasca-desain..."
                    className={`${inputClass} leading-relaxed`}
                  />
                ) : (
                  displayPerfNote && (
                    <p className="text-[11px] text-[#515C55] dark:text-[#96A39B] leading-relaxed bg-[#FAF8F4] dark:bg-[#101613] rounded-xl px-3.5 py-2.5 border border-[#ECE7DD] dark:border-[#222B26] whitespace-pre-line">
                      {displayPerfNote}
                    </p>
                  )
                )}
              </div>

              {/* 4. Technical & Field Revision Notes */}
              <div className="rounded-2xl bg-[#EDF5F1]/70 dark:bg-[#13241D] border border-[#D4E6DD] dark:border-[#223F33] p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E5643] dark:text-[#6EE7B7]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'Field & Technical Performance Notes' : 'Catatan Teknis & Lapangan'}
                  </span>
                </div>
                {canEdit && isEditMode && draft ? (
                  <textarea
                    rows={3}
                    maxLength={1200}
                    value={draft.rev}
                    onChange={(e) => updateDraftField('rev', e.target.value)}
                    placeholder="Catatan teknis, revisi desain, atau temuan lapangan..."
                    className={`${inputClass} leading-relaxed`}
                  />
                ) : (
                  <p className="text-xs text-[#39433D] dark:text-[#B9C9C1] leading-[1.65] whitespace-pre-line">
                    {activeData.rev}
                  </p>
                )}
              </div>

              {/* Admin-Only Bottom Action Bar in Edit Mode (Save + Delete Project) */}
              {canEdit && isEditMode && (
                <div className="pt-4 border-t border-[#E4DFD5] dark:border-[#222B26] flex flex-wrap items-center justify-between gap-3">
                  {onDeleteProject ? (
                    confirmDelete ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleConfirmDeleteProject()}
                          className="px-3 py-2 rounded-full bg-[#B85D38] hover:bg-[#9D4A29] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Ya, Hapus Proyek</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="px-3 py-2 rounded-full border border-[#D8D3C8] dark:border-[#2A352F] text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="px-3.5 py-2 rounded-full border border-[#F0C8B8] dark:border-[#4A2C21] text-[#B85D38] dark:text-[#F09A79] hover:bg-[#FDF3EF] dark:hover:bg-[#2A1914] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus Proyek</span>
                      </button>
                    )
                  ) : (
                    <span />
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCommitSave()}
                    disabled={saving || slideBusy}
                    className="px-5 py-2.5 rounded-full bg-emerald-800 hover:bg-emerald-900 dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#041A12] text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
};
