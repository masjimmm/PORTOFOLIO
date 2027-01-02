import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  FolderPlus,
  ImagePlus,
  Images,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  PORTFOLIO_PROJECTS,
  sanitizePhotoUrl,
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
import {
  buildPortfolioProjectFromRecord,
  compressPortfolioCoverImage,
  deleteCloudPortfolioProject,
  hideCloudBuiltInProject,
  isValidCoverImageInput,
  loadLocalHiddenProjectIds,
  loadLocalPortfolioProjects,
  makeProjectDocId,
  normalizePortfolioLocation,
  normalizePortfolioStatus,
  PORTFOLIO_CATEGORY_SUGGESTIONS,
  removeDeletedPortfolioSlides,
  PORTFOLIO_STATUSES,
  saveCloudPortfolioProject,
  saveLocalHiddenProjectIds,
  saveLocalPortfolioProjects,
  subscribeHiddenPortfolioProjects,
  subscribePublicPortfolioProjects,
  type PortfolioCategory,
  type PortfolioProjectRecord,
  type PortfolioStatus,
} from '../utils/portfolioProjectStore';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { ProjectPhotoGalleryModal } from './ProjectPhotoGalleryModal';
import { AdminImageEditTrigger, useCustomImages } from './AdminEditableImage';
import { GlassyLiquidTabs } from './GlassyLiquidTabs';
import { PortfolioIsoMap } from './PortfolioIsoMap';
import { handleGlassSpecularMove } from '../utils/curtainReveal';
import { ImageLoadingSkeleton, LoadingImage } from './LoadingImage';

const BASE_CATEGORIES: string[] = [
  'Semua',
  'Pendidikan',
  'Publik',
  'Komersial',
  'Hunian',
  'Interior',
  'Masterplan',
];

const BUILTIN_PROJECT_IDS = new Set(PORTFOLIO_PROJECTS.map((p) => p.id));
const ADMIN_EMAIL = 'jimmyjuan0305@gmail.com';

interface PortfolioTiltCardProps {
  enabled: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Lightweight 3D perspective tilt wrapper using Framer Motion rotateX & rotateY.
 * Automatically becomes a zero-overhead pass-through on touch/mobile or reduced-motion devices.
 */
const PortfolioTiltCard: React.FC<PortfolioTiltCardProps> = ({
  enabled,
  className = '',
  children,
}) => {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [5.5, -5.5]), {
    stiffness: 240,
    damping: 22,
    mass: 0.6,
  });
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-5.5, 5.5]), {
    stiffness: 240,
    damping: 22,
    mass: 0.6,
  });

  if (!enabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      style={{
        rotateX,
        rotateY,
        transformPerspective: 1000,
        transformStyle: 'preserve-3d',
      }}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const xNorm = (e.clientX - rect.left) / rect.width - 0.5;
        const yNorm = (e.clientY - rect.top) / rect.height - 0.5;
        mx.set(xNorm);
        my.set(yNorm);
      }}
      onMouseLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface PortfolioViewProps {
  lang: 'id' | 'en';
  user?: User | null;
  isAdmin?: boolean;
  onOpenAuth?: () => void;
  onNotify?: (title: string, msg: string) => void;
}

function getStatusPillStyle(status: string): string {
  const lower = status.toLowerCase();
  if (lower.includes('desain') || lower.includes('visualisasi') || lower.includes('tidak terbangun') || lower.includes('konsep') || lower.includes('skripsi')) {
    return 'bg-[#424D46]/88 text-white border-white/20';
  }
  if (lower.includes('sebagian') || lower.includes('konstruksi') || lower.includes('progres')) {
    return 'bg-[#B85D38]/90 text-white border-white/25';
  }
  if (lower.includes('terbangun') || lower.includes('selesai')) {
    return 'bg-[#1E5643]/88 text-white border-white/25';
  }
  return 'bg-[#171B18]/80 text-white border-white/20';
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  lang,
  user = null,
  isAdmin = false,
  onOpenAuth,
  onNotify,
}) => {
  const { resolveImage, hasOverride, imagesSettled } = useCustomImages();
  const prefersReducedMotion = useReducedMotion();
  const [canHoverPointer, setCanHoverPointer] = useState(false);
  const [activeCat, setActiveCat] = useState<string>('Semua');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [modalStartInEditMode, setModalStartInEditMode] = useState(false);
  const detailHistoryPushedRef = useRef(false);

  // Opening a project detail pushes one history entry, so the browser/phone
  // back button closes the detail and returns to the project list instead
  // of leaving the site. Closing via the Kembali/X buttons consumes that
  // same entry, keeping back behaviour consistent either way.
  useEffect(() => {
    const onPopState = () => {
      if (!detailHistoryPushedRef.current) return;
      detailHistoryPushedRef.current = false;
      setSelectedId(null);
      setModalStartInEditMode(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (selectedId !== null && !detailHistoryPushedRef.current) {
      window.history.pushState({ jjPortfolioProject: selectedId }, '', window.location.href);
      detailHistoryPushedRef.current = true;
    } else if (selectedId === null && detailHistoryPushedRef.current) {
      detailHistoryPushedRef.current = false;
      window.history.back();
    }
  }, [selectedId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setCanHoverPointer(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Portfolio Project CRUD State (Add, Edit Status/Details, Delete)
  const [localProjectRecords, setLocalProjectRecords] = useState<PortfolioProjectRecord[]>(() =>
    loadLocalPortfolioProjects()
  );
  const [cloudProjectRecords, setCloudProjectRecords] = useState<PortfolioProjectRecord[]>([]);
  const [localHiddenIds, setLocalHiddenIds] = useState<number[]>(() =>
    loadLocalHiddenProjectIds()
  );
  const [cloudHiddenIds, setCloudHiddenIds] = useState<number[]>([]);

  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<number | null>(null);
  const [projTitle, setProjTitle] = useState('');
  const [projCategory, setProjCategory] = useState<PortfolioCategory>('Pendidikan');
  const [projLocation, setProjLocation] = useState('');
  const [projYear, setProjYear] = useState(String(new Date().getFullYear()));
  const [projStatus, setProjStatus] = useState<PortfolioStatus>('Terbangun');
  const [projTools, setProjTools] = useState('Revit · SketchUp · Lumion');
  const [projDesc, setProjDesc] = useState('');
  const [projRev, setProjRev] = useState('');
  const [projCoverUrl, setProjCoverUrl] = useState('');
  const [projCoverDataUrl, setProjCoverDataUrl] = useState<string | null>(null);
  const [projCoverFileName, setProjCoverFileName] = useState('');
  const [projCoverDragActive, setProjCoverDragActive] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const [projectFormError, setProjectFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Admin-Only Custom Project Image Uploader State
  const [uploadPanelOpen, setUploadPanelOpen] = useState(false);
  const [customRecords, setCustomRecords] = useState<CustomPortfolioMediaRecord[]>([]);
  const [mediaSettled, setMediaSettled] = useState(false);
  const [projectsSettled, setProjectsSettled] = useState(false);
  // Selama salah satu sumber foto cloud belum menjawab, proyek tanpa
  // sampul belum tentu 0 foto: tampilkan animasi loading, bukan kartu
  // teks final. Setelah semua settle, 0 foto tetap kartu teks terisi.
  const imagesPending = !imagesSettled || !mediaSettled || !projectsSettled;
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
  const projectCoverInputRef = useRef<HTMLInputElement | null>(null);
  const projectFormAnchorRef = useRef<HTMLDivElement | null>(null);
  const isEn = lang === 'en';
  const canManagePortfolio = Boolean(
    isAdmin && user && (user.email || '').trim().toLowerCase() === ADMIN_EMAIL
  );

  // Close admin studios & edit forms automatically if admin signs out
  useEffect(() => {
    if (!canManagePortfolio) {
      if (uploadPanelOpen) setUploadPanelOpen(false);
      if (projectFormOpen) setProjectFormOpen(false);
      if (confirmDeleteId !== null) setConfirmDeleteId(null);
    }
  }, [canManagePortfolio, uploadPanelOpen, projectFormOpen, confirmDeleteId]);

  // Subscribe to public admin-managed portfolio media, projects, and hidden project IDs
  useEffect(() => {
    const unsubMedia = subscribePublicPortfolioMedia(
      (rows) => {
        setCustomRecords(rows);
      },
      () => setMediaSettled(true)
    );
    const unsubProjects = subscribePublicPortfolioProjects((rows) => {
      setCloudProjectRecords(rows);
      if (rows.length > 0) {
        setLocalProjectRecords(rows);
        saveLocalPortfolioProjects(rows);
      }
    }, () => setProjectsSettled(true));
    const unsubHidden = subscribeHiddenPortfolioProjects((ids) => {
      setCloudHiddenIds(ids);
      setLocalHiddenIds(ids);
      saveLocalHiddenProjectIds(ids);
    });
    return () => {
      unsubMedia();
      unsubProjects();
      unsubHidden();
    };
  }, []);

  // Clean up object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (draftPreviewUrl && draftPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(draftPreviewUrl);
      }
    };
  }, [draftPreviewUrl]);

  // Combine hidden IDs from both local and cloud
  const hiddenIdSet = useMemo(() => {
    return new Set<number>([...cloudHiddenIds, ...localHiddenIds]);
  }, [cloudHiddenIds, localHiddenIds]);

  // Merge cloud + local custom/override project records by projectId
  const combinedProjectRecords = useMemo(() => {
    const byId = new Map<number, PortfolioProjectRecord>();
    for (const rec of cloudProjectRecords) {
      byId.set(rec.projectId, rec);
    }
    for (const rec of localProjectRecords) {
      const existing = byId.get(rec.projectId);
      if (!existing || (rec.updatedAtMs ?? 0) >= (existing.updatedAtMs ?? 0)) {
        byId.set(rec.projectId, rec);
      }
    }
    return byId;
  }, [cloudProjectRecords, localProjectRecords]);

  // Merge built-in projects (with overrides & deletions), custom projects, and uploaded gallery media
  const mergedProjects = useMemo<PortfolioProject[]>(() => {
    // Dedupe: projects baked into sniData (e.g. Homestay Pilahan) may also
    // exist as cloud/admin custom records; drop custom records whose
    // normalized title matches a visible built-in project.
    const normalizeTitle = (title: string) =>
      title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    // Permanently removed non-architecture works (website/Facility
    // Management dashboards and a traffic photo): never show cloud/admin
    // copies of these titles again, even if old records resurface.
    const removedTitles = new Set([
      'dashboard general affairs ga operations',
      'dashboard audit supervisi ppi',
      'risk register fms ga',
      'sikendi sistem kendali dokumen terintegrasi',
      'senja di kemacetan',
      'mixue telaga bodas f s project',
      'interior godean kitchen set pilahan',
    ]);

    const visibleBuiltinTitles = new Set(
      PORTFOLIO_PROJECTS.filter((proj) => !hiddenIdSet.has(proj.id)).map((proj) =>
        normalizeTitle(combinedProjectRecords.get(proj.id)?.title || proj.title)
      )
    );
    const customOnlyList: PortfolioProject[] = [];
    for (const rec of combinedProjectRecords.values()) {
      if (
        !BUILTIN_PROJECT_IDS.has(rec.projectId) &&
        !hiddenIdSet.has(rec.projectId) &&
        !visibleBuiltinTitles.has(normalizeTitle(rec.title)) &&
        !removedTitles.has(normalizeTitle(rec.title))
      ) {
        customOnlyList.push(buildPortfolioProjectFromRecord(rec));
      }
    }
    // Sort newest custom projects first
    customOnlyList.sort((a, b) => b.id - a.id);

    const visibleBuiltIns: PortfolioProject[] = PORTFOLIO_PROJECTS.filter(
      (p) => !hiddenIdSet.has(p.id)
    ).map((proj) => {
      const rawOverride = combinedProjectRecords.get(proj.id);
      if (!rawOverride) return proj;
      // Old cloud/cache copies may still carry the combined Mixue + F***S
      // record on id 12. Jimmy confirmed they are different projects, so
      // the built-in split identity wins and cannot be re-merged by sync.
      const isCombinedMixueRecord =
        ((proj.id === 12 || proj.id === 21) &&
          normalizeTitle(rawOverride.title) === 'mixue telaga bodas f s project') ||
        ((proj.id === 13 || proj.id === 22) &&
          normalizeTitle(rawOverride.title) === 'interior godean kitchen set pilahan');
      const override = isCombinedMixueRecord
        ? {
            ...rawOverride,
            title: proj.title,
            location: proj.location,
            desc: proj.desc,
            rev: proj.rev,
          }
        : rawOverride;
      const overrideCover = override.coverImageUrl.trim();
      const updatedGallery =
        override.gallery && override.gallery.length > 0
          ? override.gallery
          : overrideCover && proj.gallery?.length
            ? [
                {
                  ...proj.gallery[0],
                  url: overrideCover,
                },
                ...proj.gallery.slice(1),
              ]
            : proj.gallery;
      const firstSlideUrl = updatedGallery?.[0]?.url?.trim() || '';
      return {
        ...proj,
        title: override.title,
        category: override.category,
        location: normalizePortfolioLocation(override.title, override.location),
        year: override.year,
        status: override.status,
        tools: override.tools,
        desc: override.desc,
        rev: override.rev !== undefined ? override.rev : proj.rev,
        image: firstSlideUrl || overrideCover || proj.image,
        gallery: updatedGallery,
        ...(override.greenSpecs !== undefined ? { greenSpecs: override.greenSpecs } : {}),
        ...(override.performanceBadge !== undefined
          ? { performanceBadge: override.performanceBadge }
          : {}),
        ...(override.performanceMetrics !== undefined
          ? { performanceMetrics: override.performanceMetrics }
          : {}),
        ...(override.performanceNote !== undefined
          ? { performanceNote: override.performanceNote }
          : {}),
      };
    });

    const baseList = [...customOnlyList, ...visibleBuiltIns];

    // No dummy photos: keep only real input photos. An empty slot stays
    // visible only when Jimmy has input a photo into that exact slot
    // (portfolio-photo-* override); otherwise the photo area is hidden.
    const keepRealPhotos = (proj: PortfolioProject): PortfolioProject => {
      const gallery = (removeDeletedPortfolioSlides(proj.id, proj.title, proj.gallery) || [])
        .map((g) => ({ ...g, url: sanitizePhotoUrl(g.url) }))
        .filter((g) => g.url || hasOverride(`portfolio-photo-${g.id}`));
      return {
        ...proj,
        image: sanitizePhotoUrl(proj.image) || gallery[0]?.url || '',
        gallery,
      };
    };

    if (customRecords.length === 0) return baseList.map(keepRealPhotos);
    const byProject = new Map<string, CustomPortfolioMediaRecord[]>();
    for (const rec of customRecords) {
      const arr = byProject.get(rec.projectId) || [];
      arr.push(rec);
      byProject.set(rec.projectId, arr);
    }

    return baseList.map((proj) => {
      const extras = byProject.get(String(proj.id));
      if (!extras || extras.length === 0) return proj;

      const existingIds = new Set((proj.gallery || []).map((g) => g.id));
      const customPhotos = extras
        .filter((rec) => !existingIds.has(rec.id))
        .map((rec) => {
          const resolved = resolveRenderableMediaUrl(rec, runtimePreviews);
          return resolved ? toProjectGalleryPhoto(rec, resolved) : null;
        })
        .filter((p): p is NonNullable<typeof p> => Boolean(p));

      if (customPhotos.length === 0) return proj;

      const combinedGallery = [...customPhotos, ...(proj.gallery || [])];
      return {
        ...proj,
        image: combinedGallery[0]?.url || proj.image,
        gallery: combinedGallery,
      };
    }).map(keepRealPhotos);
  }, [combinedProjectRecords, hiddenIdSet, customRecords, runtimePreviews, hasOverride]);

  // Keep draftProjectId synced if the selected target project was deleted
  useEffect(() => {
    if (
      mergedProjects.length > 0 &&
      !mergedProjects.some((p) => String(p.id) === draftProjectId)
    ) {
      setDraftProjectId(String(mergedProjects[0].id));
    }
  }, [mergedProjects, draftProjectId]);

  // Dynamic category tabs: standard presets + any custom categories added by Admin
  const dynamicCategories = useMemo(() => {
    const list = [...BASE_CATEGORIES];
    for (const p of mergedProjects) {
      const cat = p.category.trim();
      if (cat && !list.includes(cat)) {
        list.push(cat);
      }
    }
    return list;
  }, [mergedProjects]);

  // Live project counts per category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { Semua: mergedProjects.length };
    for (const cat of dynamicCategories) {
      if (cat === 'Semua') continue;
      counts[cat] = mergedProjects.filter((p) => p.category === cat).length;
    }
    return counts;
  }, [mergedProjects, dynamicCategories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedProjects.filter((p) => {
      const catOk = activeCat === 'Semua' || p.category === activeCat;
      const qOk =
        !q ||
        `${p.title} ${p.location} ${p.category} ${p.status} ${p.tools} ${p.desc}`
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

  // =========================================================================
  // PORTFOLIO PROJECT CREATE / EDIT / STATUS UPDATE / DELETE HANDLERS
  // =========================================================================
  const resetProjectForm = useCallback(() => {
    setEditingProjectId(null);
    setProjTitle('');
    setProjCategory('Pendidikan');
    setProjLocation('');
    setProjYear(String(new Date().getFullYear()));
    setProjStatus('Terbangun');
    setProjTools('Revit · SketchUp · Lumion');
    setProjDesc('');
    setProjRev('');
    setProjCoverUrl('');
    setProjCoverDataUrl(null);
    setProjCoverFileName('');
    setProjectFormError(null);
    if (projectCoverInputRef.current) {
      projectCoverInputRef.current.value = '';
    }
  }, []);

  const openCreateProjectForm = () => {
    if (!canManagePortfolio) return;
    resetProjectForm();
    setUploadPanelOpen(false);
    setProjectFormOpen(true);
    setTimeout(() => {
      projectFormAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleProjectCoverSelected = useCallback(async (file: File) => {
    setProjectFormError(null);
    if (!file.type.startsWith('image/')) {
      setProjectFormError('Harap pilih berkas gambar (JPG, PNG, atau WebP).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setProjectFormError('Ukuran gambar sampul melebihi batas 12 MB.');
      return;
    }
    try {
      const compressed = await compressPortfolioCoverImage(file);
      setProjCoverDataUrl(compressed);
      setProjCoverUrl('');
      setProjCoverFileName(file.name);
    } catch (err) {
      setProjectFormError(
        err instanceof Error ? err.message : 'Gagal memproses gambar sampul.'
      );
    }
  }, []);

  const persistProjectRecord = useCallback(
    async (record: PortfolioProjectRecord, successTitle: string, successMsg: string) => {
      // 1. Update local state & localStorage immediately for instant UI responsiveness
      setLocalProjectRecords((prev) => {
        const next = [record, ...prev.filter((r) => r.projectId !== record.projectId)];
        saveLocalPortfolioProjects(next);
        return next;
      });

      // Ensure project is not marked hidden if re-saved
      setLocalHiddenIds((prev) => {
        if (!prev.includes(record.projectId)) return prev;
        const next = prev.filter((id) => id !== record.projectId);
        saveLocalHiddenProjectIds(next);
        return next;
      });

      // 2. Persist permanently to Cloud Firestore so changes sync across all devices & public Vercel domain
      if (canManagePortfolio && user) {
        try {
          await saveCloudPortfolioProject(record, user.email);
        } catch (err) {
          console.error('Gagal menyimpan proyek portofolio ke Cloud Firestore:', err);
          onNotify?.(
            `${successTitle} · Tersimpan Lokal`,
            'Perubahan tersimpan di browser ini, namun sinkronisasi cloud gagal. Pastikan akun Admin terverifikasi dan koneksi internet stabil.'
          );
          return;
        }
      }

      onNotify?.(successTitle, successMsg);
    },
    [canManagePortfolio, user, onNotify]
  );

  const handleSaveProjectForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setProjectFormError(null);
    if (!canManagePortfolio || !user) return;

    const trimmedTitle = projTitle.trim();
    if (!trimmedTitle) {
      setProjectFormError('Judul proyek wajib diisi.');
      return;
    }

    const coverCandidate = (projCoverDataUrl || projCoverUrl.trim()).trim();
    if (coverCandidate && !isValidCoverImageInput(coverCandidate)) {
      setProjectFormError(
        'URL gambar sampul harus diawali https:// atau unggah berkas gambar dari perangkat.'
      );
      return;
    }

    const isEditing = editingProjectId !== null;
    const projectId = isEditing ? editingProjectId : Date.now();
    const isBuiltInOverride = BUILTIN_PROJECT_IDS.has(projectId);

    const existingRec = combinedProjectRecords.get(projectId);
    const existingProject = mergedProjects.find((p) => p.id === projectId);
    const baseGallery = existingRec?.gallery || existingProject?.gallery || [];
    const safeDesc = (
      projDesc.trim() ||
      `Proyek ${projCategory.toLowerCase()} berlokasi di ${projLocation.trim() || 'Indonesia'}.`
    ).slice(0, 2500);
    const safeYear = (projYear.trim() || String(new Date().getFullYear())).slice(0, 20);
    const safeStatus = normalizePortfolioStatus(projStatus);
    const resolvedCover = coverCandidate || sanitizePhotoUrl(baseGallery[0]?.url);

    // Synchronize gallery[0].url with the chosen cover image so Card Thumbnail === Modal Slide 1
    const nextGallery =
      coverCandidate
        ? [
            {
              id: `slide-${projectId}-${Date.now()}`,
              url: coverCandidate,
              phase: 'render' as const,
              categoryLabel: 'Render',
              stageLabel: `${trimmedTitle.slice(0, 120)} — Tampak Utama`,
              stageLabelEn: `${trimmedTitle.slice(0, 120)} — Primary View`,
              caption: safeDesc.slice(0, 500),
              captionEn: safeDesc.slice(0, 500),
              takenDate: `${safeStatus} · ${safeYear}`,
            },
            ...baseGallery.slice(1),
          ]
        : baseGallery.map((g) => ({ ...g, url: sanitizePhotoUrl(g.url) }));

    const record: PortfolioProjectRecord = {
      docId: makeProjectDocId(projectId),
      projectId,
      userId: user.uid,
      title: trimmedTitle.slice(0, 160),
      category: projCategory.trim() || 'Publik',
      location: (projLocation.trim() || 'Indonesia').slice(0, 120),
      year: safeYear,
      status: safeStatus,
      tools: (projTools.trim() || 'Revit · SketchUp · Lumion').slice(0, 240),
      desc: safeDesc,
      rev: projRev.trim().slice(0, 1200),
      coverImageUrl: isValidCoverImageInput(nextGallery[0]?.url || '')
        ? nextGallery[0].url
        : coverCandidate,
      isBuiltInOverride,
      gallery: nextGallery,
      ...(existingRec?.greenSpecs ? { greenSpecs: existingRec.greenSpecs } : {}),
      ...(existingRec?.performanceBadge !== undefined
        ? { performanceBadge: existingRec.performanceBadge }
        : {}),
      ...(existingRec?.performanceMetrics
        ? { performanceMetrics: existingRec.performanceMetrics }
        : {}),
      ...(existingRec?.performanceNote !== undefined
        ? { performanceNote: existingRec.performanceNote }
        : {}),
      updatedAtMs: Date.now(),
    };

    setSavingProject(true);
    try {
      await persistProjectRecord(
        record,
        isEditing ? 'Proyek Portofolio Diperbarui' : 'Proyek Baru Ditambahkan',
        isEditing
          ? `"${record.title}" telah diperbarui dan disinkronkan ke publik.`
          : `"${record.title}" telah ditambahkan ke daftar portofolio publik.`
      );
      resetProjectForm();
      setProjectFormOpen(false);
    } finally {
      setSavingProject(false);
    }
  };

  const handleSaveModalProject = useCallback(
    async (updated: PortfolioProject) => {
      if (!canManagePortfolio || !user) return;
      const existingRec = combinedProjectRecords.get(updated.id);
      const firstSlideUrl = updated.gallery?.[0]?.url || updated.image || '';
      const coverCandidate = isValidCoverImageInput(firstSlideUrl)
        ? firstSlideUrl
        : existingRec?.coverImageUrl || '';

      // If any previously uploaded portfolioMedia slides for this project were removed in Modal Edit Mode, delete them from cloud too
      const remainingIds = new Set((updated.gallery || []).map((g) => g.id));
      const projectMediaToRemove = customRecords.filter(
        (rec) => rec.projectId === String(updated.id) && !remainingIds.has(rec.id)
      );
      for (const stale of projectMediaToRemove) {
        try {
          removePreviewFromCache(stale.id);
          await deleteCloudPortfolioMedia(stale.id);
        } catch {
          // Ignore individual cleanup error
        }
      }

      const record: PortfolioProjectRecord = {
        docId: makeProjectDocId(updated.id),
        projectId: updated.id,
        userId: user.uid,
        title: updated.title.trim().slice(0, 160),
        category: updated.category.trim().slice(0, 48) || 'Publik',
        location: updated.location.trim().slice(0, 120) || 'Indonesia',
        year: updated.year.trim().slice(0, 20) || String(new Date().getFullYear()),
        status: normalizePortfolioStatus(updated.status),
        tools: updated.tools.trim().slice(0, 240) || 'Arsitektur',
        desc: updated.desc.trim().slice(0, 2500),
        rev: updated.rev.trim().slice(0, 1200),
        coverImageUrl: coverCandidate,
        isBuiltInOverride: BUILTIN_PROJECT_IDS.has(updated.id),
        gallery: updated.gallery,
        greenSpecs: updated.greenSpecs,
        performanceBadge: updated.performanceBadge,
        performanceMetrics: updated.performanceMetrics,
        performanceNote: updated.performanceNote,
        updatedAtMs: Date.now(),
      };

      await persistProjectRecord(
        record,
        'Detail Proyek Diperbarui',
        `Seluruh perubahan dan sampul "${record.title}" telah disimpan ke cloud publik.`
      );
    },
    [canManagePortfolio, user, combinedProjectRecords, customRecords, persistProjectRecord]
  );

  const handleQuickStatusChange = useCallback(
    async (project: PortfolioProject, newStatus: PortfolioStatus) => {
      if (!canManagePortfolio || !user) return;
      if (project.status === newStatus) return;
      const existingRec = combinedProjectRecords.get(project.id);
      const record: PortfolioProjectRecord = {
        docId: makeProjectDocId(project.id),
        projectId: project.id,
        userId: user?.uid || existingRec?.userId || 'local_owner',
        title: project.title,
        category: project.category,
        location: project.location,
        year: project.year,
        status: newStatus,
        tools: project.tools,
        desc: project.desc,
        rev: project.rev || '',
        coverImageUrl: existingRec?.coverImageUrl || '',
        isBuiltInOverride: BUILTIN_PROJECT_IDS.has(project.id),
        ...(existingRec?.gallery ? { gallery: existingRec.gallery } : {}),
        ...(existingRec?.greenSpecs ? { greenSpecs: existingRec.greenSpecs } : {}),
        ...(existingRec?.performanceBadge !== undefined
          ? { performanceBadge: existingRec.performanceBadge }
          : {}),
        ...(existingRec?.performanceMetrics
          ? { performanceMetrics: existingRec.performanceMetrics }
          : {}),
        ...(existingRec?.performanceNote !== undefined
          ? { performanceNote: existingRec.performanceNote }
          : {}),
        updatedAtMs: Date.now(),
      };

      await persistProjectRecord(
        record,
        'Status Proyek Diperbarui',
        `"${project.title}" diubah menjadi "${newStatus}".`
      );
    },
    [canManagePortfolio, combinedProjectRecords, user, persistProjectRecord]
  );

  const handleDeleteProject = useCallback(
    async (project: PortfolioProject) => {
      if (!canManagePortfolio || !user) return;
      const isBuiltIn = BUILTIN_PROJECT_IDS.has(project.id);

      // Close modal/editor if currently referencing this project
      if (selectedId === project.id) {
        setSelectedId(null);
      }
      if (editingProjectId === project.id) {
        resetProjectForm();
        setProjectFormOpen(false);
      }
      setConfirmDeleteId(null);

      // Update local records & hidden IDs immediately
      setLocalProjectRecords((prev) => {
        const next = prev.filter((r) => r.projectId !== project.id);
        saveLocalPortfolioProjects(next);
        return next;
      });
      setLocalHiddenIds((prev) => {
        const next = Array.from(new Set([...prev, project.id]));
        saveLocalHiddenProjectIds(next);
        return next;
      });

      // Mirror deletion to Firestore if admin is signed in
      if (isAdmin && user) {
        try {
          if (isBuiltIn) {
            await hideCloudBuiltInProject(project.id, user.uid);
            // Also clean up any override record for this built-in project if present
            if (cloudProjectRecords.some((r) => r.projectId === project.id)) {
              await deleteCloudPortfolioProject(project.id);
            }
          } else {
            await deleteCloudPortfolioProject(project.id);
          }
        } catch {
          // Local deletion already applied gracefully
        }
      }

      onNotify?.(
        'Proyek Dihapus dari Portofolio',
        `"${project.title}" telah dihapus dari tampilan portofolio.`
      );
    },
    [
      canManagePortfolio,
      selectedId,
      editingProjectId,
      resetProjectForm,
      isAdmin,
      user,
      cloudProjectRecords,
      onNotify,
    ]
  );

  // =========================================================================
  // ADMIN GALLERY PHOTO UPLOADER HANDLERS (EXISTING, PRESERVED)
  // =========================================================================
  const handleImageFileSelected = useCallback(
    async (file: File) => {
      setUploadError(null);
      if (!file.type.startsWith('image/')) {
        setUploadError('Harap pilih berkas gambar (JPG, PNG, atau WebP).');
        return;
      }
      if (file.size > 12 * 1024 * 1024) {
        setUploadError('Ukuran gambar melebihi batas 12 MB.');
        return;
      }

      const instantUrl = URL.createObjectURL(file);
      setDraftPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return instantUrl;
      });
      setDraftFileName(file.name);
      if (!draftStageLabel.trim()) {
        const cleanStem = file.name
          .replace(/\.[^/.]+$/, '')
          .replace(/[-_]+/g, ' ')
          .trim();
        setDraftStageLabel(cleanStem.slice(0, 64) || 'Dokumentasi Proyek Kustom');
      }

      try {
        const compressed = await compressImageFileToPreview(file);
        setDraftCompressedDataUrl(compressed);
      } catch {
        setUploadError('Gagal memproses pratinjau gambar di browser.');
      }
    },
    [draftStageLabel]
  );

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

    if (!canManagePortfolio || !user) {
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
    // Store compressed data URI or HTTPS URL directly in Firestore so public visitors on Vercel see the photo immediately
    const databaseUrl = trimmedUrl || draftCompressedDataUrl || `local://portfolio-media/${mediaId}`;

    if (!isValidDatabaseImageUrl(databaseUrl)) {
      setUploadError(
        'URL atau berkas gambar tidak valid. Gunakan tautan https://... atau unggah berkas gambar JPG/PNG/WebP.'
      );
      return;
    }

    const now = new Date();
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Agu',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];
    const takenDate = `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
    const targetProject = mergedProjects.find((p) => String(p.id) === draftProjectId);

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
      if (!canManagePortfolio) return;
      removePreviewFromCache(mediaId);
      setRuntimePreviews((prev) => {
        const next = { ...prev };
        delete next[mediaId];
        return next;
      });

      await deleteCloudPortfolioMedia(mediaId);
      onNotify?.(
        'Foto Portofolio Dihapus',
        'Dokumentasi tambahan telah dihapus dari galeri publik.'
      );
    },
    [canManagePortfolio, onNotify]
  );

  // Preview image inside Project Create/Edit form
  const formCoverPreview = useMemo(() => {
    if (projCoverDataUrl) return projCoverDataUrl;
    if (projCoverUrl.trim().startsWith('https://')) return projCoverUrl.trim();
    if (editingProjectId !== null) {
      const target = mergedProjects.find((p) => p.id === editingProjectId);
      if (target?.gallery?.[0]?.url || target?.image) {
        return sanitizePhotoUrl(target.gallery?.[0]?.url || target.image);
      }
    }
    return '';
  }, [projCoverDataUrl, projCoverUrl, editingProjectId, mergedProjects]);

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

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative basis-full sm:basis-auto sm:w-64">
            <Search className="w-4 h-4 text-[#737F78] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isEn ? 'Search project/city...' : 'Cari proyek/kota...'
              }
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#2A352F] text-sm text-[#171B18] dark:text-[#EEF1EF] shadow-xs focus:border-[#1E5643] dark:focus:border-[#34D399]"
            />
          </div>

          {canManagePortfolio && (
            <button
              type="button"
              onClick={() => {
                if (projectFormOpen && editingProjectId === null) {
                  setProjectFormOpen(false);
                } else {
                  openCreateProjectForm();
                }
              }}
              className={`px-4 py-2.5 rounded-full border text-xs font-semibold inline-flex flex-1 sm:flex-none justify-center items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer shadow-sm ${
                projectFormOpen && editingProjectId === null
                  ? 'bg-[#164233] border-[#164233] text-white dark:bg-[#10B981] dark:border-[#10B981] dark:text-[#0B1411]'
                  : 'bg-[#1E5643] hover:bg-[#164233] border-[#1E5643] text-white dark:bg-[#34D399] dark:hover:bg-[#10B981] dark:border-[#34D399] dark:text-[#0B1411]'
              }`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isEn ? 'Add Project' : 'Tambah Proyek'}</span>
            </button>
          )}

          {canManagePortfolio && (
            <button
              type="button"
              onClick={() => {
                setProjectFormOpen(false);
                setUploadPanelOpen((v) => !v);
              }}
              className={`px-4 py-2.5 rounded-full border text-xs font-medium inline-flex flex-1 sm:flex-none justify-center items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                uploadPanelOpen
                  ? 'bg-[#1E5643] border-[#1E5643] text-white dark:bg-[#34D399] dark:border-[#34D399] dark:text-[#0B1411]'
                  : 'bg-white/80 dark:bg-[#141A17]/80 border-[#E4DFD5] dark:border-[#2A352F] hover:border-[#1E5643] dark:hover:border-[#34D399] text-[#171B18] dark:text-[#EEF1EF] shadow-xs'
              }`}
            >
              <ImagePlus className="w-4 h-4" />
              <span>{isEn ? 'Manage Photos' : 'Kelola Foto'}</span>
              {customRecords.length > 0 && (
                <span className="font-mono-data px-1.5 py-0.5 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
                  {customRecords.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Helpful Admin Verification Hint if logged in with admin email but unverified session */}
      {!canManagePortfolio &&
        user &&
        (user.email || '').trim().toLowerCase() === ADMIN_EMAIL &&
        !user.emailVerified && (
          <div className="rounded-2xl border border-amber-300/70 dark:border-amber-500/35 bg-amber-50/85 dark:bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
            <span>
              Akun Admin terdeteksi, namun verifikasi email belum aktif. Masuk ulang menggunakan Akun Google agar tombol Edit Proyek &amp; Tambah Proyek aktif permanen ke cloud.
            </span>
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3.5 py-1.5 rounded-full bg-[#1E5643] text-white font-semibold cursor-pointer shrink-0"
              >
                Masuk dengan Google
              </button>
            )}
          </div>
        )}

      {/* Admin-Only Add / Edit Portfolio Project Form Panel */}
      <div ref={projectFormAnchorRef}>
        {canManagePortfolio && projectFormOpen && (
          <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4DFD5] dark:border-[#222B26] pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {editingProjectId !== null ? (
                    <Pencil className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                  ) : (
                    <FolderPlus className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                  )}
                  <span>
                    {editingProjectId !== null
                      ? isEn
                        ? 'Edit Portfolio Project'
                        : 'Edit Proyek Portofolio'
                      : isEn
                        ? 'Add New Portfolio Project'
                        : 'Tambah Proyek Portofolio Baru'}
                  </span>
                </div>
                <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                  {editingProjectId !== null
                    ? 'Ubah judul, status realisasi (Terbangun / Desain/Visualisasi / Terbangun Sebagian), kategori, deskripsi, atau gambar sampul proyek.'
                    : 'Lengkapi detail proyek arsitektur atau rekayasa untuk langsung ditampilkan di galeri portofolio Anda.'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EDF5F1] dark:bg-[#152821] text-[11px] font-medium text-[#1E5643] dark:text-[#6EE7B7]">
                  <Cloud className="w-3.5 h-3.5" />
                  <span>{isAdmin && user ? 'Sinkron Cloud + Lokal' : 'Tersimpan di Browser'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    resetProjectForm();
                    setProjectFormOpen(false);
                  }}
                  aria-label="Tutup formulir proyek"
                  className="w-8 h-8 rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] flex items-center justify-center text-[#647068] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSaveProjectForm}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              {/* Left Column: Cover Image Dropzone & Live Card Preview */}
              <div className="lg:col-span-4 space-y-3">
                <div
                  onDragEnter={(e) => {
                    e.preventDefault();
                    setProjCoverDragActive(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setProjCoverDragActive(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setProjCoverDragActive(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setProjCoverDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleProjectCoverSelected(file);
                  }}
                  onClick={() => projectCoverInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      projectCoverInputRef.current?.click();
                    }
                  }}
                  className={`relative rounded-2xl border-2 border-dashed transition-all cursor-pointer overflow-hidden p-3.5 space-y-2.5 ${
                    projCoverDragActive
                      ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821]'
                      : 'border-[#D5CEC2] dark:border-[#2E3C35] bg-[#F7F5F0] dark:bg-[#0D110F] hover:border-[#1E5643] dark:hover:border-[#34D399]'
                  }`}
                >
                  <input
                    ref={projectCoverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleProjectCoverSelected(f);
                    }}
                  />
                  <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#171B18] border border-[#E4DFD5] dark:border-[#242D28]">
                    {formCoverPreview && (
                    <LoadingImage
                      src={formCoverPreview}
                      alt="Pratinjau sampul proyek"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    )}
                    <span
                      className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10.5px] font-medium border ${getStatusPillStyle(
                        projStatus
                      )}`}
                    >
                      {projStatus}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
                    <span className="truncate font-mono-data">
                      {projCoverFileName ||
                        (projCoverUrl.trim() ? 'Sampul URL HTTPS' : 'Klik / seret untuk unggah sampul')}
                    </span>
                    <span className="text-[#1E5643] dark:text-[#34D399] font-semibold shrink-0">
                      Pilih Foto
                    </span>
                  </div>
                </div>

                <label className="block space-y-1.5 text-xs">
                  <span className="font-medium text-[#39433D] dark:text-[#C5D0C9] inline-flex items-center gap-1">
                    <Link2 className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                    <span>Atau URL Gambar Sampul</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={projCoverUrl}
                      onChange={(e) => {
                        setProjCoverUrl(e.target.value);
                        if (e.target.value.trim()) {
                          setProjCoverDataUrl(null);
                          setProjCoverFileName('');
                        }
                      }}
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                    {(projCoverDataUrl || projCoverUrl) && (
                      <button
                        type="button"
                        onClick={() => {
                          setProjCoverDataUrl(null);
                          setProjCoverUrl('');
                          setProjCoverFileName('');
                          if (projectCoverInputRef.current) {
                            projectCoverInputRef.current.value = '';
                          }
                        }}
                        title="Hapus gambar sampul kustom"
                        className="p-2 rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] text-[#647068] hover:text-[#B85D38] cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </label>
              </div>

              {/* Right Column: Project Metadata Fields */}
              <div className="lg:col-span-8 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs sm:col-span-2">
                    <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                      Judul Proyek <span className="text-[#B85D38]">*</span>
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={projTitle}
                      onChange={(e) => setProjTitle(e.target.value)}
                      placeholder="Mis. Redesain Fasad Gedung RSUD Tipe B Semarang"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                      Status Realisasi
                    </span>
                    <input
                      type="text"
                      list="portfolio-form-status-list"
                      maxLength={48}
                      value={projStatus}
                      onChange={(e) => setProjStatus(e.target.value)}
                      placeholder="Terbangun / Desain/Visualisasi / Terbangun Sebagian"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]"
                    />
                    <datalist id="portfolio-form-status-list">
                      {PORTFOLIO_STATUSES.map((st) => (
                        <option key={st} value={st} />
                      ))}
                    </datalist>
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                      Kategori Proyek
                    </span>
                    <input
                      type="text"
                      list="portfolio-form-cat-list"
                      maxLength={48}
                      value={projCategory}
                      onChange={(e) => setProjCategory(e.target.value)}
                      placeholder="Pendidikan / Publik / Komersial / Hunian"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                    />
                    <datalist id="portfolio-form-cat-list">
                      {PORTFOLIO_CATEGORY_SUGGESTIONS.map((cat) => (
                        <option key={cat} value={cat} />
                      ))}
                    </datalist>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                      Lokasi / Kota
                    </span>
                    <input
                      type="text"
                      maxLength={120}
                      value={projLocation}
                      onChange={(e) => setProjLocation(e.target.value)}
                      placeholder="Mis. Semarang, Jawa Tengah"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                      Tahun
                    </span>
                    <input
                      type="text"
                      maxLength={20}
                      value={projYear}
                      onChange={(e) => setProjYear(e.target.value)}
                      placeholder="2026"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                      Perangkat Lunak / Tools
                    </span>
                    <input
                      type="text"
                      maxLength={180}
                      value={projTools}
                      onChange={(e) => setProjTools(e.target.value)}
                      placeholder="Revit · Lumion · OTTV SNI"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5 text-xs">
                  <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                    Deskripsi Proyek
                  </span>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={projDesc}
                    onChange={(e) => setProjDesc(e.target.value)}
                    placeholder="Jelaskan konsep arsitektur, lingkup pekerjaan, strategi bangunan hijau, atau target kinerja..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF] resize-none"
                  />
                </label>

                <label className="block space-y-1.5 text-xs">
                  <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                    Catatan Teknis / Revisi Desain
                  </span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={projRev}
                    onChange={(e) => setProjRev(e.target.value)}
                    placeholder="Mis. Optimasi sirip peneduh, revisi struktur atap, atau efisiensi utilitas..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-xs text-[#171B18] dark:text-[#EEF1EF] resize-none"
                  />
                </label>

                {projectFormError && (
                  <p className="text-xs text-[#B85D38] dark:text-[#F09A79] font-medium">
                    {projectFormError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      resetProjectForm();
                      setProjectFormOpen(false);
                    }}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium text-[#647068] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingProject}
                    className="px-5 py-2.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {savingProject ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {editingProjectId !== null
                            ? 'Simpan Perubahan Proyek'
                            : 'Tambahkan ke Portofolio'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Admin-Only Drag-and-Drop / Click-to-Upload Custom Project Image Studio */}
      {canManagePortfolio && uploadPanelOpen && (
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
                Hanya Anda yang dapat menambah atau menghapus dokumentasi foto proyek. Perubahan langsung tampil untuk seluruh pengunjung.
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
                      <LoadingImage
                        src={draftPreviewUrl || draftDbUrl.trim()}
                        alt="Pratinjau gambar proyek"
                        loading="lazy"
                        decoding="async"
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
                        Format JPG, PNG, WebP · Otomatis dikompresi untuk pratinjau cepat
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
                    {mergedProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} · {p.year}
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
                    <span>URL Database Gambar</span>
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
                Foto Kustom Tersimpan · {customRecords.length}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {customRecords.map((rec) => {
                  const thumb = resolveRenderableMediaUrl(rec, runtimePreviews);
                  const proj = mergedProjects.find((p) => String(p.id) === rec.projectId);
                  return (
                    <div
                      key={rec.id}
                      className="flex items-center gap-3 p-2.5 rounded-xl border border-[#E4DFD5] dark:border-[#242D28] bg-[#F7F5F0] dark:bg-[#0D110F]"
                    >
                      <div className="w-16 aspect-[16/10] rounded-lg overflow-hidden bg-[#171B18] shrink-0">
                        {thumb ? (
                          <LoadingImage
                            src={thumb}
                            alt={rec.stageLabel}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : !imagesSettled ? (
                          <div className="relative w-full h-full">
                            <ImageLoadingSkeleton label="Memuat foto proyek..." />
                          </div>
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

      {/* Peta Karya isometrik: pintu masuk visual; grid di bawah tetap ada */}
      <PortfolioIsoMap
        projects={filtered}
        lang={lang}
        imagesPending={imagesPending}
        resolvePhoto={(_project, slideId, url) =>
          slideId.startsWith('cover-')
            ? resolveImage(`portfolio-cover-${slideId.slice('cover-'.length)}`, url)
            : resolveImage(`portfolio-photo-${slideId}`, url)
        }
        onOpenDetail={(projectId) => {
          setModalStartInEditMode(false);
          setSelectedId(projectId);
        }}
      />

      {/* Glassy Pill Category Filter Bar with Liquid Notch & Project Count Indicators */}
      <LayoutGroup id="portfolio-category-motion-group">
        <div id="portfolio-grid-anchor" className="flex scroll-mt-24 items-center">
          <GlassyLiquidTabs
            items={dynamicCategories.map((cat) => ({
              id: cat,
              label: cat,
              count: categoryCounts[cat] ?? 0,
            }))}
            activeId={activeCat}
            layoutGroupId="portfolio-cat-liquid-tabs"
            ariaLabel="Filter kategori portofolio"
            size="md"
            wrap
            onSelect={(cat) => {
              setActiveCat(cat);
            }}
          />
        </div>

        {/* Editorial 16:10 Project Grid with Smooth AnimatePresence + layoutId Transitions */}
        <AnimatePresence mode="wait" initial={false}>
          {filtered.length === 0 ? (
            <motion.div
              key="portfolio-empty-state"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="py-16 text-center rounded-2xl border border-dashed border-[#10B981]/30 dark:border-[#34D399]/25 ios-glass-card text-sm text-[#647068] dark:text-[#8E9B93] space-y-3"
            >
              <p>
                {isEn
                  ? 'No projects match your search criteria.'
                  : 'Tidak ada karya yang cocok dengan pencarian Anda.'}
              </p>
              {canManagePortfolio && (
                <button
                  type="button"
                  onClick={openCreateProjectForm}
                  className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] dark:bg-[#34D399] text-white dark:text-[#041A12] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Add New Project' : 'Tambah Proyek Baru'}</span>
                </button>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="portfolio-grid"
              layout={!prefersReducedMotion}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start"
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {filtered.map((project, idx) => {
                  const photoCount = project.gallery?.length || (project.image ? 1 : 0);
                  // Always synchronize Card Thumbnail with Slide 1 (gallery[0]) using the exact same image slot
                  const firstSlide = project.gallery?.[0] ?? null;
                  const coverSrc = firstSlide?.url || project.image || '';
                  const slideSlotId = firstSlide
                    ? `portfolio-photo-${firstSlide.id}`
                    : `portfolio-cover-${project.id}`;
                  const resolvedCoverSrc = resolveImage(
                    slideSlotId,
                    coverSrc || (hasOverride(`portfolio-cover-${project.id}`) ? resolveImage(`portfolio-cover-${project.id}`, '') : '')
                  );
                  const coverSlotId = slideSlotId;
                  const coverPending = !resolvedCoverSrc && imagesPending;
                  const hasCoverArea = Boolean(resolvedCoverSrc) || coverPending;
                  const isConfirmingDelete = confirmDeleteId === project.id;

                  return (
                    <motion.div
                      key={project.id}
                      layout={prefersReducedMotion ? false : 'position'}
                      layoutId={`portfolio-card-${project.id}`}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 1 }
                          : { opacity: 0, scale: 0.94, y: 12 }
                      }
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.94, y: 8 }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : {
                              layout: { type: 'spring', stiffness: 360, damping: 32, mass: 0.85 },
                              opacity: { duration: 0.22, ease: 'easeOut' },
                              scale: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                              y: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                            }
                      }
                    >
                      <PortfolioTiltCard enabled={canHoverPointer && !prefersReducedMotion}>
              <article
                role="button"
                tabIndex={0}
                onMouseMove={handleGlassSpecularMove}
                onClick={() => {
                  setModalStartInEditMode(false);
                  setSelectedId(project.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setModalStartInEditMode(false);
                    setSelectedId(project.id);
                  }
                }}
                aria-label={`${project.title} — ${
                  isEn
                    ? `Open project detail & gallery · ${photoCount} photos`
                    : `Buka detail proyek & galeri · ${photoCount} foto`
                }`}
                className="group ios-glass-card glass-specular-sweep rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/60 transition-all duration-300 cursor-pointer flex flex-col justify-between overflow-hidden"
              >
                <div>
                  {resolvedCoverSrc && (
                    <div className="p-3 pb-0">
                      <div className="relative aspect-[16/10] w-full h-full overflow-hidden rounded-xl bg-slate-200/70 dark:bg-slate-800/70">
                        <LoadingImage
                          src={resolvedCoverSrc}
                          alt={project.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                        />

                        {/* Status Pill: Interactive 1-click editor for Admin ONLY, read-only badge for visitors */}
                        {canManagePortfolio ? (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                            title={
                              isEn
                                ? 'Click to change project realization status'
                                : 'Klik untuk ubah status realisasi proyek'
                            }
                            className={`absolute top-3 left-3 z-20 inline-flex items-center rounded-full border shadow-xs transition-transform hover:scale-[1.02] ${getStatusPillStyle(
                              project.status
                            )}`}
                          >
                            <select
                              aria-label={`Ubah status proyek ${project.title}`}
                              value={project.status}
                              onChange={(e) =>
                                void handleQuickStatusChange(
                                  project,
                                  e.target.value as PortfolioStatus
                                )
                              }
                              className="appearance-none bg-transparent pl-2.5 pr-6 py-1 text-[11px] font-medium text-white cursor-pointer focus:outline-none"
                            >
                              {PORTFOLIO_STATUSES.map(
                                (st) => (
                                  <option
                                    key={st}
                                    value={st}
                                    className="bg-[#171B18] text-white"
                                  >
                                    {st}
                                  </option>
                                )
                              )}
                            </select>
                            <ChevronDown className="w-3 h-3 text-white/85 pointer-events-none absolute right-2" />
                          </div>
                        ) : (
                          <span
                            className={`absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full text-[11px] font-medium border shadow-xs ${getStatusPillStyle(
                              project.status
                            )}`}
                          >
                            {project.status}
                          </span>
                        )}

                        {/* Admin-Only In-Place Cover Image Importer (Synced with Modal Slide 1 slot) */}
                        <AdminImageEditTrigger
                          slotId={coverSlotId}
                          label={`Sampul ${project.title}`}
                          defaultUrl={resolvedCoverSrc}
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

                  {coverPending && (
                    <div className="p-3 pb-0">
                      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-slate-200/70 dark:bg-slate-800/70">
                        <ImageLoadingSkeleton
                          label={`Memuat foto ${project.title}...`}
                          showLabel
                        />
                        <span
                          className={`absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full text-[11px] font-medium border shadow-xs ${getStatusPillStyle(
                            project.status
                          )}`}
                        >
                          {project.status}
                        </span>
                        <AdminImageEditTrigger
                          slotId={coverSlotId}
                          label={`Sampul ${project.title}`}
                          defaultUrl=""
                          position="top-right"
                          compact
                        />
                      </div>
                    </div>
                  )}

                  {!hasCoverArea && (
                    <div className="px-6 pt-5 flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border shadow-xs ${getStatusPillStyle(
                          project.status
                        )}`}
                      >
                        {project.status}
                      </span>
                      <AdminImageEditTrigger
                        slotId={coverSlotId}
                        label={`Sampul ${project.title}`}
                        defaultUrl=""
                        compact
                        inline
                        textLabel="Tambah Foto"
                      />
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

                    <p
                      className={`text-sm text-[#424D46] dark:text-[#A4B0A9] leading-[1.7] ${
                        hasCoverArea ? 'line-clamp-3' : ''
                      }`}
                    >
                      {project.desc}
                    </p>

                    {!hasCoverArea && project.rev && (
                      <p className="text-sm text-[#424D46] dark:text-[#A4B0A9] leading-[1.7]">
                        {project.rev}
                      </p>
                    )}

                    {!hasCoverArea && project.tools && (
                      <p className="text-left [hyphens:none] text-xs font-medium text-[#1E5643] dark:text-[#6EE7B7] leading-relaxed">
                        {project.tools}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-6 py-3.5 border-t border-[#ECE7DD] dark:border-[#202924] flex items-center justify-between gap-2 text-xs text-[#647068] dark:text-[#8E9B93]">
                  <span className="min-w-0 break-words pr-1">{project.location}</span>

                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    {canManagePortfolio && isConfirmingDelete ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDeleteProject(project)}
                          className="px-2 py-1 rounded-lg bg-[#B85D38] hover:bg-[#9D4A29] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Check className="w-3 h-3" />
                          <span>Hapus</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg border border-[#E4DFD5] dark:border-[#2A352F] text-[11px] font-medium text-[#647068] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <>
                        {canManagePortfolio && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setModalStartInEditMode(true);
                                setSelectedId(project.id);
                              }}
                              title={isEn ? 'Edit project details' : 'Edit penuh detail proyek'}
                              aria-label={`Edit proyek ${project.title}`}
                              className="p-1.5 rounded-lg border border-transparent hover:border-[#E4DFD5] dark:hover:border-[#2A352F] hover:bg-white/80 dark:hover:bg-[#1A221E] text-[#647068] hover:text-[#1E5643] dark:hover:text-[#34D399] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(project.id)}
                              title={isEn ? 'Delete project' : 'Hapus proyek dari portofolio'}
                              aria-label={`Hapus proyek ${project.title}`}
                              className="p-1.5 rounded-lg border border-transparent hover:border-[#F0C8B8] dark:hover:border-[#4A2C21] hover:bg-[#FDF3EF] dark:hover:bg-[#2A1914] text-[#647068] hover:text-[#B85D38] dark:hover:text-[#F09A79] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setModalStartInEditMode(false);
                            setSelectedId(project.id);
                          }}
                          className="ml-1 inline-flex items-center gap-1 font-medium text-[#1E5643] dark:text-[#34D399] whitespace-nowrap cursor-pointer"
                        >
                          <span>Detail · {photoCount}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
                      </PortfolioTiltCard>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </LayoutGroup>

      {/* Large 2-Column Project Detail & Interactive Photo Gallery Modal (Admin-Only Full Edit Mode) */}
      <ProjectPhotoGalleryModal
        project={selectedProject}
        lang={lang}
        onClose={() => {
          setSelectedId(null);
          setModalStartInEditMode(false);
        }}
        canEdit={canManagePortfolio}
        startInEditMode={modalStartInEditMode}
        onSaveProject={canManagePortfolio ? handleSaveModalProject : undefined}
        onDeleteProject={canManagePortfolio ? handleDeleteProject : undefined}
        imagesPending={imagesPending}
        customPhotoIds={canManagePortfolio ? customPhotoIdSet : undefined}
        onDeleteCustomPhoto={
          canManagePortfolio ? (mediaId) => void handleDeleteCustomPhoto(mediaId) : undefined
        }
      />
    </section>
  );
};
