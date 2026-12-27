import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  useApiLoadingStatus,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowUpRight,
  Check,
  Crosshair,
  Download,
  Droplets,
  Loader2,
  MapPin,
  Mountain,
  Search,
  Sun,
  Thermometer,
  X,
} from 'lucide-react';
import { SNI_CITIES } from '../data/sniData';
import { exportSiteClimateToCsv } from '../utils/exportClimateCsv';
import {
  fetchOpenMeteoClimate,
  shortClimateGuidance,
  type SiteClimateSummary,
} from '../utils/siteClimateFetcher';

interface PassiveSiteSearchBarProps {
  activeClimate: SiteClimateSummary | null;
  onSiteClimateFetched: (climate: SiteClimateSummary) => void;
  onOpenLabWithClimate?: (module: 'ottv' | 'rttv', climate: SiteClimateSummary) => void;
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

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

function extractAddressMeta(components?: google.maps.places.AddressComponent[]) {
  let localityHint: string | undefined;
  let adminHint: string | undefined;
  let countryHint: string | undefined;

  for (const comp of components || []) {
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

  return { localityHint, adminHint, countryHint };
}

function formatElevationZone(elevationM?: number): string {
  if (typeof elevationM !== 'number' || !Number.isFinite(elevationM)) return '—';
  const rounded = Math.round(elevationM);
  if (rounded >= 600) return `${rounded} m dpl · Dataran Tinggi`;
  if (rounded >= 200) return `${rounded} m dpl · Perbukitan`;
  return `${rounded} m dpl · Dataran Rendah`;
}

/**
 * Inner Google Maps Places API (New) autocomplete & geocoding search bar.
 * Uses AutocompleteSuggestion + AutocompleteSessionToken + Place.fetchFields / Place.searchByText
 * (Zero legacy google.maps.Geocoder or PlacesService, zero CORS fetch).
 */
const InnerPlacesSearchBar: React.FC<PassiveSiteSearchBarProps> = ({
  activeClimate,
  onSiteClimateFetched,
  onOpenLabWithClimate,
}) => {
  const placesLib = useMapsLibrary('places');
  const apiStatus = useApiLoadingStatus();

  const [inputValue, setInputValue] = useState(activeClimate?.locationName || '');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [fetchingSite, setFetchingSite] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const containerRef = useRef<HTMLFormElement | null>(null);
  const latestQueryRef = useRef('');

  // Sync displayed search input when site climate is updated from another tab (e.g., Lab OTTV/RTTV)
  useEffect(() => {
    if (activeClimate?.locationName) {
      setInputValue(activeClimate.locationName);
    }
  }, [activeClimate?.latitude, activeClimate?.longitude, activeClimate?.locationName]);

  // Close autocomplete dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
    setDropdownOpen(false);
  }, []);

  // Debounced Places API (New) AutocompleteSuggestion requests with session token
  useEffect(() => {
    const trimmed = inputValue.trim();
    latestQueryRef.current = trimmed;

    if (!placesLib || trimmed.length < 2) {
      setSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }

    const timer = window.setTimeout(() => {
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!AutocompleteSuggestion || !AutocompleteSessionToken) return;

      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setLoadingSuggestions(true);
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (latestQueryRef.current !== trimmed) return;
          setSuggestions(res?.suggestions || []);
        })
        .catch((err: unknown) => {
          if (isQuotaError(err)) {
            dispatchQuotaExceeded();
          }
          if (latestQueryRef.current === trimmed) {
            setSuggestions([]);
          }
        })
        .finally(() => {
          if (latestQueryRef.current === trimmed) {
            setLoadingSuggestions(false);
          }
        });
    }, 240);

    return () => window.clearTimeout(timer);
  }, [placesLib, inputValue]);

  const resolvePlaceAndFetchClimate = useCallback(
    async (place: google.maps.places.Place) => {
      setFetchingSite(true);
      setErrorMsg(null);
      try {
        await place.fetchFields({
          fields: ['location', 'displayName', 'formattedAddress', 'addressComponents'],
        });

        const loc = place.location;
        if (!loc) {
          setErrorMsg('Koordinat lokasi tidak ditemukan untuk alamat ini.');
          return;
        }

        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        const { localityHint, adminHint, countryHint } = extractAddressMeta(
          place.addressComponents
        );

        const climate = await fetchOpenMeteoClimate({
          lat,
          lng,
          locationName: place.displayName || localityHint,
          formattedAddress: place.formattedAddress || undefined,
          localityHint,
          adminRegion: adminHint,
          country: countryHint,
          source: 'search',
        });

        setInputValue(climate.locationName);
        onSiteClimateFetched(climate);
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          dispatchQuotaExceeded();
          setErrorMsg('Kuota Google Maps Platform tercapai. Coba lagi nanti.');
        } else {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Gagal melakukan geocoding dan mengambil metadata iklim tapak.'
          );
        }
      } finally {
        setFetchingSite(false);
        resetSession();
      }
    },
    [onSiteClimateFetched, resetSession]
  );

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    const prediction = suggestion.placePrediction;
    if (!prediction) return;
    setDropdownOpen(false);
    const place = prediction.toPlace();
    await resolvePlaceAndFetchClimate(place);
  };

  /**
   * Direct form submit geocoding via Places API (New) `Place.searchByText`
   * (zero legacy google.maps.Geocoder; also accepts direct "lat, lng" input).
   */
  const handleSubmitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputValue.trim();
    if (!q) return;

    setDropdownOpen(false);
    setErrorMsg(null);

    // Support direct coordinate entry e.g. "-7.0512, 110.4381"
    const coordMatch = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lng = Number(coordMatch[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        setFetchingSite(true);
        try {
          const climate = await fetchOpenMeteoClimate({
            lat,
            lng,
            source: 'search',
          });
          setInputValue(climate.locationName);
          onSiteClimateFetched(climate);
        } catch (err: unknown) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal mengambil data iklim untuk koordinat ini.'
          );
        } finally {
          setFetchingSite(false);
        }
        return;
      }
    }

    // If autocomplete suggestions are already present, resolve the top prediction
    if (suggestions[0]?.placePrediction) {
      await handleSelectSuggestion(suggestions[0]);
      return;
    }

    if (!placesLib?.Place?.searchByText) {
      setErrorMsg('Layanan pencarian Google Maps sedang dimuat. Silakan coba sesaat lagi.');
      return;
    }

    setFetchingSite(true);
    try {
      const response = await placesLib.Place.searchByText({
        textQuery: q,
        fields: ['location', 'displayName', 'formattedAddress', 'addressComponents'],
        maxResultCount: 1,
      });

      const firstPlace = response?.places?.[0];
      if (!firstPlace || !firstPlace.location) {
        setErrorMsg(`Lokasi "${q}" tidak ditemukan. Coba nama kota, kampus, atau alamat lebih spesifik.`);
        return;
      }

      const loc = firstPlace.location;
      const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
      const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
      const { localityHint, adminHint, countryHint } = extractAddressMeta(
        firstPlace.addressComponents
      );

      const climate = await fetchOpenMeteoClimate({
        lat,
        lng,
        locationName: firstPlace.displayName || localityHint || q,
        formattedAddress: firstPlace.formattedAddress || undefined,
        localityHint,
        adminRegion: adminHint,
        country: countryHint,
        source: 'search',
      });

      setInputValue(climate.locationName);
      onSiteClimateFetched(climate);
      resetSession();
    } catch (err: unknown) {
      if (isQuotaError(err)) {
        dispatchQuotaExceeded();
        setErrorMsg('Kuota Google Maps Platform tercapai.');
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal mencari koordinat lokasi proyek.'
        );
      }
    } finally {
      setFetchingSite(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Peramban Anda tidak mendukung deteksi GPS otomatis.');
      return;
    }
    setLocatingGps(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let placeName: string | undefined;
        let formattedAddress: string | undefined;
        let localityHint: string | undefined;
        let adminHint: string | undefined;
        let countryHint: string | undefined;

        try {
          if (placesLib?.Place?.searchNearby) {
            const nearby = await placesLib.Place.searchNearby({
              fields: ['displayName', 'formattedAddress', 'addressComponents'],
              locationRestriction: { center: { lat, lng }, radius: 1500 },
              maxResultCount: 1,
            });
            const p = nearby?.places?.[0];
            if (p) {
              placeName = p.displayName || undefined;
              formattedAddress = p.formattedAddress || undefined;
              const meta = extractAddressMeta(p.addressComponents);
              localityHint = meta.localityHint;
              adminHint = meta.adminHint;
              countryHint = meta.countryHint;
            }
          }
        } catch (err: unknown) {
          if (isQuotaError(err)) {
            dispatchQuotaExceeded();
          }
        }

        try {
          const climate = await fetchOpenMeteoClimate({
            lat,
            lng,
            locationName: placeName,
            formattedAddress,
            localityHint,
            adminRegion: adminHint,
            country: countryHint,
            source: 'search',
          });
          setInputValue(climate.locationName);
          onSiteClimateFetched(climate);
        } catch (err: unknown) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal mengambil data iklim lokasi GPS.'
          );
        } finally {
          setLocatingGps(false);
        }
      },
      () => {
        setLocatingGps(false);
        setErrorMsg('Izin lokasi GPS ditolak. Gunakan pencarian Google Maps di atas.');
      },
      { enableHighAccuracy: false, timeout: 9000 }
    );
  };

  const matchedSniMeta = useMemo(() => {
    if (!activeClimate) return null;
    return SNI_CITIES.find((c) => c.city === activeClimate.matchedSniCity) || SNI_CITIES[0];
  }, [activeClimate]);

  const handleExportCsv = async () => {
    if (!activeClimate || exportingCsv) return;
    setExportingCsv(true);
    setErrorMsg(null);
    setCsvFeedback(null);
    try {
      const res = await exportSiteClimateToCsv(activeClimate, 'metric');
      setCsvFeedback(
        res.includedMonthlyArchive
          ? `Diunduh: ${res.fileName} · metadata + suhu 12 bulan ${res.archiveYear} + SF SNI`
          : `Diunduh: ${res.fileName}`
      );
      window.setTimeout(() => setCsvFeedback(null), 5000);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengekspor data iklim tapak ke CSV.'
      );
    } finally {
      setExportingCsv(false);
    }
  };

  const isMapsReady = apiStatus === APILoadingStatus.LOADED && Boolean(placesLib);

  return (
    <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            <MapPin className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399] shrink-0" />
            <span>Pencarian Lokasi Tapak</span>
          </div>
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Cari alamat proyek, kampus, atau masukkan koordinat untuk menyelaraskan lintang matahari simulator serta mengisi otomatis parameter kota SNI 6389:2020 untuk OTTV &amp; RTTV.
          </p>
        </div>

        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locatingGps || fetchingSite}
          className="px-2 sm:px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1F5C46] dark:hover:border-[#34D399] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          {locatingGps ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1F5C46] dark:text-[#34D399]" />
          ) : (
            <Crosshair className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
          )}
          <span>Lokasi Saya</span>
        </button>
      </div>

      {/* Google Maps Places Autocomplete Search Bar */}
      <form onSubmit={handleSubmitSearch} className="relative" ref={containerRef}>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#737F78] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={inputValue}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setInputValue(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Cari lokasi tapak via Google Maps..."
              aria-label="Cari alamat atau lokasi tapak proyek dengan Google Maps"
              autoComplete="off"
              className="w-full pl-10 pr-9 py-2.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs sm:text-sm text-[#171B18] dark:text-[#EEF1EF] placeholder:text-[#7E8A83] focus:outline-none focus:border-[#1F5C46] dark:focus:border-[#34D399]"
            />
            {inputValue && (
              <button
                type="button"
                onClick={() => {
                  setInputValue('');
                  resetSession();
                }}
                aria-label="Bersihkan kolom pencarian lokasi"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#737F78] hover:text-[#171B18] dark:hover:text-[#EEF1EF] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Autocomplete Dropdown Suggestions */}
            {dropdownOpen && (suggestions.length > 0 || loadingSuggestions) && (
              <div
                role="listbox"
                aria-label="Saran lokasi Google Maps"
                className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] shadow-lg overflow-hidden"
              >
                {loadingSuggestions && suggestions.length === 0 ? (
                  <div className="px-3.5 py-2.5 text-xs text-[#647068] dark:text-[#8E9B93] flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1F5C46] dark:text-[#34D399]" />
                    <span>Mencari saran lokasi Google Maps...</span>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#ECEAE3] dark:divide-[#202924] max-h-60 overflow-y-auto">
                    {suggestions.map((suggestion, idx) => {
                      const mainText =
                        suggestion.placePrediction?.mainText?.text ||
                        suggestion.placePrediction?.text?.text ||
                        '';
                      const secondaryText =
                        suggestion.placePrediction?.secondaryText?.text || '';
                      return (
                        <li key={suggestion.placePrediction?.placeId || idx}>
                          <button
                            type="button"
                            onClick={() => void handleSelectSuggestion(suggestion)}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-[#F7F6F3] dark:hover:bg-[#1A221E] transition-colors flex items-start gap-2.5 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399] shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] truncate">
                                {mainText}
                              </p>
                              {secondaryText && (
                                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate">
                                  {secondaryText}
                                </p>
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={fetchingSite || !inputValue.trim() || (!isMapsReady && !inputValue.includes(','))}
            className="px-4 py-2.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-55"
          >
            {fetchingSite ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Mengambil...</span>
              </>
            ) : (
              <>
                <Search className="w-3.5 h-3.5" />
                <span>Ambil Iklim</span>
              </>
            )}
          </button>
        </div>
      </form>

      {errorMsg && (
        <p className="text-xs text-[#9E4A2A] dark:text-[#F09A79]">{errorMsg}</p>
      )}

      {/* Fetched Location Climate Metadata & OTTV/RTTV Sync Bar */}
      {activeClimate && matchedSniMeta && (
        <div className="rounded-lg border border-[#E6E4DD] dark:border-[#222B26] bg-[#F7F6F3] dark:bg-[#0D110F] p-4 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6E4DD] dark:border-[#202924] pb-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] break-words text-left">
                {activeClimate.locationName}
              </p>
              <p className="text-[11px] text-left text-[#647068] dark:text-[#8E9B93] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {activeClimate.formattedAddress && (
                  <span className="break-words">{activeClimate.formattedAddress}</span>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono-data tabular-nums whitespace-nowrap">
                  {activeClimate.latitude.toFixed(4)}°, {activeClimate.longitude.toFixed(4)}°
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  SNI 6389:{' '}
                  <strong className="text-[#1F5C46] dark:text-[#34D399]">
                    {activeClimate.matchedSniCity}
                  </strong>
                </span>
              </p>
            </div>

            <div className="grid grid-cols-2 min-[390px]:grid-cols-3 items-center gap-2 w-full sm:flex sm:w-auto">
              <button
                type="button"
                disabled={exportingCsv}
                onClick={() => void handleExportCsv()}
                className="px-2 sm:px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-[#171B18] dark:text-[#EEF1EF] text-[11px] sm:text-xs font-medium inline-flex sm:flex-none justify-center items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {exportingCsv ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1F5C46] dark:text-[#34D399]" />
                    <span>Menyiapkan...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                    <span>Ekspor CSV</span>
                  </>
                )}
              </button>

              {onOpenLabWithClimate && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenLabWithClimate('ottv', activeClimate)}
                    className="px-2 sm:px-3 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-[11px] sm:text-xs font-medium inline-flex sm:flex-none justify-center items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <span>Pakai di OTTV</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLabWithClimate('rttv', activeClimate)}
                    className="col-span-2 min-[390px]:col-span-1 px-2 sm:px-3 py-1.5 rounded-lg border border-[#1F5C46] dark:border-[#34D399] text-[#1F5C46] dark:text-[#34D399] hover:bg-[#EDF6F2] dark:hover:bg-[#152821] text-[11px] sm:text-xs font-medium inline-flex sm:flex-none justify-center items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <span>Pakai di RTTV</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {csvFeedback && (
            <p className="text-[11px] font-mono-data text-[#1F5C46] dark:text-[#34D399] inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{csvFeedback}</span>
            </p>
          )}

          {/* 4-Column Climate Metadata Telemetry (Tabular Numerals) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-3 text-left">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                <Thermometer className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                <span>Suhu</span>
              </div>
              <p className="font-mono-data tabular-nums text-left text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                <span className="whitespace-nowrap">{activeClimate.avgTempC.toFixed(1)} °C</span>
                <span className="block text-[11px] font-normal text-[#647068] dark:text-[#8E9B93]">
                  <span className="whitespace-nowrap">maks {activeClimate.maxTempC.toFixed(1)} °C</span> · <span className="whitespace-nowrap">ΔT {activeClimate.deltaTFrom25.toFixed(1)} K</span>
                </span>
              </p>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                <Droplets className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                <span>Kelembapan</span>
              </div>
              <p className="font-mono-data tabular-nums text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                {Math.round(activeClimate.avgHumidityPct)}%
              </p>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                <Sun className="w-3.5 h-3.5 text-[#C98A2C] dark:text-[#FBBF24]" />
                <span>Radiasi Surya</span>
              </div>
              <p className="font-mono-data tabular-nums text-left text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                <span className="whitespace-nowrap">{activeClimate.avgSolarMj.toFixed(1)} MJ/m²</span>
                <span className="block text-[11px] font-normal text-[#647068] dark:text-[#8E9B93]">
                  <span className="whitespace-nowrap">SF B {matchedSniMeta.W}</span> · <span className="whitespace-nowrap">Atap {matchedSniMeta.roof} W/m²</span>
                </span>
              </p>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[#647068] dark:text-[#8E9B93]">
                <Mountain className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                <span>Elevasi</span>
              </div>
              <p className="font-mono-data tabular-nums text-left text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                {formatElevationZone(activeClimate.elevationM).split(' · ').map((part, idx) => (
                  <span key={part} className={idx === 0 ? 'whitespace-nowrap' : 'block text-[11px] font-normal text-[#647068] dark:text-[#8E9B93]'}>
                    {part}
                  </span>
                ))}
              </p>
            </div>
          </div>

          <p className="text-[11.5px] text-left leading-relaxed text-[#424D46] dark:text-[#B4C0B9] pt-2 border-t border-[#E6E4DD] dark:border-[#202924]">
            {shortClimateGuidance(activeClimate)}
            {Math.abs(activeClimate.latitude) > 10 && (
              <span className="text-[#647068] dark:text-[#8E9B93]">
                {' '}
 · Diagram surya dibatasi 10,0°.
              </span>
            )}
          </p>
        </div>
      )}
    </div>
  );
};

export const PassiveSiteSearchBar: React.FC<PassiveSiteSearchBarProps> = (props) => {
  if (!MAPS_API_KEY) {
    return null;
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      language="id"
      region="ID"
      libraries={['places', 'marker']}
    >
      <InnerPlacesSearchBar {...props} />
    </APIProvider>
  );
};
