import React from 'react';
import {
  ArrowLeftRight,
  Check,
  Download,
  Droplets,
  Loader2,
  MapPin,
  Mountain,
  Sun,
  Thermometer,
} from 'lucide-react';
import { SNI_CITIES } from '../data/sniData';
import {
  getUnitLabels,
  toDisplayDeltaT,
  toDisplayFlux,
  toDisplaySolarMj,
  toDisplayTemp,
  type UnitSystem,
} from '../utils/units';
import type { SiteClimateSummary } from './SiteClimatePanel';

export interface SiteThermalImpact {
  sniCity: string;
  ottvAvgSi: number;
  ottvLimitSi?: number;
  ottvPeakDirName: string;
  ottvPeakSi: number;
  ottvPassCount: number;
  ottvActiveCount: number;
  sfWestSi: number;
  sfAvgSi: number;
  rttvTotalSi: number;
  rttvLimitSi: number;
  rttvPass: boolean;
  roofSfSi: number;
}

interface SiteClimateComparisonViewProps {
  climateA: SiteClimateSummary | null;
  climateB: SiteClimateSummary | null;
  loadingA: boolean;
  loadingB: boolean;
  activeSlot: 'A' | 'B';
  currentAppliedCity: string;
  unitSystem: UnitSystem;
  evaluateSiteImpact?: (sniCityName: string) => SiteThermalImpact;
  onSelectSlot: (slot: 'A' | 'B') => void;
  onQuickPickCity: (slot: 'A' | 'B', cityName: string) => void;
  onSwapSites: () => void;
  onFinalizeSite: (slot: 'A' | 'B', climate: SiteClimateSummary) => void;
  exportingCsvSlot?: 'A' | 'B' | null;
  onExportCsv?: (slot: 'A' | 'B', climate: SiteClimateSummary) => void;
}

function getElevationZoneLabel(elevationM?: number): string {
  if (typeof elevationM !== 'number' || !Number.isFinite(elevationM)) {
    return 'Elevasi tidak tersedia';
  }
  if (elevationM >= 600) return `${Math.round(elevationM)} m dpl · Dataran Tinggi / Pegunungan`;
  if (elevationM >= 200) return `${Math.round(elevationM)} m dpl · Perbukitan`;
  return `${Math.round(elevationM)} m dpl · Pesisir / Dataran Rendah`;
}

function formatSigned(val: number, decimals: number): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(decimals)}`;
}

const SiteCompareCard: React.FC<{
  slot: 'A' | 'B';
  climate: SiteClimateSummary | null;
  loading: boolean;
  isSelectedSlot: boolean;
  currentAppliedCity: string;
  unitSystem: UnitSystem;
  impact: SiteThermalImpact | null;
  onFocusSlot: () => void;
  onQuickPickCity: (city: string) => void;
  onFinalize: (climate: SiteClimateSummary) => void;
  exportingCsv?: boolean;
  onExportCsv?: (climate: SiteClimateSummary) => void;
}> = ({
  slot,
  climate,
  loading,
  isSelectedSlot,
  currentAppliedCity,
  unitSystem,
  impact,
  onFocusSlot,
  onQuickPickCity,
  onFinalize,
  exportingCsv = false,
  onExportCsv,
}) => {
  const labels = getUnitLabels(unitSystem);
  const fd = unitSystem === 'metric' ? 1 : 2;
  const isSlotA = slot === 'A';
  const accentHex = isSlotA ? '#1F5C46' : '#B45309';
  const accentTextClass = isSlotA
    ? 'text-[#1F5C46] dark:text-[#34D399]'
    : 'text-[#B45309] dark:text-[#FBBF24]';
  const isApplied = climate ? climate.matchedSniCity === currentAppliedCity : false;

  return (
    <div
      onClick={onFocusSlot}
      className={`rounded-xl border p-4 space-y-3.5 transition-colors cursor-pointer ${
        isSelectedSlot
          ? isSlotA
            ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#F7FAF8] dark:bg-[#111B16]'
            : 'border-[#B45309] dark:border-[#FBBF24] bg-[#FCF9F4] dark:bg-[#1C1710]'
          : 'border-[#DFDDD6] dark:border-[#242D28] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#B5B2A8] dark:hover:border-[#35423B]'
      }`}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-[#ECEAE3] dark:border-[#222B26]">
        <div className="flex items-start gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-md text-white text-xs font-mono-data font-semibold flex items-center justify-center shrink-0 mt-0.5"
            style={{ backgroundColor: accentHex }}
          >
            {slot}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className={`font-semibold ${accentTextClass}`}>
                {isSlotA ? 'Tapak A · Utama' : 'Tapak B · Pembanding'}
              </span>
              {isSelectedSlot && (
                <span className="text-[#647068] dark:text-[#8E9B93]">· Target Pin Aktif</span>
              )}
            </div>
            <p className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
              {loading ? 'Mengambil data iklim...' : climate?.locationName || 'Pilih titik di peta'}
            </p>
            {climate && (
              <p className="text-[11px] font-mono-data tabular-nums text-[#647068] dark:text-[#8E9B93] truncate">
                {climate.latitude.toFixed(3)}°, {climate.longitude.toFixed(3)}° · Acuan SNI:{' '}
                <span className="font-sans font-medium text-[#171B18] dark:text-[#EEF1EF]">
                  {climate.matchedSniCity}
                </span>
              </p>
            )}
          </div>
        </div>

        <select
          aria-label={`Pilih cepat kota SNI untuk Tapak ${slot}`}
          value={climate?.matchedSniCity || ''}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            if (e.target.value) onQuickPickCity(e.target.value);
          }}
          className="px-2 py-1 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[11px] text-[#171B18] dark:text-[#EEF1EF] cursor-pointer"
        >
          <option value="" disabled>
            Kota SNI...
          </option>
          {SNI_CITIES.map((c) => (
            <option key={c.city} value={c.city}>
              {c.city}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#647068] dark:text-[#8E9B93]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Memuat suhu, kelembapan, elevasi &amp; radiasi...</span>
        </div>
      ) : !climate ? (
        <div className="py-8 text-center text-xs text-[#647068] dark:text-[#8E9B93] space-y-1">
          <MapPin className="w-4 h-4 mx-auto opacity-70" />
          <p>Klik pada peta atau pilih kota SNI di atas untuk mengisi Tapak {slot}.</p>
        </div>
      ) : (
        <>
          {/* Elevation / Climate Context Line */}
          <div className="flex items-center gap-1.5 text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
            <Mountain className="w-3.5 h-3.5 shrink-0 text-[#647068] dark:text-[#8E9B93]" />
            <span>{getElevationZoneLabel(climate.elevationM)}</span>
          </div>

          {/* 3-Column Meteorological Metrics */}
          <div className="grid grid-cols-3 gap-2.5 py-2.5 border-y border-[#ECEAE3] dark:border-[#222B26]">
            <div>
              <span className="flex items-center gap-1 text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                <Thermometer className="w-3 h-3 shrink-0" />
                <span>Suhu</span>
              </span>
              <p className="font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                {toDisplayTemp(climate.avgTempC, unitSystem).toFixed(1)} {labels.temp}
              </p>
              <p className="font-mono-data tabular-nums text-[10px] text-[#647068] dark:text-[#8E9B93]">
                ΔT {toDisplayDeltaT(climate.deltaTFrom25, unitSystem).toFixed(1)} {labels.deltaT}
              </p>
            </div>

            <div>
              <span className="flex items-center gap-1 text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                <Droplets className="w-3 h-3 shrink-0" />
                <span>RH</span>
              </span>
              <p className="font-mono-data tabular-nums text-base font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                {Math.round(climate.avgHumidityPct)}%
              </p>
              <p className="text-[10px] text-[#647068] dark:text-[#8E9B93]">
                {climate.avgHumidityPct >= 80 ? 'Lembap tinggi' : 'Lembap sedang'}
              </p>
            </div>

            <div>
              <span className="flex items-center gap-1 text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                <Sun className="w-3 h-3 shrink-0" />
                <span>Radiasi</span>
              </span>
              <p className="font-mono-data tabular-nums text-base font-semibold text-[#9E4A2A] dark:text-[#F09A79]">
                {unitSystem === 'metric'
                  ? `${climate.avgSolarMj.toFixed(1)}`
                  : `${Math.round(toDisplaySolarMj(climate.avgSolarMj, unitSystem))}`}
              </p>
              <p className="font-mono-data text-[10px] text-[#647068] dark:text-[#8E9B93]">
                {labels.solarDaily}
              </p>
            </div>
          </div>

          {/* Base OTTV / RTTV Parameter Impact Block */}
          {impact && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium text-[#515C55] dark:text-[#96A39B]">
                Dampak Parameter Dasar OTTV &amp; RTTV (Desain Aktif)
              </p>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#E2E0D9] dark:border-[#242D28] space-y-0.5">
                  <div className="flex items-center justify-between gap-1 text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                    <span>Proyeksi OTTV</span>
                    <span
                      className={
                        impact.ottvAvgSi <= (impact.ottvLimitSi ?? 35)
                          ? 'font-medium text-[#1F5C46] dark:text-[#34D399]'
                          : 'font-medium text-[#9E4A2A] dark:text-[#F09A79]'
                      }
                    >
                      {impact.ottvAvgSi <= (impact.ottvLimitSi ?? 35) ? 'Lulus' : 'Melebihi'}
                    </span>
                  </div>
                  <p className="font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    {toDisplayFlux(impact.ottvAvgSi, unitSystem).toFixed(fd)}{' '}
                    <span className="text-[10.5px] font-normal text-[#647068] dark:text-[#8E9B93]">
                      {labels.flux}
                    </span>
                  </p>
                  <p className="font-mono-data tabular-nums text-[10px] text-[#647068] dark:text-[#8E9B93]">
                    SF Barat {toDisplayFlux(impact.sfWestSi, unitSystem).toFixed(0)} · Puncak{' '}
                    {impact.ottvPeakDirName}
                  </p>
                </div>

                <div className="p-2.5 rounded-lg bg-white dark:bg-[#141A17] border border-[#E2E0D9] dark:border-[#242D28] space-y-0.5">
                  <div className="flex items-center justify-between gap-1 text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                    <span>Proyeksi RTTV</span>
                    <span
                      className={
                        impact.rttvPass
                          ? 'font-medium text-[#1F5C46] dark:text-[#34D399]'
                          : 'font-medium text-[#9E4A2A] dark:text-[#F09A79]'
                      }
                    >
                      {impact.rttvPass ? 'Lulus' : 'Melebihi'}
                    </span>
                  </div>
                  <p className="font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    {toDisplayFlux(impact.rttvTotalSi, unitSystem).toFixed(fd)}{' '}
                    <span className="text-[10.5px] font-normal text-[#647068] dark:text-[#8E9B93]">
                      {labels.flux}
                    </span>
                  </p>
                  <p className="font-mono-data tabular-nums text-[10px] text-[#647068] dark:text-[#8E9B93]">
                    SF Atap {toDisplayFlux(impact.roofSfSi, unitSystem).toFixed(0)} {labels.flux}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Concise Envelope Guidance */}
          <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9] leading-relaxed">
            {climate.guidance}
          </p>

          {/* Finalize & Apply + CSV Export Buttons */}
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            {onExportCsv ? (
              <button
                type="button"
                disabled={exportingCsv}
                onClick={(e) => {
                  e.stopPropagation();
                  onExportCsv(climate);
                }}
                className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {exportingCsv ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1F5C46] dark:text-[#34D399]" />
                    <span>CSV...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                    <span>Ekspor CSV</span>
                  </>
                )}
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFinalize(climate);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                isApplied
                  ? 'border border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                  : 'bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411]'
              }`}
            >
              {isApplied && <Check className="w-3.5 h-3.5" />}
              <span>
                {isApplied
                  ? `Aktif di Kalkulator (${climate.matchedSniCity})`
                  : `Terapkan Tapak ${slot} (${climate.matchedSniCity})`}
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export const SiteClimateComparisonView: React.FC<SiteClimateComparisonViewProps> = ({
  climateA,
  climateB,
  loadingA,
  loadingB,
  activeSlot,
  currentAppliedCity,
  unitSystem,
  evaluateSiteImpact,
  onSelectSlot,
  onQuickPickCity,
  onSwapSites,
  onFinalizeSite,
  exportingCsvSlot = null,
  onExportCsv,
}) => {
  const labels = getUnitLabels(unitSystem);
  const fd = unitSystem === 'metric' ? 1 : 2;

  const impactA =
    climateA && evaluateSiteImpact ? evaluateSiteImpact(climateA.matchedSniCity) : null;
  const impactB =
    climateB && evaluateSiteImpact ? evaluateSiteImpact(climateB.matchedSniCity) : null;

  const hasBoth = Boolean(climateA && climateB);
  const tempDiffDisp =
    climateA && climateB
      ? toDisplayTemp(climateB.avgTempC, unitSystem) -
        toDisplayTemp(climateA.avgTempC, unitSystem)
      : 0;
  const rhDiff =
    climateA && climateB ? Math.round(climateB.avgHumidityPct - climateA.avgHumidityPct) : 0;
  const ottvDiffDisp =
    impactA && impactB
      ? toDisplayFlux(impactB.ottvAvgSi - impactA.ottvAvgSi, unitSystem)
      : 0;
  const rttvDiffDisp =
    impactA && impactB
      ? toDisplayFlux(impactB.rttvTotalSi - impactA.rttvTotalSi, unitSystem)
      : 0;

  return (
    <div className="pt-4 border-t border-[#ECEAE3] dark:border-[#222B26] space-y-4">
      {/* Header Row with Swap Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Perbandingan Iklim &amp; Dampak Parameter OTTV/RTTV (Tapak A vs Tapak B)
          </p>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Klik kartu Tapak A atau B lalu klik peta untuk membandingkan iklim kota vs pegunungan sebelum menetapkan input akhir.
          </p>
        </div>

        <button
          type="button"
          onClick={onSwapSites}
          disabled={!climateA || !climateB}
          className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
          <span>Tukar A ↔ B</span>
        </button>
      </div>

      {/* Side-by-Side Site A and Site B Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <SiteCompareCard
          slot="A"
          climate={climateA}
          loading={loadingA}
          isSelectedSlot={activeSlot === 'A'}
          currentAppliedCity={currentAppliedCity}
          unitSystem={unitSystem}
          impact={impactA}
          onFocusSlot={() => onSelectSlot('A')}
          onQuickPickCity={(city) => onQuickPickCity('A', city)}
          onFinalize={(c) => onFinalizeSite('A', c)}
          exportingCsv={exportingCsvSlot === 'A'}
          onExportCsv={onExportCsv ? (c) => onExportCsv('A', c) : undefined}
        />

        <SiteCompareCard
          slot="B"
          climate={climateB}
          loading={loadingB}
          isSelectedSlot={activeSlot === 'B'}
          currentAppliedCity={currentAppliedCity}
          unitSystem={unitSystem}
          impact={impactB}
          onFocusSlot={() => onSelectSlot('B')}
          onQuickPickCity={(city) => onQuickPickCity('B', city)}
          onFinalize={(c) => onFinalizeSite('B', c)}
          exportingCsv={exportingCsvSlot === 'B'}
          onExportCsv={onExportCsv ? (c) => onExportCsv('B', c) : undefined}
        />
      </div>

      {/* Direct Delta Comparison Bar (Tapak B relative to Tapak A) */}
      {hasBoth && (
        <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-[#F7F6F3] dark:bg-[#0D110F] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              Selisih Dampak Tapak B terhadap Tapak A (B − A)
            </span>
            <span className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Nilai negatif pada suhu, OTTV &amp; RTTV berarti Tapak B lebih sejuk / beban termal lebih rendah.
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="space-y-0.5">
              <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">Selisih Suhu Rata-rata</p>
              <p
                className={`font-mono-data tabular-nums text-base font-semibold ${
                  tempDiffDisp < -0.2
                    ? 'text-[#1F5C46] dark:text-[#34D399]'
                    : tempDiffDisp > 0.2
                    ? 'text-[#9E4A2A] dark:text-[#F09A79]'
                    : 'text-[#171B18] dark:text-[#EEF1EF]'
                }`}
              >
                {formatSigned(tempDiffDisp, 1)} {labels.temp}
              </p>
              <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                {tempDiffDisp < -0.5
                  ? 'Tapak B lebih sejuk'
                  : tempDiffDisp > 0.5
                  ? 'Tapak B lebih panas'
                  : 'Suhu hampir setara'}
              </p>
            </div>

            <div className="space-y-0.5">
              <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">Selisih Kelembapan (RH)</p>
              <p className="font-mono-data tabular-nums text-base font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                {rhDiff > 0 ? `+${rhDiff}%` : `${rhDiff}%`}
              </p>
              <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                {rhDiff > 2
                  ? 'Tapak B lebih lembap'
                  : rhDiff < -2
                  ? 'Tapak B lebih kering'
                  : 'Kelembapan setara'}
              </p>
            </div>

            {impactA && impactB && (
              <>
                <div className="space-y-0.5">
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">Dampak OTTV Dasar</p>
                  <p
                    className={`font-mono-data tabular-nums text-base font-semibold ${
                      ottvDiffDisp < -0.05
                        ? 'text-[#1F5C46] dark:text-[#34D399]'
                        : ottvDiffDisp > 0.05
                        ? 'text-[#9E4A2A] dark:text-[#F09A79]'
                        : 'text-[#171B18] dark:text-[#EEF1EF]'
                    }`}
                  >
                    {formatSigned(ottvDiffDisp, fd)} {labels.flux}
                  </p>
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                    {ottvDiffDisp < -0.05
                      ? 'Beban selubung B lebih rendah'
                      : ottvDiffDisp > 0.05
                      ? 'Beban selubung B lebih tinggi'
                      : 'Acuan SF fasad sama'}
                  </p>
                </div>

                <div className="space-y-0.5">
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">Dampak RTTV Dasar</p>
                  <p
                    className={`font-mono-data tabular-nums text-base font-semibold ${
                      rttvDiffDisp < -0.05
                        ? 'text-[#1F5C46] dark:text-[#34D399]'
                        : rttvDiffDisp > 0.05
                        ? 'text-[#9E4A2A] dark:text-[#F09A79]'
                        : 'text-[#171B18] dark:text-[#EEF1EF]'
                    }`}
                  >
                    {formatSigned(rttvDiffDisp, fd)} {labels.flux}
                  </p>
                  <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                    {rttvDiffDisp < -0.05
                      ? 'Beban atap B lebih rendah'
                      : rttvDiffDisp > 0.05
                      ? 'Beban atap B lebih tinggi'
                      : 'Acuan SF atap sama'}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
