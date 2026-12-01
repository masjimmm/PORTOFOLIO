import React, { useMemo, useState } from 'react';
import { Check, Layers, Plus, Search, X } from 'lucide-react';
import type {
  GlassMaterialItem,
  MaterialDbItem,
  WallMaterialItem,
} from '../data/materialDatabase';
import {
  getUnitLabels,
  toDisplayK,
  toDisplayThickness,
  toDisplayU,
  type UnitSystem,
} from '../utils/units';

interface OttvMaterialQuickPickerProps {
  allMaterials: MaterialDbItem[];
  unitSystem: UnitSystem;
  activeFacadeName: string;
  onApplyGlass: (item: GlassMaterialItem, applyToAllFacades: boolean) => void;
  onApplyWall: (item: WallMaterialItem, mode: 'replace' | 'append') => void;
}

type QuickFilter = 'all' | 'glass' | 'masonry' | 'insulation' | 'cladding';

export const OttvMaterialQuickPicker: React.FC<OttvMaterialQuickPickerProps> = ({
  allMaterials,
  unitSystem,
  activeFacadeName,
  onApplyGlass,
  onApplyWall,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<QuickFilter>('all');
  const [applyAllFacades, setApplyAllFacades] = useState(false);
  const [lastAppliedId, setLastAppliedId] = useState<string | null>(null);

  const lbl = getUnitLabels(unitSystem);

  const ottvMaterials = useMemo(
    () =>
      allMaterials.filter(
        (m): m is GlassMaterialItem | WallMaterialItem =>
          m.category === 'glass' || m.category === 'wall'
      ),
    [allMaterials]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ottvMaterials.filter((item) => {
      if (filter === 'glass' && item.category !== 'glass') return false;
      if (filter === 'masonry') {
        if (item.category !== 'wall') return false;
        if (item.wallSubgroup && item.wallSubgroup !== 'masonry') return false;
      }
      if (filter === 'insulation') {
        if (item.category !== 'wall') return false;
        if (item.wallSubgroup !== 'insulation' && item.kValue > 0.1) return false;
      }
      if (filter === 'cladding') {
        if (item.category !== 'wall') return false;
        if (item.wallSubgroup !== 'cladding') return false;
      }
      if (!q) return true;
      const numericTerms =
        item.category === 'glass'
          ? `u=${item.uValue} shgc=${item.shgc} sc=${item.sc} vlt=${item.vlt}`
          : `u=${item.layerU} k=${item.kValue} ${item.defaultThickMm}mm`;
      const hay = `${item.name} ${item.subtitle} ${item.tags.join(' ')} ${numericTerms}`.toLowerCase();
      return hay.includes(q);
    });
  }, [ottvMaterials, query, filter]);

  const markApplied = (id: string) => {
    setLastAppliedId(id);
    window.setTimeout(() => {
      setLastAppliedId((cur) => (cur === id ? null : cur));
    }, 1400);
  };

  return (
    <div className="pt-3 border-t border-[#ECEAE3] dark:border-[#222B26] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Pencarian Cepat Material Bangunan Indonesia (U-Value &amp; SHGC)
          </span>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Pilih material untuk mengisi otomatis parameter kaca (poin 3) atau dinding &amp; α (poin 5–6) tampak{' '}
            {activeFacadeName}.
          </p>
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-[#515C55] dark:text-[#A4B0A9] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={applyAllFacades}
            onChange={(e) => setApplyAllFacades(e.target.checked)}
            className="rounded accent-[#1F5C46]"
          />
          <span>Terapkan kaca ke semua tampak</span>
        </label>
      </div>

      {/* Search Box */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#737F78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari bata merah, Hebel AAC, batako, Rockwool, GRC, ACP, Stopray, kaca riben..."
          aria-label="Cari material bangunan Indonesia untuk OTTV"
          className="w-full pl-8 pr-8 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF] focus:outline-none focus:border-[#1F5C46] dark:focus:border-[#34D399]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Hapus kata kunci pencarian"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#737F78] hover:text-[#171B18] dark:hover:text-[#EEF1EF] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#171E1B]">
        {(
          [
            { key: 'all', label: `Semua (${ottvMaterials.length})` },
            { key: 'glass', label: 'Kaca (U & SHGC)' },
            { key: 'masonry', label: 'Bata & Dinding' },
            { key: 'insulation', label: 'Insulasi' },
            { key: 'cladding', label: 'Cladding & Plester' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === tab.key
                ? 'bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399]'
                : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Scrollable Results List */}
      <div className="max-h-56 overflow-y-auto pr-1 space-y-1.5">
        {filtered.length === 0 ? (
          <div className="py-4 px-3 rounded-lg border border-dashed border-[#D8D5CD] dark:border-[#2A352F] text-center text-xs text-[#647068] dark:text-[#8E9B93]">
            Tidak ditemukan material yang cocok dengan &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filtered.map((item) => {
            const isJustApplied = lastAppliedId === item.id;
            return (
              <div
                key={item.id}
                className={`p-2.5 rounded-lg border transition-colors flex flex-wrap items-center justify-between gap-2 ${
                  isJustApplied
                    ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821]'
                    : 'border-[#E6E4DC] dark:border-[#222B26] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46]/60 dark:hover:border-[#34D399]/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] truncate">
                    {item.name}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono-data tabular-nums text-[#515C55] dark:text-[#96A39B]">
                    {item.category === 'glass' ? (
                      <>
                        <span className="font-semibold text-[#1F5C46] dark:text-[#34D399]">
                          U {toDisplayU(item.uValue, unitSystem).toFixed(2)} {lbl.uVal}
                        </span>
                        <span className="font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                          SHGC {item.shgc.toFixed(2)}
                        </span>
                        <span>SC {item.sc.toFixed(2)}</span>
                        <span>VLT {item.vlt}%</span>
                      </>
                    ) : (
                      <>
                        <span className="font-semibold text-[#1F5C46] dark:text-[#34D399]">
                          U≈{toDisplayU(item.layerU, unitSystem).toFixed(2)} {lbl.uVal}
                        </span>
                        <span>
                          k {toDisplayK(item.kValue, unitSystem).toFixed(3)}
                        </span>
                        <span>
                          {toDisplayThickness(item.defaultThickMm, unitSystem)} {lbl.thickness}
                        </span>
                        {typeof item.alpha === 'number' && <span>α {item.alpha.toFixed(2)}</span>}
                      </>
                    )}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.category === 'glass' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyGlass(item, applyAllFacades);
                        markApplied(item.id);
                      }}
                      className="px-2.5 py-1 rounded-md border border-[#1F5C46] dark:border-[#34D399] bg-white dark:bg-[#141A17] hover:bg-[#1F5C46] hover:text-white dark:hover:bg-[#34D399] dark:hover:text-[#0B1411] text-[11px] font-medium text-[#1F5C46] dark:text-[#34D399] inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {isJustApplied ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Terisi</span>
                        </>
                      ) : (
                        <span>Isi Kaca</span>
                      )}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyWall(item, 'replace');
                          markApplied(item.id);
                        }}
                        title="Ganti lapisan dinding utama dengan material ini"
                        className="px-2 py-1 rounded-md border border-[#1F5C46] dark:border-[#34D399] bg-white dark:bg-[#141A17] hover:bg-[#1F5C46] hover:text-white dark:hover:bg-[#34D399] dark:hover:text-[#0B1411] text-[11px] font-medium text-[#1F5C46] dark:text-[#34D399] inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {isJustApplied ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Layers className="w-3 h-3" />
                        )}
                        <span>Pakai</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyWall(item, 'append');
                          markApplied(item.id);
                        }}
                        title="Tambahkan sebagai lapisan komposit baru di poin 6"
                        className="px-2 py-1 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-[11px] font-medium text-[#515C55] dark:text-[#A4B0A9] inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Lapis</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
