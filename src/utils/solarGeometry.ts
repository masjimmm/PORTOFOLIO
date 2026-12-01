export type Hemisphere = 'S' | 'N';

export interface TropicalLatitudePreset {
  id: string;
  label: string;
  latAbs: number;
  hemisphere: Hemisphere;
}

export const TROPICAL_LATITUDE_PRESETS: TropicalLatitudePreset[] = [
  { id: 'pontianak', label: 'Pontianak (0.0°)', latAbs: 0.0, hemisphere: 'S' },
  { id: 'medan', label: 'Medan (3.6° LU)', latAbs: 3.6, hemisphere: 'N' },
  { id: 'jakarta', label: 'Jakarta (6.2° LS)', latAbs: 6.2, hemisphere: 'S' },
  { id: 'semarang', label: 'Semarang (7.0° LS)', latAbs: 7.0, hemisphere: 'S' },
  { id: 'denpasar', label: 'Denpasar (8.7° LS)', latAbs: 8.7, hemisphere: 'S' },
  { id: 'kupang', label: 'Kupang (10.0° LS)', latAbs: 10.0, hemisphere: 'S' },
];

export interface FacadeOrientationOption {
  key: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
  short: string;
  label: string;
  azimuthDeg: number; // Clockwise from North: N=0, E=90, S=180, W=270
}

export const FACADE_ORIENTATIONS: FacadeOrientationOption[] = [
  { key: 'N', short: 'U', label: 'Utara', azimuthDeg: 0 },
  { key: 'NE', short: 'TL', label: 'Timur Laut', azimuthDeg: 45 },
  { key: 'E', short: 'T', label: 'Timur', azimuthDeg: 90 },
  { key: 'SE', short: 'TG', label: 'Tenggara', azimuthDeg: 135 },
  { key: 'S', short: 'S', label: 'Selatan', azimuthDeg: 180 },
  { key: 'SW', short: 'BD', label: 'Barat Daya', azimuthDeg: 225 },
  { key: 'W', short: 'B', label: 'Barat', azimuthDeg: 270 },
  { key: 'NW', short: 'BL', label: 'Barat Laut', azimuthDeg: 315 },
];

export interface MonthSolarMeta {
  monthIndex: number; // 0..11
  short: string;
  label: string;
  dayOfYear: number; // 21st of each month
  dateLabel: string;
}

export const SOLAR_MONTHS: MonthSolarMeta[] = [
  { monthIndex: 0, short: 'Jan', label: 'Januari', dayOfYear: 21, dateLabel: '21 Jan' },
  { monthIndex: 1, short: 'Feb', label: 'Februari', dayOfYear: 52, dateLabel: '21 Feb' },
  { monthIndex: 2, short: 'Mar', label: 'Maret (Ekuinoks)', dayOfYear: 80, dateLabel: '21 Mar' },
  { monthIndex: 3, short: 'Apr', label: 'April', dayOfYear: 111, dateLabel: '21 Apr' },
  { monthIndex: 4, short: 'Mei', label: 'Mei', dayOfYear: 141, dateLabel: '21 Mei' },
  { monthIndex: 5, short: 'Jun', label: 'Juni (Solstis Utara)', dayOfYear: 172, dateLabel: '21 Jun' },
  { monthIndex: 6, short: 'Jul', label: 'Juli', dayOfYear: 202, dateLabel: '21 Jul' },
  { monthIndex: 7, short: 'Agt', label: 'Agustus', dayOfYear: 233, dateLabel: '21 Agt' },
  { monthIndex: 8, short: 'Sep', label: 'September (Ekuinoks)', dayOfYear: 266, dateLabel: '23 Sep' },
  { monthIndex: 9, short: 'Okt', label: 'Oktober', dayOfYear: 294, dateLabel: '21 Okt' },
  { monthIndex: 10, short: 'Nov', label: 'November', dayOfYear: 325, dateLabel: '21 Nov' },
  { monthIndex: 11, short: 'Des', label: 'Desember (Solstis Selatan)', dayOfYear: 355, dateLabel: '21 Des' },
];

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function toSignedLatitude(latAbs: number, hemisphere: Hemisphere): number {
  const clamped = Math.min(10, Math.max(0, latAbs));
  return hemisphere === 'S' ? -clamped : clamped;
}

/**
 * Cooper's solar declination equation (degrees) for day of year n (1..365).
 */
export function getSolarDeclinationDeg(dayOfYear: number): number {
  return 23.45 * Math.sin(((360 / 365) * (284 + dayOfYear)) * DEG2RAD);
}

export interface SolarPosition {
  altitudeDeg: number; // -90..90
  azimuthDeg: number; // 0..360 clockwise from North (N=0, E=90, S=180, W=270)
  declinationDeg: number;
  solarHour: number;
  isDaylight: boolean;
}

/**
 * Compute solar altitude & azimuth at a given signed latitude (-10..+10), dayOfYear, and solar hour (0..24).
 */
export function computeSolarPosition(
  signedLatDeg: number,
  dayOfYear: number,
  solarHour: number
): SolarPosition {
  const phi = signedLatDeg * DEG2RAD;
  const declDeg = getSolarDeclinationDeg(dayOfYear);
  const delta = declDeg * DEG2RAD;
  const omega = (solarHour - 12) * 15 * DEG2RAD;

  const sinAlt = Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.cos(omega);
  const clampedSinAlt = Math.max(-1, Math.min(1, sinAlt));
  const altRad = Math.asin(clampedSinAlt);
  const altitudeDeg = altRad * RAD2DEG;

  const cosAlt = Math.cos(altRad);
  let azimuthDeg = 0;

  if (cosAlt < 1e-6) {
    // Directly at zenith (90°)
    azimuthDeg = declDeg >= signedLatDeg ? 0 : 180;
  } else {
    const cosAz = (Math.sin(delta) - Math.sin(altRad) * Math.sin(phi)) / (cosAlt * Math.cos(phi));
    const clampedCosAz = Math.max(-1, Math.min(1, cosAz));
    const azFromNorth = Math.acos(clampedCosAz) * RAD2DEG;
    azimuthDeg = omega <= 0 ? azFromNorth : 360 - azFromNorth;
  }

  return {
    altitudeDeg,
    azimuthDeg: ((azimuthDeg % 360) + 360) % 360,
    declinationDeg: declDeg,
    solarHour,
    isDaylight: altitudeDeg > 0.2,
  };
}

/**
 * Wrap angle difference into [-180, +180].
 */
export function wrapSignedAngleDeg(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}

export type FacadeSunStatus = 'behind' | 'shaded' | 'exposed' | 'night';

export interface FacadeShadowEvaluation {
  status: FacadeSunStatus;
  hsaDeg: number | null; // Horizontal Shadow Angle (-90..+90 when in front of facade)
  vsaDeg: number | null; // Vertical Shadow Angle / Profile Angle (0..90)
  overhangCutOffDeg: number; // VSA threshold above which overhang shades the facade
  finCutOffDeg: number; // |HSA| threshold above which vertical fins shade the facade
  shadedByOverhang: boolean;
  shadedByFin: boolean;
  incidenceFactor: number; // cos(theta_i), 0 when behind or night
}

/**
 * Evaluate Horizontal Shadow Angle (HSA), Vertical Shadow Angle (VSA / Profile Angle),
 * and shading mask cut-offs for a facade orientation + overhang/fin geometry.
 */
export function evaluateFacadeShading(
  pos: SolarPosition,
  facadeAzimuthDeg: number,
  overhangRatio: number, // P / H (0 = no overhang, 1.0 = 45° VSA cut-off)
  finRatio: number // P_fin / W (0 = no vertical fins, 1.0 = 45° HSA cut-off)
): FacadeShadowEvaluation {
  const overhangCutOffDeg =
    overhangRatio <= 0.001 ? 90 : Math.atan(1 / overhangRatio) * RAD2DEG;
  const finCutOffDeg = finRatio <= 0.001 ? 90 : Math.atan(1 / finRatio) * RAD2DEG;

  if (!pos.isDaylight) {
    return {
      status: 'night',
      hsaDeg: null,
      vsaDeg: null,
      overhangCutOffDeg,
      finCutOffDeg,
      shadedByOverhang: false,
      shadedByFin: false,
      incidenceFactor: 0,
    };
  }

  const hsa = wrapSignedAngleDeg(pos.azimuthDeg - facadeAzimuthDeg);
  if (Math.abs(hsa) >= 89.5) {
    return {
      status: 'behind',
      hsaDeg: hsa,
      vsaDeg: null,
      overhangCutOffDeg,
      finCutOffDeg,
      shadedByOverhang: false,
      shadedByFin: false,
      incidenceFactor: 0,
    };
  }

  const altRad = pos.altitudeDeg * DEG2RAD;
  const hsaRad = hsa * DEG2RAD;
  const cosHsa = Math.max(0.001, Math.cos(hsaRad));
  const vsaDeg = Math.atan(Math.tan(altRad) / cosHsa) * RAD2DEG;
  const incidenceFactor = Math.max(0, Math.cos(altRad) * cosHsa);

  const shadedByOverhang = overhangRatio > 0.001 && vsaDeg >= overhangCutOffDeg;
  const shadedByFin = finRatio > 0.001 && Math.abs(hsa) >= finCutOffDeg;

  return {
    status: shadedByOverhang || shadedByFin ? 'shaded' : 'exposed',
    hsaDeg: hsa,
    vsaDeg,
    overhangCutOffDeg,
    finCutOffDeg,
    shadedByOverhang,
    shadedByFin,
    incidenceFactor,
  };
}

/**
 * Stereographic sky-dome projection radius (0 at zenith 90°, maxRadius at horizon 0°).
 * Formula: r(alpha) = R * tan((90° - alpha) / 2)
 */
export function stereographicRadius(altitudeDeg: number, maxRadius: number): number {
  const clampedAlt = Math.max(0, Math.min(90, altitudeDeg));
  return maxRadius * Math.tan(((90 - clampedAlt) / 2) * DEG2RAD);
}

/**
 * Convert (altitudeDeg, azimuthDeg) to Cartesian SVG coordinates in a stereographic sun-path diagram.
 * North (0°) is up (-y), East (90°) is right (+x), South (180°) is down (+y), West (270°) is left (-x).
 */
export function stereographicPoint(
  altitudeDeg: number,
  azimuthDeg: number,
  maxRadius: number
): [number, number] {
  const r = stereographicRadius(altitudeDeg, maxRadius);
  const rad = azimuthDeg * DEG2RAD;
  return [r * Math.sin(rad), -r * Math.cos(rad)];
}

export interface AnnualShadingSummary {
  annualFacadeSunHours: number;
  annualShadedHours: number;
  annualExposedHours: number;
  shadingEffectivenessPct: number;
  peakExposedVsaDeg: number | null; // lowest VSA (deepest penetrating sun) during 09:00-15:00
  recommendedOverhangRatio: number;
  zenithDatesLabel: string;
  guidance: string;
}

/**
 * Compute annual facade direct sun exposure and shading mask performance across all 12 months.
 */
export function computeAnnualFacadeShading(
  signedLatDeg: number,
  facadeAzimuthDeg: number,
  overhangRatio: number,
  finRatio: number
): AnnualShadingSummary {
  const daysPerMonth = 30.42;
  const stepHours = 0.5;
  let totalSunSampleHours = 0;
  let totalShadedSampleHours = 0;
  let minCoreVsaDeg: number | null = null;

  SOLAR_MONTHS.forEach((m) => {
    for (let h = 6; h <= 18; h += stepHours) {
      const pos = computeSolarPosition(signedLatDeg, m.dayOfYear, h);
      if (pos.altitudeDeg < 5) continue; // exclude near-horizon twilight
      const evalRes = evaluateFacadeShading(pos, facadeAzimuthDeg, overhangRatio, finRatio);
      if (evalRes.status === 'shaded' || evalRes.status === 'exposed') {
        totalSunSampleHours += stepHours;
        if (evalRes.status === 'shaded') {
          totalShadedSampleHours += stepHours;
        }
        if (h >= 9 && h <= 15 && evalRes.vsaDeg !== null) {
          if (minCoreVsaDeg === null || evalRes.vsaDeg < minCoreVsaDeg) {
            minCoreVsaDeg = evalRes.vsaDeg;
          }
        }
      }
    }
  });

  const annualFacadeSunHours = Math.round(totalSunSampleHours * daysPerMonth);
  const annualShadedHours = Math.round(totalShadedSampleHours * daysPerMonth);
  const annualExposedHours = Math.max(0, annualFacadeSunHours - annualShadedHours);
  const shadingEffectivenessPct =
    annualFacadeSunHours > 0 ? Math.round((annualShadedHours / annualFacadeSunHours) * 100) : 100;

  const targetVsa = minCoreVsaDeg !== null ? Math.max(35, Math.min(78, minCoreVsaDeg)) : 60;
  const recommendedOverhangRatio = Number((1 / Math.tan(targetVsa * DEG2RAD)).toFixed(2));

  // Estimate the two tropical zenith passage dates (when declination ≈ latitude)
  const zenithDays: number[] = [];
  for (let d = 1; d <= 365; d++) {
    const prev = getSolarDeclinationDeg(d === 1 ? 365 : d - 1) - signedLatDeg;
    const curr = getSolarDeclinationDeg(d) - signedLatDeg;
    if ((prev <= 0 && curr >= 0) || (prev >= 0 && curr <= 0)) {
      zenithDays.push(d);
    }
  }

  const formatDayOfYear = (doy: number): string => {
    const dt = new Date(Date.UTC(2026, 0, doy));
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${dt.getUTCDate()} ${months[dt.getUTCMonth()]}`;
  };

  const zenithDatesLabel =
    zenithDays.length >= 2
      ? `${formatDayOfYear(zenithDays[0])} & ${formatDayOfYear(zenithDays[1])}`
      : zenithDays.length === 1
      ? formatDayOfYear(zenithDays[0])
      : '21 Mar & 23 Sep';

  const absLat = Math.abs(signedLatDeg);
  const isNorthSide = facadeAzimuthDeg <= 45 || facadeAzimuthDeg >= 315;
  const isSouthSide = facadeAzimuthDeg >= 135 && facadeAzimuthDeg <= 225;
  const isEastWest = !isNorthSide && !isSouthSide;

  let guidance: string;
  if (isEastWest) {
    guidance = `Fasad Timur/Barat di lintang tropis ${absLat.toFixed(1)}° menerima sudut matahari rendah (< 35°) pada pagi/sore sepanjang tahun. Kombinasikan sirip vertikal (P/W ≥ 0,6) atau kisi eksternal (egg-crate) dengan overstek horizontal.`;
  } else if (isNorthSide) {
    guidance = `Di lintang ${absLat.toFixed(1)}° ${signedLatDeg < 0 ? 'LS' : 'LU'}, matahari berada di sisi Utara dari Maret hingga September (puncak 21 Jun). Overstek horizontal dengan rasio P/H ≥ ${recommendedOverhangRatio.toFixed(2)} efektif menahan panas siang hari tanpa menghalangi cahaya alami.`;
  } else {
    guidance = `Fasad Selatan menerima radiasi langsung antara September–Maret (puncak Solstis 21 Des). Overstek horizontal terukur (P/H ≥ ${recommendedOverhangRatio.toFixed(2)}) sudah cukup melindungi bukaan selama jam kerja utama (09:00–15:00).`;
  }

  return {
    annualFacadeSunHours,
    annualShadedHours,
    annualExposedHours,
    shadingEffectivenessPct,
    peakExposedVsaDeg: minCoreVsaDeg,
    recommendedOverhangRatio,
    zenithDatesLabel,
    guidance,
  };
}
