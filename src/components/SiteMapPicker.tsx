import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  ControlPosition,
  InfoWindow,
  Map as GoogleMap,
  MapControl,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { ArrowRight, Crosshair, Flame, Layers, Loader2, MapPin, Maximize2, Navigation } from 'lucide-react';
import {
  buildThermalMonthSlice,
  fetchHistoricalThermalGrid,
  type HistoricalThermalGrid,
  type ThermalMonthSelection,
} from '../utils/historicalThermalGrid';
import type { UnitSystem } from '../utils/units';
import {
  TemperatureHeatmapLegendBar,
  TemperatureHeatmapOverlay,
} from './TemperatureHeatmapOverlay';

export interface SitePinSelection {
  lat: number;
  lng: number;
  placeName?: string;
  formattedAddress?: string;
  localityHint?: string;
  adminHint?: string;
  countryHint?: string;
  source: 'map-click' | 'marker-drag' | 'place-search' | 'geolocation';
}

export interface SitePinPopupMetrics {
  locationTitle: string;
  sniCity: string;
  tempDisplay: string;
  humidityDisplay: string;
  solarDisplay: string;
}

interface SiteMapPickerProps {
  pinPosition: { lat: number; lng: number };
  popupMetrics: SitePinPopupMetrics | null;
  loadingClimate: boolean;
  onSelectPin: (selection: SitePinSelection) => void;
  unitSystem?: UnitSystem;
  defaultHeatmapEnabled?: boolean;
  externalMonthIndex?: number;
  compareMode?: boolean;
  activeSlot?: 'A' | 'B';
  onChangeActiveSlot?: (slot: 'A' | 'B') => void;
  pinBPosition?: { lat: number; lng: number } | null;
  popupMetricsB?: SitePinPopupMetrics | null;
  loadingClimateB?: boolean;
  onSelectPinB?: (selection: SitePinSelection) => void;
  onApplyToLab?: () => void;
  onActiveMonthChange?: (monthIndex: number) => void;
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

function isQuotaError(err: unknown): boolean {
  const raw =
    typeof err === 'string'
      ? err
      : err instanceof Error
      ? `${err.name} ${err.message}`
      : JSON.stringify(err ?? '');
  const upper = raw.toUpperCase();
  return (
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('QUOTA')
  );
}

function dispatchQuotaExceeded() {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

/**
 * Imperatively mounted PlaceAutocompleteElement (Places API New).
 * Avoids React Web Component prop stringification issues (CF8) and legacy Autocomplete.
 */
const SitePlaceSearchControl: React.FC<{
  onPlaceChosen: (sel: SitePinSelection) => void;
}> = ({ onPlaceChosen }) => {
  const map = useMap();
  const placesLibrary = useMapsLibrary('places');
  const containerRef = useRef<HTMLDivElement>(null);
  const onPlaceChosenRef = useRef(onPlaceChosen);
  onPlaceChosenRef.current = onPlaceChosen;

  useEffect(() => {
    if (!map || !placesLibrary || !containerRef.current) return;

    const AutocompleteCtor = (
      placesLibrary as unknown as {
        PlaceAutocompleteElement?: new (opts?: Record<string, unknown>) => HTMLElement & {
          locationBias?: unknown;
        };
      }
    ).PlaceAutocompleteElement;

    if (!AutocompleteCtor) return;

    const autocomplete = new AutocompleteCtor();
    autocomplete.style.width = '100%';
    // Jangan pakai min-width tetap: di HP wadahnya sempit, elemen yang lebih
    // lebar dari wadah meluber ke kanan dan menutupi kontrol lapisan peta.
    autocomplete.style.minWidth = '0';
    autocomplete.style.maxWidth = '100%';
    // Elemen Places mengikuti color-scheme halaman; paksa terang agar tidak
    // tampil sebagai bilah hitam di atas peta terang.
    autocomplete.style.colorScheme = 'light';

    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(autocomplete);

    const handleSelect = (event: Event) => {
      const placeEvent = event as unknown as {
        placePrediction?: {
          toPlace: () => google.maps.places.Place;
        };
      };
      const prediction = placeEvent.placePrediction;
      if (!prediction) return;

      const place = prediction.toPlace();
      void place
        .fetchFields({
          fields: ['location', 'viewport', 'displayName', 'formattedAddress', 'addressComponents'],
        })
        .then(() => {
          const loc = place.location;
          if (!loc) return;
          const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
          const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);

          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else {
            map.panTo({ lat, lng });
            map.setZoom(14);
          }

          let localityHint: string | undefined;
          let adminHint: string | undefined;
          let countryHint: string | undefined;

          const components = place.addressComponents || [];
          for (const comp of components) {
            const types = comp.types || [];
            if (!localityHint && (types.includes('locality') || types.includes('administrative_area_level_2'))) {
              localityHint = comp.longText || comp.shortText || undefined;
            }
            if (!adminHint && types.includes('administrative_area_level_1')) {
              adminHint = comp.longText || comp.shortText || undefined;
            }
            if (!countryHint && types.includes('country')) {
              countryHint = comp.longText || comp.shortText || undefined;
            }
          }

          onPlaceChosenRef.current({
            lat,
            lng,
            placeName: place.displayName || undefined,
            formattedAddress: place.formattedAddress || undefined,
            localityHint,
            adminHint,
            countryHint,
            source: 'place-search',
          });
        })
        .catch((err: unknown) => {
          if (isQuotaError(err)) {
            dispatchQuotaExceeded();
          }
        });
    };

    autocomplete.addEventListener('gmp-select', handleSelect);
    return () => {
      autocomplete.removeEventListener('gmp-select', handleSelect);
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [map, placesLibrary]);

  return (
    <div className="m-2 sm:m-2.5 w-[148px] min-[420px]:w-[180px] sm:w-[300px] rounded-xl bg-white/95 shadow-md border border-[#E4DFD5] p-1 [color-scheme:light]">
      <div ref={containerRef} className="w-full" />
    </div>
  );
};

const InnerMapCanvas: React.FC<SiteMapPickerProps> = ({
  pinPosition,
  popupMetrics,
  loadingClimate,
  onSelectPin,
  unitSystem = 'metric',
  defaultHeatmapEnabled = false,
  externalMonthIndex,
  compareMode = false,
  activeSlot = 'A',
  onChangeActiveSlot,
  pinBPosition = null,
  popupMetricsB = null,
  loadingClimateB = false,
  onSelectPinB,
  onApplyToLab,
  onActiveMonthChange,
}) => {
  const map = useMap();
  const placesLibrary = useMapsLibrary('places');
  const loadingStatus = useApiLoadingStatus();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [markerBRef, markerB] = useAdvancedMarkerRef();

  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid' | 'terrain'>('roadmap');
  const [openInfoSlot, setOpenInfoSlot] = useState<'A' | 'B' | null>('A');
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');

  // Historical Monthly Average Temperature & Urban Heat Island (UHI) Heatmap Layer state
  const [heatmapEnabled, setHeatmapEnabled] = useState(defaultHeatmapEnabled);
  const [heatmapMonth, setHeatmapMonth] = useState<ThermalMonthSelection>(
    typeof externalMonthIndex === 'number' ? externalMonthIndex : 'annual'
  );
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.65);
  const [heatmapGrid, setHeatmapGrid] = useState<HistoricalThermalGrid | null>(null);
  const [heatmapLoading, setHeatmapLoading] = useState(false);
  const [heatmapError, setHeatmapError] = useState<string | null>(null);
  const [isPlayingMonths, setIsPlayingMonths] = useState(false);

  // Sync month selector if driven by Passive Simulator month control
  useEffect(() => {
    if (typeof externalMonthIndex === 'number' && externalMonthIndex >= 0 && externalMonthIndex <= 11) {
      setHeatmapMonth(externalMonthIndex);
    }
  }, [externalMonthIndex]);

  // Fetch 12-month historical spatial temperature grid around active site pin when heatmap is active
  const roundedLat = Number(pinPosition.lat.toFixed(2));
  const roundedLng = Number(pinPosition.lng.toFixed(2));
  useEffect(() => {
    if (!heatmapEnabled) return;
    let cancelled = false;
    setHeatmapLoading(true);
    setHeatmapError(null);

    fetchHistoricalThermalGrid(pinPosition.lat, pinPosition.lng)
      .then((grid) => {
        if (!cancelled) {
          setHeatmapGrid(grid);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setHeatmapError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat lapisan suhu historis bulanan.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setHeatmapLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [heatmapEnabled, roundedLat, roundedLng, pinPosition.lat, pinPosition.lng]);

  // Animate across 12 calendar months when playback is toggled
  useEffect(() => {
    if (!isPlayingMonths || !heatmapEnabled) return;
    const timer = window.setInterval(() => {
      setHeatmapMonth((prev) => (prev === 'annual' ? 0 : (prev + 1) % 12));
    }, 950);
    return () => window.clearInterval(timer);
  }, [isPlayingMonths, heatmapEnabled]);

  const activeThermalSlice = useMemo(() => {
    if (!heatmapEnabled || !heatmapGrid) return null;
    return buildThermalMonthSlice(heatmapGrid, heatmapMonth);
  }, [heatmapEnabled, heatmapGrid, heatmapMonth]);

  // Compute full 12-month temperature envelope so the legend needle glides smoothly across Jan-Dec
  const annualSpectrumRange = useMemo(() => {
    if (!heatmapGrid) return null;
    let minC = Infinity;
    let maxC = -Infinity;
    for (let m = 0; m < 12; m += 1) {
      const s = buildThermalMonthSlice(heatmapGrid, m);
      if (s.minTempC < minC) minC = s.minTempC;
      if (s.maxTempC > maxC) maxC = s.maxTempC;
    }
    if (!Number.isFinite(minC) || !Number.isFinite(maxC)) return null;
    return { minC, maxC };
  }, [heatmapGrid]);

  // Keep camera smoothly centered when pinPosition changes externally in single-pin mode
  const prevExternalPosRef = useRef<{ lat: number; lng: number }>(pinPosition);
  useEffect(() => {
    if (!map || compareMode) return;
    const prev = prevExternalPosRef.current;
    const delta = Math.abs(prev.lat - pinPosition.lat) + Math.abs(prev.lng - pinPosition.lng);
    if (delta > 0.0005) {
      map.panTo(pinPosition);
      prevExternalPosRef.current = pinPosition;
    }
  }, [map, pinPosition, compareMode]);

  const handleFitBothPins = useCallback(() => {
    if (!map || !pinBPosition) return;
    const bounds = new google.maps.LatLngBounds();
    bounds.extend(pinPosition);
    bounds.extend(pinBPosition);
    map.fitBounds(bounds, { top: 76, right: 48, bottom: 56, left: 48 });
  }, [map, pinPosition, pinBPosition]);

  // Automatically frame both pins when comparison mode is activated
  const prevCompareRef = useRef(false);
  useEffect(() => {
    if (compareMode && !prevCompareRef.current && map && pinBPosition) {
      handleFitBothPins();
    }
    prevCompareRef.current = compareMode;
  }, [compareMode, map, pinBPosition, handleFitBothPins]);

  /**
   * Resolve nearest place/locality context using Places API (New) JS SDK `Place.searchNearby`
   * (zero legacy Geocoder / PlacesService, zero client CORS issues).
   */
  const enrichPinAndEmit = useCallback(
    async (
      lat: number,
      lng: number,
      source: 'map-click' | 'marker-drag' | 'geolocation',
      targetSlot: 'A' | 'B'
    ) => {
      if (targetSlot === 'A') {
        prevExternalPosRef.current = { lat, lng };
      }
      setOpenInfoSlot(targetSlot);

      let placeName: string | undefined;
      let formattedAddress: string | undefined;
      let localityHint: string | undefined;
      let adminHint: string | undefined;
      let countryHint: string | undefined;

      if (placesLibrary?.Place && typeof placesLibrary.Place.searchNearby === 'function') {
        try {
          const response = await placesLibrary.Place.searchNearby({
            fields: ['displayName', 'formattedAddress', 'addressComponents'],
            locationRestriction: {
              center: { lat, lng },
              radius: 2500,
            },
            maxResultCount: 1,
          });
          const nearest = response?.places?.[0];
          if (nearest) {
            placeName = nearest.displayName || undefined;
            formattedAddress = nearest.formattedAddress || undefined;
            const comps = nearest.addressComponents || [];
            for (const comp of comps) {
              const types = comp.types || [];
              if (
                !localityHint &&
                (types.includes('locality') || types.includes('administrative_area_level_2'))
              ) {
                localityHint = comp.longText || comp.shortText || undefined;
              }
              if (!adminHint && types.includes('administrative_area_level_1')) {
                adminHint = comp.longText || comp.shortText || undefined;
              }
              if (!countryHint && types.includes('country')) {
                countryHint = comp.longText || comp.shortText || undefined;
              }
            }
          }
        } catch (err: unknown) {
          if (isQuotaError(err)) {
            dispatchQuotaExceeded();
          }
        }
      }

      const payload: SitePinSelection = {
        lat,
        lng,
        placeName,
        formattedAddress,
        localityHint,
        adminHint,
        countryHint,
        source,
      };

      if (targetSlot === 'B' && onSelectPinB) {
        onSelectPinB(payload);
      } else {
        onSelectPin(payload);
      }
    },
    [placesLibrary, onSelectPin, onSelectPinB]
  );

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      const latLng = ev.detail.latLng;
      if (!latLng) return;
      const slot = compareMode ? activeSlot : 'A';
      void enrichPinAndEmit(latLng.lat, latLng.lng, 'map-click', slot);
    },
    [enrichPinAndEmit, compareMode, activeSlot]
  );

  const handleMarkerADragEnd = useCallback(
    (ev: google.maps.MapMouseEvent) => {
      const latLng = ev.latLng;
      if (!latLng) return;
      onChangeActiveSlot?.('A');
      void enrichPinAndEmit(latLng.lat(), latLng.lng(), 'marker-drag', 'A');
    },
    [enrichPinAndEmit, onChangeActiveSlot]
  );

  const handleMarkerBDragEnd = useCallback(
    (ev: google.maps.MapMouseEvent) => {
      const latLng = ev.latLng;
      if (!latLng) return;
      onChangeActiveSlot?.('B');
      void enrichPinAndEmit(latLng.lat(), latLng.lng(), 'marker-drag', 'B');
    },
    [enrichPinAndEmit, onChangeActiveSlot]
  );

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGpsError('Browser tidak mendukung geolokasi.');
      return;
    }
    setGpsError('');
    setLocatingGps(true);
    const slot = compareMode ? activeSlot : 'A';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (map) {
          map.panTo({ lat, lng });
          map.setZoom(14);
        }
        void enrichPinAndEmit(lat, lng, 'geolocation', slot);
      },
      () => {
        setLocatingGps(false);
        setGpsError('Izin lokasi ditolak atau tidak tersedia.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  if (loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="h-[340px] w-full rounded-xl border border-[#E7C2B4] dark:border-[#5D3326] bg-[#FDF2EE] dark:bg-[#231815] flex flex-col items-center justify-center p-6 text-center space-y-2">
        <MapPin className="w-6 h-6 text-[#9E4A2A] dark:text-[#F09A79]" />
        <p className="text-xs font-medium text-[#9E4A2A] dark:text-[#F09A79]">
          Peta Google Maps tidak dapat dimuat saat ini.
        </p>
        <p className="text-[11px] text-[#647068] dark:text-[#A4B0A9] max-w-md">
          Anda tetap dapat memasukkan nama kota secara manual pada kolom pencarian di atas untuk mengambil data iklim lokal.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative h-[260px] sm:h-[380px] w-full rounded-2xl overflow-hidden border border-[#E4DFD5] dark:border-[#242D28] bg-[#ECEAE3] dark:bg-[#171E1B]">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={pinPosition}
          defaultZoom={11}
          mapTypeId={mapTypeId}
          gestureHandling="greedy"
          streetViewControl={false}
          fullscreenControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={ATTRIBUTION_IDS}
          onClick={handleMapClick}
          style={{ width: '100%', height: '100%' }}
        >
          {/* Places API (New) Autocomplete Search Box */}
          <MapControl position={ControlPosition.TOP_LEFT}>
            <SitePlaceSearchControl
              onPlaceChosen={(sel) => {
                const slot = compareMode ? activeSlot : 'A';
                if (slot === 'B' && onSelectPinB) {
                  setOpenInfoSlot('B');
                  onSelectPinB(sel);
                } else {
                  prevExternalPosRef.current = { lat: sel.lat, lng: sel.lng };
                  setOpenInfoSlot('A');
                  onSelectPin(sel);
                }
              }}
            />
          </MapControl>

          {/* Compact Map Layer Switcher, Fit Both Pins, & User-Initiated Geolocation */}
          <MapControl position={ControlPosition.TOP_RIGHT}>
            <div className="m-2 sm:m-2.5 flex flex-col sm:flex-row flex-wrap items-end sm:items-center justify-end gap-1.5 max-w-[152px] sm:max-w-none">
              <div className="inline-flex items-center rounded-lg bg-white/95 border border-[#DFDDD6] shadow-md p-0.5 text-[10.5px] sm:text-[11px] font-medium">
                <Layers className="hidden sm:block w-3.5 h-3.5 text-[#515C55] ml-1.5 mr-1 shrink-0" />
                {(
                  [
                    { id: 'roadmap', label: 'Peta' },
                    { id: 'hybrid', label: 'Satelit' },
                    { id: 'terrain', label: 'Kontur' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setMapTypeId(mode.id)}
                    className={`px-1.5 sm:px-2 py-1 rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                      mapTypeId === mode.id
                        ? 'bg-[#1F5C46] text-white'
                        : 'text-[#39433D] hover:bg-[#F2F1EC]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setHeatmapEnabled((prev) => {
                    const next = !prev;
                    if (!next) setIsPlayingMonths(false);
                    return next;
                  });
                }}
                aria-pressed={heatmapEnabled}
                title="Aktifkan lapisan heatmap suhu historis bulanan"
                className={`px-2.5 py-1.5 rounded-lg border shadow-md text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  heatmapEnabled
                    ? 'bg-[#EA580C] border-[#C2410C] text-white'
                    : 'bg-white/95 hover:bg-[#FFF7ED] border-[#DFDDD6] text-[#171B18]'
                }`}
              >
                {heatmapLoading && heatmapEnabled ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Flame
                    className={`w-3.5 h-3.5 ${
                      heatmapEnabled ? 'text-white' : 'text-[#EA580C]'
                    }`}
                  />
                )}
                <span>Heat Island</span>
              </button>

              {compareMode && pinBPosition && (
                <button
                  type="button"
                  onClick={handleFitBothPins}
                  title="Tampilkan kedua pin Tapak A dan B sekaligus"
                  className="px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-[#EDF6F2] border border-[#DFDDD6] shadow-md text-[11px] font-medium text-[#171B18] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[#1F5C46]" />
                  <span>Lihat A &amp; B</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={locatingGps}
                title="Gunakan lokasi GPS saat ini"
                className="px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-[#EDF6F2] border border-[#DFDDD6] shadow-md text-[11px] font-medium text-[#171B18] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {locatingGps ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1F5C46]" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5 text-[#1F5C46]" />
                )}
                <span className="hidden sm:inline">Lokasi Saya</span>
              </button>
            </div>
          </MapControl>

          {/* Modern Deck.gl (with 2D Canvas fallback) Historical Temperature UHI Heatmap Layer */}
          {heatmapEnabled && activeThermalSlice && (
            <TemperatureHeatmapOverlay
              slice={activeThermalSlice}
              opacity={heatmapOpacity}
            />
          )}

          {/* Draggable Site A Pin (Modern AdvancedMarkerElement + Pin glyphText) */}
          <AdvancedMarker
            ref={markerRef}
            position={pinPosition}
            draggable
            onDragEnd={handleMarkerADragEnd}
            onClick={() => {
              onChangeActiveSlot?.('A');
              setOpenInfoSlot((prev) => (prev === 'A' ? null : 'A'));
            }}
            title="Pin Tapak A"
          >
            <Pin
              background="#1F5C46"
              borderColor="#133B2C"
              glyphColor="#FFFFFF"
              glyphText={compareMode ? 'A' : undefined}
              scale={compareMode && activeSlot === 'A' ? 1.2 : 1.1}
            />
          </AdvancedMarker>

          {openInfoSlot === 'A' && marker && (
            <InfoWindow
              anchor={marker}
              onCloseClick={() => setOpenInfoSlot(null)}
              maxWidth={224}
            >
              <div className="p-2.5 space-y-1.5 text-left text-[#171B18] w-[196px] max-w-[68vw] bg-white/95 rounded-2xl">
                <div className="flex items-start gap-2 pr-5">
                  <span className="w-6 h-6 rounded-lg bg-[#1E5643]/12 text-[#1E5643] flex items-center justify-center shrink-0 mt-0.5">
                    <Navigation className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono-data uppercase tracking-wide text-left leading-snug text-[#1E5643] font-semibold">
                      {compareMode ? 'Tapak A · Proyek Terpilih' : 'Tapak Proyek Terpilih'}
                    </p>
                    <p className="text-xs font-semibold leading-snug text-left text-[#171B18]">
                      {popupMetrics?.locationTitle || 'Tapak Proyek Terpilih'}
                    </p>
                    <p className="text-[10.5px] font-mono-data text-left whitespace-nowrap text-[#515C55] mt-0.5">
                      {pinPosition.lat.toFixed(4)}°, {pinPosition.lng.toFixed(4)}°
                    </p>
                  </div>
                </div>

                {loadingClimate ? (
                  <div className="flex items-center gap-1.5 text-[11px] text-[#515C55] pt-2 border-t border-[#E4DFD5]">
                    <Loader2 className="w-3 h-3 animate-spin text-[#1E5643]" />
                    <span>Mengambil suhu &amp; kelembapan...</span>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-[#E4DFD5] space-y-1.5 text-[11px]">
                    {activeThermalSlice && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[#647068]">
                          Suhu · {activeThermalSlice.monthLabel}
                        </span>
                        <span className="font-mono-data font-semibold text-[#B85D38]">
                          {activeThermalSlice.siteTempC.toFixed(1)} °C
                        </span>
                      </div>
                    )}
                    {popupMetrics && (
                      <>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[#647068]">Suhu / RH 14 Hr</span>
                          <span className="font-mono-data font-semibold text-[#171B18]">
                            {popupMetrics.tempDisplay} · {popupMetrics.humidityDisplay}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[#647068]">Acuan SNI 6389</span>
                          <span className="font-medium text-[#1E5643]">
                            {popupMetrics.sniCity}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {onApplyToLab && (
                  <button
                    type="button"
                    onClick={() => onApplyToLab()}
                    className="w-full mt-0.5 px-3 py-1.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] text-white text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Terapkan ke OTTV &amp; RTTV</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </InfoWindow>
          )}

          {/* Draggable Site B Comparison Pin (Modern AdvancedMarkerElement + Pin glyphText) */}
          {compareMode && pinBPosition && (
            <>
              <AdvancedMarker
                ref={markerBRef}
                position={pinBPosition}
                draggable
                onDragEnd={handleMarkerBDragEnd}
                onClick={() => {
                  onChangeActiveSlot?.('B');
                  setOpenInfoSlot((prev) => (prev === 'B' ? null : 'B'));
                }}
                title="Pin Tapak B Pembanding"
              >
                <Pin
                  background="#B45309"
                  borderColor="#78350F"
                  glyphColor="#FFFFFF"
                  glyphText="B"
                  scale={activeSlot === 'B' ? 1.2 : 1.1}
                />
              </AdvancedMarker>

              {openInfoSlot === 'B' && markerB && (
                <InfoWindow
                  anchor={markerB}
                  onCloseClick={() => setOpenInfoSlot(null)}
                  maxWidth={208}
                >
                  <div className="p-2 space-y-1.5 text-left text-[#171B18] w-[184px] max-w-[64vw]">
                    <div className="flex items-start gap-1.5 pr-5">
                      <Navigation className="w-3.5 h-3.5 text-[#B45309] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold leading-snug text-left">
                          Tapak B · {popupMetricsB?.locationTitle || 'Tapak Pembanding'}
                        </p>
                        <p className="text-[10.5px] font-mono text-left whitespace-nowrap text-[#515C55]">
                          {pinBPosition.lat.toFixed(4)}°, {pinBPosition.lng.toFixed(4)}°
                        </p>
                      </div>
                    </div>

                    {loadingClimateB ? (
                      <div className="flex items-center gap-1.5 text-[11px] text-[#515C55] pt-1 border-t border-[#ECEAE3]">
                        <Loader2 className="w-3 h-3 animate-spin text-[#B45309]" />
                        <span>Mengambil iklim pembanding...</span>
                      </div>
                    ) : popupMetricsB ? (
                      <div className="pt-1.5 border-t border-[#ECEAE3] space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[#647068]">Suhu / RH</span>
                          <span className="font-mono font-semibold text-[#171B18]">
                            {popupMetricsB.tempDisplay} · {popupMetricsB.humidityDisplay}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[#647068]">Radiasi</span>
                          <span className="font-mono text-[#9E4A2A] font-medium">
                            {popupMetricsB.solarDisplay}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[#647068]">Acuan SNI</span>
                          <span className="font-medium text-[#B45309]">
                            {popupMetricsB.sniCity}
                          </span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </InfoWindow>
              )}
            </>
          )}
        </GoogleMap>

      </div>

        {/* Bottom-left Active Pin Switcher (Compare Mode) or Interaction Cue */}
        {compareMode ? (
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[#171B18]/92 text-white shadow-md">
            <span className="px-2 text-[10.5px] text-[#C5D0C9] whitespace-nowrap">
              Klik peta untuk memindahkan:
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeActiveSlot?.('A');
                setOpenInfoSlot('A');
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeSlot === 'A'
                  ? 'bg-[#1F5C46] text-white'
                  : 'bg-white/10 text-[#DCE3DE] hover:bg-white/20'
              }`}
            >
              <span className="font-mono-data font-bold">A</span>
              <span>Tapak Utama</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeActiveSlot?.('B');
                setOpenInfoSlot('B');
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeSlot === 'B'
                  ? 'bg-[#B45309] text-white'
                  : 'bg-white/10 text-[#DCE3DE] hover:bg-white/20'
              }`}
            >
              <span className="font-mono-data font-bold">B</span>
              <span>Pembanding</span>
            </button>
          </div>
        ) : (
          <div className="px-3 py-2 rounded-lg bg-[#171B18]/90 text-white text-[11px] font-medium leading-snug text-left">
            Klik peta atau seret pin hijau untuk mengisi otomatis kota, suhu &amp; kelembapan OTTV/RTTV
          </div>
        )}
      {heatmapEnabled && (
        <TemperatureHeatmapLegendBar
          slice={activeThermalSlice}
          loading={heatmapLoading}
          error={heatmapError}
          selectedMonth={heatmapMonth}
          onSelectMonth={(m) => {
            setIsPlayingMonths(false);
            setHeatmapMonth(m);
            if (typeof m === 'number') {
              onActiveMonthChange?.(m);
            }
          }}
          opacity={heatmapOpacity}
          onChangeOpacity={setHeatmapOpacity}
          isPlaying={isPlayingMonths}
          onTogglePlay={() => setIsPlayingMonths((p) => !p)}
          unitSystem={unitSystem}
          spectrumRange={annualSpectrumRange}
        />
      )}

      {gpsError && (
        <p className="text-[11px] text-[#9E4A2A] dark:text-[#F09A79]">{gpsError}</p>
      )}
    </div>
  );
};

export const SiteMapPicker: React.FC<SiteMapPickerProps> = (props) => {
  if (!MAPS_API_KEY) {
    return (
      <div className="h-[220px] w-full rounded-xl border border-dashed border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] flex flex-col items-center justify-center p-6 text-center space-y-2">
        <MapPin className="w-5 h-5 text-[#1F5C46] dark:text-[#34D399]" />
        <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
          Kunci API Google Maps belum terdeteksi pada variabel lingkungan.
        </p>
        <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] max-w-md">
          Pastikan <code className="font-mono-data">VITE_GOOGLE_MAPS_API_KEY</code> telah dikonfigurasi lalu muat ulang server. Pencarian kota manual di atas tetap aktif.
        </p>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      language="id"
      region="ID"
      libraries={['places', 'marker']}
    >
      <InnerMapCanvas {...props} />
    </APIProvider>
  );
};
