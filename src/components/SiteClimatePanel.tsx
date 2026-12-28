import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudSun,
  Download,
  Droplets,
  GitCompareArrows,
  Loader2,
  Map as MapIcon,
  MapPin,
  Mountain,
  Search,
  Sun,
  Thermometer,
} from 'lucide-react';
import { getSniCityCoords } from '../data/sniCityCoords';
import { exportSiteClimateToCsv } from '../utils/exportClimateCsv';
import {
  fetchOpenMeteoClimate,
  shortClimateGuidance,
  type SiteClimateSummary,
} from '../utils/siteClimateFetcher';
import {
  getUnitLabels,
  toDisplayDeltaT,
  toDisplayFlux,
  toDisplaySolarMj,
  toDisplayTemp,
  type UnitSystem,
} from '../utils/units';
import {
  SiteClimateComparisonView,
  type SiteThermalImpact,
} from './SiteClimateComparisonView';
import { SiteMapPicker, type SitePinSelection } from './SiteMapPicker';

export type { SiteClimateSummary };

interface SiteClimatePanelProps {
  currentCity: string;
  unitSystem: UnitSystem;
  onApplySniCity: (city: string, climate?: SiteClimateSummary) => void;
  evaluateSiteImpact?: (sniCityName: string) => SiteThermalImpact;
  externalClimate?: SiteClimateSummary | null;
  onNotify?: (title: string, msg: string) => void;
}

const HIGHLAND_SNI_CITIES = new Set(['Bandung', 'Bogor', 'Malang']);

function pickContrastingCompareCity(baseCity: string): string {
  if (HIGHLAND_SNI_CITIES.has(baseCity)) {
    return baseCity === 'Jakarta' ? 'Surabaya' : 'Jakarta';
  }
  return 'Bandung';
}

export const SiteClimatePanel: React.FC<SiteClimatePanelProps> = ({
  currentCity,
  unitSystem,
  onApplySniCity,
  evaluateSiteImpact,
  externalClimate = null,
  onNotify,
}) => {
  const initialCoords = externalClimate
    ? { lat: externalClimate.latitude, lng: externalClimate.longitude }
    : getSniCityCoords(currentCity);
  const initialCompareCoords = getSniCityCoords(pickContrastingCompareCity(currentCity));

  const [queryCity, setQueryCity] = useState(externalClimate?.locationName || currentCity);
  const [pinPos, setPinPos] = useState<{ lat: number; lng: number }>({
    lat: initialCoords.lat,
    lng: initialCoords.lng,
  });
  const [pinBPos, setPinBPos] = useState<{ lat: number; lng: number }>({
    lat: initialCompareCoords.lat,
    lng: initialCompareCoords.lng,
  });

  const [mapOpen, setMapOpen] = useState(true);
  const [compareMode, setCompareMode] = useState(false);
  const [activeSlot, setActiveSlot] = useState<'A' | 'B'>('A');

  const [loading, setLoading] = useState(false);
  const [loadingB, setLoadingB] = useState(false);
  const [exportingCsvSlot, setExportingCsvSlot] = useState<'single' | 'A' | 'B' | null>(null);
  const [error, setError] = useState('');
  const [climate, setClimate] = useState<SiteClimateSummary | null>(externalClimate);
  const [climateB, setClimateB] = useState<SiteClimateSummary | null>(null);

  const handleExportCsv = useCallback(
    async (targetClimate: SiteClimateSummary, slot: 'single' | 'A' | 'B') => {
      if (exportingCsvSlot) return;
      setExportingCsvSlot(slot);
      setError('');
      try {
        const res = await exportSiteClimateToCsv(targetClimate, unitSystem);
        onNotify?.(
          'CSV Iklim Tapak Diunduh',
          res.includedMonthlyArchive
            ? `Berkas ${res.fileName} mencakup metadata tapak, rata-rata suhu 12 bulan (${res.archiveYear}), dan faktor surya SNI 6389:2020.`
            : `Berkas ${res.fileName} berhasil diunduh (metadata tapak & faktor surya SNI; arsip bulanan sedang tidak tersedia).`
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal mengekspor data iklim tapak ke format CSV.';
        setError(msg);
      } finally {
        setExportingCsvSlot(null);
      }
    },
    [exportingCsvSlot, unitSystem, onNotify]
  );

  const handleExportToolbarCsv = useCallback(async () => {
    if (exportingCsvSlot) return;
    if (climate) {
      await handleExportCsv(climate, 'single');
      return;
    }
    setExportingCsvSlot('single');
    setError('');
    try {
      const fetched = await fetchOpenMeteoClimate({
        lat: pinPos.lat,
        lng: pinPos.lng,
        locationName: queryCity.trim() || currentCity,
        localityHint: queryCity.trim() || currentCity,
        source: 'search',
      });
      setClimate(fetched);
      const res = await exportSiteClimateToCsv(fetched, unitSystem);
      onNotify?.(
        'CSV Iklim Tapak Diunduh',
        res.includedMonthlyArchive
          ? `Berkas ${res.fileName} mencakup metadata tapak, rata-rata suhu 12 bulan (${res.archiveYear}), dan faktor surya SNI 6389:2020.`
          : `Berkas ${res.fileName} berhasil diunduh (metadata tapak & faktor surya SNI; arsip bulanan sedang tidak tersedia).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengambil dan mengekspor data iklim tapak ke format CSV.'
      );
    } finally {
      setExportingCsvSlot(null);
    }
  }, [exportingCsvSlot, climate, handleExportCsv, pinPos.lat, pinPos.lng, queryCity, currentCity, unitSystem, onNotify]);

  const labels = getUnitLabels(unitSystem);

  // Track whether the last city update originated from dropping/finalizing a pin so we don't snap the pin back
  const lastPinnedSniCityRef = useRef<string | null>(
    externalClimate ? externalClimate.matchedSniCity : null
  );

  useEffect(() => {
    if (!externalClimate) return;
    lastPinnedSniCityRef.current = externalClimate.matchedSniCity;
    setClimate(externalClimate);
    setPinPos({ lat: externalClimate.latitude, lng: externalClimate.longitude });
    setQueryCity(externalClimate.locationName);
  }, [externalClimate]);

  useEffect(() => {
    if (lastPinnedSniCityRef.current === currentCity) {
      lastPinnedSniCityRef.current = null;
      return;
    }
    if (!compareMode) {
      const coords = getSniCityCoords(currentCity);
      setPinPos({ lat: coords.lat, lng: coords.lng });
      setQueryCity(currentCity);
    }
  }, [currentCity, compareMode]);

  const fetchSiteSlot = useCallback(
    async (
      slot: 'A' | 'B',
      opts: {
        lat: number;
        lng: number;
        locationName?: string;
        formattedAddress?: string;
        localityHint?: string;
        adminRegion?: string;
        country?: string;
        source: 'pin' | 'search';
        autoApplySni: boolean;
      }
    ) => {
      if (slot === 'A') setLoading(true);
      else setLoadingB(true);
      setError('');

      try {
        const summary = await fetchOpenMeteoClimate(opts);
        if (slot === 'A') {
          setClimate(summary);
          setQueryCity(opts.localityHint || opts.locationName || summary.matchedSniCity);
        } else {
          setClimateB(summary);
          if (activeSlot === 'B') {
            setQueryCity(opts.localityHint || opts.locationName || summary.matchedSniCity);
          }
        }

        if (opts.autoApplySni) {
          lastPinnedSniCityRef.current = summary.matchedSniCity;
          onApplySniCity(summary.matchedSniCity, summary);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Terjadi kendala jaringan saat mengambil data iklim lokal.'
        );
      } finally {
        if (slot === 'A') setLoading(false);
        else setLoadingB(false);
      }
    },
    [onApplySniCity, activeSlot]
  );

  const handleToggleCompareMode = () => {
    const next = !compareMode;
    setCompareMode(next);
    if (next) {
      setMapOpen(true);
      // Automatically populate Site A & contrasting highland/city Site B if not fetched yet
      if (!climate) {
        const coordsA = getSniCityCoords(currentCity);
        setPinPos({ lat: coordsA.lat, lng: coordsA.lng });
        void fetchSiteSlot('A', {
          lat: coordsA.lat,
          lng: coordsA.lng,
          locationName: coordsA.city,
          localityHint: coordsA.city,
          adminRegion: coordsA.province,
          country: 'Indonesia',
          source: 'pin',
          autoApplySni: false,
        });
      }
      if (!climateB) {
        const contrastCity = pickContrastingCompareCity(climate?.matchedSniCity || currentCity);
        const coordsB = getSniCityCoords(contrastCity);
        setPinBPos({ lat: coordsB.lat, lng: coordsB.lng });
        setActiveSlot('B');
        void fetchSiteSlot('B', {
          lat: coordsB.lat,
          lng: coordsB.lng,
          locationName: coordsB.city,
          localityHint: coordsB.city,
          adminRegion: coordsB.province,
          country: 'Indonesia',
          source: 'pin',
          autoApplySni: false,
        });
      }
    }
  };

  const handleMapPinASelected = useCallback(
    (sel: SitePinSelection) => {
      setPinPos({ lat: sel.lat, lng: sel.lng });
      void fetchSiteSlot('A', {
        lat: sel.lat,
        lng: sel.lng,
        locationName: sel.placeName || sel.localityHint,
        formattedAddress: sel.formattedAddress,
        localityHint: sel.localityHint,
        adminRegion: sel.adminHint,
        country: sel.countryHint,
        source: 'pin',
        // In comparison mode let users inspect both sites before finalizing calculator inputs
        autoApplySni: !compareMode,
      });
    },
    [fetchSiteSlot, compareMode]
  );

  const handleMapPinBSelected = useCallback(
    (sel: SitePinSelection) => {
      setPinBPos({ lat: sel.lat, lng: sel.lng });
      void fetchSiteSlot('B', {
        lat: sel.lat,
        lng: sel.lng,
        locationName: sel.placeName || sel.localityHint,
        formattedAddress: sel.formattedAddress,
        localityHint: sel.localityHint,
        adminRegion: sel.adminHint,
        country: sel.countryHint,
        source: 'pin',
        autoApplySni: false,
      });
    },
    [fetchSiteSlot]
  );

  const handleQuickPickCity = useCallback(
    (slot: 'A' | 'B', cityName: string) => {
      const coords = getSniCityCoords(cityName);
      setActiveSlot(slot);
      if (slot === 'A') {
        setPinPos({ lat: coords.lat, lng: coords.lng });
      } else {
        setPinBPos({ lat: coords.lat, lng: coords.lng });
      }
      void fetchSiteSlot(slot, {
        lat: coords.lat,
        lng: coords.lng,
        locationName: coords.city,
        localityHint: coords.city,
        adminRegion: coords.province,
        country: 'Indonesia',
        source: 'search',
        autoApplySni: false,
      });
    },
    [fetchSiteSlot]
  );

  const handleSwapSites = useCallback(() => {
    if (!climate || !climateB) return;
    setPinPos(pinBPos);
    setPinBPos(pinPos);
    setClimate(climateB);
    setClimateB(climate);
  }, [climate, climateB, pinPos, pinBPos]);

  const handleFinalizeSite = useCallback(
    (_slot: 'A' | 'B', selectedClimate: SiteClimateSummary) => {
      lastPinnedSniCityRef.current = selectedClimate.matchedSniCity;
      onApplySniCity(selectedClimate.matchedSniCity, selectedClimate);
    },
    [onApplySniCity]
  );

  const handleFetchClimateByText = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = queryCity.trim();
    if (!trimmed) return;

    const targetSlot: 'A' | 'B' = compareMode ? activeSlot : 'A';
    if (targetSlot === 'A') setLoading(true);
    else setLoadingB(true);
    setError('');

    try {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          trimmed
        )}&count=1&language=id&format=json`
      );
      if (!geoRes.ok) {
        throw new Error('Layanan geocoding cuaca tidak dapat dijangkau.');
      }
      const geoData = await geoRes.json();
      const place = geoData?.results?.[0];
      if (!place) {
        setError(`Lokasi "${trimmed}" tidak ditemukan. Coba nama kota lain seperti Semarang, Bandung, atau Jakarta.`);
        if (targetSlot === 'A') setLoading(false);
        else setLoadingB(false);
        return;
      }

      const lat = Number(place.latitude);
      const lng = Number(place.longitude);
      if (targetSlot === 'A') setPinPos({ lat, lng });
      else setPinBPos({ lat, lng });

      await fetchSiteSlot(targetSlot, {
        lat,
        lng,
        locationName: place.name || trimmed,
        localityHint: place.name || trimmed,
        adminRegion: place.admin1 || '',
        country: place.country || '',
        source: 'search',
        autoApplySni: !compareMode,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Terjadi kendala jaringan saat mengambil data iklim lokal.'
      );
      if (targetSlot === 'A') setLoading(false);
      else setLoadingB(false);
    }
  };

  const refIndoorLabel = unitSystem === 'metric' ? '25 °C' : '77 °F';
  const refSniDelta = unitSystem === 'metric' ? '5 K' : '9,0 °F';

  const toPopupMetrics = (summary: SiteClimateSummary | null) =>
    summary
      ? {
          locationTitle: summary.locationName,
          sniCity: summary.matchedSniCity,
          tempDisplay: `${toDisplayTemp(summary.avgTempC, unitSystem).toFixed(1)} ${labels.temp}`,
          humidityDisplay: `RH ${Math.round(summary.avgHumidityPct)}%`,
          solarDisplay:
            unitSystem === 'metric'
              ? `${summary.avgSolarMj.toFixed(1)} ${labels.solarDaily}`
              : `${Math.round(toDisplaySolarMj(summary.avgSolarMj, unitSystem)).toLocaleString('id-ID')} ${labels.solarDaily}`,
        }
      : null;

  const popupMetricsA = toPopupMetrics(climate);
  const popupMetricsB = toPopupMetrics(climateB);
  const anyLoading = loading || loadingB;

  return (
    <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 space-y-3">
      {/* Header & Quick City Search + Compare Toggle + Map Collapse Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
            <CloudSun className="w-4 h-4 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Peta &amp; Iklim</span>
          </div>
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            {compareMode
              ? 'Letakkan Pin A dan B untuk membandingkan.'
              : 'Klik peta atau cari kota.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <form onSubmit={handleFetchClimateByText} className="flex items-center gap-2 flex-1 sm:flex-initial">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 text-[#737F78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryCity}
                onChange={(e) => setQueryCity(e.target.value)}
                placeholder={
                  compareMode
                    ? `Cari kota ${activeSlot}...`
                    : 'Cari kota...'
                }
                aria-label={compareMode ? `Cari lokasi untuk Tapak ${activeSlot}` : 'Kota lokasi tapak'}
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF] focus:outline-none focus:border-[#1F5C46] dark:focus:border-[#34D399]"
              />
            </div>
            <button
              type="submit"
              disabled={anyLoading}
              className="px-3.5 py-2 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {anyLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Memuat...</span>
                </>
              ) : (
                <span>{compareMode ? `Ambil ke ${activeSlot}` : 'Ambil Iklim'}</span>
              )}
            </button>
          </form>

          <button
            type="button"
            onClick={handleToggleCompareMode}
            aria-pressed={compareMode}
            className={`no-print px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              compareMode
                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>{compareMode ? 'Tutup' : 'Bandingkan'}</span>
          </button>

          {!compareMode && (
            <button
              type="button"
              disabled={exportingCsvSlot !== null}
              onClick={() => void handleExportToolbarCsv()}
              className="no-print px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {exportingCsvSlot === 'single' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1F5C46] dark:text-[#34D399]" />
                  <span>Menyiapkan...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                  <span>CSV</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMapOpen((v) => !v)}
            className="no-print px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>{mapOpen ? 'Sembunyikan' : 'Tampilkan'}</span>
            {mapOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Cek tata ruang resmi BHUMI ATR/BPN (tanpa API publik: koordinat disalin) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] px-3 py-2.5">
        <p className="text-xs text-[#39433D] dark:text-[#C5D0C9]">
          <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">Boleh dibangun?</span>{' '}
          Cek peruntukan lahan di BHUMI ATR/BPN. Pin:{' '}
          <span className="font-mono-data">{pinPos.lat.toFixed(6)}, {pinPos.lng.toFixed(6)}</span>
        </p>
        <button
          type="button"
          onClick={() => {
            const coords = `${pinPos.lat.toFixed(6)}, ${pinPos.lng.toFixed(6)}`;
            void navigator.clipboard?.writeText(coords).catch(() => undefined);
            onNotify?.('Koordinat disalin', `${coords} — tempel di pencarian koordinat BHUMI, aktifkan layer tata ruang/pola ruang.`);
            window.open('https://bhumi.atrbpn.go.id/', '_blank', 'noopener,noreferrer');
          }}
          className="no-print px-3 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium whitespace-nowrap cursor-pointer"
        >
          Cek Tata Ruang di BHUMI
        </button>
        <p className="w-full text-[11px] text-[#647068] dark:text-[#8E9B93]">
          Hasil BHUMI gambaran awal, bukan izin membangun. Kepastian tetap lewat KRK/PKKPR dan instansi setempat.
        </p>
      </div>

      {/* Interactive Google Maps Pin Picker (Single or Dual A/B Comparison Pins) */}
      {mapOpen && (
        <div className="no-print">
          <SiteMapPicker
            pinPosition={pinPos}
            popupMetrics={popupMetricsA}
            loadingClimate={loading}
            onSelectPin={handleMapPinASelected}
            unitSystem={unitSystem}
            compareMode={compareMode}
            activeSlot={activeSlot}
            onChangeActiveSlot={setActiveSlot}
            pinBPosition={pinBPos}
            popupMetricsB={popupMetricsB}
            loadingClimateB={loadingB}
            onSelectPinB={handleMapPinBSelected}
          />
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-[#FDF2EE] dark:bg-[#2C1B16] border border-[#E7C2B4] dark:border-[#5D3326] text-xs text-[#9E4A2A] dark:text-[#F09A79]">
          {error}
        </div>
      )}

      {/* Side-by-Side Comparison View OR Single-Site Summary */}
      {compareMode ? (
        <SiteClimateComparisonView
          climateA={climate}
          climateB={climateB}
          loadingA={loading}
          loadingB={loadingB}
          activeSlot={activeSlot}
          currentAppliedCity={currentCity}
          unitSystem={unitSystem}
          evaluateSiteImpact={evaluateSiteImpact}
          onSelectSlot={setActiveSlot}
          onQuickPickCity={handleQuickPickCity}
          onSwapSites={handleSwapSites}
          onFinalizeSite={handleFinalizeSite}
          exportingCsvSlot={
            exportingCsvSlot === 'A' || exportingCsvSlot === 'B' ? exportingCsvSlot : null
          }
          onExportCsv={(slot, target) => void handleExportCsv(target, slot)}
        />
      ) : (
        climate && (
          <div className="pt-4 border-t border-[#ECEAE3] dark:border-[#222B26] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 text-[#171B18] dark:text-[#EEF1EF] font-medium">
                <MapPin className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399] shrink-0" />
                <span>
                  {climate.locationName}
                  {climate.adminRegion ? `, ${climate.adminRegion}` : ''}
                  {climate.country ? ` · ${climate.country}` : ''}
                </span>
                <span className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  {climate.latitude.toFixed(4)}°, {climate.longitude.toFixed(4)}°
                </span>
                {typeof climate.elevationM === 'number' && (
                  <span className="inline-flex items-center gap-1 font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                    <span aria-hidden="true">·</span>
                    <Mountain className="w-3 h-3" />
                    <span>{Math.round(climate.elevationM)} m dpl</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-[#1F5C46] dark:text-[#6EE7B7]">
                  SNI: {climate.matchedSniCity}
                  {climate.nearestDistanceKm > 0 ? ` (~${climate.nearestDistanceKm} km)` : ''}
                </span>

                {climate.matchedSniCity !== currentCity && (
                  <button
                    type="button"
                    onClick={() => onApplySniCity(climate.matchedSniCity, climate)}
                    className="px-3 py-1 rounded-md border border-[#1F5C46] dark:border-[#34D399] text-[11px] font-medium text-[#1F5C46] dark:text-[#34D399] hover:bg-[#EDF6F2] dark:hover:bg-[#152821] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Pakai {climate.matchedSniCity}
                  </button>
                )}

                <button
                  type="button"
                  disabled={exportingCsvSlot !== null}
                  onClick={() => void handleExportCsv(climate, 'single')}
                  className="no-print px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {exportingCsvSlot === 'single' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1F5C46] dark:text-[#34D399]" />
                      <span>Menyiapkan...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                      <span>CSV</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-2 border-y border-[#ECEAE3] dark:border-[#202924]">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  <Thermometer className="w-3.5 h-3.5" />
                  <span>Suhu</span>
                </div>
                <p className="font-mono-data tabular-nums text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {toDisplayTemp(climate.avgTempC, unitSystem).toFixed(1)} {labels.temp}
                </p>
                <p className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  Min {toDisplayTemp(climate.minTempC, unitSystem).toFixed(1)}° · Maks{' '}
                  {toDisplayTemp(climate.maxTempC, unitSystem).toFixed(1)}°
                </p>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  <Droplets className="w-3.5 h-3.5" />
                  <span>Kelembapan</span>
                </div>
                <p className="font-mono-data tabular-nums text-xl font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                  {Math.round(climate.avgHumidityPct)}%
                </p>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  {climate.avgHumidityPct >= 80 ? 'Lembap tinggi' : 'Lembap sedang'}
                </p>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  <Sun className="w-3.5 h-3.5" />
                  <span>Radiasi Surya</span>
                </div>
                <p className="font-mono-data tabular-nums text-xl font-semibold text-[#9E4A2A] dark:text-[#F09A79]">
                  {unitSystem === 'metric'
                    ? `${climate.avgSolarMj.toFixed(1)} ${labels.solarDaily}`
                    : `${Math.round(toDisplaySolarMj(climate.avgSolarMj, unitSystem)).toLocaleString('id-ID')} ${labels.solarDaily}`}
                </p>
                <p className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  ≈ {toDisplayFlux(climate.avgSolarMj / 3.6, unitSystem).toFixed(2)} {labels.solarKwh}
                </p>
              </div>

              <div className="space-y-0.5">
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  Selisih Suhu · vs {refIndoorLabel}
                </p>
                <p className="font-mono-data tabular-nums text-xl font-semibold text-[#1F5C46] dark:text-[#34D399]">
                  ΔT {toDisplayDeltaT(climate.deltaTFrom25, unitSystem).toFixed(1)} {labels.deltaT}
                </p>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  ΔT SNI: {refSniDelta}
                </p>
              </div>
            </div>

            <p className="text-xs text-left text-[#424D46] dark:text-[#B9C4BD] leading-relaxed">
              {shortClimateGuidance(climate)}
            </p>
          </div>
        )
      )}
    </div>
  );
};
