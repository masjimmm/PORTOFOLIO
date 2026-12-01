import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  Flame,
  GripVertical,
  Layers,
  Plus,
  Scale,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  downloadMaterialSetJson,
  MATERIAL_DATABASE,
  parseAndValidateMaterialSetJson,
  type MaterialCategory,
  type MaterialDbItem,
} from '../data/materialDatabase';
import {
  fromDisplayK,
  fromDisplayMass,
  fromDisplayThickness,
  fromDisplayU,
  getUnitLabels,
  toDisplayK,
  toDisplayMass,
  toDisplayThickness,
  toDisplayU,
  type UnitSystem,
} from '../utils/units';
import {
  computeThermalScale,
  evaluateThermalHeat,
  getCardThermalWashStyle,
  getMaterialUValueSi,
  THERMAL_GRADIENT_CSS,
} from '../utils/thermalHeatmap';
import type { LabModule } from './GreenBuildingLab';
import { MaterialHoverPreviewCard } from './MaterialHoverPreviewCard';
import { MaterialQuickComparePanel } from './MaterialQuickComparePanel';
import {
  ThermalHeatmapStrip,
  type ThermalBandFilter,
  type ThermalSortOrder,
} from './ThermalHeatmapStrip';

interface MaterialDatabasePanelProps {
  activeModule: LabModule;
  unitSystem: UnitSystem;
  activeFacadeName: string;
  activeCityName?: string;
  activeFacadeSfSi?: number;
  activeRoofSfSi?: number;
  customMaterials: MaterialDbItem[];
  defaultAuthor?: string;
  onAddCustomMaterial: (item: MaterialDbItem) => void;
  onRemoveCustomMaterial: (id: string) => void;
  onImportCustomMaterials: (
    items: MaterialDbItem[],
    meta?: { setName?: string; author?: string; skippedCount?: number }
  ) => void;
  onApplyMaterial: (item: MaterialDbItem) => void;
  onDragStartItem: (item: MaterialDbItem | null) => void;
  onNotify?: (title: string, msg: string) => void;
}

export const MATERIAL_DRAG_MIME = 'application/x-gbl-material';

type FilterTab = 'all' | 'custom' | MaterialCategory;
type CustomFormKind = 'glass' | 'wall' | 'roof-opaque' | 'roof-skylight';

export const MaterialDatabasePanel: React.FC<MaterialDatabasePanelProps> = ({
  activeModule,
  unitSystem,
  activeFacadeName,
  activeCityName = 'Semarang',
  activeFacadeSfSi = 243,
  activeRoofSfSi = 323,
  customMaterials,
  defaultAuthor,
  onAddCustomMaterial,
  onRemoveCustomMaterial,
  onImportCustomMaterials,
  onApplyMaterial,
  onDragStartItem,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [query, setQuery] = useState('');
  const [filterCat, setFilterCat] = useState<FilterTab>(
    activeModule === 'rttv' ? 'roof' : 'all'
  );

  // Inline Create Custom Material Drawer
  const [showAddForm, setShowAddForm] = useState(false);
  const [formKind, setFormKind] = useState<CustomFormKind>(
    activeModule === 'rttv' ? 'roof-opaque' : 'wall'
  );
  const [matName, setMatName] = useState('');
  const [matSubtitle, setMatSubtitle] = useState('');
  const [matAuthor, setMatAuthor] = useState(defaultAuthor || '');
  // Numeric fields stored as display strings for smooth typing
  const [glassU, setGlassU] = useState('1.80');
  const [glassSc, setGlassSc] = useState('0.35');
  const [glassVlt, setGlassVlt] = useState('52');
  const [wallThick, setWallThick] = useState('50');
  const [wallK, setWallK] = useState('0.036');
  const [wallDensity, setWallDensity] = useState('48');
  const [roofU, setRoofU] = useState('0.42');
  const [roofAlpha, setRoofAlpha] = useState('0.32');
  const [roofWeight, setRoofWeight] = useState('280');
  const [skyU, setSkyU] = useState('1.60');
  const [skySc, setSkySc] = useState('0.30');

  // Inline Export JSON Drawer
  const [showExportBar, setShowExportBar] = useState(false);
  const [exportScope, setExportScope] = useState<'custom' | 'all'>(
    customMaterials.length > 0 ? 'custom' : 'all'
  );
  const [exportSetName, setExportSetName] = useState('Set Material Selubung Studio');
  const [exportAuthor, setExportAuthor] = useState(defaultAuthor || '');

  // Import file input ref & status
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Floating Hover-Preview State (rendered via portal outside overflow containers)
  const [hoverPreview, setHoverPreview] = useState<{
    item: MaterialDbItem;
    rect: DOMRect;
  } | null>(null);

  // Thermal U-Value Heat-Map Visualization State
  const [heatmapEnabled, setHeatmapEnabled] = useState(true);
  const [heatBandFilter, setHeatBandFilter] = useState<ThermalBandFilter>('all');
  const [sortOrder, setSortOrder] = useState<ThermalSortOrder>('default');
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Quick Compare Side-by-Side State (Slot A & Slot B)
  const [showQuickCompare, setShowQuickCompare] = useState(false);
  const [compareSlotIds, setCompareSlotIds] = useState<[string | null, string | null]>([
    null,
    null,
  ]);

  const lbl = getUnitLabels(unitSystem);

  // Sync default filter when user switches between OTTV and RTTV
  React.useEffect(() => {
    if (activeModule === 'rttv') {
      setFilterCat((prev) => (prev === 'custom' ? 'custom' : 'roof'));
    } else if (activeModule === 'ottv') {
      setFilterCat((prev) => (prev === 'roof' ? 'all' : prev));
    }
  }, [activeModule]);

  // Reset heat band filter when switching primary category so results stay intuitive
  React.useEffect(() => {
    setHeatBandFilter('all');
  }, [filterCat]);

  // Clear temporary focus highlight after jumping from spectrum marker
  React.useEffect(() => {
    if (!focusedItemId) return;
    const timer = window.setTimeout(() => setFocusedItemId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [focusedItemId]);

  // Keep export scope smart when custom materials change
  React.useEffect(() => {
    if (customMaterials.length > 0) {
      setExportScope('custom');
    }
  }, [customMaterials.length]);

  const allMaterials = useMemo(
    () => [...customMaterials, ...MATERIAL_DATABASE],
    [customMaterials]
  );

  const compareItemA = useMemo(
    () => (compareSlotIds[0] ? allMaterials.find((m) => m.id === compareSlotIds[0]) || null : null),
    [allMaterials, compareSlotIds]
  );

  const compareItemB = useMemo(
    () => (compareSlotIds[1] ? allMaterials.find((m) => m.id === compareSlotIds[1]) || null : null),
    [allMaterials, compareSlotIds]
  );

  const compareCount = (compareItemA ? 1 : 0) + (compareItemB ? 1 : 0);

  const handleToggleCompareItem = (item: MaterialDbItem) => {
    setHoverPreview(null);
    setExpanded(true);
    setCompareSlotIds(([idA, idB]) => {
      if (idA === item.id) return [null, idB];
      if (idB === item.id) return [idA, null];
      if (!idA) return [item.id, idB];
      if (!idB) return [idA, item.id];
      return [idA, item.id];
    });
    setShowQuickCompare(true);
  };

  const handleSelectCompareSlot = (slot: 'A' | 'B', item: MaterialDbItem | null) => {
    setCompareSlotIds(([idA, idB]) => {
      if (slot === 'A') {
        const nextB = item && idB === item.id ? null : idB;
        return [item ? item.id : null, nextB];
      }
      const nextA = item && idA === item.id ? null : idA;
      return [nextA, item ? item.id : null];
    });
  };

  const handleSwapCompare = () => {
    setCompareSlotIds(([idA, idB]) => [idB, idA]);
  };

  const handleClearCompare = () => {
    setCompareSlotIds([null, null]);
  };

  const handlePickQuickPair = () => {
    const pickFromList = (list: MaterialDbItem[]): [string | null, string | null] | null => {
      if (list.length < 2) return null;
      const sorted = [...list].sort((a, b) => getMaterialUValueSi(b) - getMaterialUValueSi(a));
      return [sorted[0].id, sorted[sorted.length - 1].id];
    };

    if (activeModule === 'rttv' || filterCat === 'roof') {
      const opaqueRoofs = allMaterials.filter(
        (m) => m.category === 'roof' && m.roofRole === 'opaque'
      );
      const pair = pickFromList(opaqueRoofs);
      if (pair) {
        setCompareSlotIds(pair);
        return;
      }
    }

    if (filterCat === 'wall') {
      const walls = allMaterials.filter((m) => m.category === 'wall');
      const pair = pickFromList(walls);
      if (pair) {
        setCompareSlotIds(pair);
        return;
      }
    }

    const glasses = allMaterials.filter((m) => m.category === 'glass');
    const pair = pickFromList(glasses) || pickFromList(allMaterials);
    if (pair) {
      setCompareSlotIds(pair);
    }
  };

  // Category & search-filtered items (used to anchor a stable heat-map scale)
  const categoryMatchedItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allMaterials.filter((item) => {
      if (filterCat === 'custom' && !item.isCustom) return false;
      if (filterCat !== 'all' && filterCat !== 'custom' && item.category !== filterCat) {
        return false;
      }
      if (!q) return true;
      const haystack = `${item.name} ${item.subtitle} ${item.author || ''} ${item.tags.join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [allMaterials, query, filterCat]);

  const thermalScale = useMemo(
    () => computeThermalScale(categoryMatchedItems),
    [categoryMatchedItems]
  );

  const filteredItems = useMemo(() => {
    let list = categoryMatchedItems;
    if (heatmapEnabled && heatBandFilter !== 'all') {
      list = list.filter(
        (item) => evaluateThermalHeat(item, thermalScale).band === heatBandFilter
      );
    }
    if (sortOrder === 'u-asc') {
      return [...list].sort((a, b) => getMaterialUValueSi(a) - getMaterialUValueSi(b));
    }
    if (sortOrder === 'u-desc') {
      return [...list].sort((a, b) => getMaterialUValueSi(b) - getMaterialUValueSi(a));
    }
    return list;
  }, [categoryMatchedItems, heatmapEnabled, heatBandFilter, thermalScale, sortOrder]);

  const handleToggleSort = () => {
    setSortOrder((prev) =>
      prev === 'default' ? 'u-asc' : prev === 'u-asc' ? 'u-desc' : 'default'
    );
  };

  const handleHoverSpectrumMarker = (
    item: MaterialDbItem | null,
    rect: DOMRect | null
  ) => {
    if (!item || !rect) {
      setHoverPreview(null);
      return;
    }
    setHoverPreview({ item, rect });
  };

  const handleSelectSpectrumMarker = (item: MaterialDbItem) => {
    setHoverPreview(null);
    const heat = evaluateThermalHeat(item, thermalScale);
    if (heatBandFilter !== 'all' && heat.band !== heatBandFilter) {
      setHeatBandFilter('all');
    }
    setFocusedItemId(item.id);
    window.requestAnimationFrame(() => {
      const node = cardRefs.current[item.id];
      node?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, item: MaterialDbItem) => {
    setHoverPreview(null);
    e.dataTransfer.setData(MATERIAL_DRAG_MIME, JSON.stringify({ id: item.id }));
    e.dataTransfer.setData('text/plain', item.name);
    e.dataTransfer.effectAllowed = 'copy';
    onDragStartItem(item);
  };

  const handleDragEnd = () => {
    setHoverPreview(null);
    onDragStartItem(null);
  };

  const handleCardEnter = (e: React.MouseEvent<HTMLDivElement> | React.FocusEvent<HTMLDivElement>, item: MaterialDbItem) => {
    setHoverPreview({
      item,
      rect: e.currentTarget.getBoundingClientRect(),
    });
  };

  const handleCardLeave = () => {
    setHoverPreview(null);
  };

  const categoryLabel = (cat: MaterialCategory, item?: MaterialDbItem) => {
    if (cat === 'glass') return 'Kaca';
    if (cat === 'wall') return 'Dinding / Insulasi';
    if (item?.category === 'roof' && item.roofRole === 'skylight') return 'Skylight';
    return 'Atap Masif';
  };

  const applyButtonLabel = (item: MaterialDbItem) => {
    if (item.category === 'wall') return '+ Lapisan';
    if (item.category === 'glass' && activeModule === 'rttv') return 'Skylight';
    return 'Terapkan';
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = matName.trim();
    if (!trimmedName) {
      onNotify?.('Nama Wajib Diisi', 'Masukkan nama spesifikasi material terlebih dahulu.');
      return;
    }

    const authorClean = matAuthor.trim() || defaultAuthor || undefined;
    const subClean = matSubtitle.trim() || 'Spesifikasi material kustom';
    const uid = `custom-${formKind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    let newItem: MaterialDbItem;

    if (formKind === 'glass') {
      const uSi = Number(fromDisplayU(Number(glassU) || 1.8, unitSystem).toFixed(2));
      const scVal = Math.min(1.2, Math.max(0.05, Number(glassSc) || 0.35));
      const shgcVal = Math.min(1.0, Number((scVal * 0.87).toFixed(2)));
      const vltVal = Math.min(100, Math.max(0, Math.round(Number(glassVlt) || 50)));
      newItem = {
        id: uid,
        category: 'glass',
        name: trimmedName,
        subtitle: subClean,
        uValue: uSi,
        sc: Number(scVal.toFixed(2)),
        shgc: shgcVal,
        vlt: vltVal,
        tags: ['kaca', 'glass', 'shgc', 'kustom', 'custom'],
        isCustom: true,
        author: authorClean,
      };
    } else if (formKind === 'wall') {
      const thickMm = Math.max(
        1,
        Math.round(fromDisplayThickness(Number(wallThick) || 50, unitSystem))
      );
      const kSi = Number(fromDisplayK(Number(wallK) || 0.04, unitSystem).toFixed(3));
      const densVal = Math.min(5000, Math.max(5, Math.round(Number(wallDensity) || 60)));
      newItem = {
        id: uid,
        category: 'wall',
        name: trimmedName,
        subtitle: subClean,
        defaultThickMm: thickMm,
        kValue: kSi,
        density: densVal,
        layerU: Number((1 / (0.164 + thickMm / 1000 / kSi)).toFixed(2)),
        tags: ['dinding', 'insulasi', 'kustom', 'custom'],
        isCustom: true,
        author: authorClean,
      };
    } else if (formKind === 'roof-opaque') {
      const uSi = Number(fromDisplayU(Number(roofU) || 0.45, unitSystem).toFixed(2));
      const alphaVal = Math.min(1, Math.max(0.05, Number(roofAlpha) || 0.35));
      const weightSi = Math.max(
        5,
        Math.round(fromDisplayMass(Number(roofWeight) || 250, unitSystem))
      );
      newItem = {
        id: uid,
        category: 'roof',
        roofRole: 'opaque',
        name: trimmedName,
        subtitle: subClean,
        uValue: uSi,
        alpha: Number(alphaVal.toFixed(2)),
        weightKgM2: weightSi,
        tags: ['atap', 'roof', 'kustom', 'custom'],
        isCustom: true,
        author: authorClean,
      };
    } else {
      const uSi = Number(fromDisplayU(Number(skyU) || 1.8, unitSystem).toFixed(2));
      const scVal = Math.min(1.2, Math.max(0.05, Number(skySc) || 0.32));
      newItem = {
        id: uid,
        category: 'roof',
        roofRole: 'skylight',
        name: trimmedName,
        subtitle: subClean,
        uValue: uSi,
        sc: Number(scVal.toFixed(2)),
        tags: ['skylight', 'atap', 'kustom', 'custom'],
        isCustom: true,
        author: authorClean,
      };
    }

    onAddCustomMaterial(newItem);
    setMatName('');
    setMatSubtitle('');
    setShowAddForm(false);
    setFilterCat('custom');
  };

  const handleTriggerImport = () => {
    setImportError(null);
    fileInputRef.current?.click();
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setImportError('Ukuran berkas melebihi batas 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseAndValidateMaterialSetJson(text);
        setImportError(null);
        onImportCustomMaterials(parsed.materials, {
          setName: parsed.setName || file.name.replace(/\.json$/i, ''),
          author: parsed.author,
          skippedCount: parsed.skippedCount,
        });
        setFilterCat('custom');
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Gagal membaca berkas set material JSON.';
        setImportError(message);
        onNotify?.('Impor JSON Gagal', message);
      }
    };
    reader.onerror = () => {
      const msg = 'Gagal membaca berkas dari perangkat Anda.';
      setImportError(msg);
      onNotify?.('Impor JSON Gagal', msg);
    };
    reader.readAsText(file);
  };

  const handleConfirmExport = () => {
    const itemsToExport = exportScope === 'custom' ? customMaterials : allMaterials;
    if (itemsToExport.length === 0) {
      onNotify?.(
        'Belum Ada Material Kustom',
        'Tambahkan material kustom terlebih dahulu atau pilih opsi Seluruh Katalog untuk mengekspor.'
      );
      return;
    }
    const slug = (exportSetName.trim() || 'material-set')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `${slug || 'material-set'}-${dateStamp}.json`;

    downloadMaterialSetJson(itemsToExport, filename, {
      setName: exportSetName.trim() || 'Set Material Termal Green Building Lab',
      author: exportAuthor.trim() || defaultAuthor || undefined,
    });
    setShowExportBar(false);
    onNotify?.(
      'JSON Diekspor',
      `${itemsToExport.length} material diekspor ke ${filename} untuk kolaborasi tim arsitek.`
    );
  };

  return (
    <div className="no-print rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] overflow-hidden">
      {/* Hidden JSON File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportFileChange}
        className="hidden"
        aria-label="Impor berkas JSON set material"
      />

      {/* Header Bar */}
      <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEAE3] dark:border-[#222B26]">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
            <Database className="w-4 h-4 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Basis Data Material Termal (Seret &amp; Lepas ke Kalkulator)</span>
          </div>
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            {activeModule === 'ottv'
              ? `Cari, tambah, atau impor material JSON, lalu seret ke Kaca (poin 3) atau Lapisan Dinding (poin 6) tampak ${activeFacadeName}.`
              : 'Cari, tambah, atau impor rakitan atap / skylight JSON, lalu seret langsung ke panel parameter RTTV.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setShowQuickCompare((v) => !v);
            }}
            aria-pressed={showQuickCompare}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showQuickCompare || compareCount > 0
                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
            }`}
          >
            <Scale className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>
              Bandingkan{compareCount > 0 ? ` (${compareCount}/2)` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setHeatmapEnabled((v) => !v);
            }}
            aria-pressed={heatmapEnabled}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              heatmapEnabled
                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Peta Panas</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setShowExportBar(false);
              setShowAddForm((v) => !v);
            }}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              showAddForm
                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
            }`}
          >
            <Plus className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Material Kustom</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              handleTriggerImport();
            }}
            className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Impor JSON</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setShowAddForm(false);
              setShowExportBar((v) => !v);
            }}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              showExportBar
                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
            }`}
          >
            <Download className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Ekspor JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{expanded ? 'Tutup' : `Katalog (${allMaterials.length})`}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-5 space-y-4">
          {/* Import Error Notice */}
          {importError && (
            <div className="px-3.5 py-2.5 rounded-lg border border-[#9E4A2A]/40 bg-[#FDF3EF] dark:bg-[#2A1812] text-xs text-[#9E4A2A] dark:text-[#F09A79] flex items-center justify-between gap-3">
              <span>{importError}</span>
              <button
                type="button"
                onClick={() => setImportError(null)}
                aria-label="Tutup pesan kesalahan impor"
                className="p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Inline Export JSON Collaboration Panel */}
          {showExportBar && (
            <div className="p-4 rounded-xl border border-[#1F5C46]/30 dark:border-[#34D399]/30 bg-[#F7F6F3] dark:bg-[#0D110F] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Ekspor Set Material ke JSON (Kolaborasi Arsitek)
                  </p>
                  <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                    Bagikan berkas JSON ini ke rekan arsitek agar mereka dapat mengimpor spesifikasi termal yang sama.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExportBar(false)}
                  aria-label="Tutup panel ekspor"
                  className="p-1 text-[#647068] hover:text-[#171B18] dark:hover:text-[#EEF1EF] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                    Cakupan Ekspor
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#171E1B]">
                    <button
                      type="button"
                      onClick={() => setExportScope('custom')}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        exportScope === 'custom'
                          ? 'bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399]'
                          : 'text-[#515C55] dark:text-[#96A39B]'
                      }`}
                    >
                      Kustom ({customMaterials.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportScope('all')}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        exportScope === 'all'
                          ? 'bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399]'
                          : 'text-[#515C55] dark:text-[#96A39B]'
                      }`}
                    >
                      Semua ({allMaterials.length})
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="export-set-name"
                    className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                  >
                    Nama Set Material
                  </label>
                  <input
                    id="export-set-name"
                    type="text"
                    value={exportSetName}
                    onChange={(e) => setExportSetName(e.target.value)}
                    placeholder="cth. Set Fasad Tropis Menara A"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="export-author"
                    className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                  >
                    Arsitek / Studio (Opsional)
                  </label>
                  <input
                    id="export-author"
                    type="text"
                    value={exportAuthor}
                    onChange={(e) => setExportAuthor(e.target.value)}
                    placeholder="cth. Studio Arsitektur Nusantara"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  Format standar <code className="font-mono-data">gbl-material-set/v1</code> · properti disimpan dalam satuan SI kanonik.
                </span>
                <button
                  type="button"
                  onClick={handleConfirmExport}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    Unduh JSON ({exportScope === 'custom' ? customMaterials.length : allMaterials.length} item)
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Inline Add Custom Material Form */}
          {showAddForm && (
            <form
              onSubmit={handleCreateCustom}
              className="p-4 rounded-xl border border-[#1F5C46]/30 dark:border-[#34D399]/30 bg-[#F7F6F3] dark:bg-[#0D110F] space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Tambah Material Termal Kustom ({lbl.systemName})
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  aria-label="Tutup formulir material kustom"
                  className="p-1 text-[#647068] hover:text-[#171B18] dark:hover:text-[#EEF1EF] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Category selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'glass', label: 'Kaca Fasad' },
                    { key: 'wall', label: 'Dinding / Insulasi' },
                    { key: 'roof-opaque', label: 'Atap Masif' },
                    { key: 'roof-skylight', label: 'Skylight Atap' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFormKind(opt.key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                      formKind === opt.key
                        ? 'border-[#1F5C46] dark:border-[#34D399] bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399]'
                        : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                    Nama Material *
                  </label>
                  <input
                    type="text"
                    required
                    value={matName}
                    onChange={(e) => setMatName(e.target.value)}
                    placeholder={
                      formKind === 'glass'
                        ? 'cth. Triple Low-E 28 mm'
                        : formKind === 'wall'
                        ? 'cth. Insulasi Rockwool 50 mm'
                        : formKind === 'roof-opaque'
                        ? 'cth. Dak Beton + PU Foam 40 mm'
                        : 'cth. Skylight Low-E Laminated'
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                    Catatan / Sumber Spesifikasi
                  </label>
                  <input
                    type="text"
                    value={matSubtitle}
                    onChange={(e) => setMatSubtitle(e.target.value)}
                    placeholder="cth. Brosur vendor / uji lab 2026"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                    Arsitek / Studio (Opsional)
                  </label>
                  <input
                    type="text"
                    value={matAuthor}
                    onChange={(e) => setMatAuthor(e.target.value)}
                    placeholder="cth. Jimmy Juan, IAI"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                  />
                </div>
              </div>

              {/* Dynamic Thermal Property Inputs */}
              {formKind === 'glass' && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      U-Value ({lbl.uVal})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.05"
                      value={glassU}
                      onChange={(e) => setGlassU(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Shading Coeff (SC)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.05"
                      max="1.2"
                      value={glassSc}
                      onChange={(e) => setGlassSc(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Transmisi Cahaya VLT (%)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={glassVlt}
                      onChange={(e) => setGlassVlt(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                </div>
              )}

              {formKind === 'wall' && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Tebal Default ({lbl.thickness})
                    </label>
                    <input
                      type="number"
                      step={unitSystem === 'metric' ? '1' : '0.1'}
                      min="0.1"
                      value={wallThick}
                      onChange={(e) => setWallThick(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Konduktivitas k ({lbl.kVal})
                    </label>
                    <input
                      type="number"
                      step="0.005"
                      min="0.01"
                      value={wallK}
                      onChange={(e) => setWallK(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Densitas (kg/m³)
                    </label>
                    <input
                      type="number"
                      step="10"
                      min="5"
                      value={wallDensity}
                      onChange={(e) => setWallDensity(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                </div>
              )}

              {formKind === 'roof-opaque' && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      U-Value Atap Ur ({lbl.uVal})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.05"
                      value={roofU}
                      onChange={(e) => setRoofU(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Absorptansi (α)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.05"
                      max="1"
                      value={roofAlpha}
                      onChange={(e) => setRoofAlpha(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Bobot Atap Wr ({lbl.mass})
                    </label>
                    <input
                      type="number"
                      step="5"
                      min="5"
                      value={roofWeight}
                      onChange={(e) => setRoofWeight(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                </div>
              )}

              {formKind === 'roof-skylight' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      U-Value Skylight Us ({lbl.uVal})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.05"
                      value={skyU}
                      onChange={(e) => setSkyU(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1">
                      Shading Coeff (SC)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.05"
                      max="1.2"
                      value={skySc}
                      onChange={(e) => setSkySc(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-xs text-[#515C55] dark:text-[#A4B0A9] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium cursor-pointer"
                >
                  Simpan ke Katalog Kustom
                </button>
              </div>
            </form>
          )}

          {/* Quick Compare Side-by-Side Drawer */}
          {showQuickCompare && (
            <MaterialQuickComparePanel
              itemA={compareItemA}
              itemB={compareItemB}
              allMaterials={allMaterials}
              thermalScale={thermalScale}
              activeModule={activeModule}
              unitSystem={unitSystem}
              activeFacadeName={activeFacadeName}
              activeCityName={activeCityName}
              activeFacadeSfSi={activeFacadeSfSi}
              activeRoofSfSi={activeRoofSfSi}
              onSelectSlot={handleSelectCompareSlot}
              onSwap={handleSwapCompare}
              onClearAll={handleClearCompare}
              onClose={() => setShowQuickCompare(false)}
              onApplyMaterial={onApplyMaterial}
              onPickQuickPair={handlePickQuickPair}
            />
          )}

          {/* Search & Category Filter Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-3.5 h-3.5 text-[#737F78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari Hebel AAC, bata merah, batako, Rockwool, GRC, ACP, Stopray, kaca riben, SHGC..."
                aria-label="Cari material termal"
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF] focus:outline-none focus:border-[#1F5C46] dark:focus:border-[#34D399]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#171E1B]">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: 'custom', label: `Kustom (${customMaterials.length})` },
                  { key: 'glass', label: 'Kaca' },
                  { key: 'wall', label: 'Dinding & Insulasi' },
                  { key: 'roof', label: 'Atap & Skylight' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterCat(tab.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filterCat === tab.key
                      ? 'bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399] shadow-xs'
                      : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive U-Value Thermal Heat-Map Visualization */}
          {heatmapEnabled && categoryMatchedItems.length > 0 && (
            <ThermalHeatmapStrip
              items={categoryMatchedItems}
              scale={thermalScale}
              unitSystem={unitSystem}
              bandFilter={heatBandFilter}
              onChangeBandFilter={setHeatBandFilter}
              sortOrder={sortOrder}
              onToggleSort={handleToggleSort}
              hoveredItemId={hoverPreview?.item.id ?? null}
              onHoverMarker={handleHoverSpectrumMarker}
              onSelectMarker={handleSelectSpectrumMarker}
            />
          )}

          {/* Draggable Material Cards Grid */}
          {filteredItems.length === 0 ? (
            <div className="py-6 px-4 text-center text-xs text-[#647068] dark:text-[#8E9B93] border border-dashed border-[#D8D5CD] dark:border-[#2A352F] rounded-lg space-y-2">
              {heatmapEnabled && heatBandFilter !== 'all' && categoryMatchedItems.length > 0 ? (
                <>
                  <p>
                    Tidak ada material pada rentang kinerja termal ini dalam kategori aktif.
                  </p>
                  <button
                    type="button"
                    onClick={() => setHeatBandFilter('all')}
                    className="px-3 py-1.5 rounded-md border border-[#1F5C46] dark:border-[#34D399] text-[#1F5C46] dark:text-[#34D399] font-medium cursor-pointer"
                  >
                    Tampilkan Semua Rentang U-Value
                  </button>
                </>
              ) : filterCat === 'custom' && !query.trim() ? (
                <>
                  <p>
                    Belum ada material kustom atau set hasil impor. Tambahkan material sendiri atau impor berkas JSON dari arsitek lain.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAddForm(true)}
                      className="px-3 py-1.5 rounded-md border border-[#1F5C46] dark:border-[#34D399] text-[#1F5C46] dark:text-[#34D399] font-medium cursor-pointer"
                    >
                      + Tambah Material Kustom
                    </button>
                    <button
                      type="button"
                      onClick={handleTriggerImport}
                      className="px-3 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] text-[#171B18] dark:text-[#EEF1EF] font-medium cursor-pointer"
                    >
                      Impor JSON
                    </button>
                  </div>
                </>
              ) : (
                <p>Tidak ada material yang cocok dengan kata kunci &ldquo;{query}&rdquo;.</p>
              )}
            </div>
          ) : (
            <div
              onScroll={() => setHoverPreview(null)}
              onMouseLeave={handleCardLeave}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1"
            >
              {filteredItems.map((item) => {
                const heat = evaluateThermalHeat(item, thermalScale);
                const isFocused = focusedItemId === item.id;
                const markerPct = Math.min(96, Math.max(4, heat.normalized * 100));
                const compareSlot: 'A' | 'B' | null =
                  compareItemA?.id === item.id
                    ? 'A'
                    : compareItemB?.id === item.id
                    ? 'B'
                    : null;

                return (
                  <div
                    key={item.id}
                    ref={(el) => {
                      cardRefs.current[item.id] = el;
                    }}
                    tabIndex={0}
                    draggable
                    onMouseEnter={(e) => handleCardEnter(e, item)}
                    onMouseLeave={handleCardLeave}
                    onFocus={(e) => handleCardEnter(e, item)}
                    onBlur={handleCardLeave}
                    onDragStart={(e) => handleDragStart(e, item)}
                    onDragEnd={handleDragEnd}
                    style={heatmapEnabled ? getCardThermalWashStyle(heat.rgb) : undefined}
                    className={`group p-3 rounded-lg border transition-colors flex flex-col justify-between gap-2 cursor-grab active:cursor-grabbing select-none focus:outline-none focus:ring-1 focus:ring-[#1F5C46] dark:focus:ring-[#34D399] ${
                      isFocused
                        ? 'ring-2 ring-[#1F5C46] dark:ring-[#34D399] border-[#1F5C46] dark:border-[#34D399] bg-[#F7F6F3] dark:bg-[#0D110F]'
                        : compareSlot === 'A'
                        ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#F3F8F6] dark:bg-[#101D18]'
                        : compareSlot === 'B'
                        ? 'border-[#B45309] dark:border-[#FBBF24] bg-[#FCF8F2] dark:bg-[#1B160F]'
                        : item.isCustom
                        ? 'border-[#1F5C46]/35 dark:border-[#34D399]/35 bg-[#F4F8F6] dark:bg-[#101C17] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
                        : 'border-[#E2E0D9] dark:border-[#242D28] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-[#8A948D] group-hover:text-[#1F5C46] dark:group-hover:text-[#34D399] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] leading-snug truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate">
                            {categoryLabel(item.category, item)}
                            {item.isCustom ? (item.author ? ` · ${item.author}` : ' · Kustom') : ''}
                            {' · '}
                            {item.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {item.isCustom && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setHoverPreview(null);
                              onRemoveCustomMaterial(item.id);
                            }}
                            aria-label={`Hapus material kustom ${item.name}`}
                            className="p-1 rounded-md text-[#9E4A2A] dark:text-[#F09A79] hover:bg-[#9E4A2A]/10 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleCompareItem(item);
                          }}
                          aria-pressed={compareSlot !== null}
                          title={
                            compareSlot
                              ? `Hapus dari Slot ${compareSlot} Quick Compare`
                              : 'Tambahkan ke Perbandingan Cepat (A vs B)'
                          }
                          aria-label={
                            compareSlot
                              ? `Hapus ${item.name} dari slot ${compareSlot} perbandingan`
                              : `Bandingkan ${item.name}`
                          }
                          className={`px-2 py-1 rounded-md border text-[10.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                            compareSlot === 'A'
                              ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#1F5C46] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                              : compareSlot === 'B'
                              ? 'border-[#B45309] dark:border-[#FBBF24] bg-[#B45309] dark:bg-[#FBBF24] text-white dark:text-[#17120A]'
                              : 'border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1F5C46] dark:hover:border-[#34D399] hover:text-[#1F5C46] dark:hover:text-[#34D399]'
                          }`}
                        >
                          <Scale className="w-2.5 h-2.5 shrink-0" />
                          <span>{compareSlot ? `Slot ${compareSlot}` : 'Banding'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setHoverPreview(null);
                            onApplyMaterial(item);
                          }}
                          className="px-2 py-1 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-[10.5px] font-medium text-[#1F5C46] dark:text-[#34D399] inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          <span>{applyButtonLabel(item)}</span>
                        </button>
                      </div>
                    </div>

                    {/* Predefined Thermal Properties */}
                    <div className="pl-5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] font-mono-data tabular-nums text-[#424D46] dark:text-[#A4B0A9]">
                      {item.category === 'glass' && (
                        <>
                          <span className={heatmapEnabled ? `font-semibold ${heat.textClass}` : undefined}>
                            U {toDisplayU(item.uValue, unitSystem).toFixed(2)} {lbl.uVal}
                          </span>
                          <span className="font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                            SHGC {item.shgc.toFixed(2)}
                          </span>
                          <span>SC {item.sc.toFixed(2)}</span>
                          <span>VLT {item.vlt}%</span>
                        </>
                      )}
                      {item.category === 'wall' && (
                        <>
                          <span>
                            Tebal {toDisplayThickness(item.defaultThickMm, unitSystem)} {lbl.thickness}
                          </span>
                          <span>k {toDisplayK(item.kValue, unitSystem).toFixed(2)}</span>
                          <span className={heatmapEnabled ? `font-semibold ${heat.textClass}` : undefined}>
                            U≈{toDisplayU(item.layerU, unitSystem).toFixed(2)}
                          </span>
                        </>
                      )}
                      {item.category === 'roof' && item.roofRole === 'opaque' && (
                        <>
                          <span className={heatmapEnabled ? `font-semibold ${heat.textClass}` : undefined}>
                            Ur {toDisplayU(item.uValue, unitSystem).toFixed(2)} {lbl.uVal}
                          </span>
                          <span>α {item.alpha?.toFixed(2)}</span>
                          <span>
                            Wr {Math.round(toDisplayMass(item.weightKgM2 || 0, unitSystem))} {lbl.mass}
                          </span>
                        </>
                      )}
                      {item.category === 'roof' && item.roofRole === 'skylight' && (
                        <>
                          <span className={heatmapEnabled ? `font-semibold ${heat.textClass}` : undefined}>
                            Us {toDisplayU(item.uValue, unitSystem).toFixed(2)} {lbl.uVal}
                          </span>
                          <span>SC {item.sc?.toFixed(2)}</span>
                        </>
                      )}
                    </div>

                    {/* Inline U-Value Thermal Gradient Bar */}
                    {heatmapEnabled && (
                      <div className="pl-5 pt-0.5 flex items-center gap-2">
                        <div className="relative flex-1 h-1.5 rounded-full overflow-visible">
                          <div
                            className="w-full h-full rounded-full opacity-80"
                            style={{ backgroundImage: THERMAL_GRADIENT_CSS }}
                            aria-hidden="true"
                          />
                          <span
                            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-3 rounded-full bg-white dark:bg-[#0D110F] border border-[#171B18] dark:border-[#EEF1EF] shadow-xs"
                            style={{ left: `${markerPct}%` }}
                            aria-hidden="true"
                          />
                        </div>
                        <span className={`text-[10px] font-medium whitespace-nowrap ${heat.textClass}`}>
                          {heat.tierLabel}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Floating Thermal Hover-Preview Card (Portal) */}
      <MaterialHoverPreviewCard
        item={hoverPreview?.item ?? null}
        anchorRect={hoverPreview?.rect ?? null}
        unitSystem={unitSystem}
        activeFacadeName={activeFacadeName}
      />
    </div>
  );
};
