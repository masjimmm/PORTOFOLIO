import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudRain,
  Download,
  Flame,
  Loader2,
  Lock,
  SlidersHorizontal,
  Sun,
  SunMedium,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import {
  computeSolarPosition,
  SOLAR_MONTHS,
  toSignedLatitude,
  type Hemisphere,
} from '../utils/solarGeometry';
import {
  evaluateFacadeZoneShgc,
  type ClimateScenario,
  type FacadeShadingMetrics,
} from '../utils/climateScenarios';
import {
  exportSiteClimateToCsv,
  type SiteMonthlyClimateArchive,
} from '../utils/exportClimateCsv';
import {
  fetchOpenMeteoClimate,
  type SiteClimateSummary,
} from '../utils/siteClimateFetcher';
import type { PassiveShadingSyncData } from '../utils/solarPvCalc';
import { ClimateScenarioManager } from './ClimateScenarioManager';
import { PassiveMonthlyTempChart } from './PassiveMonthlyTempChart';
import { PassiveSiteSearchBar } from './PassiveSiteSearchBar';
import { SiteMapPicker, type SitePinSelection } from './SiteMapPicker';
import { TropicalSolarPathD3 } from './TropicalSolarPathD3';
import { OpeningVentilationSimulator } from './OpeningVentilationSimulator';

interface PassiveSimulatorProps {
  syncedClimate?: SiteClimateSummary | null;
  onClimateFetched?: (climate: SiteClimateSummary) => void;
  onOpenLabWithClimate?: (module: 'ottv' | 'rttv', climate: SiteClimateSummary) => void;
  onNotify?: (title: string, msg: string) => void;
  climateScenarios?: ClimateScenario[];
  onSaveClimateScenario?: (scenario: ClimateScenario) => void;
  onDeleteClimateScenario?: (scenarioId: string) => void;
  onSeedDefaultScenarios?: () => void;
  onRunScenarioInOttv?: (scenario: ClimateScenario) => void;
  onPassiveShadingChange?: (data: PassiveShadingSyncData) => void;
  isSignedIn?: boolean;
  onRequireAuthForExport?: (exportLabel: string) => boolean;
}

type FacadeZoneId = FacadeShadingMetrics['zoneId'];

const ZONE_ANCHOR_POS: Record<
  FacadeZoneId,
  { leftPct: number; topPct: number; preferSide: 'right' | 'left' | 'bottom' }
> = {
  'east-l2': { leftPct: 24, topPct: 48, preferSide: 'right' },
  'east-l1': { leftPct: 24, topPct: 68, preferSide: 'right' },
  'west-l2': { leftPct: 76, topPct: 48, preferSide: 'left' },
  'west-l1': { leftPct: 76, topPct: 68, preferSide: 'left' },
  'roof-clerestory': { leftPct: 50, topPct: 30, preferSide: 'bottom' },
};

export const PassiveSimulator: React.FC<PassiveSimulatorProps> = ({
  syncedClimate = null,
  onClimateFetched,
  onOpenLabWithClimate,
  onNotify,
  climateScenarios = [],
  onSaveClimateScenario,
  onDeleteClimateScenario,
  onSeedDefaultScenarios,
  onRunScenarioInOttv,
  onPassiveShadingChange,
  isSignedIn = false,
  onRequireAuthForExport,
}) => {
  const [hour, setHour] = useState(11);
  const [latAbs, setLatAbs] = useState(7.0); // Semarang default (0°–10° tropical band)
  const [hemisphere, setHemisphere] = useState<Hemisphere>('S');
  const [monthIndex, setMonthIndex] = useState(5); // 21 Juni (Solstis Utara)
  const [siteClimate, setSiteClimate] = useState<SiteClimateSummary | null>(syncedClimate);
  const [uhiMapOpen, setUhiMapOpen] = useState(true);
  const [loadingMapClimate, setLoadingMapClimate] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [activeScenarioPreviewId, setActiveScenarioPreviewId] = useState<string | null>(null);
  const loadedMonthlyArchiveRef = useRef<SiteMonthlyClimateArchive | null>(null);

  // User-defined shading device geometry (synchronized with TropicalSolarPathD3)
  const [overhangRatio, setOverhangRatio] = useState(0.55); // P/H (0.00..1.20)
  const [finRatio, setFinRatio] = useState(0.4); // Pf/W (0.00..1.20)
  const [baseGlassShgc, setBaseGlassShgc] = useState(0.52); // Unshaded glazing SHGC

  // Interactive SVG facade overlay tooltip state (hover or click-to-pin)
  const [hoveredZoneId, setHoveredZoneId] = useState<FacadeZoneId | null>(null);
  const [pinnedZoneId, setPinnedZoneId] = useState<FacadeZoneId | null>(null);

  const [mapPinPos, setMapPinPos] = useState<{ lat: number; lng: number }>(() =>
    syncedClimate
      ? { lat: syncedClimate.latitude, lng: syncedClimate.longitude }
      : { lat: -6.9932, lng: 110.4203 } // Semarang default
  );
  const [layers, setLayers] = useState({
    sun: true,
    wind: true,
    lux: true,
    rain: false,
  });

  useEffect(() => {
    if (!syncedClimate) return;
    setSiteClimate(syncedClimate);
    setMapPinPos({ lat: syncedClimate.latitude, lng: syncedClimate.longitude });
    setLatAbs(Math.min(10, Math.max(0, Number(Math.abs(syncedClimate.latitude).toFixed(1)))));
    setHemisphere(syncedClimate.latitude < 0 ? 'S' : 'N');
  }, [syncedClimate]);

  // Reset preview id if that scenario was deleted
  useEffect(() => {
    if (
      activeScenarioPreviewId &&
      !climateScenarios.some((s) => s.id === activeScenarioPreviewId)
    ) {
      setActiveScenarioPreviewId(null);
    }
  }, [climateScenarios, activeScenarioPreviewId]);

  const activePreviewScenario = useMemo(
    () => climateScenarios.find((s) => s.id === activeScenarioPreviewId) || null,
    [climateScenarios, activeScenarioPreviewId]
  );

  const handleSiteClimateFetched = useCallback(
    (climate: SiteClimateSummary) => {
      setSiteClimate(climate);
      setMapPinPos({ lat: climate.latitude, lng: climate.longitude });
      setLatAbs(Math.min(10, Math.max(0, Number(Math.abs(climate.latitude).toFixed(1)))));
      setHemisphere(climate.latitude < 0 ? 'S' : 'N');
      onClimateFetched?.(climate);
    },
    [onClimateFetched]
  );

  const handleMapPinSelected = useCallback(
    async (sel: SitePinSelection) => {
      setMapPinPos({ lat: sel.lat, lng: sel.lng });
      setLoadingMapClimate(true);
      try {
        const climate = await fetchOpenMeteoClimate({
          lat: sel.lat,
          lng: sel.lng,
          locationName: sel.placeName || sel.localityHint,
          formattedAddress: sel.formattedAddress,
          localityHint: sel.localityHint,
          adminRegion: sel.adminHint,
          country: sel.countryHint,
          source: 'pin',
        });
        handleSiteClimateFetched(climate);
      } catch {
        // Keep pin position even if transient climate fetch fails
      } finally {
        setLoadingMapClimate(false);
      }
    },
    [handleSiteClimateFetched]
  );

  const handleArchiveLoaded = useCallback((arch: SiteMonthlyClimateArchive | null) => {
    loadedMonthlyArchiveRef.current = arch;
  }, []);

  const handleApplyPinToLab = useCallback(async () => {
    let target = siteClimate;
    if (!target) {
      try {
        target = await fetchOpenMeteoClimate({
          lat: mapPinPos.lat,
          lng: mapPinPos.lng,
          locationName: 'Semarang',
          localityHint: 'Semarang',
          source: 'pin',
        });
        setSiteClimate(target);
        onClimateFetched?.(target);
      } catch {
        onNotify?.(
          'Gagal Menerapkan Iklim Tapak',
          'Pastikan koneksi tersedia lalu coba pilih ulang pin lokasi pada peta.'
        );
        return;
      }
    }
    onOpenLabWithClimate?.('ottv', target);
  }, [siteClimate, mapPinPos.lat, mapPinPos.lng, onClimateFetched, onOpenLabWithClimate, onNotify]);

  const handleExportSimulatorCsv = useCallback(async () => {
    if (exportingCsv) return;
    if (onRequireAuthForExport && !onRequireAuthForExport('Data Iklim CSV (Excel)')) {
      return;
    }
    setExportingCsv(true);
    try {
      let target = siteClimate;
      if (!target) {
        target = await fetchOpenMeteoClimate({
          lat: mapPinPos.lat,
          lng: mapPinPos.lng,
          locationName: 'Semarang',
          localityHint: 'Semarang',
          source: 'pin',
        });
        setSiteClimate(target);
        onClimateFetched?.(target);
      }
      const res = await exportSiteClimateToCsv(target, 'metric', {
        preloadedArchive: loadedMonthlyArchiveRef.current,
        activeScenario: activePreviewScenario,
      });
      onNotify?.(
        'CSV Iklim Tapak Diunduh',
        res.includedMonthlyArchive
          ? `Berkas ${res.fileName} mencakup profil suhu historis 12 bulan (${res.archiveYear}), metadata tapak, dan faktor surya SNI 6389:2020.`
          : `Berkas ${res.fileName} berhasil diunduh (metadata tapak & faktor surya SNI).`
      );
    } catch {
      onNotify?.(
        'Ekspor CSV Gagal',
        'Terjadi kendala saat menyiapkan profil suhu 12 bulan. Coba ulangi beberapa saat lagi.'
      );
    } finally {
      setExportingCsv(false);
    }
  }, [
    exportingCsv,
    onRequireAuthForExport,
    siteClimate,
    mapPinPos.lat,
    mapPinPos.lng,
    activePreviewScenario,
    onClimateFetched,
    onNotify,
  ]);

  const hh = Math.floor(hour);
  const mm = hour % 1 === 0 ? '00' : '30';
  const timeLabel = `${String(hh).padStart(2, '0')}:${mm} WIB`;

  const signedLat = toSignedLatitude(latAbs, hemisphere);
  const activeMonth = SOLAR_MONTHS[monthIndex] || SOLAR_MONTHS[5];
  const solarPos = useMemo(
    () => computeSolarPosition(signedLat, activeMonth.dayOfYear, hour),
    [signedLat, activeMonth.dayOfYear, hour]
  );

  // Real-time facade shading effectiveness (SHGC reduction) for all 5 interactive zones
  const facadeMetrics = useMemo<Record<FacadeZoneId, FacadeShadingMetrics>>(() => {
    const l1Overhang = Number((overhangRatio * 0.72).toFixed(2));
    return {
      'east-l2': evaluateFacadeZoneShgc({
        zoneId: 'east-l2',
        title: 'Fasad Timur · Lantai 2',
        orientationLabel: 'Timur (90°)',
        azimuthDeg: 90,
        signedLatDeg: signedLat,
        solarPos,
        overhangRatio,
        finRatio,
        baseShgc: baseGlassShgc,
      }),
      'east-l1': evaluateFacadeZoneShgc({
        zoneId: 'east-l1',
        title: 'Fasad Timur · Lantai 1',
        orientationLabel: 'Timur (90°)',
        azimuthDeg: 90,
        signedLatDeg: signedLat,
        solarPos,
        overhangRatio: l1Overhang,
        finRatio,
        baseShgc: baseGlassShgc,
      }),
      'west-l2': evaluateFacadeZoneShgc({
        zoneId: 'west-l2',
        title: 'Fasad Barat · Lantai 2',
        orientationLabel: 'Barat (270°)',
        azimuthDeg: 270,
        signedLatDeg: signedLat,
        solarPos,
        overhangRatio,
        finRatio,
        baseShgc: baseGlassShgc,
      }),
      'west-l1': evaluateFacadeZoneShgc({
        zoneId: 'west-l1',
        title: 'Fasad Barat · Lantai 1',
        orientationLabel: 'Barat (270°)',
        azimuthDeg: 270,
        signedLatDeg: signedLat,
        solarPos,
        overhangRatio: l1Overhang,
        finRatio,
        baseShgc: baseGlassShgc,
      }),
      'roof-clerestory': evaluateFacadeZoneShgc({
        zoneId: 'roof-clerestory',
        title: 'Clerestory & Atap Ganda',
        orientationLabel: 'Zenit / Cerobong Atas',
        azimuthDeg: 0,
        signedLatDeg: signedLat,
        solarPos,
        overhangRatio,
        finRatio: finRatio * 0.6,
        baseShgc: baseGlassShgc,
      }),
    };
  }, [signedLat, solarPos, overhangRatio, finRatio, baseGlassShgc]);

  const activeZoneId = hoveredZoneId ?? pinnedZoneId;
  const activeZoneMetrics = activeZoneId ? facadeMetrics[activeZoneId] : null;
  const avgShgcReductionPct = Math.round(
    (facadeMetrics['east-l2'].shgcReductionPct +
      facadeMetrics['east-l1'].shgcReductionPct +
      facadeMetrics['west-l2'].shgcReductionPct +
      facadeMetrics['west-l1'].shgcReductionPct) /
      4
  );
  const avgEffectiveShgc =
    (facadeMetrics['east-l2'].effectiveShgc +
      facadeMetrics['east-l1'].effectiveShgc +
      facadeMetrics['west-l2'].effectiveShgc +
      facadeMetrics['west-l1'].effectiveShgc) /
    4;

  useEffect(() => {
    if (!onPassiveShadingChange) return;
    const timer = window.setTimeout(() => {
      onPassiveShadingChange({
        signedLat,
        overhangRatio,
        finRatio,
        avgShgcReductionPct,
        baseGlassShgc,
        siteName: siteClimate?.locationName || 'Semarang, Indonesia',
      });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [
    onPassiveShadingChange,
    signedLat,
    overhangRatio,
    finRatio,
    avgShgcReductionPct,
    baseGlassShgc,
    siteClimate?.locationName,
  ]);

  const norm = (hour - 6) / 12;
  const elevDeg = Math.max(0, Math.round(solarPos.altitudeDeg));
  const sunX = 120 + norm * 660;
  const sunY = 175 - (Math.max(0, solarPos.altitudeDeg) / 90) * 145;

  const scenarioSolarMult = activePreviewScenario?.solarFactorMultiplier ?? 1.0;
  const scenarioTempDelta = activePreviewScenario?.tempDeltaC ?? 0;

  const solarScale =
    (siteClimate ? Math.min(1.25, Math.max(0.75, siteClimate.avgSolarMj / 18.5)) : 1) *
    scenarioSolarMult;
  const shadingLuxFactor = Math.max(0.62, 1 - overhangRatio * 0.14 - finRatio * 0.08);
  const baseLux = Math.round((Math.sin(norm * Math.PI) * 580 + 90) * solarScale * shadingLuxFactor);
  const luxL2 = Math.round(baseLux * (layers.lux ? 1.05 : 0.35));
  const luxL1 = Math.round(baseLux * (layers.lux ? 0.72 : 0.28));
  const luxCourt = Math.round(baseLux * 1.45);
  const avgLux = Math.round((luxL2 + luxL1 + luxCourt) / 3);

  const ambientBase = (siteClimate ? siteClimate.minTempC + 0.8 : 24.2) + scenarioTempDelta;
  const diurnalSwing =
    (siteClimate
      ? Math.max(1.6, Math.min(4.8, (siteClimate.maxTempC - siteClimate.minTempC) * 0.42))
      : 2.4) * scenarioSolarMult;
  const shadingCoolingBonus = (avgShgcReductionPct / 100) * 1.1;
  const tempIn = (
    ambientBase +
    Math.sin(norm * Math.PI) * diurnalSwing -
    shadingCoolingBonus -
    (layers.wind ? 1.3 : 0) -
    (layers.rain ? 1.1 : 0)
  ).toFixed(1);
  const windSpeed = layers.wind
    ? (0.65 + Math.sin(norm * Math.PI) * 0.35).toFixed(2)
    : '0.15';
  const isComfortable = Number(tempIn) <= 26.2;

  // Dynamic SVG geometry derived from user-defined overhangRatio & finRatio
  const roofOverhangPx = Math.round(overhangRatio * 68); // 0..82px beyond facade walls (x=218 / x=682)
  const eastRoofTipX = 218 - roofOverhangPx;
  const westRoofTipX = 682 + roofOverhangPx;
  const l1CanopyPx = Math.round(overhangRatio * 44);
  const finDepthPx = Math.round(finRatio * 20);
  const overhangMetersLabel = (overhangRatio * 2.0).toFixed(2);

  const toggleLayer = (key: keyof typeof layers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleTogglePinZone = (zoneId: FacadeZoneId) => {
    setPinnedZoneId((prev) => (prev === zoneId ? null : zoneId));
  };

  const getZoneStatusTone = (status: FacadeShadingMetrics['status']) => {
    if (status === 'shaded') return 'text-[#1F5C46] dark:text-[#34D399]';
    if (status === 'partial') return 'text-[#0E7490] dark:text-[#38BDF8]';
    if (status === 'exposed') return 'text-[#9E4A2A] dark:text-[#F09A79]';
    return 'text-[#647068] dark:text-[#8E9B93]';
  };

  const getZoneStrokeColor = (zoneId: FacadeZoneId) => {
    const m = facadeMetrics[zoneId];
    if (activeZoneId === zoneId) return '#1F5C46';
    if (m.status === 'exposed') return '#9E4A2A';
    if (m.status === 'partial') return '#C98A2C';
    return '#1F5C46';
  };

  return (
    <section className="space-y-6 pt-4">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFDDD6] dark:border-[#242D28] pb-5">
        <div className="space-y-1">
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Simulator Desain Pasif Arsitektur Tropis
          </p>
          <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#171B18] dark:text-[#EEF1EF] tracking-tight">
            Potongan Iklim Tropis Interaktif
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-data text-[#515C55] dark:text-[#A4B0A9]">
            <span className="font-semibold text-[#1F5C46] dark:text-[#34D399]">{timeLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              {siteClimate ? `${siteClimate.locationName} · ` : ''}
              {activeMonth.dateLabel} ({latAbs.toFixed(1)}° {hemisphere === 'S' ? 'LS' : 'LU'})
            </span>
            {activePreviewScenario && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                  Skenario: {activePreviewScenario.name}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {isComfortable ? 'Nyaman tropis' : 'Cenderung hangat — aktifkan ventilasi'}
            </span>
          </div>

          <button
            type="button"
            disabled={exportingCsv}
            onClick={() => void handleExportSimulatorCsv()}
            className="no-print px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {exportingCsv ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1F5C46] dark:text-[#34D399]" />
                <span>Menyiapkan CSV...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                <span>Ekspor CSV Iklim</span>
                {!isSignedIn && (
                  <Lock className="w-3 h-3 text-[#647068] dark:text-[#8E9B93]" aria-hidden="true" />
                )}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Google Maps Site Geocoding & Climate Metadata Search Bar */}
      <PassiveSiteSearchBar
        activeClimate={siteClimate}
        onSiteClimateFetched={handleSiteClimateFetched}
        onOpenLabWithClimate={onOpenLabWithClimate}
      />

      {/* Climate Scenarios Manager (Save up to 3 site scenarios & run directly in OTTV) */}
      {onSaveClimateScenario && onDeleteClimateScenario && onSeedDefaultScenarios && (
        <ClimateScenarioManager
          scenarios={climateScenarios}
          activePreviewId={activeScenarioPreviewId}
          siteClimate={siteClimate}
          pinCoords={mapPinPos}
          onSelectPreview={setActiveScenarioPreviewId}
          onSaveScenario={onSaveClimateScenario}
          onDeleteScenario={onDeleteClimateScenario}
          onSeedDefaults={onSeedDefaultScenarios}
          onRunInOttv={onRunScenarioInOttv}
        />
      )}

      {/* Interactive Google Maps Historical Monthly Temperature Heatmap (Urban Heat Island) */}
      <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 sm:p-7 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              <Flame className="w-4 h-4 text-[#B85D38] dark:text-[#F09A79] shrink-0" />
              <span>Peta Simulator Heat Island (UHI) — Suhu Rata-Rata Historis Bulanan</span>
            </div>
            <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
              Overlay gradasi suhu radial lembut (sejuk ke panas) berbasis data historis bulanan sekitar tapak untuk mendeteksi kantong Urban Heat Island sebelum finalisasi strategi selubung.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUhiMapOpen((v) => !v)}
            className="px-3.5 py-2 rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] bg-[#F7F5F0] dark:bg-[#0D110F] hover:border-[#1E5643] dark:hover:border-[#34D399] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span>{uhiMapOpen ? 'Sembunyikan Peta UHI' : 'Tampilkan Peta UHI'}</span>
            {uhiMapOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {uhiMapOpen && (
          <SiteMapPicker
            pinPosition={mapPinPos}
            popupMetrics={
              siteClimate
                ? {
                    locationTitle: siteClimate.locationName,
                    sniCity: siteClimate.matchedSniCity,
                    tempDisplay: `${siteClimate.avgTempC.toFixed(1)} °C`,
                    humidityDisplay: `RH ${Math.round(siteClimate.avgHumidityPct)}%`,
                    solarDisplay: `${siteClimate.avgSolarMj.toFixed(1)} MJ/m²`,
                  }
                : {
                    locationTitle: 'Semarang (Default)',
                    sniCity: 'Semarang',
                    tempDisplay: '28.2 °C',
                    humidityDisplay: 'RH 76%',
                    solarDisplay: '18.5 MJ/m²',
                  }
            }
            loadingClimate={loadingMapClimate}
            onSelectPin={handleMapPinSelected}
            defaultHeatmapEnabled={true}
            externalMonthIndex={monthIndex}
            onActiveMonthChange={setMonthIndex}
            onApplyToLab={onOpenLabWithClimate ? () => void handleApplyPinToLab() : undefined}
          />
        )}
      </div>

      {/* 4 Framed Climate Telemetry Mini-Cards with Tropical Thermal Comfort Mini-Bars */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Natural Daylight Lux */}
        {(() => {
          const luxPct = Math.min(100, Math.max(8, Math.round((avgLux / 650) * 100)));
          const luxOptimal = avgLux >= 250 && avgLux <= 550;
          const luxGlare = avgLux > 550;
          return (
            <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-3.5 sm:p-5 shadow-sm hover:shadow-md hover:border-[#CFC7B8] dark:hover:border-[#324039] transition-all flex flex-col justify-between gap-2.5 sm:gap-3">
              <div className="flex items-start justify-between gap-1.5">
                <p className="text-[11px] sm:text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] leading-snug">
                  Pencahayaan Alami
                </p>
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#242D28] flex items-center justify-center text-[#C98A2C] shrink-0">
                  <SunMedium className="w-3.5 h-3.5" />
                </span>
              </div>
              <div>
                <p className="font-mono-data tabular-nums text-lg sm:text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {avgLux}{' '}
                  <span className="text-[11px] sm:text-xs font-normal text-[#647068] dark:text-[#8E9B93]">Lux</span>
                </p>
                <div className="mt-3 space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-[#ECE7DD] dark:bg-[#222B26] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        luxGlare
                          ? 'bg-[#B85D38]'
                          : luxOptimal
                          ? 'bg-[#1E5643] dark:bg-[#34D399]'
                          : 'bg-[#C98A2C]'
                      }`}
                      style={{ width: `${luxPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span
                      className={
                        luxGlare
                          ? 'text-[#B85D38] dark:text-[#F09A79] font-medium'
                          : luxOptimal
                          ? 'text-[#1E5643] dark:text-[#34D399] font-medium'
                          : 'text-[#647068] dark:text-[#8E9B93]'
                      }
                    >
                      {luxGlare
                        ? 'Potensi silau'
                        : luxOptimal
                        ? 'Optimal SNI 300–500 Lx'
                        : 'Cahaya teduh'}
                    </span>
                    <span className="font-mono-data text-[#647068] dark:text-[#8E9B93]">
                      {luxPct}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Card 2: Real-Time Facade SHGC Reduction */}
        {(() => {
          const shgcPct = Math.min(100, Math.max(6, avgShgcReductionPct));
          const shgcStrong = avgShgcReductionPct >= 35;
          return (
            <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-3.5 sm:p-5 shadow-sm hover:shadow-md hover:border-[#CFC7B8] dark:hover:border-[#324039] transition-all flex flex-col justify-between gap-2.5 sm:gap-3">
              <div className="flex items-start justify-between gap-1.5">
                <p className="text-[11px] sm:text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] leading-snug">
                  Reduksi SHGC
                </p>
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-[#EDF5F1] dark:bg-[#152821] border border-[#D4E6DD] dark:border-[#254438] flex items-center justify-center text-[#1E5643] dark:text-[#34D399] shrink-0">
                  <Sun className="w-3.5 h-3.5" />
                </span>
              </div>
              <div>
                <p className="font-mono-data tabular-nums text-lg sm:text-2xl font-semibold text-[#1E5643] dark:text-[#34D399]">
                  −{avgShgcReductionPct}%
                  <span className="hidden sm:inline text-xs font-normal text-[#647068] dark:text-[#8E9B93] ml-1.5">
                    (Eff {avgEffectiveShgc.toFixed(2)})
                  </span>
                </p>
                <div className="mt-3 space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-[#ECE7DD] dark:bg-[#222B26] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        shgcStrong
                          ? 'bg-[#1E5643] dark:bg-[#34D399]'
                          : 'bg-[#B85D38] dark:bg-[#F09A79]'
                      }`}
                      style={{ width: `${shgcPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span
                      className={
                        shgcStrong
                          ? 'text-[#1E5643] dark:text-[#34D399] font-medium'
                          : 'text-[#B85D38] dark:text-[#F09A79] font-medium'
                      }
                    >
                      {shgcStrong ? 'Peneduhan sangat efektif' : 'Perbesar overstek / sirip'}
                    </span>
                    <span className="font-mono-data text-[#647068] dark:text-[#8E9B93]">
                      P/H {overhangRatio.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Card 3: Estimated Indoor Operative Temp */}
        {(() => {
          const tempNum = Number(tempIn);
          const tempPct = Math.min(100, Math.max(10, Math.round(((tempNum - 21) / 11) * 100)));
          const tempWarm = tempNum > 26.2;
          return (
            <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-3.5 sm:p-5 shadow-sm hover:shadow-md hover:border-[#CFC7B8] dark:hover:border-[#324039] transition-all flex flex-col justify-between gap-2.5 sm:gap-3">
              <div className="flex items-start justify-between gap-1.5">
                <p className="text-[11px] sm:text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] leading-snug">
                  Suhu Ruang
                </p>
                <span
                  className={`w-6 h-6 sm:w-7 sm:h-7 rounded-xl border flex items-center justify-center shrink-0 ${
                    tempWarm
                      ? 'bg-[#FDF3EE] dark:bg-[#2B1B15] border-[#EED3C6] dark:border-[#533024] text-[#B85D38] dark:text-[#F09A79]'
                      : 'bg-[#EDF5F1] dark:bg-[#152821] border-[#D4E6DD] dark:border-[#254438] text-[#1E5643] dark:text-[#34D399]'
                  }`}
                >
                  <Thermometer className="w-3.5 h-3.5" />
                </span>
              </div>
              <div>
                <p
                  className={`font-mono-data tabular-nums text-lg sm:text-2xl font-semibold ${
                    tempWarm
                      ? 'text-[#B85D38] dark:text-[#F09A79]'
                      : 'text-[#171B18] dark:text-[#EEF1EF]'
                  }`}
                >
                  {tempIn} °C
                  <span className="hidden sm:inline text-xs font-normal text-[#647068] dark:text-[#8E9B93] ml-1.5">
                    (α {elevDeg}°)
                  </span>
                </p>
                <div className="mt-3 space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-[#ECE7DD] dark:bg-[#222B26] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        tempWarm
                          ? 'bg-[#B85D38] dark:bg-[#F09A79]'
                          : 'bg-[#1E5643] dark:bg-[#34D399]'
                      }`}
                      style={{ width: `${tempPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span
                      className={
                        tempWarm
                          ? 'text-[#B85D38] dark:text-[#F09A79] font-medium'
                          : 'text-[#1E5643] dark:text-[#34D399] font-medium'
                      }
                    >
                      {tempWarm ? 'Hangat (> 26.2 °C)' : 'Zona nyaman tropis'}
                    </span>
                    <span className="font-mono-data text-[#647068] dark:text-[#8E9B93]">
                      SNI ≤26.2°
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Card 4: Cross Ventilation Airflow */}
        {(() => {
          const windNum = Number(windSpeed);
          const windPct = Math.min(100, Math.max(12, Math.round((windNum / 1.1) * 100)));
          const windActive = layers.wind && windNum >= 0.5;
          return (
            <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-3.5 sm:p-5 shadow-sm hover:shadow-md hover:border-[#CFC7B8] dark:hover:border-[#324039] transition-all flex flex-col justify-between gap-2.5 sm:gap-3">
              <div className="flex items-start justify-between gap-1.5">
                <p className="text-[11px] sm:text-xs font-medium text-[#515C55] dark:text-[#A4B0A9] leading-snug">
                  Ventilasi Silang
                </p>
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-[#EEF6F9] dark:bg-[#10242C] border border-[#CFE4EC] dark:border-[#1E4454] flex items-center justify-center text-[#0E7490] dark:text-[#38BDF8] shrink-0">
                  <Wind className="w-3.5 h-3.5" />
                </span>
              </div>
              <div>
                <p className="font-mono-data tabular-nums text-lg sm:text-2xl font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                  {windSpeed}{' '}
                  <span className="text-[11px] sm:text-xs font-normal text-[#647068] dark:text-[#8E9B93]">m/s</span>
                </p>
                <div className="mt-3 space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-[#ECE7DD] dark:bg-[#222B26] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        windActive
                          ? 'bg-[#0E7490] dark:bg-[#38BDF8]'
                          : 'bg-[#B85D38] dark:bg-[#F09A79]'
                      }`}
                      style={{ width: `${windPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span
                      className={
                        windActive
                          ? 'text-[#0E7490] dark:text-[#38BDF8] font-medium'
                          : 'text-[#B85D38] dark:text-[#F09A79] font-medium'
                      }
                    >
                      {windActive ? 'Pendinginan fisiologis aktif' : 'Aliran udara rendah'}
                    </span>
                    <span className="font-mono-data text-[#647068] dark:text-[#8E9B93]">
                      0.5–1.0 m/s
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Recharts 12-Month Historical Temperature Profile + Dynamic Tropical Comfort Legend + CSV Export */}
      <PassiveMonthlyTempChart
        lat={mapPinPos.lat}
        lng={mapPinPos.lng}
        locationName={siteClimate?.locationName || 'Semarang (Default)'}
        sniCity={siteClimate?.matchedSniCity || 'Semarang'}
        selectedMonthIndex={monthIndex}
        onSelectMonthIndex={setMonthIndex}
        activeScenario={activePreviewScenario}
        onArchiveLoaded={handleArchiveLoaded}
        onExportCsv={() => void handleExportSimulatorCsv()}
        exportingCsv={exportingCsv}
      />

      {/* Interactive SVG Section Canvas with Facade SHGC Overlay Tooltips */}
      <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#171B18] dark:text-[#EEF1EF] font-medium">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Visualisasi Fasad &amp; Peneduh — Arahkan kursor atau klik zona fasad untuk inspeksi reduksi SHGC</span>
          </div>
          <span className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Overstek {overhangMetersLabel} m (P/H {overhangRatio.toFixed(2)}) · Sirip Pf/W {finRatio.toFixed(2)} · SHGC dasar {baseGlassShgc.toFixed(2)}
          </span>
        </div>

        <div className="relative">
          <div className="relative w-full">
            <svg
              viewBox="0 0 900 420"
              className="w-full h-auto block rounded-xl"
              role="img"
              aria-label="Diagram potongan bangunan tropis interaktif dengan perangkat peneduh dinamis dan tooltip efektivitas reduksi SHGC"
              onClick={() => setPinnedZoneId(null)}
            >
              {/* Sky & Ground */}
              <rect
                x="0"
                y="0"
                width="900"
                height="340"
                rx="10"
                fill={layers.rain ? '#DCE4EC' : '#F4F7F6'}
              />
              <rect x="0" y="340" width="900" height="80" fill="#E6E2D8" />
              <line x1="40" y1="340" x2="860" y2="340" stroke="#78716C" strokeWidth="2" />

              {/* Sun Path & Rays */}
              {layers.sun && (
                <g>
                  <path
                    d="M120,175 Q450,-115 780,175"
                    fill="none"
                    stroke="#C98A2C"
                    strokeWidth="1.2"
                    strokeDasharray="5 5"
                    opacity="0.55"
                  />
                  <circle cx={sunX} cy={sunY} r="25" fill="#E6A23C" opacity="0.22" />
                  <circle cx={sunX} cy={sunY} r="14" fill="#D98A1C" />
                  <line
                    x1={sunX}
                    y1={sunY + 18}
                    x2="290"
                    y2="178"
                    stroke="#D98A1C"
                    strokeWidth="1.6"
                    strokeDasharray="6 4"
                    opacity="0.8"
                  />
                  <line
                    x1={sunX}
                    y1={sunY + 18}
                    x2="450"
                    y2="150"
                    stroke="#D98A1C"
                    strokeWidth="1.6"
                    strokeDasharray="6 4"
                    opacity="0.8"
                  />
                  <line
                    x1={sunX}
                    y1={sunY + 18}
                    x2="610"
                    y2="178"
                    stroke="#D98A1C"
                    strokeWidth="1.6"
                    strokeDasharray="6 4"
                    opacity="0.8"
                  />
                </g>
              )}

              {/* Double Tropical Roof (Dynamic Overhang Projection) + Interactive Clerestory */}
              <polygon
                points={`${eastRoofTipX},194 405,134 405,152 218,194`}
                fill="#1F5C46"
                opacity="0.18"
                stroke="#1F5C46"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <polygon
                points={`${westRoofTipX},194 495,134 495,152 682,194`}
                fill="#1F5C46"
                opacity="0.18"
                stroke="#1F5C46"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <g
                role="button"
                tabIndex={0}
                aria-label={`Inspeksi reduksi SHGC Clerestory dan atap ganda: −${Math.round(facadeMetrics['roof-clerestory'].shgcReductionPct)}%`}
                className="cursor-pointer outline-none"
                onMouseEnter={() => setHoveredZoneId('roof-clerestory')}
                onMouseLeave={() => setHoveredZoneId(null)}
                onFocus={() => setHoveredZoneId('roof-clerestory')}
                onBlur={() => setHoveredZoneId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleTogglePinZone('roof-clerestory');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleTogglePinZone('roof-clerestory');
                  }
                }}
              >
                <polygon
                  points="392,126 450,104 508,126"
                  fill="#1F5C46"
                  opacity={activeZoneId === 'roof-clerestory' ? 0.36 : 0.24}
                  stroke={getZoneStrokeColor('roof-clerestory')}
                  strokeWidth={activeZoneId === 'roof-clerestory' ? 3 : 2.4}
                  strokeLinejoin="round"
                />
                <rect
                  x="396"
                  y="126"
                  width="108"
                  height="28"
                  rx="4"
                  fill="transparent"
                  stroke={activeZoneId === 'roof-clerestory' ? '#1F5C46' : 'transparent'}
                  strokeDasharray="3 2"
                />
              </g>

              {/* 2-Story Building Envelope */}
              <rect
                x="218"
                y="194"
                width="464"
                height="146"
                fill="#FFFFFF"
                stroke="#171B18"
                strokeWidth="2.1"
              />
              <rect
                x="218"
                y="264"
                width="166"
                height="8"
                fill="#CBD5E1"
                stroke="#171B18"
                strokeWidth="1.2"
              />
              <rect
                x="516"
                y="264"
                width="166"
                height="8"
                fill="#CBD5E1"
                stroke="#171B18"
                strokeWidth="1.2"
              />

              {/* Dynamic Intermediate L1 Horizontal Canopies (East & West) */}
              {l1CanopyPx > 3 && (
                <g stroke="#1F5C46" strokeWidth="2.2" fill="#1F5C46" fillOpacity="0.22">
                  <rect x={218 - l1CanopyPx} y="266" width={l1CanopyPx} height="6" rx="1.5" />
                  <rect x="682" y="266" width={l1CanopyPx} height="6" rx="1.5" />
                </g>
              )}

              {/* Dynamic Vertical Shading Louvers / Fins on East & West Facades */}
              {finDepthPx > 1 && (
                <g stroke="#9E4A2A" fill="#9E4A2A" fillOpacity="0.25" strokeWidth="1.8">
                  {/* East L2 & L1 Fins */}
                  <rect x={218 - finDepthPx} y="203" width={finDepthPx} height="52" rx="1.5" />
                  <rect x={218 - finDepthPx} y="276" width={finDepthPx} height="52" rx="1.5" />
                  {/* West L2 & L1 Fins */}
                  <rect x="682" y="203" width={finDepthPx} height="52" rx="1.5" />
                  <rect x="682" y="276" width={finDepthPx} height="52" rx="1.5" />
                </g>
              )}

              {/* Inner Vegetated Courtyard */}
              <rect
                x="384"
                y="194"
                width="132"
                height="146"
                fill="#E8F3EE"
                opacity="0.6"
                stroke="#1F5C46"
                strokeWidth="1.3"
                strokeDasharray="5 4"
              />
              <line x1="450" y1="338" x2="450" y2="292" stroke="#78421B" strokeWidth="4" />
              <circle cx="450" cy="282" r="20" fill="#1F5C46" opacity="0.78" />
              <circle cx="436" cy="290" r="14" fill="#2F8564" opacity="0.7" />
              <circle cx="464" cy="290" r="14" fill="#174836" opacity="0.7" />

              {/* Daylight Cones & Lux Sensors */}
              {layers.lux && (
                <g pointerEvents="none">
                  <polygon points="222,202 365,202 340,264 222,264" fill="#FDE68A" opacity="0.34" />
                  <polygon points="222,272 355,272 330,336 222,336" fill="#FDE68A" opacity="0.28" />
                  <polygon points="535,202 678,202 678,264 560,264" fill="#FDE68A" opacity="0.34" />
                  <polygon points="545,272 678,272 678,336 570,336" fill="#FDE68A" opacity="0.28" />
                  <polygon points="400,152 500,152 520,336 380,336" fill="#FEF3C7" opacity="0.38" />
                  <g fontFamily="JetBrains Mono" fontSize="10" fontWeight="600">
                    <rect x="246" y="218" width="84" height="22" rx="5" fill="#171B18" opacity="0.9" />
                    <text x="288" y="233" textAnchor="middle" fill="#6EE7B7">
                      Lt.2: {luxL2} Lx
                    </text>
                    <rect x="246" y="290" width="84" height="22" rx="5" fill="#171B18" opacity="0.9" />
                    <text x="288" y="305" textAnchor="middle" fill="#6EE7B7">
                      Lt.1: {luxL1} Lx
                    </text>
                    <rect x="402" y="220" width="96" height="22" rx="5" fill="#1F5C46" />
                    <text x="450" y="235" textAnchor="middle" fill="#FFFFFF">
                      Taman: {luxCourt} Lx
                    </text>
                  </g>
                </g>
              )}

              {/* Cross & Stack Ventilation */}
              {layers.wind && (
                <g fill="none" stroke="#0E7490" strokeLinecap="round" pointerEvents="none">
                  <path
                    d="M90,295 Q210,285 330,295 T445,260 Q450,210 450,132"
                    strokeWidth="2.5"
                    strokeDasharray="8 6"
                  />
                  <path
                    d="M90,235 Q240,220 400,230 T780,225"
                    strokeWidth="2.1"
                    strokeDasharray="7 6"
                    opacity="0.85"
                  />
                  <path
                    d="M90,322 Q290,312 450,318 T790,310"
                    strokeWidth="1.9"
                    strokeDasharray="6 6"
                    opacity="0.7"
                  />
                  <polygon points="450,122 444,134 456,134" fill="#0E7490" stroke="none" />
                  <polygon points="792,225 780,219 780,231" fill="#0E7490" stroke="none" />
                </g>
              )}

              {/* Rainwater Harvesting */}
              {layers.rain && (
                <g pointerEvents="none">
                  <g stroke="#2563EB" strokeWidth="1.5" strokeDasharray="4 6" opacity="0.75">
                    <line x1="210" y1="60" x2="180" y2="175" />
                    <line x1="340" y1="50" x2="310" y2="165" />
                    <line x1="560" y1="50" x2="530" y2="165" />
                    <line x1="710" y1="60" x2="680" y2="175" />
                  </g>
                  <path d="M174,194 L174,368 L225,368" fill="none" stroke="#2563EB" strokeWidth="2.8" />
                  <rect
                    x="225"
                    y="352"
                    width="112"
                    height="32"
                    rx="6"
                    fill="#DBEAFE"
                    stroke="#2563EB"
                    strokeWidth="1.4"
                  />
                  <text
                    x="281"
                    y="372"
                    textAnchor="middle"
                    fontFamily="JetBrains Mono"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="#1D4ED8"
                  >
                    Tangki RWH 8 m³
                  </text>
                </g>
              )}

              {/* Interactive Facade Glazing & Shading Hotspots with Live Cast Shadow Visualization */}
              {(
                [
                  { id: 'east-l2' as const, x: 204, y: 200, w: 30, h: 58, side: 'east' as const },
                  { id: 'east-l1' as const, x: 204, y: 273, w: 30, h: 58, side: 'east' as const },
                  { id: 'west-l2' as const, x: 666, y: 200, w: 30, h: 58, side: 'west' as const },
                  { id: 'west-l1' as const, x: 666, y: 273, w: 30, h: 58, side: 'west' as const },
                ]
              ).map((z) => {
                const m = facadeMetrics[z.id];
                const isSelected = activeZoneId === z.id;
                const shadowH = Math.round((m.beamShadedPct / 100) * (z.h - 4));
                const badgeX = z.side === 'east' ? z.x - 10 : z.x + z.w + 10;
                const badgeAnchor = z.side === 'east' ? 'end' : 'start';
                const glassX = z.side === 'east' ? 215 : 679;

                return (
                  <g
                    key={z.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${m.title}: reduksi SHGC ${Math.round(m.shgcReductionPct)}%, SHGC efektif ${m.effectiveShgc.toFixed(2)}`}
                    className="cursor-pointer outline-none"
                    onMouseEnter={() => setHoveredZoneId(z.id)}
                    onMouseLeave={() => setHoveredZoneId(null)}
                    onFocus={() => setHoveredZoneId(z.id)}
                    onBlur={() => setHoveredZoneId(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleTogglePinZone(z.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleTogglePinZone(z.id);
                      }
                    }}
                  >
                    {/* Glazing Strip */}
                    <rect
                      x={glassX}
                      y={z.y + 2}
                      width="6"
                      height={z.h - 4}
                      fill="#38BDF8"
                      fillOpacity="0.55"
                    />
                    {/* Real-time Cast Shadow Overlay over Glazing */}
                    {shadowH > 0 && (
                      <rect
                        x={glassX}
                        y={z.y + 2}
                        width="6"
                        height={shadowH}
                        fill="#1F5C46"
                        fillOpacity="0.72"
                      />
                    )}
                    {/* Interactive Hitbox & Active Focus Ring */}
                    <rect
                      x={z.x - 8}
                      y={z.y - 2}
                      width={z.w + 16}
                      height={z.h + 4}
                      rx="5"
                      fill={isSelected ? 'rgba(31, 92, 70, 0.14)' : 'rgba(255,255,255,0.01)'}
                      stroke={getZoneStrokeColor(z.id)}
                      strokeWidth={isSelected ? 2 : 1.1}
                      strokeDasharray={isSelected ? undefined : '3 3'}
                      strokeOpacity={isSelected ? 1 : 0.65}
                    />
                    {/* Inline Live SHGC Reduction Callout */}
                    <text
                      x={badgeX}
                      y={z.y + z.h / 2 - 2}
                      textAnchor={badgeAnchor}
                      fontFamily="JetBrains Mono"
                      fontSize="9.5"
                      fontWeight="700"
                      fill={
                        m.status === 'exposed'
                          ? '#9E4A2A'
                          : m.status === 'partial'
                          ? '#0E7490'
                          : '#1F5C46'
                      }
                    >
                      −{Math.round(m.shgcReductionPct)}% SHGC
                    </text>
                    <text
                      x={badgeX}
                      y={z.y + z.h / 2 + 10}
                      textAnchor={badgeAnchor}
                      fontFamily="JetBrains Mono"
                      fontSize="8.5"
                      fill="#515C55"
                    >
                      Eff {m.effectiveShgc.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {/* Architectural Annotations */}
              <g fontFamily="JetBrains Mono" fontSize="9.5" fill="#465B53" pointerEvents="none">
                <text
                  x={Math.max(84, eastRoofTipX)}
                  y="184"
                  textAnchor="middle"
                  fontWeight="600"
                  fill="#1F5C46"
                >
                  Overstek {overhangMetersLabel} m
                </text>
                <text x="450" y="96" textAnchor="middle" fontWeight="600" fill="#0E7490">
                  Ventilasi Cerobong Atas (Clerestory)
                </text>
                <text x="450" y="365" textAnchor="middle" fontWeight="600" fill="#171B18">
                  Halaman Dalam · Ventilasi Silang &amp; Pencahayaan Alami
                </text>
                <text x="72" y="332" fontWeight="600">
                  Timur
                </text>
                <text x="795" y="332" fontWeight="600">
                  Barat
                </text>
              </g>
            </svg>

            {/* Interactive SVG Overlay Tooltip (Real-Time Shading Effectiveness / SHGC Reduction) */}
            {activeZoneMetrics && activeZoneId && (
              <div
                role="tooltip"
                style={{
                  left:
                    ZONE_ANCHOR_POS[activeZoneId].preferSide === 'right'
                      ? `${ZONE_ANCHOR_POS[activeZoneId].leftPct + 5}%`
                      : ZONE_ANCHOR_POS[activeZoneId].preferSide === 'left'
                      ? `${ZONE_ANCHOR_POS[activeZoneId].leftPct - 5}%`
                      : '50%',
                  top:
                    ZONE_ANCHOR_POS[activeZoneId].preferSide === 'bottom'
                      ? '36%'
                      : `${Math.min(54, Math.max(10, ZONE_ANCHOR_POS[activeZoneId].topPct - 18))}%`,
                  transform:
                    ZONE_ANCHOR_POS[activeZoneId].preferSide === 'left'
                      ? 'translateX(-100%)'
                      : ZONE_ANCHOR_POS[activeZoneId].preferSide === 'bottom'
                      ? 'translateX(-50%)'
                      : 'none',
                }}
                className="mt-3 sm:mt-0 sm:absolute sm:z-30 w-full sm:w-[315px] max-sm:!static max-sm:!transform-none rounded-xl border border-[#D8D5CD] dark:border-[#2A352F] bg-white/98 dark:bg-[#141A17]/98 shadow-lg p-3.5 text-left space-y-2.5 pointer-events-auto"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                      {activeZoneMetrics.title}
                    </p>
                    <p className={`text-[11px] font-medium ${getZoneStatusTone(activeZoneMetrics.status)}`}>
                      {activeZoneMetrics.statusLabel}
                    </p>
                  </div>
                  {pinnedZoneId && (
                    <button
                      type="button"
                      aria-label="Tutup tooltip fasad"
                      onClick={() => setPinnedZoneId(null)}
                      className="p-0.5 text-[#647068] hover:text-[#171B18] dark:hover:text-[#EEF1EF] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Primary SHGC Reduction Telemetry */}
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] font-mono-data tabular-nums">
                  <div>
                    <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                      Reduksi SHGC
                    </span>
                    <span className="text-sm font-semibold text-[#1F5C46] dark:text-[#34D399]">
                      −{activeZoneMetrics.shgcReductionPct.toFixed(1)}%
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                      SHGC Efektif
                    </span>
                    <span className="text-sm font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                      {activeZoneMetrics.effectiveShgc.toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                      SCeff SNI
                    </span>
                    <span className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {activeZoneMetrics.scEffEstimate.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Shading Geometry & Solar Angles */}
                <div className="space-y-1 text-[11px] font-mono-data tabular-nums text-[#515C55] dark:text-[#A4B0A9]">
                  <div className="flex justify-between gap-2">
                    <span>Overstek (P/H)</span>
                    <span className="text-[#171B18] dark:text-[#EEF1EF]">
                      {activeZoneMetrics.effectiveOverhangRatio.toFixed(2)} ({activeZoneMetrics.overhangMeters.toFixed(2)} m · VSA {Math.round(activeZoneMetrics.overhangCutOffDeg)}°)
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Sirip Vertikal (Pf/W)</span>
                    <span className="text-[#171B18] dark:text-[#EEF1EF]">
                      {activeZoneMetrics.finRatio.toFixed(2)} ({activeZoneMetrics.finMeters.toFixed(2)} m · HSA ±{Math.round(activeZoneMetrics.finCutOffDeg)}°)
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Sudut Surya ({timeLabel})</span>
                    <span className="text-[#171B18] dark:text-[#EEF1EF]">
                      {activeZoneMetrics.vsaDeg !== null && activeZoneMetrics.hsaDeg !== null
                        ? `VSA ${Math.round(activeZoneMetrics.vsaDeg)}° · HSA ${activeZoneMetrics.hsaDeg >= 0 ? '+' : ''}${Math.round(activeZoneMetrics.hsaDeg)}°`
                        : 'Radiasi difus langit'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Area Terbayang · Tahunan</span>
                    <span className="font-semibold text-[#1F5C46] dark:text-[#34D399]">
                      {activeZoneMetrics.beamShadedPct}% · {activeZoneMetrics.annualShadingPct}%/thn
                    </span>
                  </div>
                </div>

                <p className="text-[11px] leading-snug text-[#424D46] dark:text-[#B4C0B9] pt-1.5 border-t border-[#ECEAE3] dark:border-[#222B26]">
                  {activeZoneMetrics.tip}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* User-Defined Shading Device Geometry Controls (Synchronized with SVG & D3 Sun-Path) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-3.5 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26]">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="sim-overhang" className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                Overstek Horizontal (P/H)
              </label>
              <span className="font-mono-data tabular-nums text-[11px] font-semibold text-[#1F5C46] dark:text-[#34D399]">
                {overhangRatio.toFixed(2)} · {overhangMetersLabel} m
              </span>
            </div>
            <input
              id="sim-overhang"
              type="range"
              min={0}
              max={1.2}
              step={0.05}
              value={overhangRatio}
              onChange={(e) => setOverhangRatio(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="sim-fin" className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                Sirip Vertikal / Kisi (Pf/W)
              </label>
              <span className="font-mono-data tabular-nums text-[11px] font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                {finRatio.toFixed(2)} · {(finRatio * 1.6).toFixed(2)} m
              </span>
            </div>
            <input
              id="sim-fin"
              type="range"
              min={0}
              max={1.2}
              step={0.05}
              value={finRatio}
              onChange={(e) => setFinRatio(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="sim-shgc" className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                SHGC Kaca Dasar
              </label>
              <span className="font-mono-data tabular-nums text-[11px] font-semibold text-[#9E4A2A] dark:text-[#F09A79]">
                {baseGlassShgc.toFixed(2)} → Eff {avgEffectiveShgc.toFixed(2)}
              </span>
            </div>
            <input
              id="sim-shgc"
              type="range"
              min={0.25}
              max={0.82}
              step={0.01}
              value={baseGlassShgc}
              onChange={(e) => setBaseGlassShgc(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>
        </div>

        {/* Time Slider & Interactive Layer Controls */}
        <div className="space-y-4">
          <div>
            <div className="flex justify-between text-xs font-mono-data text-[#647068] dark:text-[#8E9B93] mb-1.5">
              <span>06:00 (Timur)</span>
              <span>12:00 (Zenit)</span>
              <span>18:00 (Barat)</span>
            </div>
            <input
              type="range"
              min={6}
              max={18}
              step={0.5}
              value={hour}
              onChange={(e) => setHour(Number(e.target.value))}
              aria-label="Waktu simulasi matahari"
              className="w-full cursor-pointer"
            />
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <button
              type="button"
              onClick={() => toggleLayer('sun')}
              className={`px-3.5 py-2 rounded-lg border inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                layers.sun
                  ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#6EE7B7]'
                  : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#515C55] dark:text-[#A4B0A9]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Radiasi Matahari</span>
            </button>
            <button
              type="button"
              onClick={() => toggleLayer('wind')}
              className={`px-3.5 py-2 rounded-lg border inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                layers.wind
                  ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#6EE7B7]'
                  : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#515C55] dark:text-[#A4B0A9]'
              }`}
            >
              <Wind className="w-3.5 h-3.5" />
              <span>Ventilasi Silang &amp; Stack</span>
            </button>
            <button
              type="button"
              onClick={() => toggleLayer('lux')}
              className={`px-3.5 py-2 rounded-lg border inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                layers.lux
                  ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#6EE7B7]'
                  : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#515C55] dark:text-[#A4B0A9]'
              }`}
            >
              <SunMedium className="w-3.5 h-3.5" />
              <span>Sensor Lux</span>
            </button>
            <button
              type="button"
              onClick={() => toggleLayer('rain')}
              className={`px-3.5 py-2 rounded-lg border inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                layers.rain
                  ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#6EE7B7]'
                  : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#515C55] dark:text-[#A4B0A9]'
              }`}
            >
              <CloudRain className="w-3.5 h-3.5" />
              <span>Pemanenan Air Hujan</span>
            </button>
          </div>
        </div>
      </div>

      {/* D3 Annual Tropical Solar Path & Facade Shading Angle Visualizer (0°–10° Latitude) */}
      <TropicalSolarPathD3
        hour={hour}
        onChangeHour={setHour}
        latAbs={latAbs}
        hemisphere={hemisphere}
        monthIndex={monthIndex}
        onChangeLatAbs={setLatAbs}
        onChangeHemisphere={setHemisphere}
        onChangeMonthIndex={setMonthIndex}
        overhangRatio={overhangRatio}
        onChangeOverhangRatio={setOverhangRatio}
        finRatio={finRatio}
        onChangeFinRatio={setFinRatio}
      />

      {/* Performance-Based Opening Configuration Simulator (Ventilation & Thermal Comfort) */}
      <OpeningVentilationSimulator />
    </section>
  );
};
