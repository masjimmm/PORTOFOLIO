import React from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Flame } from 'lucide-react';
import type { MaterialDbItem } from '../data/materialDatabase';
import {
  evaluateThermalHeat,
  THERMAL_GRADIENT_CSS,
  type ThermalHeatBand,
  type ThermalScale,
} from '../utils/thermalHeatmap';
import { getUnitLabels, toDisplayU, type UnitSystem } from '../utils/units';

export type ThermalBandFilter = 'all' | ThermalHeatBand;
export type ThermalSortOrder = 'default' | 'u-asc' | 'u-desc';

interface ThermalHeatmapStripProps {
  items: MaterialDbItem[];
  scale: ThermalScale;
  unitSystem: UnitSystem;
  bandFilter: ThermalBandFilter;
  onChangeBandFilter: (band: ThermalBandFilter) => void;
  sortOrder: ThermalSortOrder;
  onToggleSort: () => void;
  hoveredItemId: string | null;
  onHoverMarker: (
    item: MaterialDbItem | null,
    rect: DOMRect | null
  ) => void;
  onSelectMarker: (item: MaterialDbItem) => void;
}

export const ThermalHeatmapStrip: React.FC<ThermalHeatmapStripProps> = ({
  items,
  scale,
  unitSystem,
  bandFilter,
  onChangeBandFilter,
  sortOrder,
  onToggleSort,
  hoveredItemId,
  onHoverMarker,
  onSelectMarker,
}) => {
  const lbl = getUnitLabels(unitSystem);

  const evaluated = React.useMemo(
    () =>
      items.map((item) => ({
        item,
        heat: evaluateThermalHeat(item, scale),
      })),
    [items, scale]
  );

  const bandCounts = React.useMemo(() => {
    let low = 0;
    let mid = 0;
    let high = 0;
    for (const entry of evaluated) {
      if (entry.heat.band === 'low') low += 1;
      else if (entry.heat.band === 'mid') mid += 1;
      else high += 1;
    }
    return { all: evaluated.length, low, mid, high };
  }, [evaluated]);

  const activeHovered = React.useMemo(
    () => evaluated.find((e) => e.item.id === hoveredItemId) ?? null,
    [evaluated, hoveredItemId]
  );

  const minDisp = toDisplayU(scale.minU, unitSystem).toFixed(2);
  const midDisp = toDisplayU(scale.midU, unitSystem).toFixed(2);
  const maxDisp = toDisplayU(scale.effectiveMaxU, unitSystem).toFixed(2);
  const hasCappedOutliers = scale.maxU > scale.effectiveMaxU + 0.1;

  return (
    <div className="rounded-xl border border-[#E2E0D9] dark:border-[#242D28] bg-[#F7F6F3] dark:bg-[#0D110F] px-4 py-3.5 space-y-3">
      {/* Top Row: Title + Quick Band Filter + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399] shrink-0" />
          <span className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] whitespace-nowrap">
            Peta Panas U-Value
          </span>
          <span className="hidden sm:inline text-[11px] text-[#647068] dark:text-[#8E9B93] truncate">
            {activeHovered ? (
              <>
                <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                  {activeHovered.item.name}
                </span>
                {' · '}
                <span className={`font-mono-data font-semibold tabular-nums ${activeHovered.heat.textClass}`}>
                  U {toDisplayU(activeHovered.heat.uSi, unitSystem).toFixed(2)} {lbl.uVal}
                </span>
                {' · '}
                <span>{activeHovered.heat.tierLabel}</span>
              </>
            ) : (
              'Arahkan ke penanda spektrum atau klik untuk melompat ke material'
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Interactive Thermal Tier Filter */}
          <div
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#ECEAE3] dark:bg-[#171E1B]"
            role="group"
            aria-label="Filter rentang kinerja U-Value"
          >
            {(
              [
                { key: 'all', label: `Semua (${bandCounts.all})`, swatch: null },
                { key: 'low', label: `Efisien (${bandCounts.low})`, swatch: '#0D9488' },
                { key: 'mid', label: `Moderat (${bandCounts.mid})`, swatch: '#CA8A04' },
                { key: 'high', label: `Tinggi (${bandCounts.high})`, swatch: '#DC2626' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onChangeBandFilter(opt.key)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  bandFilter === opt.key
                    ? 'bg-white dark:bg-[#141A17] text-[#171B18] dark:text-[#EEF1EF] shadow-xs'
                    : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
                }`}
              >
                {opt.swatch && (
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: opt.swatch }}
                    aria-hidden="true"
                  />
                )}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          {/* Sort by U-value button */}
          <button
            type="button"
            onClick={onToggleSort}
            title="Urutkan katalog berdasarkan U-Value"
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              sortOrder !== 'default'
                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
            }`}
          >
            {sortOrder === 'u-desc' ? (
              <ArrowDownWideNarrow className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ArrowUpNarrowWide className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {sortOrder === 'u-asc'
                ? 'U Terendah'
                : sortOrder === 'u-desc'
                ? 'U Tertinggi'
                : 'Urut U-Value'}
            </span>
          </button>
        </div>
      </div>

      {/* Continuous Thermal Spectrum Bar + Interactive Material Rug Markers */}
      <div className="space-y-1.5">
        <div className="relative h-6 flex items-center">
          {/* Gradient Rail */}
          <div
            className="w-full h-2.5 rounded-full border border-black/10 dark:border-white/10"
            style={{ backgroundImage: THERMAL_GRADIENT_CSS }}
            aria-hidden="true"
          />

          {/* Interactive Material Markers plotted by log-normalized U-value */}
          {evaluated.map(({ item, heat }) => {
            const isActive = hoveredItemId === item.id;
            const isDimmed = bandFilter !== 'all' && heat.band !== bandFilter;
            const pct = Math.min(98.5, Math.max(1.5, heat.normalized * 100));

            return (
              <button
                key={item.id}
                type="button"
                aria-label={`${item.name} — U ${toDisplayU(heat.uSi, unitSystem).toFixed(2)} ${lbl.uVal} · ${heat.tierLabel}`}
                onMouseEnter={(e) =>
                  onHoverMarker(item, e.currentTarget.getBoundingClientRect())
                }
                onMouseLeave={() => onHoverMarker(null, null)}
                onFocus={(e) =>
                  onHoverMarker(item, e.currentTarget.getBoundingClientRect())
                }
                onBlur={() => onHoverMarker(null, null)}
                onClick={() => onSelectMarker(item)}
                style={{ left: `${pct}%` }}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center transition-transform duration-150 cursor-pointer focus:outline-none ${
                  isActive ? 'z-20 scale-125' : 'z-10 hover:z-20 hover:scale-125'
                } ${isDimmed ? 'opacity-25' : 'opacity-100'}`}
              >
                <span
                  className={`block rounded-full border transition-colors ${
                    isActive
                      ? 'w-3 h-5 bg-white dark:bg-[#0D110F] border-[#171B18] dark:border-[#EEF1EF] shadow-md'
                      : 'w-2 h-4 bg-white/95 dark:bg-[#141A17] border-[#171B18]/70 dark:border-white/75'
                  }`}
                  style={{
                    boxShadow: isActive ? `0 0 0 2px ${heat.hex}` : undefined,
                  }}
                />
              </button>
            );
          })}
        </div>

        {/* Calibrated Scale Legend Ticks */}
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-data tabular-nums text-[#515C55] dark:text-[#96A39B]">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-[#0F6E65] dark:text-[#5EEAD4]">
              {minDisp} {lbl.uVal}
            </span>
            <span className="hidden sm:inline font-sans text-[10px] text-[#647068] dark:text-[#8E9B93]">
              · Insulasi Optimal
            </span>
          </div>

          <div className="text-center">
            <span>
              {midDisp} {lbl.uVal}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-right">
            <span className="hidden sm:inline font-sans text-[10px] text-[#647068] dark:text-[#8E9B93]">
              Konduksi Tinggi ·
            </span>
            <span className="font-semibold text-[#A63322] dark:text-[#F87171]">
              {hasCappedOutliers ? `≥${maxDisp}` : maxDisp} {lbl.uVal}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
