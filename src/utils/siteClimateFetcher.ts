import { findNearestSniCity } from '../data/sniCityCoords';
import { SNI_CITIES } from '../data/sniData';

export interface SiteClimateSummary {
  locationName: string;
  formattedAddress?: string;
  adminRegion: string;
  country: string;
  latitude: number;
  longitude: number;
  elevationM?: number;
  avgTempC: number;
  maxTempC: number;
  minTempC: number;
  avgHumidityPct: number;
  avgSolarMj: number;
  deltaTFrom25: number;
  matchedSniCity: string;
  nearestDistanceKm: number;
  guidance: string;
  source: 'pin' | 'search' | 'gps' | 'ip';
}

export function findDirectSniCityMatch(rawName?: string): string | null {
  if (!rawName) return null;
  const clean = rawName.trim().toLowerCase();
  if (!clean) return null;
  const direct = SNI_CITIES.find((c) => {
    const cityLower = c.city.toLowerCase();
    const firstToken = cityLower.split(' ')[0];
    return (
      cityLower === clean ||
      cityLower.includes(clean) ||
      clean.includes(cityLower) ||
      (firstToken.length >= 4 && clean.includes(firstToken))
    );
  });
  return direct ? direct.city : null;
}

export function buildClimateGuidance(
  avgTempC: number,
  avgMax: number,
  avgHumidityPct: number,
  avgSolarMj: number
): string {
  if (avgMax >= 32.5 || avgSolarMj >= 20) {
    return 'Beban radiasi dan suhu puncak tinggi: prioritaskan kaca Low-E ganda (SC ≤ 0,32), peneduh eksternal (overstek/sirip), dan lapisan atap reflektif ber-SRI tinggi (α ≤ 0,35) untuk menekan OTTV dan RTTV.';
  }
  if (avgTempC <= 24.5) {
    return 'Suhu lingkungan relatif sejuk (dataran tinggi): optimalkan ventilasi alami silang dan pencahayaan alami (VLT ≥ 50%) untuk mengurangi beban pencahayaan dan tata udara pada perhitungan IKE.';
  }
  if (avgHumidityPct >= 82) {
    return 'Kelembapan relatif tinggi: pastikan selubung bangunan kedap udara pada zona ber-AC serta kombinasikan insulasi dinding (Uw rendah) untuk mencegah kondensasi dan lonjakan beban laten AC.';
  }
  return 'Iklim tropis lembap moderat: pertahankan WWR ≤ 35% dan gunakan kaca kontrol surya (SC ≤ 0,45) agar OTTV aman di bawah batas SNI.';
}

export function shortClimateGuidance(climate: SiteClimateSummary): string {
  if (climate.maxTempC >= 32.5 || climate.avgSolarMj >= 20) {
    return 'Radiasi tinggi: pakai kaca Low-E, peneduh luar, dan atap reflektif.';
  }
  if (climate.avgTempC <= 24.5) {
    return 'Sejuk: optimalkan ventilasi silang dan cahaya alami.';
  }
  if (climate.avgHumidityPct >= 82) {
    return 'Kelembapan tinggi: selubung kedap udara + insulasi dinding.';
  }
  return 'Jaga WWR ≤ 35% dan pakai kaca kontrol surya.';
}

export async function fetchOpenMeteoClimate(opts: {
  lat: number;
  lng: number;
  locationName?: string;
  formattedAddress?: string;
  localityHint?: string;
  adminRegion?: string;
  country?: string;
  source: 'pin' | 'search' | 'gps' | 'ip';
}): Promise<SiteClimateSummary> {
  const weatherRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${opts.lat.toFixed(
      5
    )}&longitude=${opts.lng.toFixed(
      5
    )}&daily=temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,shortwave_radiation_sum&past_days=7&forecast_days=7&timezone=auto`
  );
  if (!weatherRes.ok) {
    throw new Error('Gagal mengambil data iklim lokal dari Open-Meteo.');
  }
  const weatherData = await weatherRes.json();
  const daily = weatherData?.daily;
  if (!daily || !Array.isArray(daily.temperature_2m_max) || daily.temperature_2m_max.length === 0) {
    throw new Error('Data iklim harian tidak tersedia untuk koordinat ini.');
  }

  const maxArr: number[] = daily.temperature_2m_max.filter((v: unknown) => typeof v === 'number');
  const minArr: number[] = daily.temperature_2m_min.filter((v: unknown) => typeof v === 'number');
  const humArr: number[] = (daily.relative_humidity_2m_mean || []).filter(
    (v: unknown) => typeof v === 'number'
  );
  const radArr: number[] = (daily.shortwave_radiation_sum || []).filter(
    (v: unknown) => typeof v === 'number'
  );

  const avgMax = maxArr.reduce((s, v) => s + v, 0) / Math.max(1, maxArr.length);
  const avgMin = minArr.reduce((s, v) => s + v, 0) / Math.max(1, minArr.length);
  const avgTempC = (avgMax + avgMin) / 2;
  const avgHumidityPct =
    humArr.length > 0 ? humArr.reduce((s, v) => s + v, 0) / humArr.length : 78;
  const avgSolarMj =
    radArr.length > 0 ? radArr.reduce((s, v) => s + v, 0) / radArr.length : 18.5;
  const deltaTFrom25 = Math.max(0, avgMax - 25);
  const elevationM =
    typeof weatherData?.elevation === 'number' && Number.isFinite(weatherData.elevation)
      ? weatherData.elevation
      : undefined;

  const nearest = findNearestSniCity(opts.lat, opts.lng);
  const directMatch =
    findDirectSniCityMatch(opts.localityHint) ||
    findDirectSniCityMatch(opts.locationName) ||
    findDirectSniCityMatch(opts.adminRegion);
  const matchedSniCity = directMatch || nearest.city;

  const resolvedName =
    opts.locationName ||
    opts.localityHint ||
    (nearest.distanceKm <= 60
      ? `Sekitar ${nearest.city}`
      : `Tapak (${opts.lat.toFixed(2)}°, ${opts.lng.toFixed(2)}°)`);
  const resolvedAdmin = opts.adminRegion || nearest.province;
  const resolvedCountry = opts.country || (nearest.distanceKm <= 250 ? 'Indonesia' : '');

  return {
    locationName: resolvedName,
    formattedAddress: opts.formattedAddress,
    adminRegion: resolvedAdmin,
    country: resolvedCountry,
    latitude: opts.lat,
    longitude: opts.lng,
    elevationM,
    avgTempC,
    maxTempC: avgMax,
    minTempC: avgMin,
    avgHumidityPct,
    avgSolarMj,
    deltaTFrom25,
    matchedSniCity,
    nearestDistanceKm: nearest.distanceKm,
    guidance: buildClimateGuidance(avgTempC, avgMax, avgHumidityPct, avgSolarMj),
    source: opts.source,
  };
}
