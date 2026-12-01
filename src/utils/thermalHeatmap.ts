import type { CSSProperties } from 'react';
import type { MaterialDbItem } from '../data/materialDatabase';

export type ThermalHeatBand = 'low' | 'mid' | 'high';

export interface ThermalScale {
  minU: number;
  midU: number;
  maxU: number;
  effectiveMaxU: number;
}

export interface ThermalHeatDatum {
  uSi: number;
  /** 0 = coolest / lowest U-value (best insulation), 1 = hottest / highest U-value */
  normalized: number;
  band: ThermalHeatBand;
  tierLabel: string;
  hex: string;
  rgb: [number, number, number];
  textClass: string;
}

/**
 * Extract canonical SI U-value (W/m²K) for any material in the database.
 */
export function getMaterialUValueSi(item: MaterialDbItem): number {
  if (item.category === 'wall') {
    return Math.max(0.05, item.layerU);
  }
  return Math.max(0.05, item.uValue);
}

/**
 * Scientific 5-stop thermal palette (cool high-performance insulation -> hot conductive bridge).
 * Harmonized with the architectural warm-stone & deep-forest aesthetic in both light and dark modes.
 */
const THERMAL_STOPS: { t: number; rgb: [number, number, number] }[] = [
  { t: 0.0, rgb: [13, 148, 136] }, // #0D9488 — Cool Teal (Ultra-Low U / High Insulation)
  { t: 0.28, rgb: [31, 122, 90] }, // #1F7A5A — Forest Emerald (Efficient)
  { t: 0.55, rgb: [202, 138, 4] }, // #CA8A04 — Calibrated Amber (Moderate)
  { t: 0.78, rgb: [234, 88, 12] }, // #EA580C — Warm Orange (High Conduction)
  { t: 1.0, rgb: [220, 38, 38] },  // #DC2626 — Thermal Red (Very High U)
];

export const THERMAL_GRADIENT_CSS =
  'linear-gradient(90deg, #0D9488 0%, #1F7A5A 28%, #CA8A04 55%, #EA580C 78%, #DC2626 100%)';

function interpolateThermalRgb(tRaw: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, tRaw));
  for (let i = 0; i < THERMAL_STOPS.length - 1; i++) {
    const a = THERMAL_STOPS[i];
    const b = THERMAL_STOPS[i + 1];
    if (t >= a.t && t <= b.t) {
      const local = (t - a.t) / Math.max(0.0001, b.t - a.t);
      return [
        Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * local),
        Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * local),
        Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * local),
      ];
    }
  }
  return THERMAL_STOPS[THERMAL_STOPS.length - 1].rgb;
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Compute a calibrated log-space U-value scale for a list of materials.
 * Caps extreme thin-cladding outliers (e.g. 15 mm plaster or 20 mm granite at U > 12 W/m²K)
 * at an effective upper ceiling so glazing, roof assemblies, and insulation stay visually well-separated.
 */
export function computeThermalScale(items: MaterialDbItem[]): ThermalScale {
  if (items.length === 0) {
    return { minU: 0.35, midU: 1.85, maxU: 6.0, effectiveMaxU: 6.0 };
  }

  const values = items.map(getMaterialUValueSi).sort((a, b) => a - b);
  const rawMin = values[0];
  const rawMax = values[values.length - 1];

  // Prevent single-item collapse by ensuring a sensible minimum span
  const minU = Math.max(0.15, rawMin);
  // Cap effective visual ceiling at 12 W/m²K when high-conductivity thin finishes are mixed in
  const effectiveMaxU = Math.max(minU * 2.2, Math.min(rawMax, 12));
  const midU = Math.sqrt(minU * effectiveMaxU);

  return {
    minU,
    midU,
    maxU: rawMax,
    effectiveMaxU,
  };
}

/**
 * Evaluate a material's thermal heat-map position, color, and accessible text tier.
 */
export function evaluateThermalHeat(
  item: MaterialDbItem,
  scale: ThermalScale
): ThermalHeatDatum {
  const uSi = getMaterialUValueSi(item);
  const logMin = Math.log(Math.max(0.1, scale.minU));
  const logMax = Math.log(Math.max(scale.minU * 1.2, scale.effectiveMaxU));
  const clampedU = Math.min(scale.effectiveMaxU, Math.max(scale.minU, uSi));
  const normalized = Math.min(
    1,
    Math.max(0, (Math.log(clampedU) - logMin) / Math.max(0.0001, logMax - logMin))
  );

  const rgb = interpolateThermalRgb(normalized);
  const hex = rgbToHex(rgb);

  let band: ThermalHeatBand;
  let tierLabel: string;
  let textClass: string;

  if (normalized <= 0.36) {
    band = 'low';
    tierLabel = normalized <= 0.16 ? 'Sangat Efisien' : 'Efisien';
    textClass = 'text-[#0F6E65] dark:text-[#5EEAD4]';
  } else if (normalized <= 0.68) {
    band = 'mid';
    tierLabel = 'Moderat';
    textClass = 'text-[#92610E] dark:text-[#FBBF24]';
  } else {
    band = 'high';
    tierLabel = normalized >= 0.88 ? 'Konduksi Tinggi' : 'Beban Tinggi';
    textClass = 'text-[#A63322] dark:text-[#F87171]';
  }

  return {
    uSi,
    normalized,
    band,
    tierLabel,
    hex,
    rgb,
    textClass,
  };
}

/**
 * Subtle translucent background gradient wash calibrated for both light (#F7F6F3)
 * and dark (#0D110F) surfaces without compromising WCAG AA text contrast.
 */
export function getCardThermalWashStyle(rgb: [number, number, number]): CSSProperties {
  const [r, g, b] = rgb;
  return {
    backgroundImage: `linear-gradient(125deg, rgba(${r}, ${g}, ${b}, 0.12) 0%, rgba(${r}, ${g}, ${b}, 0.04) 55%, rgba(${r}, ${g}, ${b}, 0.0) 100%)`,
  };
}
