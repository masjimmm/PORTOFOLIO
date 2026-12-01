import type { SiteClimateSummary } from './siteClimateFetcher';
import {
  computeAnnualFacadeShading,
  evaluateFacadeShading,
  type SolarPosition,
} from './solarGeometry';

export type ClimateScenarioPreset = 'optimistic' | 'average' | 'pessimistic' | 'custom';

export interface ClimateScenario {
  id: string;
  name: string;
  preset: ClimateScenarioPreset;
  siteName: string;
  matchedSniCity: string;
  latitude: number;
  longitude: number;
  /** Ambient temperature shift relative to SNI / site baseline (°C) */
  tempDeltaC: number;
  /** Multiplier applied to SNI 6389:2020 Table 8 Solar Factors (e.g. 0.90 = -10%, 1.15 = +15%) */
  solarFactorMultiplier: number;
  /** Outdoor-indoor ΔT for glazing conduction in OTTV (SNI baseline = 5.0 K) */
  deltaTGlassK: number;
  /** Assumed relative humidity (%) */
  humidityPct: number;
  note: string;
  createdAt: string;
}

export const MAX_CLIMATE_SCENARIOS = 3;
const STORAGE_KEY = 'gbl_climate_scenarios_v1';

export function loadClimateScenarios(): ClimateScenario[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ClimateScenario =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.solarFactorMultiplier === 'number' &&
          typeof item.deltaTGlassK === 'number' &&
          typeof item.tempDeltaC === 'number'
      )
      .slice(0, MAX_CLIMATE_SCENARIOS);
  } catch {
    return [];
  }
}

export function saveClimateScenarios(scenarios: ClimateScenario[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(scenarios.slice(0, MAX_CLIMATE_SCENARIOS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function buildScenarioTemplate(
  preset: Exclude<ClimateScenarioPreset, 'custom'>,
  siteClimate: SiteClimateSummary | null,
  fallbackCoords?: { lat: number; lng: number; cityName?: string }
): Omit<ClimateScenario, 'id' | 'createdAt'> {
  const siteName = siteClimate?.locationName || fallbackCoords?.cityName || 'Semarang';
  const matchedSniCity = siteClimate?.matchedSniCity || fallbackCoords?.cityName || 'Semarang';
  const latitude = siteClimate?.latitude ?? fallbackCoords?.lat ?? -6.9932;
  const longitude = siteClimate?.longitude ?? fallbackCoords?.lng ?? 110.4203;
  const baseRh = siteClimate ? Math.round(siteClimate.avgHumidityPct) : 78;

  if (preset === 'optimistic') {
    return {
      name: 'Optimis (Sejuk / Bervegetasi)',
      preset: 'optimistic',
      siteName,
      matchedSniCity,
      latitude,
      longitude,
      tempDeltaC: -1.5,
      solarFactorMultiplier: 0.9,
      deltaTGlassK: 4.0,
      humidityPct: Math.max(55, Math.min(92, baseRh + 2)),
      note: 'Mikroklimat teduh bervegetasi atau musim sejuk: radiasi surya −10%, ΔT kaca 4,0 K, suhu lingkungan −1,5 °C.',
    };
  }

  if (preset === 'pessimistic') {
    return {
      name: 'Pesimis (Kemarau / UHI)',
      preset: 'pessimistic',
      siteName,
      matchedSniCity,
      latitude,
      longitude,
      tempDeltaC: 2.5,
      solarFactorMultiplier: 1.15,
      deltaTGlassK: 7.5,
      humidityPct: Math.max(50, Math.min(95, baseRh - 6)),
      note: 'Kondisi kemarau ekstrem & Urban Heat Island: radiasi surya +15%, ΔT kaca 7,5 K, kenaikan suhu luar +2,5 °C.',
    };
  }

  const observedDeltaT = siteClimate
    ? Math.max(3.5, Math.min(8.5, Number(siteClimate.deltaTFrom25.toFixed(1))))
    : 5.0;

  return {
    name: 'Rata-rata Tapak (Normal)',
    preset: 'average',
    siteName,
    matchedSniCity,
    latitude,
    longitude,
    tempDeltaC: 0,
    solarFactorMultiplier: 1.0,
    deltaTGlassK: observedDeltaT,
    humidityPct: baseRh,
    note: `Kondisi iklim rata-rata tahunan tapak ${siteName} (acuan SNI ${matchedSniCity}, SF ×1,00, ΔT kaca ${observedDeltaT.toFixed(1)} K).`,
  };
}

export function createDefaultScenarioPack(
  siteClimate: SiteClimateSummary | null,
  fallbackCoords?: { lat: number; lng: number; cityName?: string }
): ClimateScenario[] {
  const now = new Date().toISOString();
  const presets: Exclude<ClimateScenarioPreset, 'custom'>[] = [
    'optimistic',
    'average',
    'pessimistic',
  ];
  return presets.map((preset, idx) => ({
    id: `scen-${preset}-${Date.now()}-${idx}`,
    createdAt: now,
    ...buildScenarioTemplate(preset, siteClimate, fallbackCoords),
  }));
}

export interface FacadeShadingMetrics {
  zoneId: 'east-l2' | 'east-l1' | 'west-l2' | 'west-l1' | 'roof-clerestory';
  title: string;
  orientationLabel: string;
  azimuthDeg: number;
  effectiveOverhangRatio: number;
  finRatio: number;
  overhangMeters: number;
  finMeters: number;
  baseShgc: number;
  effectiveShgc: number;
  shgcReductionPct: number;
  scEffEstimate: number;
  beamShadedPct: number;
  annualShadingPct: number;
  status: 'behind' | 'shaded' | 'partial' | 'exposed' | 'night';
  statusLabel: string;
  vsaDeg: number | null;
  hsaDeg: number | null;
  overhangCutOffDeg: number;
  finCutOffDeg: number;
  tip: string;
}

const DEG2RAD = Math.PI / 180;

/**
 * Evaluates real-time shading effectiveness (SHGC reduction, SCeff, beam shaded fraction)
 * for a facade zone based on solar position and user-defined shading device geometry.
 */
export function evaluateFacadeZoneShgc(params: {
  zoneId: FacadeShadingMetrics['zoneId'];
  title: string;
  orientationLabel: string;
  azimuthDeg: number;
  signedLatDeg: number;
  solarPos: SolarPosition;
  overhangRatio: number;
  finRatio: number;
  baseShgc: number;
  windowHeightM?: number;
  windowWidthM?: number;
}): FacadeShadingMetrics {
  const {
    zoneId,
    title,
    orientationLabel,
    azimuthDeg,
    signedLatDeg,
    solarPos,
    overhangRatio,
    finRatio,
    baseShgc,
    windowHeightM = 2.0,
    windowWidthM = 1.6,
  } = params;

  const evalRes = evaluateFacadeShading(solarPos, azimuthDeg, overhangRatio, finRatio);
  const annual = computeAnnualFacadeShading(signedLatDeg, azimuthDeg, overhangRatio, finRatio);

  const overhangMeters = overhangRatio * windowHeightM;
  const finMeters = finRatio * windowWidthM;

  // Sky-view diffuse blockage by overhang + vertical fins (humid tropical diffuse share ~25%)
  const diffuseTransmission = Math.max(
    0.42,
    1 - 0.19 * Math.min(1.5, overhangRatio) - 0.14 * Math.min(1.5, finRatio)
  );

  let beamShadedFrac = 0;
  let effectiveMultiplier = diffuseTransmission;
  let status: FacadeShadingMetrics['status'] = 'behind';
  let statusLabel = 'Di Belakang Matahari (Difus)';

  if (!solarPos.isDaylight) {
    status = 'night';
    statusLabel = 'Di Bawah Horizon';
    beamShadedFrac = 1;
    effectiveMultiplier = diffuseTransmission;
  } else if (zoneId === 'roof-clerestory') {
    // Clerestory recessed under double tropical roof: roof overhang blocks steep zenithal rays
    const zenithBlockedFrac = Math.min(
      1,
      Math.max(0, (overhangRatio * Math.tan(Math.max(5, solarPos.altitudeDeg) * DEG2RAD)) / 1.15)
    );
    beamShadedFrac = Math.min(1, Math.max(0.25, zenithBlockedFrac));
    effectiveMultiplier = 0.7 * (1 - beamShadedFrac) + 0.3 * diffuseTransmission;
    if (beamShadedFrac >= 0.85) {
      status = 'shaded';
      statusLabel = 'Ternaungi Penuh Atap Ganda';
    } else if (beamShadedFrac >= 0.45) {
      status = 'partial';
      statusLabel = 'Ternaungi Sebagian (Difus Terkontrol)';
    } else {
      status = 'exposed';
      statusLabel = 'Paparan Sudut Rendah';
    }
  } else if (evalRes.status === 'behind') {
    status = 'behind';
    statusLabel = 'Tidak Terkena Sinar Langsung (Difus)';
    beamShadedFrac = 1;
    effectiveMultiplier = diffuseTransmission;
  } else {
    // Direct solar exposure on this facade: compute continuous vertical & horizontal shadow fractions
    const vsaRad = Math.min(89, Math.max(0, evalRes.vsaDeg ?? 0)) * DEG2RAD;
    const hsaAbsRad = Math.min(89, Math.abs(evalRes.hsaDeg ?? 0)) * DEG2RAD;

    const fVert =
      overhangRatio > 0.005 ? Math.min(1, Math.max(0, overhangRatio * Math.tan(vsaRad))) : 0;
    const fHoriz =
      finRatio > 0.005 ? Math.min(1, Math.max(0, finRatio * Math.tan(hsaAbsRad))) : 0;

    beamShadedFrac = 1 - (1 - fVert) * (1 - fHoriz);
    // 75% direct beam + 25% diffuse sky radiation weighted by incidence angle
    const directWeight = 0.55 + 0.25 * evalRes.incidenceFactor;
    const diffuseWeight = 1 - directWeight;
    effectiveMultiplier =
      directWeight * (1 - beamShadedFrac) + diffuseWeight * diffuseTransmission;

    if (beamShadedFrac >= 0.92) {
      status = 'shaded';
      statusLabel =
        evalRes.shadedByOverhang && evalRes.shadedByFin
          ? 'Ternaungi Penuh (Overstek + Sirip)'
          : evalRes.shadedByOverhang
          ? 'Ternaungi Penuh (Overstek)'
          : 'Ternaungi Penuh (Sirip Vertikal)';
    } else if (beamShadedFrac >= 0.25) {
      status = 'partial';
      statusLabel = `Ternaungi Parsial (${Math.round(beamShadedFrac * 100)}% kaca)`;
    } else {
      status = 'exposed';
      statusLabel = 'Terpapar Radiasi Langsung';
    }
  }

  const clampedMult = Math.max(0.16, Math.min(1, effectiveMultiplier));
  const effectiveShgc = baseShgc * clampedMult;
  const shgcReductionPct = (1 - clampedMult) * 100;

  let tip: string;
  if (overhangRatio < 0.25 && finRatio < 0.25) {
    tip =
      'Belum ada peneduh signifikan; tingkatkan P/H ≥ 0,60 dan sirip Pf/W ≥ 0,45 untuk memangkas SHGC 35%–55% sesuai SNI 6389:2020.';
  } else if (status === 'exposed' || (status === 'partial' && beamShadedFrac < 0.55)) {
    tip = `Sudut matahari rendah (VSA ${evalRes.vsaDeg !== null ? `${Math.round(evalRes.vsaDeg)}°` : '—'}) menembus di bawah overstek; perbesar sirip vertikal (Pf/W) atau pilih kaca SHGC ≤ 0,38.`;
  } else if (status === 'behind') {
    tip = `Pada jam ini fasad ${orientationLabel} hanya menerima radiasi difus langit; peneduh tetap mereduksi faktor langit sebesar ${Math.round(shgcReductionPct)}%.`;
  } else {
    tip = `Geometri peneduh efektif (SCeff ≈ ${clampedMult.toFixed(2)}); aplikasikan rasio serupa pada kalkulator OTTV untuk menekan beban radiasi kaca.`;
  }

  return {
    zoneId,
    title,
    orientationLabel,
    azimuthDeg,
    effectiveOverhangRatio: overhangRatio,
    finRatio,
    overhangMeters,
    finMeters,
    baseShgc,
    effectiveShgc,
    shgcReductionPct,
    scEffEstimate: clampedMult,
    beamShadedPct: Math.round(beamShadedFrac * 100),
    annualShadingPct: annual.shadingEffectivenessPct,
    status,
    statusLabel,
    vsaDeg: evalRes.vsaDeg,
    hsaDeg: evalRes.hsaDeg,
    overhangCutOffDeg: evalRes.overhangCutOffDeg,
    finCutOffDeg: evalRes.finCutOffDeg,
    tip,
  };
}
