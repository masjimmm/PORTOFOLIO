import React, { useState } from 'react';
import {
  ArrowUpRight,
  BookmarkPlus,
  Check,
  Edit3,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildScenarioTemplate,
  MAX_CLIMATE_SCENARIOS,
  type ClimateScenario,
  type ClimateScenarioPreset,
} from '../utils/climateScenarios';
import type { SiteClimateSummary } from '../utils/siteClimateFetcher';

interface ClimateScenarioManagerProps {
  scenarios: ClimateScenario[];
  activePreviewId: string | null;
  siteClimate: SiteClimateSummary | null;
  pinCoords: { lat: number; lng: number };
  onSelectPreview: (scenarioId: string | null) => void;
  onSaveScenario: (scenario: ClimateScenario) => void;
  onDeleteScenario: (scenarioId: string) => void;
  onSeedDefaults: () => void;
  onRunInOttv?: (scenario: ClimateScenario) => void;
}

export const ClimateScenarioManager: React.FC<ClimateScenarioManagerProps> = ({
  scenarios,
  activePreviewId,
  siteClimate,
  pinCoords,
  onSelectPreview,
  onSaveScenario,
  onDeleteScenario,
  onSeedDefaults,
  onRunInOttv,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('Optimis (Sejuk / Bervegetasi)');
  const [preset, setPreset] = useState<ClimateScenarioPreset>('optimistic');
  const [tempDeltaC, setTempDeltaC] = useState(-1.5);
  const [solarPctDelta, setSolarPctDelta] = useState(-10); // -20..+25 -> multiplier 0.80..1.25
  const [deltaTGlassK, setDeltaTGlassK] = useState(4.0);
  const [humidityPct, setHumidityPct] = useState(78);
  const [note, setNote] = useState('');

  const canAddMore = scenarios.length < MAX_CLIMATE_SCENARIOS;
  const activeSiteName = siteClimate?.locationName || 'Semarang';
  const activeSniCity = siteClimate?.matchedSniCity || 'Semarang';

  const applyPresetToForm = (targetPreset: Exclude<ClimateScenarioPreset, 'custom'>) => {
    const tpl = buildScenarioTemplate(targetPreset, siteClimate, {
      lat: pinCoords.lat,
      lng: pinCoords.lng,
      cityName: activeSiteName,
    });
    setPreset(targetPreset);
    setName(tpl.name);
    setTempDeltaC(tpl.tempDeltaC);
    setSolarPctDelta(Math.round((tpl.solarFactorMultiplier - 1) * 100));
    setDeltaTGlassK(tpl.deltaTGlassK);
    setHumidityPct(tpl.humidityPct);
    setNote(tpl.note);
  };

  const openCreateForm = () => {
    setEditingId(null);
    const usedPresets = new Set(scenarios.map((s) => s.preset));
    const nextPreset: Exclude<ClimateScenarioPreset, 'custom'> = !usedPresets.has('optimistic')
      ? 'optimistic'
      : !usedPresets.has('average')
      ? 'average'
      : 'pessimistic';
    applyPresetToForm(nextPreset);
    setFormOpen(true);
  };

  const openEditForm = (scen: ClimateScenario) => {
    setEditingId(scen.id);
    setPreset(scen.preset);
    setName(scen.name);
    setTempDeltaC(scen.tempDeltaC);
    setSolarPctDelta(Math.round((scen.solarFactorMultiplier - 1) * 100));
    setDeltaTGlassK(scen.deltaTGlassK);
    setHumidityPct(scen.humidityPct);
    setNote(scen.note);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId && !canAddMore) return;
    const cleanName = name.trim().slice(0, 42) || 'Skenario Tapak';
    const multiplier = Number((1 + solarPctDelta / 100).toFixed(2));
    const nextScenario: ClimateScenario = {
      id: editingId || `scen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      preset,
      siteName: activeSiteName,
      matchedSniCity: activeSniCity,
      latitude: siteClimate?.latitude ?? pinCoords.lat,
      longitude: siteClimate?.longitude ?? pinCoords.lng,
      tempDeltaC: Number(tempDeltaC.toFixed(1)),
      solarFactorMultiplier: multiplier,
      deltaTGlassK: Number(deltaTGlassK.toFixed(1)),
      humidityPct: Math.round(humidityPct),
      note:
        note.trim() ||
        `Skenario ${cleanName} pada tapak ${activeSiteName} (SF ${solarPctDelta >= 0 ? '+' : ''}${solarPctDelta}%, ΔT kaca ${deltaTGlassK.toFixed(1)} K).`,
      createdAt: new Date().toISOString(),
    };
    onSaveScenario(nextScenario);
    onSelectPreview(nextScenario.id);
    setFormOpen(false);
    setEditingId(null);
  };

  return (
    <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            <Layers className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399] shrink-0" />
            <span>
              Skenario Iklim Tapak ({scenarios.length}/{MAX_CLIMATE_SCENARIOS} tersimpan)
            </span>
          </div>
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Buat dan simpan hingga 3 skenario iklim (mis. Optimis, Rata-rata, Pesimis) untuk tapak{' '}
            <strong className="text-[#171B18] dark:text-[#EEF1EF]">{activeSiteName}</strong> lalu
            aktifkan langsung pada kalkulator OTTV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {scenarios.length === 0 && (
            <button
              type="button"
              onClick={onSeedDefaults}
              className="px-3 py-1.5 rounded-lg border border-[#1F5C46] dark:border-[#34D399] text-[#1F5C46] dark:text-[#34D399] hover:bg-[#EDF6F2] dark:hover:bg-[#152821] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Muat 3 Skenario Standar</span>
            </button>
          )}
          <button
            type="button"
            disabled={!canAddMore && !formOpen}
            onClick={() => (formOpen ? setFormOpen(false) : openCreateForm())}
            className="px-3 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {formOpen ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Tutup Form</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Skenario</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Create / Edit Climate Scenario Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[#E6E4DD] dark:border-[#222B26] bg-[#F7F6F3] dark:bg-[#0D110F] p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
              {editingId ? 'Sunting Skenario Iklim' : 'Buat Skenario Iklim Baru'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[#647068] dark:text-[#8E9B93]">Templat cepat:</span>
              {(
                [
                  { key: 'optimistic', label: 'Optimis' },
                  { key: 'average', label: 'Rata-rata' },
                  { key: 'pessimistic', label: 'Pesimis' },
                ] as const
              ).map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => applyPresetToForm(tpl.key)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                    preset === tpl.key
                      ? 'border-[#1F5C46] dark:border-[#34D399] bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399]'
                      : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="sm:col-span-2 lg:col-span-2">
              <label
                htmlFor="scen-name"
                className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
              >
                Nama skenario
              </label>
              <input
                id="scen-name"
                type="text"
                maxLength={42}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="cth. Pesimis (Kemarau / UHI)"
                className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs text-[#171B18] dark:text-[#EEF1EF]"
              />
            </div>

            <div>
              <label
                htmlFor="scen-temp"
                className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
              >
                ΔT Luar ({tempDeltaC >= 0 ? '+' : ''}
                {tempDeltaC.toFixed(1)} °C)
              </label>
              <input
                id="scen-temp"
                type="range"
                min={-3}
                max={5}
                step={0.5}
                value={tempDeltaC}
                onChange={(e) => {
                  setTempDeltaC(Number(e.target.value));
                  setPreset('custom');
                }}
                className="w-full cursor-pointer mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="scen-sf"
                className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
              >
                Faktor Surya ({solarPctDelta >= 0 ? '+' : ''}
                {solarPctDelta}%)
              </label>
              <input
                id="scen-sf"
                type="range"
                min={-20}
                max={25}
                step={1}
                value={solarPctDelta}
                onChange={(e) => {
                  setSolarPctDelta(Number(e.target.value));
                  setPreset('custom');
                }}
                className="w-full cursor-pointer mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="scen-dt-glass"
                className="block text-[11px] text-[#647068] dark:text-[#8E9B93] mb-1"
              >
                ΔT Kaca OTTV ({deltaTGlassK.toFixed(1)} K)
              </label>
              <input
                id="scen-dt-glass"
                type="range"
                min={3}
                max={9}
                step={0.5}
                value={deltaTGlassK}
                onChange={(e) => {
                  setDeltaTGlassK(Number(e.target.value));
                  setPreset('custom');
                }}
                className="w-full cursor-pointer mt-1.5"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] font-mono-data tabular-nums text-[#647068] dark:text-[#8E9B93]">
              Tapak: {activeSiteName} · SNI {activeSniCity} · SF ×
              {(1 + solarPctDelta / 100).toFixed(2)} · RH {humidityPct}%
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingId(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{editingId ? 'Simpan Perubahan' : 'Simpan Skenario'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 3-Slot Scenario Cards */}
      {scenarios.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#D8D5CD] dark:border-[#2A352F] p-4 text-center space-y-1.5">
          <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
            Belum ada Skenario Iklim tersimpan untuk tapak ini
          </p>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Klik &ldquo;Muat 3 Skenario Standar&rdquo; (Optimis, Rata-rata, Pesimis) atau buat
            skenario kustom untuk menguji sensitivitas OTTV pada variasi iklim tapak.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {scenarios.map((scen) => {
            const isPreviewed = activePreviewId === scen.id;
            const sfPct = Math.round((scen.solarFactorMultiplier - 1) * 100);
            const toneColor =
              scen.solarFactorMultiplier < 0.98
                ? 'text-[#1F5C46] dark:text-[#34D399]'
                : scen.solarFactorMultiplier > 1.03
                ? 'text-[#9E4A2A] dark:text-[#F09A79]'
                : 'text-[#0E7490] dark:text-[#38BDF8]';

            return (
              <div
                key={scen.id}
                className={`rounded-lg border p-3.5 space-y-2.5 transition-colors ${
                  isPreviewed
                    ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821]'
                    : 'border-[#E6E4DD] dark:border-[#222B26] bg-[#F7F6F3] dark:bg-[#0D110F]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                      {scen.name}
                    </p>
                    <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate">
                      {scen.siteName} · SNI {scen.matchedSniCity}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Sunting ${scen.name}`}
                      onClick={() => openEditForm(scen)}
                      className="p-1 text-[#647068] hover:text-[#171B18] dark:hover:text-[#EEF1EF] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus ${scen.name}`}
                      onClick={() => onDeleteScenario(scen.id)}
                      className="p-1 text-[#9E4A2A] dark:text-[#F09A79] hover:opacity-80 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono-data tabular-nums pt-1 border-t border-[#E6E4DD] dark:border-[#222B26]">
                  <div>
                    <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                      ΔT Luar
                    </span>
                    <span className={`font-semibold ${toneColor}`}>
                      {scen.tempDeltaC >= 0 ? '+' : ''}
                      {scen.tempDeltaC.toFixed(1)} °C
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                      Faktor SF
                    </span>
                    <span className={`font-semibold ${toneColor}`}>
                      {sfPct >= 0 ? '+' : ''}
                      {sfPct}%
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                      ΔT Kaca
                    </span>
                    <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {scen.deltaTGlassK.toFixed(1)} K
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectPreview(isPreviewed ? null : scen.id)}
                    className={`flex-1 py-1.5 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                      isPreviewed
                        ? 'border-[#1F5C46] dark:border-[#34D399] bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399]'
                        : 'border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
                    }`}
                  >
                    {isPreviewed && <Check className="w-3 h-3 shrink-0" />}
                    <span>{isPreviewed ? 'Aktif di Simulator' : 'Pratinjau'}</span>
                  </button>

                  {onRunInOttv && (
                    <button
                      type="button"
                      onClick={() => onRunInOttv(scen)}
                      className="py-1.5 px-2.5 rounded-md bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Uji OTTV</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
