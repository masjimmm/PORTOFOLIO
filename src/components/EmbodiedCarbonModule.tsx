import React, { useMemo, useRef, useState } from 'react';
import { ImageDown, Leaf, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ASSEMBLY_META,
  ASSEMBLY_ORDER,
  BASELINE_INTENSITY_KG_M2,
  CARBON_PRESETS,
  EMBODIED_CARBON_MATERIALS,
  getCarbonRating,
  MATERIAL_CATEGORY_META,
  MATERIAL_CATEGORY_ORDER,
  RIBA_BENCHMARK_INTENSITY_KG_M2,
  type AssemblyCategory,
  type CarbonLineItem,
  type MaterialCategory,
  type VisualFinishKind,
} from '../data/embodiedCarbonData';
import { exportComparisonChartPng } from '../utils/exportChartPng';
import {
  fromDisplayArea,
  getUnitLabels,
  toDisplayArea,
  toDisplayCo2Ton,
  type UnitSystem,
} from '../utils/units';
import {
  EmbodiedCarbonScene3D,
  type AssemblyCarbonStats,
} from './EmbodiedCarbonScene3D';
import { CarbonPaybackPanel } from './CarbonPaybackPanel';
import { recordSilentActivityAudit } from '../utils/silentAuditLog';

interface EmbodiedCarbonModuleProps {
  unitSystem: UnitSystem;
  onNotify?: (title: string, msg: string) => void;
  onRequireAuthForExport?: (exportLabel: string) => boolean;
}

function createInitialItems(): CarbonLineItem[] {
  const preset = CARBON_PRESETS[1]; // Start with balanced Hybrid Low-Carbon example
  return preset.items.map((item, idx) => ({
    ...item,
    id: `ec-init-${idx}`,
  }));
}

export const EmbodiedCarbonModule: React.FC<EmbodiedCarbonModuleProps> = ({
  unitSystem,
  onNotify,
  onRequireAuthForExport,
}) => {
  const lbl = getUnitLabels(unitSystem);
  const [gfaM2, setGfaM2] = useState(3600);
  const [storeys, setStoreys] = useState(6);
  const [designLifeYrs, setDesignLifeYrs] = useState(50);
  const [activePresetId, setActivePresetId] = useState<string>('hybrid-low-carbon');
  const [items, setItems] = useState<CarbonLineItem[]>(createInitialItems);
  const [selectedAssembly, setSelectedAssembly] = useState<AssemblyCategory | null>(null);
  const [selectedMatCat, setSelectedMatCat] = useState<MaterialCategory | null>(null);
  const [chartBreakdownMode, setChartBreakdownMode] = useState<'material' | 'assembly'>('material');
  const [newAssembly, setNewAssembly] = useState<AssemblyCategory>('structure');
  const [exportingChart, setExportingChart] = useState(false);

  const chartBoxRef = useRef<HTMLDivElement | null>(null);

  const calc = useMemo(() => {
    const safeGfa = Math.max(50, gfaM2);
    const safeLife = Math.max(10, designLifeYrs);

    let totalUpfrontKg = 0;
    let totalBiogenicKg = 0;

    const byAssemblyKg: Record<AssemblyCategory, number> = {
      foundation: 0,
      structure: 0,
      facade: 0,
      roof: 0,
      interior: 0,
    };

    const byMaterialCatKg: Record<MaterialCategory, number> = {
      concrete: 0,
      steel: 0,
      timber: 0,
      glass: 0,
      other: 0,
    };

    const dominantByAssembly: Record<
      AssemblyCategory,
      { kg: number; finish: VisualFinishKind; name: string }
    > = {
      foundation: { kg: -1, finish: 'concrete-ggbs', name: 'Beton Fondasi' },
      structure: { kg: -1, finish: 'concrete-ggbs', name: 'Struktur Utama' },
      facade: { kg: -1, finish: 'curtain-lowe', name: 'Selubung Fasad' },
      roof: { kg: -1, finish: 'roof-green', name: 'Rakitan Atap' },
      interior: { kg: -1, finish: 'interior-gypsum', name: 'Interior & Insulasi' },
    };

    const enrichedRows = items.map((row) => {
      const mat =
        EMBODIED_CARBON_MATERIALS.find((m) => m.id === row.materialId) ||
        EMBODIED_CARBON_MATERIALS.find((m) => m.assembly === row.assembly) ||
        EMBODIED_CARBON_MATERIALS[0];

      const qty = Math.max(0, row.quantity);
      const upfrontKg = qty * mat.factorKgCo2PerUnit;
      const biogenicKg = qty * (mat.biogenicKgCo2PerUnit || 0);

      totalUpfrontKg += upfrontKg;
      totalBiogenicKg += biogenicKg;
      byAssemblyKg[row.assembly] += upfrontKg;
      byMaterialCatKg[mat.materialCategory] += upfrontKg;

      if (upfrontKg > dominantByAssembly[row.assembly].kg) {
        dominantByAssembly[row.assembly] = {
          kg: upfrontKg,
          finish: mat.visualFinish,
          name: mat.name,
        };
      }

      return {
        ...row,
        material: mat,
        upfrontKg,
        biogenicKg,
      };
    });

    const totalUpfrontTons = totalUpfrontKg / 1000;
    const totalBiogenicTons = totalBiogenicKg / 1000;
    const netTons = (totalUpfrontKg + totalBiogenicKg) / 1000;
    const intensityKgM2 = totalUpfrontKg / safeGfa;
    const netIntensityKgM2 = (totalUpfrontKg + totalBiogenicKg) / safeGfa;
    const annualizedKgM2Yr = intensityKgM2 / safeLife;
    const savingsVsBaselinePct =
      ((BASELINE_INTENSITY_KG_M2 - intensityKgM2) / BASELINE_INTENSITY_KG_M2) * 100;

    const assemblyStats = {} as Record<AssemblyCategory, AssemblyCarbonStats>;
    ASSEMBLY_ORDER.forEach((asm) => {
      const kg = byAssemblyKg[asm];
      assemblyStats[asm] = {
        kgCo2: kg,
        sharePct: totalUpfrontKg > 0 ? (kg / totalUpfrontKg) * 100 : 0,
        dominantFinish: dominantByAssembly[asm].finish,
        dominantName: dominantByAssembly[asm].name,
      };
    });

    const chartData = ASSEMBLY_ORDER.map((asm) => ({
      assembly: asm,
      name: ASSEMBLY_META[asm].shortLabel,
      fullName: ASSEMBLY_META[asm].label,
      kgCo2: Math.round(byAssemblyKg[asm]),
      tons: Number(toDisplayCo2Ton(byAssemblyKg[asm] / 1000, unitSystem).toFixed(1)),
      intensity: Number((byAssemblyKg[asm] / safeGfa).toFixed(1)),
      sharePct: Number(assemblyStats[asm].sharePct.toFixed(1)),
      color: ASSEMBLY_META[asm].color,
    }));

    const materialCategoryChartData = MATERIAL_CATEGORY_ORDER.map((cat) => {
      const kg = byMaterialCatKg[cat];
      return {
        category: cat,
        name: MATERIAL_CATEGORY_META[cat].shortLabel,
        fullName: MATERIAL_CATEGORY_META[cat].label,
        kgCo2: Math.round(kg),
        tons: Number(toDisplayCo2Ton(kg / 1000, unitSystem).toFixed(1)),
        intensity: Number((kg / safeGfa).toFixed(1)),
        sharePct: Number((totalUpfrontKg > 0 ? (kg / totalUpfrontKg) * 100 : 0).toFixed(1)),
        color: MATERIAL_CATEGORY_META[cat].color,
      };
    });

    const rating = getCarbonRating(intensityKgM2);

    return {
      enrichedRows,
      totalUpfrontKg,
      totalUpfrontTons,
      totalBiogenicTons,
      netTons,
      intensityKgM2,
      netIntensityKgM2,
      annualizedKgM2Yr,
      savingsVsBaselinePct,
      assemblyStats,
      chartData,
      materialCategoryChartData,
      rating,
    };
  }, [items, gfaM2, designLifeYrs, unitSystem]);

  const carbonAuditInitRef = useRef(false);
  React.useEffect(() => {
    if (!carbonAuditInitRef.current) {
      carbonAuditInitRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      void recordSilentActivityAudit({
        actionType: 'CALC_UPDATE',
        calcType: 'CARBON',
        city: 'Indonesia',
        typologyName: `${storeys} Lantai · ${activePresetId}`,
        areaM2: gfaM2,
        primaryMetric: calc.intensityKgM2,
        metricLabel: `${calc.intensityKgM2.toFixed(1)} kgCO₂e/m²`,
        pass: calc.intensityKgM2 <= RIBA_BENCHMARK_INTENSITY_KG_M2,
        summary: `Karbon ${calc.intensityKgM2.toFixed(1)} kgCO₂e/m² · Total ${calc.totalUpfrontTons.toFixed(1)} tCO₂e · ${items.length} item`,
        parameters: {
          gfaM2,
          storeys,
          designLifeYrs,
          activePresetId,
          itemCount: items.length,
          intensityKgM2: Number(calc.intensityKgM2.toFixed(1)),
          totalUpfrontTons: Number(calc.totalUpfrontTons.toFixed(1)),
        },
      });
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [
    storeys,
    activePresetId,
    gfaM2,
    designLifeYrs,
    items.length,
    calc.intensityKgM2,
    calc.totalUpfrontTons,
  ]);

  const handleApplyPreset = (presetId: string) => {
    const found = CARBON_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(found.id);
    setGfaM2(found.gfaM2);
    setStoreys(found.storeys);
    setItems(
      found.items.map((item, idx) => ({
        ...item,
        id: `ec-${found.id}-${Date.now()}-${idx}`,
      }))
    );
    setSelectedAssembly(null);
    onNotify?.('Preset Karbon Diterapkan', `${found.name}: ${found.subtitle}`);
  };

  const handleAddLineItem = (assembly: AssemblyCategory) => {
    const firstMat = EMBODIED_CARBON_MATERIALS.find((m) => m.assembly === assembly);
    if (!firstMat) return;
    const defaultQty = firstMat.unit === 'ton' ? 40 : firstMat.unit === 'm3' ? 250 : 400;
    setActivePresetId('custom');
    setItems((prev) => [
      ...prev,
      {
        id: `ec-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        assembly,
        materialId: firstMat.id,
        quantity: defaultQty,
      },
    ]);
  };

  const handleUpdateRow = (
    id: string,
    patch: Partial<Pick<CarbonLineItem, 'materialId' | 'quantity'>>
  ) => {
    setActivePresetId('custom');
    setItems((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleDeleteRow = (id: string) => {
    setActivePresetId('custom');
    setItems((prev) => prev.filter((r) => r.id !== id));
  };

  const handleDownloadChartPng = async () => {
    if (onRequireAuthForExport && !onRequireAuthForExport('Grafik Embodied Carbon (PNG)')) {
      return;
    }
    if (!chartBoxRef.current) return;
    setExportingChart(true);
    try {
      const fileName = await exportComparisonChartPng(chartBoxRef.current, {
        filePrefix: 'Grafik-Embodied-Carbon',
        title: 'Distribusi Embodied Carbon per Rakitan (EN 15978 A1–A3)',
        subtitle: `GFA ${Math.round(toDisplayArea(gfaM2, unitSystem)).toLocaleString('id-ID')} ${lbl.area} · ${storeys} Lantai · Umur Desain ${designLifeYrs} Tahun · Basis ICE v3`,
        kpiItems: [
          {
            label: 'Total Upfront Carbon (A1–A3)',
            value: `${toDisplayCo2Ton(calc.totalUpfrontTons, unitSystem).toFixed(1)} ${lbl.co2Ton}`,
            accent: 'ink',
          },
          {
            label: 'Intensitas Karbon',
            value: `${Math.round(calc.intensityKgM2)} kgCO₂e/m²`,
            accent: calc.intensityKgM2 <= RIBA_BENCHMARK_INTENSITY_KG_M2 ? 'emerald' : 'alert',
          },
          {
            label: 'Peringkat Kinerja',
            value: `${calc.rating.tier} · ${calc.rating.label}`,
            accent: calc.rating.tone === 'good' ? 'emerald' : calc.rating.tone === 'bad' ? 'alert' : 'ink',
          },
        ],
        legendItems: calc.chartData.map((c) => ({
          label: `${c.name} (${c.sharePct}%)`,
          color: c.color,
        })),
      });
      onNotify?.('Grafik PNG Diunduh', `${fileName} (resolusi tinggi 3×) berhasil disimpan.`);
    } catch (err) {
      onNotify?.(
        'Gagal Mengunduh PNG',
        err instanceof Error ? err.message : 'Tidak dapat mengekspor grafik.'
      );
    } finally {
      setExportingChart(false);
    }
  };

  const handleAddByMaterialCategory = (cat: MaterialCategory) => {
    const meta = MATERIAL_CATEGORY_META[cat];
    const mat =
      EMBODIED_CARBON_MATERIALS.find((m) => m.id === meta.defaultMaterialId) ||
      EMBODIED_CARBON_MATERIALS.find((m) => m.materialCategory === cat);
    if (!mat) return;
    setActivePresetId('custom');
    setSelectedAssembly(null);
    setSelectedMatCat(null);
    setItems((prev) => [
      {
        id: `ec-cat-${cat}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        assembly: mat.assembly,
        materialId: mat.id,
        quantity: meta.defaultQty,
      },
      ...prev,
    ]);
    onNotify?.(
      `Material ${meta.shortLabel} Ditambahkan`,
      `${mat.name} (${meta.defaultQty} ${mat.unit} · ${mat.factorKgCo2PerUnit} kgCO₂e/${mat.unit}) ditambahkan ke BoQ.`
    );
  };

  // Direct Structural Material Quick Form Sync (Concrete m³, Steel kg, Timber m³)
  const structuralFormMetrics = useMemo(() => {
    const findPrimaryRow = (cat: 'concrete' | 'steel' | 'timber') => {
      return calc.enrichedRows.find((r) => r.material.materialCategory === cat) || null;
    };
    const concreteRow = findPrimaryRow('concrete');
    const steelRow = findPrimaryRow('steel');
    const timberRow = findPrimaryRow('timber');

    const concreteDefaultMat =
      EMBODIED_CARBON_MATERIALS.find((m) => m.id === MATERIAL_CATEGORY_META.concrete.defaultMaterialId) ||
      EMBODIED_CARBON_MATERIALS.find((m) => m.materialCategory === 'concrete')!;
    const steelDefaultMat =
      EMBODIED_CARBON_MATERIALS.find((m) => m.id === MATERIAL_CATEGORY_META.steel.defaultMaterialId) ||
      EMBODIED_CARBON_MATERIALS.find((m) => m.materialCategory === 'steel')!;
    const timberDefaultMat =
      EMBODIED_CARBON_MATERIALS.find((m) => m.id === MATERIAL_CATEGORY_META.timber.defaultMaterialId) ||
      EMBODIED_CARBON_MATERIALS.find((m) => m.materialCategory === 'timber')!;

    const concreteVolumeM3 = calc.enrichedRows
      .filter((r) => r.material.materialCategory === 'concrete' && r.material.unit === 'm3')
      .reduce((acc, r) => acc + r.quantity, 0);
    const steelWeightKg = Math.round(
      calc.enrichedRows
        .filter((r) => r.material.materialCategory === 'steel')
        .reduce((acc, r) => acc + (r.material.unit === 'ton' ? r.quantity * 1000 : r.quantity), 0)
    );
    const timberVolumeM3 = calc.enrichedRows
      .filter((r) => r.material.materialCategory === 'timber' && r.material.unit === 'm3')
      .reduce((acc, r) => acc + r.quantity, 0);

    return {
      concreteRow,
      steelRow,
      timberRow,
      concreteMat: concreteRow?.material || concreteDefaultMat,
      steelMat: steelRow?.material || steelDefaultMat,
      timberMat: timberRow?.material || timberDefaultMat,
      concreteVolumeM3: Number(concreteVolumeM3.toFixed(1)),
      steelWeightKg,
      timberVolumeM3: Number(timberVolumeM3.toFixed(1)),
    };
  }, [calc.enrichedRows]);

  const handleSetPrimaryStructuralQty = (
    cat: 'concrete' | 'steel' | 'timber',
    nextDisplayVal: number
  ) => {
    const cleanVal = Math.max(0, Number.isFinite(nextDisplayVal) ? nextDisplayVal : 0);
    setActivePresetId('custom');
    setItems((prev) => {
      const matById = new Map(EMBODIED_CARBON_MATERIALS.map((m) => [m.id, m]));
      const matchingIndices: number[] = [];
      prev.forEach((row, idx) => {
        const m = matById.get(row.materialId);
        if (m && m.materialCategory === cat) {
          matchingIndices.push(idx);
        }
      });

      if (matchingIndices.length === 0) {
        const defaultId = MATERIAL_CATEGORY_META[cat].defaultMaterialId;
        const mat =
          EMBODIED_CARBON_MATERIALS.find((m) => m.id === defaultId) ||
          EMBODIED_CARBON_MATERIALS.find((m) => m.materialCategory === cat);
        if (!mat) return prev;
        const storedQty =
          cat === 'steel' && mat.unit === 'ton'
            ? Number((cleanVal / 1000).toFixed(3))
            : cleanVal;
        return [
          {
            id: `ec-struct-${cat}-${Date.now()}`,
            assembly: mat.assembly,
            materialId: mat.id,
            quantity: storedQty,
          },
          ...prev,
        ];
      }

      const primaryIdx = matchingIndices[0];
      const primaryMat = matById.get(prev[primaryIdx].materialId);
      const otherSum = matchingIndices.slice(1).reduce((acc, i) => {
        const r = prev[i];
        const m = matById.get(r.materialId);
        if (cat === 'steel' && m?.unit === 'ton') return acc + r.quantity * 1000;
        return acc + r.quantity;
      }, 0);

      const remainder = Math.max(0, cleanVal - otherSum);
      const storedPrimaryQty =
        cat === 'steel' && primaryMat?.unit === 'ton'
          ? Number((remainder / 1000).toFixed(3))
          : Number(remainder.toFixed(2));

      return prev.map((row, idx) =>
        idx === primaryIdx ? { ...row, quantity: storedPrimaryQty } : row
      );
    });
  };

  const visibleRows = calc.enrichedRows.filter((r) => {
    if (selectedAssembly && r.assembly !== selectedAssembly) return false;
    if (selectedMatCat && r.material.materialCategory !== selectedMatCat) return false;
    return true;
  });

  const totalDispTons = toDisplayCo2Ton(calc.totalUpfrontTons, unitSystem);
  const netDispTons = toDisplayCo2Ton(calc.netTons, unitSystem);
  const biogenicDispTons = toDisplayCo2Ton(Math.abs(calc.totalBiogenicTons), unitSystem);

  return (
    <div className="space-y-6">
      {/* Formula & Standard Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-3 px-4 rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17]">
        <div className="space-y-1 text-xs font-mono-data text-[#39433D] dark:text-[#C5D0C9]">
          <div>
            EC<sub>A1–A3</sub> = Σ (Kuantitas<sub>i</sub> × Faktor Emisi<sub>i</sub>) · Intensitas = EC / GFA
          </div>
          <div className="text-[#647068] dark:text-[#8E9B93]">
            EN 15978 · Basis ICE Database v3 · Target RIBA 2030 ≤ {RIBA_BENCHMARK_INTENSITY_KG_M2} kgCO₂e/m²
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {CARBON_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleApplyPreset(preset.id)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activePresetId === preset.id
                  ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                  : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
              }`}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Hero Interactive Three.js 3D Architectural Carbon Assembly Scene */}
      <EmbodiedCarbonScene3D
        storeys={storeys}
        assemblyStats={calc.assemblyStats}
        totalTonsCo2={totalDispTons}
        intensityKgM2={calc.intensityKgM2}
        selectedAssembly={selectedAssembly}
        onSelectAssembly={setSelectedAssembly}
        co2UnitLabel={lbl.co2Ton}
      />

      {/* 4-Column Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-1">
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Total Karbon Upfront
          </p>
          <p className="font-mono-data text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF] tabular-nums">
            {Math.round(calc.totalUpfrontKg).toLocaleString('id-ID')}{' '}
            <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
              kgCO₂e
            </span>
          </p>
          <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
            <span className="font-mono-data">{totalDispTons.toFixed(1)}</span> {lbl.co2Ton} Netto:{' '}
            <span className="font-mono-data">{netDispTons.toFixed(1)}</span> {lbl.co2Ton}
          </p>
        </div>

        <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-1">
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Intensitas Karbon per Luas Lantai
          </p>
          <p
            className={`font-mono-data text-2xl font-semibold tabular-nums ${
              calc.rating.tone === 'good' || calc.rating.tone === 'info'
                ? 'text-[#1F5C46] dark:text-[#34D399]'
                : calc.rating.tone === 'warn'
                ? 'text-[#B5781E] dark:text-[#F0C066]'
                : 'text-[#9E4A2A] dark:text-[#F09A79]'
            }`}
          >
            {Math.round(calc.intensityKgM2)}{' '}
            <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
              kgCO₂e/m²
            </span>
          </p>
          <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
            {calc.rating.label} · {calc.rating.tier}
          </p>
        </div>

        <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-1">
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Reduksi vs Baseline Konvensional
          </p>
          <p
            className={`font-mono-data text-2xl font-semibold tabular-nums ${
              calc.savingsVsBaselinePct >= 0
                ? 'text-[#1F5C46] dark:text-[#34D399]'
                : 'text-[#9E4A2A] dark:text-[#F09A79]'
            }`}
          >
            {calc.savingsVsBaselinePct >= 0 ? '−' : '+'}
            {Math.abs(calc.savingsVsBaselinePct).toFixed(1)}%
          </p>
          <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
            Baseline komersial: {BASELINE_INTENSITY_KG_M2} kgCO₂e/m²
          </p>
        </div>

        <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 space-y-1">
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Serapan Biogenik &amp; Tahunan
          </p>
          <p className="font-mono-data text-2xl font-semibold text-[#1F5C46] dark:text-[#34D399] tabular-nums">
            −{biogenicDispTons.toFixed(1)}{' '}
            <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
              {lbl.co2Ton}
            </span>
          </p>
          <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
            Tahunan · {designLifeYrs} thn:{' '}
            <span className="font-mono-data">{calc.annualizedKgM2Yr.toFixed(1)}</span> kgCO₂e/m²/thn
          </p>
        </div>
      </div>

      {/* Main Split: Bill of Quantities (Left 7 cols) + Carbon Chart & Parameters (Right 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Construction Material Bill of Quantities */}
        <div className="xl:col-span-7 rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                Daftar Kuantitas Material Konstruksi
              </h2>
              <p className="text-xs text-[#647068] dark:text-[#8E9B93] mt-0.5">
                Ubah material atau volume untuk melihat dampaknya secara langsung pada model 3D dan jejak karbon.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Pilih kategori rakitan untuk ditambahkan"
                value={newAssembly}
                onChange={(e) => setNewAssembly(e.target.value as AssemblyCategory)}
                className="px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
              >
                {ASSEMBLY_ORDER.map((asm) => (
                  <option key={asm} value={asm}>
                    {ASSEMBLY_META[asm].shortLabel}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleAddLineItem(newAssembly)}
                className="px-3 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Item</span>
              </button>
            </div>
          </div>

          {/* Direct Structural Material Input Form (Concrete m³, Steel kg, Timber m³) + Live Standard EPD Values */}
          <div className="rounded-xl border border-[#E4DFD5] dark:border-[#242D28] bg-[#FAF8F4] dark:bg-[#0F1412] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Form Input Material Struktur Utama &amp; Nilai EPD Standar
                </p>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  Ubah volume beton, berat baja, atau volume kayu di bawah untuk menghitung total kgCO₂e &amp; memperbarui grafik batang secara langsung.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['concrete', 'steel', 'timber', 'glass'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleAddByMaterialCategory(cat)}
                    className="px-2 py-1 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] hover:border-[#1E5643] dark:hover:border-[#34D399] text-[10.5px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: MATERIAL_CATEGORY_META[cat].color }}
                    />
                    <span>+ {MATERIAL_CATEGORY_META[cat].shortLabel}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Concrete Volume (m³) */}
              <div className="rounded-xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Volume Beton
                  </span>
                  <span className="font-mono-data text-[10px] text-[#1E5643] dark:text-[#34D399]">
                    EPD {structuralFormMetrics.concreteMat.factorKgCo2PerUnit} kg/m³
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  step={25}
                  aria-label="Volume beton struktural dalam meter kubik"
                  value={structuralFormMetrics.concreteVolumeM3}
                  onChange={(e) =>
                    handleSetPrimaryStructuralQty('concrete', Number(e.target.value) || 0)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] font-mono-data text-xs text-[#171B18] dark:text-[#EEF1EF]"
                />
                <p className="font-mono-data text-[10px] text-[#647068] dark:text-[#8E9B93] break-words">
                  {structuralFormMetrics.concreteMat.source} ·{' '}
                  {Math.round(
                    calc.materialCategoryChartData.find((c) => c.category === 'concrete')?.kgCo2 || 0
                  ).toLocaleString('id-ID')}{' '}
                  kgCO₂e
                </p>
              </div>

              {/* Steel Weight (kg) */}
              <div className="rounded-xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Berat Baja
                  </span>
                  <span className="font-mono-data text-[10px] text-[#B85D38] dark:text-[#F09A79]">
                    EPD {(structuralFormMetrics.steelMat.factorKgCo2PerUnit / (structuralFormMetrics.steelMat.unit === 'ton' ? 1000 : 1)).toFixed(2)} kg/kg
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  aria-label="Berat baja struktural dalam kilogram"
                  value={structuralFormMetrics.steelWeightKg}
                  onChange={(e) =>
                    handleSetPrimaryStructuralQty('steel', Number(e.target.value) || 0)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] font-mono-data text-xs text-[#171B18] dark:text-[#EEF1EF]"
                />
                <p className="font-mono-data text-[10px] text-[#647068] dark:text-[#8E9B93] break-words">
                  {(structuralFormMetrics.steelWeightKg / 1000).toFixed(1)} ton ·{' '}
                  {Math.round(
                    calc.materialCategoryChartData.find((c) => c.category === 'steel')?.kgCo2 || 0
                  ).toLocaleString('id-ID')}{' '}
                  kgCO₂e
                </p>
              </div>

              {/* Timber Volume (m³) */}
              <div className="rounded-xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Volume Kayu
                  </span>
                  <span className="font-mono-data text-[10px] text-[#1E5643] dark:text-[#34D399]">
                    EPD {structuralFormMetrics.timberMat.factorKgCo2PerUnit} kg/m³
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  step={10}
                  aria-label="Volume kayu struktural dalam meter kubik"
                  value={structuralFormMetrics.timberVolumeM3}
                  onChange={(e) =>
                    handleSetPrimaryStructuralQty('timber', Number(e.target.value) || 0)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] font-mono-data text-xs text-[#171B18] dark:text-[#EEF1EF]"
                />
                <p className="font-mono-data text-[10px] text-[#647068] dark:text-[#8E9B93] break-words">
                  {structuralFormMetrics.timberMat.source} ·{' '}
                  {Math.round(
                    calc.materialCategoryChartData.find((c) => c.category === 'timber')?.kgCo2 || 0
                  ).toLocaleString('id-ID')}{' '}
                  kgCO₂e
                </p>
              </div>
            </div>
          </div>

          {/* Assembly Filter Bar (Synced with 3D click selection) */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#171E1B]">
            <button
              type="button"
              onClick={() => {
                setSelectedAssembly(null);
                setSelectedMatCat(null);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                selectedAssembly === null && selectedMatCat === null
                  ? 'bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399] shadow-xs'
                  : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
              }`}
            >
              Semua · {items.length}
            </button>
            {ASSEMBLY_ORDER.map((asm) => {
              const count = items.filter((i) => i.assembly === asm).length;
              return (
                <button
                  key={asm}
                  type="button"
                  onClick={() => {
                    setSelectedMatCat(null);
                    setSelectedAssembly(selectedAssembly === asm ? null : asm);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    selectedAssembly === asm
                      ? 'bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399] shadow-xs'
                      : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                  }`}
                >
                  {ASSEMBLY_META[asm].shortLabel} · {count}
                </button>
              );
            })}
          </div>

          {/* Material Line Items */}
          <div className="space-y-2.5">
            {visibleRows.length === 0 ? (
              <div className="p-6 rounded-lg border border-dashed border-[#D8D5CD] dark:border-[#2A352F] text-center text-xs text-[#647068] dark:text-[#8E9B93] space-y-2">
                <p>Belum ada material pada kategori rakitan ini.</p>
                {selectedAssembly && (
                  <button
                    type="button"
                    onClick={() => handleAddLineItem(selectedAssembly)}
                    className="px-3 py-1.5 rounded-md border border-[#1F5C46] dark:border-[#34D399] text-[#1F5C46] dark:text-[#34D399] font-medium cursor-pointer"
                  >
                    + Tambah Material {ASSEMBLY_META[selectedAssembly].shortLabel}
                  </button>
                )}
              </div>
            ) : (
              visibleRows.map((row) => {
                const options = EMBODIED_CARBON_MATERIALS.filter(
                  (m) => m.assembly === row.assembly
                );
                const rowTons = toDisplayCo2Ton(row.upfrontKg / 1000, unitSystem);
                return (
                  <div
                    key={row.id}
                    className="p-3.5 rounded-lg border border-[#ECEAE3] dark:border-[#222B26] bg-[#F7F6F3] dark:bg-[#0D110F] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: ASSEMBLY_META[row.assembly].color }}
                        />
                        <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                          {ASSEMBLY_META[row.assembly].shortLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-data">{row.material.source}</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF] tabular-nums">
                          {Math.round(row.upfrontKg).toLocaleString('id-ID')} kgCO₂e{' '}
                          <span className="font-normal text-[#647068] dark:text-[#8E9B93]">
                            {rowTons.toFixed(1)} {lbl.co2Ton}
                          </span>
                        </span>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            aria-label={`Hapus ${row.material.name}`}
                            className="p-1 rounded text-[#9E4A2A] dark:text-[#F09A79] hover:bg-[#9E4A2A]/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                      <select
                        aria-label={`Spesifikasi material ${ASSEMBLY_META[row.assembly].shortLabel}`}
                        value={row.materialId}
                        onChange={(e) => handleUpdateRow(row.id, { materialId: e.target.value })}
                        className="sm:col-span-8 px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                      >
                        {options.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.name} · {opt.factorKgCo2PerUnit} kgCO₂e/{opt.unit}
                          </option>
                        ))}
                      </select>

                      <div className="sm:col-span-4 flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step={row.material.unit === 'ton' ? 5 : 25}
                          aria-label={`Kuantitas ${row.material.name}`}
                          value={row.quantity}
                          onChange={(e) =>
                            handleUpdateRow(row.id, {
                              quantity: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs font-mono-data text-right text-[#171B18] dark:text-[#EEF1EF]"
                        />
                        <span className="text-xs font-mono-data text-[#647068] dark:text-[#8E9B93] w-8 shrink-0">
                          {row.material.unit}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                      <span>{row.material.subtitle}</span>
                      {row.biogenicKg < 0 && (
                        <span className="font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                          Biogenik: {(row.biogenicKg / 1000).toFixed(1)} tCO₂e
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Project Geometry Parameters & Carbon Breakdown Chart */}
        <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-6">
          {/* Building Scale Parameters */}
          <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                Parameter Geometri &amp; Umur Bangunan
              </h3>
              <button
                type="button"
                onClick={() => handleApplyPreset('hybrid-low-carbon')}
                className="text-xs text-[#647068] dark:text-[#8E9B93] hover:text-[#1F5C46] dark:hover:text-[#34D399] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="ec-gfa"
                  className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                >
                  Luas GFA · {lbl.area}
                </label>
                <input
                  id="ec-gfa"
                  type="number"
                  min={50}
                  step={unitSystem === 'metric' ? 100 : 1000}
                  value={toDisplayArea(gfaM2, unitSystem)}
                  onChange={(e) =>
                    setGfaM2(Math.max(50, fromDisplayArea(Number(e.target.value) || 50, unitSystem)))
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                />
              </div>

              <div>
                <label
                  htmlFor="ec-storeys"
                  className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                >
                  Jumlah Lantai
                </label>
                <input
                  id="ec-storeys"
                  type="number"
                  min={2}
                  max={10}
                  step={1}
                  value={storeys}
                  onChange={(e) =>
                    setStoreys(Math.min(10, Math.max(2, Math.round(Number(e.target.value) || 2))))
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                />
              </div>

              <div>
                <label
                  htmlFor="ec-life"
                  className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
                >
                  Umur Desain
                </label>
                <input
                  id="ec-life"
                  type="number"
                  min={20}
                  max={100}
                  step={5}
                  value={designLifeYrs}
                  onChange={(e) =>
                    setDesignLifeYrs(
                      Math.min(100, Math.max(20, Math.round(Number(e.target.value) || 50)))
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
                />
              </div>
            </div>
          </div>

          {/* Recharts Embodied Carbon Bar Chart (Material Category: Beton/Baja/Kayu/Kaca OR Assembly) */}
          <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {chartBreakdownMode === 'material'
                    ? 'Rincian Karbon per Kategori Material (kgCO₂e)'
                    : `Distribusi Karbon per Rakitan (${lbl.co2Ton})`}
                </h3>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  {chartBreakdownMode === 'material'
                    ? 'Beton, Baja, Kayu, Kaca & Lainnya · klik batang untuk memfilter BoQ.'
                    : 'Klik batang grafik atau model 3D untuk memfilter item rakitan.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#ECEAE3] dark:bg-[#171E1B]">
                  <button
                    type="button"
                    onClick={() => {
                      setChartBreakdownMode('material');
                      setSelectedAssembly(null);
                    }}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                      chartBreakdownMode === 'material'
                        ? 'bg-white dark:bg-[#141A17] text-[#1E5643] dark:text-[#34D399] shadow-xs font-semibold'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    Material
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChartBreakdownMode('assembly');
                      setSelectedMatCat(null);
                    }}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                      chartBreakdownMode === 'assembly'
                        ? 'bg-white dark:bg-[#141A17] text-[#1E5643] dark:text-[#34D399] shadow-xs font-semibold'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    Rakitan
                  </button>
                </div>

                <button
                  type="button"
                  disabled={exportingChart}
                  onClick={handleDownloadChartPng}
                  className="px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ImageDown className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                  <span>{exportingChart ? 'Menyimpan...' : 'PNG'}</span>
                </button>
              </div>
            </div>

            <div ref={chartBoxRef} className="w-full h-60">
              <ResponsiveContainer width="100%" height="100%">
                {chartBreakdownMode === 'material' ? (
                  <BarChart
                    data={calc.materialCategoryChartData}
                    margin={{ top: 10, right: 14, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E0D9" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#647068' }}
                      axisLine={{ stroke: '#D8D5CD' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#647068', fontFamily: 'JetBrains Mono' }}
                      tickFormatter={(v) =>
                        v >= 1000 ? `${Math.round(Number(v) / 1000)}k` : String(v)
                      }
                      axisLine={false}
                      tickLine={false}
                      width={44}
                    />
                    <Tooltip
                      formatter={(
                        value: unknown,
                        _name: unknown,
                        props: { payload?: { sharePct?: number; tons?: number; intensity?: number } }
                      ) => [
                        `${Number(value).toLocaleString('id-ID')} kgCO₂e · ${props?.payload?.tons ?? 0} ${lbl.co2Ton} · ${props?.payload?.sharePct ?? 0}%`,
                        'Embodied Carbon',
                      ]}
                      contentStyle={{
                        backgroundColor: '#171B18',
                        border: '1px solid #2A352F',
                        borderRadius: '8px',
                        fontSize: '11px',
                        color: '#EEF1EF',
                      }}
                    />
                    <Bar
                      dataKey="kgCo2"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={44}
                      onClick={(barData) => {
                        const payload = (
                          barData as { payload?: { category?: MaterialCategory } }
                        )?.payload;
                        const cat = payload?.category;
                        if (cat) {
                          setSelectedAssembly(null);
                          setSelectedMatCat(selectedMatCat === cat ? null : cat);
                        }
                      }}
                      className="cursor-pointer"
                    >
                      {calc.materialCategoryChartData.map((entry) => (
                        <Cell
                          key={entry.category}
                          fill={entry.color}
                          fillOpacity={
                            selectedMatCat === null || selectedMatCat === entry.category ? 1 : 0.35
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                ) : (
                  <BarChart
                    data={calc.chartData}
                    margin={{ top: 10, right: 14, left: -6, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E0D9" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#647068' }}
                      axisLine={{ stroke: '#D8D5CD' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10.5, fill: '#647068' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(
                        value: unknown,
                        _name: unknown,
                        props: { payload?: { sharePct?: number; intensity?: number } }
                      ) => [
                        `${Number(value).toFixed(1)} ${lbl.co2Ton} · ${props?.payload?.sharePct ?? 0}% · ${props?.payload?.intensity ?? 0} kg/m²`,
                        'Embodied Carbon',
                      ]}
                      contentStyle={{
                        backgroundColor: '#171B18',
                        border: '1px solid #2A352F',
                        borderRadius: '8px',
                        fontSize: '11px',
                        color: '#EEF1EF',
                      }}
                    />
                    <Bar
                      dataKey="tons"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={44}
                      onClick={(barData) => {
                        const payload = (
                          barData as { payload?: { assembly?: AssemblyCategory } }
                        )?.payload;
                        const asm = payload?.assembly;
                        if (asm) {
                          setSelectedMatCat(null);
                          setSelectedAssembly(selectedAssembly === asm ? null : asm);
                        }
                      }}
                      className="cursor-pointer"
                    >
                      {calc.chartData.map((entry) => (
                        <Cell
                          key={entry.assembly}
                          fill={entry.color}
                          fillOpacity={
                            selectedAssembly === null || selectedAssembly === entry.assembly
                              ? 1
                              : 0.35
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>

            {/* Category / Assembly Share Table */}
            <div className="pt-2 border-t border-[#ECEAE3] dark:border-[#222B26] space-y-2">
              {chartBreakdownMode === 'material'
                ? calc.materialCategoryChartData.map((row) => (
                    <button
                      key={row.category}
                      type="button"
                      onClick={() => {
                        setSelectedAssembly(null);
                        setSelectedMatCat(selectedMatCat === row.category ? null : row.category);
                      }}
                      className={`w-full flex items-center justify-between gap-2 text-xs px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                        selectedMatCat === row.category
                          ? 'bg-[#EDF5F1] dark:bg-[#152821]'
                          : 'hover:bg-[#FAF8F4] dark:hover:bg-[#1A221E]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: row.color }}
                        />
                        <span className="text-[#171B18] dark:text-[#EEF1EF] break-words">
                          {row.fullName}
                        </span>
                      </div>
                      <div className="font-mono-data text-[#515C55] dark:text-[#A4B0A9] tabular-nums shrink-0">
                        {row.kgCo2.toLocaleString('id-ID')} kgCO₂e · {row.sharePct}%
                      </div>
                    </button>
                  ))
                : calc.chartData.map((row) => (
                    <div
                      key={row.assembly}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: row.color }}
                        />
                        <span className="text-[#171B18] dark:text-[#EEF1EF] break-words">
                          {row.fullName}
                        </span>
                      </div>
                      <div className="font-mono-data text-[#515C55] dark:text-[#A4B0A9] tabular-nums shrink-0">
                        {row.tons.toFixed(1)} {lbl.co2Ton} · {row.sharePct}%
                      </div>
                    </div>
                  ))}
            </div>
          </div>
        </div>
      </div>

      {/* Building Whole-Life Carbon Lifecycle Flow & 0-25 Year Carbon Payback Chart */}
      <CarbonPaybackPanel
        gfaM2={gfaM2}
        currentEmbodiedA1A3Tons={calc.totalUpfrontTons}
      />
    </div>
  );
};
