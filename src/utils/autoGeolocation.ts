import { findNearestSniCity } from '../data/sniCityCoords';
import {
  buildClimateGuidance,
  fetchOpenMeteoClimate,
  findDirectSniCityMatch,
  type SiteClimateSummary,
} from './siteClimateFetcher';

export interface ReverseGeocodeResult {
  city: string;
  adminRegion: string;
  country: string;
  formattedAddress: string;
}

const SESSION_GEO_CACHE_KEY = 'jj_auto_geo_climate_v1';

/**
 * Format latitude & longitude into crisp architectural coordinate notation:
 * e.g. (-6.24, 106.80) -> "6.24°S, 106.80°E"
 */
export function formatCoordPair(lat: number, lng: number): string {
  const latDir = lat < 0 ? 'S' : 'N';
  const lngDir = lng < 0 ? 'W' : 'E';
  return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lng).toFixed(2)}°${lngDir}`;
}

/**
 * Format banner display label: e.g. "Jakarta Selatan, Indonesia"
 */
export function formatLocationHeadline(climate: SiteClimateSummary | null): string {
  if (!climate) return 'Semarang, Indonesia';
  const loc = climate.locationName?.trim() || climate.matchedSniCity || 'Semarang';
  const country = climate.country?.trim();
  if (!country) return loc;
  if (loc.toLowerCase().includes(country.toLowerCase())) return loc;
  return `${loc}, ${country}`;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Free no-API-key reverse geocoding (BigDataCloud primary, OpenStreetMap Nominatim fallback)
 */
export async function reverseGeocodeCoords(
  lat: number,
  lng: number
): Promise<ReverseGeocodeResult> {
  // 1. Primary: BigDataCloud Free Client Reverse Geocode (fast, CORS-friendly, Indonesian locality support)
  try {
    const bdc = await fetchJsonWithTimeout<{
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
      localityInfo?: {
        administrative?: { name?: string; adminLevel?: number }[];
      };
    }>(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(
        5
      )}&longitude=${lng.toFixed(5)}&localityLanguage=id`,
      5000
    );

    const adminList = bdc.localityInfo?.administrative || [];
    const regencyOrCity =
      adminList.find((a) => a.adminLevel === 5 || a.adminLevel === 6)?.name ||
      bdc.city ||
      bdc.locality ||
      '';
    const cityClean = (regencyOrCity || bdc.principalSubdivision || '').trim();
    const adminClean = (bdc.principalSubdivision || '').trim();
    const countryClean = (bdc.countryName || '').trim();

    if (cityClean) {
      return {
        city: cityClean,
        adminRegion: adminClean,
        country: countryClean || 'Indonesia',
        formattedAddress: [cityClean, adminClean, countryClean].filter(Boolean).join(', '),
      };
    }
  } catch {
    // Fall through to Nominatim
  }

  // 2. Secondary: OpenStreetMap Nominatim Reverse Geocode
  try {
    const nom = await fetchJsonWithTimeout<{
      display_name?: string;
      address?: {
        city?: string;
        town?: string;
        county?: string;
        municipality?: string;
        city_district?: string;
        state?: string;
        country?: string;
      };
    }>(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(
        5
      )}&lon=${lng.toFixed(5)}&accept-language=id`,
      5500
    );
    const addr = nom.address || {};
    const cityClean = (
      addr.city ||
      addr.municipality ||
      addr.county ||
      addr.town ||
      addr.city_district ||
      addr.state ||
      ''
    ).trim();
    const adminClean = (addr.state || '').trim();
    const countryClean = (addr.country || '').trim();
    if (cityClean) {
      return {
        city: cityClean,
        adminRegion: adminClean,
        country: countryClean,
        formattedAddress: nom.display_name || [cityClean, adminClean, countryClean].filter(Boolean).join(', '),
      };
    }
  } catch {
    // Fall through to nearest SNI city coordinates
  }

  const nearest = findNearestSniCity(lat, lng);
  return {
    city: nearest.city,
    adminRegion: nearest.province,
    country: nearest.distanceKm <= 250 ? 'Indonesia' : '',
    formattedAddress: `${nearest.city}, ${nearest.province}`,
  };
}

/**
 * Automatic IP Geolocation fallback when browser GPS/Geolocation is denied or unavailable
 */
async function fetchIpGeolocation(): Promise<{
  lat: number;
  lng: number;
  city: string;
  region: string;
  country: string;
} | null> {
  // 1. Primary: ipwho.is (HTTPS, CORS-friendly, no API key required)
  try {
    const data = await fetchJsonWithTimeout<{
      success?: boolean;
      latitude?: number;
      longitude?: number;
      city?: string;
      region?: string;
      country?: string;
    }>('https://ipwho.is/', 5000);
    if (
      data.success !== false &&
      typeof data.latitude === 'number' &&
      typeof data.longitude === 'number' &&
      Number.isFinite(data.latitude) &&
      Number.isFinite(data.longitude)
    ) {
      return {
        lat: data.latitude,
        lng: data.longitude,
        city: (data.city || '').trim(),
        region: (data.region || '').trim(),
        country: (data.country || '').trim(),
      };
    }
  } catch {
    // Try secondary IP provider
  }

  // 2. Secondary: ipapi.co/json/
  try {
    const data = await fetchJsonWithTimeout<{
      latitude?: number;
      longitude?: number;
      city?: string;
      region?: string;
      country_name?: string;
      error?: boolean;
    }>('https://ipapi.co/json/', 5000);
    if (
      !data.error &&
      typeof data.latitude === 'number' &&
      typeof data.longitude === 'number' &&
      Number.isFinite(data.latitude) &&
      Number.isFinite(data.longitude)
    ) {
      return {
        lat: data.latitude,
        lng: data.longitude,
        city: (data.city || '').trim(),
        region: (data.region || '').trim(),
        country: (data.country_name || '').trim(),
      };
    }
  } catch {
    // Both IP providers failed
  }

  return null;
}

function buildClimateFallbackSummary(params: {
  lat: number;
  lng: number;
  city: string;
  adminRegion: string;
  country: string;
  formattedAddress?: string;
  source: 'gps' | 'ip';
}): SiteClimateSummary {
  const nearest = findNearestSniCity(params.lat, params.lng);
  const direct =
    findDirectSniCityMatch(params.city) || findDirectSniCityMatch(params.adminRegion);
  const matchedSniCity = direct || nearest.city;
  const avgTempC = 28.4;
  const maxTempC = 32.2;
  const minTempC = 24.6;
  const avgHumidityPct = 78;
  const avgSolarMj = 18.6;
  return {
    locationName: params.city || nearest.city,
    formattedAddress: params.formattedAddress || `${params.city || nearest.city}, ${params.country || 'Indonesia'}`,
    adminRegion: params.adminRegion || nearest.province,
    country: params.country || (nearest.distanceKm <= 250 ? 'Indonesia' : ''),
    latitude: params.lat,
    longitude: params.lng,
    avgTempC,
    maxTempC,
    minTempC,
    avgHumidityPct,
    avgSolarMj,
    deltaTFrom25: Math.max(0, maxTempC - 25),
    matchedSniCity,
    nearestDistanceKm: nearest.distanceKm,
    guidance: buildClimateGuidance(avgTempC, maxTempC, avgHumidityPct, avgSolarMj),
    source: params.source,
  };
}

function requestBrowserCoordinates(timeoutMs = 7000): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const hardTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs + 500);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(hardTimer);
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(hardTimer);
        resolve(null);
      },
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 5 * 60 * 1000,
      }
    );
  });
}

export function loadCachedAutoGeoClimate(): SiteClimateSummary | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SiteClimateSummary;
    if (
      parsed &&
      typeof parsed.latitude === 'number' &&
      typeof parsed.longitude === 'number' &&
      typeof parsed.matchedSniCity === 'string'
    ) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function saveCachedAutoGeoClimate(summary: SiteClimateSummary): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_GEO_CACHE_KEY, JSON.stringify(summary));
  } catch {
    // ignore
  }
}

/**
 * Full automatic device geolocation pipeline:
 * 1) Browser Geolocation API + Free Reverse Geocode (BigDataCloud / Nominatim) + Open-Meteo Climate
 * 2) Automatic IP Geolocation fallback (ipwho.is / ipapi.co) if browser permission is denied or unavailable
 * Returns SiteClimateSummary ready to drive OTTV / RTTV / IKE automatically.
 */
export async function detectAutoSiteClimate(forceRefresh = false): Promise<SiteClimateSummary | null> {
  if (!forceRefresh) {
    const cached = loadCachedAutoGeoClimate();
    if (cached) return cached;
  }

  // Step 1: Browser native geolocation
  const gpsCoords = await requestBrowserCoordinates(6500);
  if (gpsCoords) {
    const geo = await reverseGeocodeCoords(gpsCoords.lat, gpsCoords.lng);
    try {
      const climate = await fetchOpenMeteoClimate({
        lat: gpsCoords.lat,
        lng: gpsCoords.lng,
        locationName: geo.city,
        formattedAddress: geo.formattedAddress,
        localityHint: geo.city,
        adminRegion: geo.adminRegion,
        country: geo.country,
        source: 'gps',
      });
      saveCachedAutoGeoClimate(climate);
      return climate;
    } catch {
      const fallback = buildClimateFallbackSummary({
        lat: gpsCoords.lat,
        lng: gpsCoords.lng,
        city: geo.city,
        adminRegion: geo.adminRegion,
        country: geo.country,
        formattedAddress: geo.formattedAddress,
        source: 'gps',
      });
      saveCachedAutoGeoClimate(fallback);
      return fallback;
    }
  }

  // Step 2: IP Geolocation automatic fallback
  const ipGeo = await fetchIpGeolocation();
  if (ipGeo) {
    let city = ipGeo.city;
    let adminRegion = ipGeo.region;
    let country = ipGeo.country;
    let formattedAddress = [city, adminRegion, country].filter(Boolean).join(', ');

    if (!city) {
      const rev = await reverseGeocodeCoords(ipGeo.lat, ipGeo.lng);
      city = rev.city;
      adminRegion = rev.adminRegion;
      country = rev.country;
      formattedAddress = rev.formattedAddress;
    }

    try {
      const climate = await fetchOpenMeteoClimate({
        lat: ipGeo.lat,
        lng: ipGeo.lng,
        locationName: city,
        formattedAddress,
        localityHint: city,
        adminRegion,
        country,
        source: 'ip',
      });
      saveCachedAutoGeoClimate(climate);
      return climate;
    } catch {
      const fallback = buildClimateFallbackSummary({
        lat: ipGeo.lat,
        lng: ipGeo.lng,
        city,
        adminRegion,
        country,
        formattedAddress,
        source: 'ip',
      });
      saveCachedAutoGeoClimate(fallback);
      return fallback;
    }
  }

  return null;
}
