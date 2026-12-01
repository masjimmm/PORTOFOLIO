export type PvMountingType = 'roof-tilted' | 'roof-flat' | 'bipv-facade';

export type PvOrientationKey = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface PassiveShadingSyncData {
  signedLat: number;
  overhangRatio: number;
  finRatio: number;
  avgShgcReductionPct: number;
  baseGlassShgc: number;
  siteName: string;
}

export interface PvPanelTechnology {
  id: string;
  name: string;
  efficiency: number; // 0..1
  tempCoeffPctPerC: number;
  capexRpPerWp: number;
  note: string;
}

export const PV_TECHNOLOGIES: PvPanelTechnology[] = [
  {
    id: 'mono-perc',
    name: 'Monocrystalline PERC (21.0%)',
    efficiency: 0.21,
    tempCoeffPctPerC: -0.35,
    capexRpPerWp: 13500,
    note: 'Standar komersial Indonesia, rasio biaya-kinerja optimal untuk atap gedung.',
  },
  {
    id: 'n-topcon',
    name: 'N-Type TOPCon High-Yield (22.8%)',
    efficiency: 0.228,
    tempCoeffPctPerC: -0.29,
    capexRpPerWp: 15200,
    note: 'Degradasi panas tropis lebih rendah dan output energi per m² tertinggi.',
  },
  {
    id: 'bifacial',
    name: 'Bifacial Glass-Glass (22.0%)',
    efficiency: 0.22,
    tempCoeffPctPerC: -0.31,
    capexRpPerWp: 15800,
    note: 'Memanfaatkan pantulan albedo dak beton putih (+6% tambahan rear gain).',
  },
  {
    id: 'bipv-glass',
    name: 'BIPV Architectural Glass (15.5%)',
    efficiency: 0.155,
    tempCoeffPctPerC: -0.34,
    capexRpPerWp: 21500,
    note: 'Panel kaca surya terintegrasi fasad/kanopi sekaligus berfungsi sebagai peneduh.',
  },
];

export const PV_ORIENTATIONS: { key: PvOrientationKey; label: string; azimuthDeg: number }[] = [
  { key: 'N', label: 'Utara (0°)', azimuthDeg: 0 },
  { key: 'NE', label: 'Timur Laut (45°)', azimuthDeg: 45 },
  { key: 'E', label: 'Timur (90°)', azimuthDeg: 90 },
  { key: 'SE', label: 'Tenggara (135°)', azimuthDeg: 135 },
  { key: 'S', label: 'Selatan (180°)', azimuthDeg: 180 },
  { key: 'SW', label: 'Barat Daya (225°)', azimuthDeg: 225 },
  { key: 'W', label: 'Barat (270°)', azimuthDeg: 270 },
  { key: 'NW', label: 'Barat Laut (315°)', azimuthDeg: 315 },
];

export interface SolarPvInput {
  signedLatDeg: number; // Negative = South (LS), Positive = North (LU)
  signedLngDeg: number; // Longitude (e.g., 110.42°E for Semarang)
  mountingType: PvMountingType;
  orientation: PvOrientationKey;
  tiltDeg: number; // 0..90
  arrayAreaM2: number; // Net usable PV area (m²)
  panelTechId: string;
  customEfficiencyPct?: number; // User-defined panel efficiency (10..26%)
  performanceRatio: number; // Typically 0.75..0.85
  overhangRatio: number; // From Passive Simulator P/H
  finRatio: number; // From Passive Simulator Pf/W
  manualObstructionLossPct: number; // 0..50
  measuredSolarMj?: number | null; // Optional live SiteClimateSummary avgSolarMj
  buildingMonthlyKwh: number; // Average monthly building electrical load from IKE
  buildingAreaM2: number; // Gross floor area from IKE
  tariffRpPerKwh: number;
  emissionFactorKgPerKwh: number;
}

export interface MonthlySolarPvPoint {
  month: string;
  days: number;
  poaKwhM2Day: number;
  pvKwh: number;
  buildingLoadKwh: number;
  netGridKwh: number;
  offsetPct: number;
}

export interface AnnualComparisonItem {
  label: string;
  shortLabel: string;
  kwh: number;
  fill: string;
  note: string;
}

export interface SolarPvResult {
  capacityKwp: number;
  panelEfficiencyPct: number;
  localInsolationKwhM2Day: number;
  insolationSource: 'site-climate' | 'geo-model';
  optimalTiltDeg: number;
  optimalAzimuthLabel: string;
  shadingFactor: number; // 0.35..1.00
  shadingDeratePct: number;
  passiveShadingImpactPct: number;
  orientationFactor: number;
  annualPvKwh: number;
  monthlyAvgPvKwh: number;
  annualBuildingKwh: number;
  annualNetGridKwh: number;
  specificYieldKwhPerKwp: number;
  solarOffsetPct: number;
  baselineIkeMonth: number;
  netIkeMonthAfterPv: number;
  annualSavingsRp: number;
  annualCo2AvoidedTon: number;
  estimatedCapexRp: number;
  paybackYears: number;
  monthlySeries: MonthlySolarPvPoint[];
  annualComparison: AnnualComparisonItem[];
}

// Indonesian tropical seasonal irradiance & HVAC load profile (Jan-Dec)
const TROPICAL_MONTHS = [
  { short: 'Jan', days: 31, declDeg: -20.9, ghiFactor: 0.87, loadFactor: 0.94 },
  { short: 'Feb', days: 28, declDeg: -13.0, ghiFactor: 0.90, loadFactor: 0.92 },
  { short: 'Mar', days: 31, declDeg: -2.4, ghiFactor: 0.98, loadFactor: 0.99 },
  { short: 'Apr', days: 30, declDeg: 9.4, ghiFactor: 1.01, loadFactor: 1.03 },
  { short: 'Mei', days: 31, declDeg: 18.8, ghiFactor: 1.03, loadFactor: 1.05 },
  { short: 'Jun', days: 30, declDeg: 23.1, ghiFactor: 1.00, loadFactor: 1.01 },
  { short: 'Jul', days: 31, declDeg: 21.2, ghiFactor: 1.04, loadFactor: 0.98 },
  { short: 'Agu', days: 31, declDeg: 13.5, ghiFactor: 1.10, loadFactor: 1.01 },
  { short: 'Sep', days: 30, declDeg: 2.2, ghiFactor: 1.12, loadFactor: 1.05 },
  { short: 'Okt', days: 31, declDeg: -9.6, ghiFactor: 1.09, loadFactor: 1.09 },
  { short: 'Nov', days: 30, declDeg: -18.9, ghiFactor: 0.96, loadFactor: 1.02 },
  { short: 'Des', days: 31, declDeg: -23.0, ghiFactor: 0.90, loadFactor: 0.95 },
];

const DEG2RAD = Math.PI / 180;

/**
 * Estimates local daily Global Horizontal Insolation (kWh/m²/day) from latitude & longitude,
 * blended with live SiteClimateSummary solar radiation (MJ/m²/day) when available.
 */
export function estimateLocalInsolationKwhM2Day(
  latDeg: number,
  lngDeg: number,
  measuredSolarMj?: number | null
): { ghiKwhM2Day: number; source: 'site-climate' | 'geo-model' } {
  // Geo-climatic model calibrated for Indonesia / maritime tropics:
  // - Slight ITCZ convective cloud dip near equator (0°..2°)
  // - Higher clear-sky corridor moving east across Java -> Bali -> NTT (lng 95°E..125°E)
  const absLat = Math.abs(latDeg);
  const latFactor =
    absLat <= 12
      ? 4.78 + Math.min(absLat, 9.5) * 0.055
      : Math.max(3.6, 5.30 - (absLat - 12) * 0.045);

  const clampedLng = Math.max(95, Math.min(141, lngDeg));
  const eastArchipelagoBonus =
    lngDeg >= 94 && lngDeg <= 142
      ? ((clampedLng - 105) / 25) * 0.34 // ~ -0.14 Sumatra, +0.07 Semarang, +0.27 NTT
      : 0;

  const geoGhi = Math.max(3.7, Math.min(6.15, latFactor + eastArchipelagoBonus));

  if (typeof measuredSolarMj === 'number' && Number.isFinite(measuredSolarMj) && measuredSolarMj > 4) {
    const measuredGhi = Math.max(3.5, Math.min(6.6, measuredSolarMj / 3.6));
    // Blend 75% live Open-Meteo irradiance with 25% geo-climatic baseline for annual stability
    const blended = measuredGhi * 0.75 + geoGhi * 0.25;
    return {
      ghiKwhM2Day: Number(blended.toFixed(2)),
      source: 'site-climate',
    };
  }

  return {
    ghiKwhM2Day: Number(geoGhi.toFixed(2)),
    source: 'geo-model',
  };
}

export function calculateSolarPvPotential(input: SolarPvInput): SolarPvResult {
  const tech = PV_TECHNOLOGIES.find((t) => t.id === input.panelTechId) || PV_TECHNOLOGIES[0];
  const orient =
    PV_ORIENTATIONS.find((o) => o.key === input.orientation) || PV_ORIENTATIONS[0];

  const lat = Math.max(-45, Math.min(45, input.signedLatDeg));
  const lng = Math.max(-180, Math.min(180, input.signedLngDeg));
  const optimalTiltDeg = Math.max(5, Math.min(35, Math.round(Math.abs(lat) + 3)));
  const optimalAzimuthDeg = lat <= 0 ? 0 : 180; // Southern hemisphere faces North (0°), Northern faces South (180°)
  const optimalAzimuthLabel = lat <= 0 ? 'Utara (0°)' : 'Selatan (180°)';

  const effectiveTiltDeg =
    input.mountingType === 'roof-flat'
      ? 5
      : input.mountingType === 'bipv-facade'
      ? 90
      : Math.max(0, Math.min(45, input.tiltDeg));

  const efficiency =
    typeof input.customEfficiencyPct === 'number' && Number.isFinite(input.customEfficiencyPct)
      ? Math.max(0.1, Math.min(0.28, input.customEfficiencyPct / 100))
      : tech.efficiency;

  const areaM2 = Math.max(10, input.arrayAreaM2);
  const bifacialBoost = tech.id === 'bifacial' && input.mountingType !== 'bipv-facade' ? 1.06 : 1.0;
  const capacityKwp = areaM2 * efficiency;

  // Shading factor derived from PassiveShadingSyncData (overhang P/H + vertical fins Pf/W) + manual site obstruction
  const passiveShadingImpactPct =
    input.mountingType === 'bipv-facade'
      ? Math.min(42, Math.round(input.overhangRatio * 20 + input.finRatio * 14))
      : Math.min(12, Math.round(input.overhangRatio * 4 + input.finRatio * 3));

  const totalShadingLossPct = Math.min(
    65,
    passiveShadingImpactPct + Math.max(0, Math.min(50, input.manualObstructionLossPct))
  );
  const shadingFactor = Number(Math.max(0.35, 1 - totalShadingLossPct / 100).toFixed(2));

  // Tropical cell temperature derating (ambient ~30°C -> cell ~52°C -> ΔT ~26°C above STC 25°C)
  const thermalRetention = Math.max(0.84, 1 + (tech.tempCoeffPctPerC / 100) * 26);
  const pr = Math.max(0.65, Math.min(0.88, input.performanceRatio));

  const { ghiKwhM2Day: localInsolationKwhM2Day, source: insolationSource } =
    estimateLocalInsolationKwhM2Day(lat, lng, input.measuredSolarMj);

  const tiltRad = effectiveTiltDeg * DEG2RAD;
  const azDiffRad = (orient.azimuthDeg - optimalAzimuthDeg) * DEG2RAD;

  let annualPvKwh = 0;
  let annualBuildingKwh = 0;
  let sumOrientationRatio = 0;

  const monthlySeries: MonthlySolarPvPoint[] = TROPICAL_MONTHS.map((m) => {
    const noonDiffDeg = lat - m.declDeg;
    const idealTiltForMonth = Math.abs(noonDiffDeg);
    const sunIsNorth = noonDiffDeg <= 0;

    let poaFactor: number;
    if (input.mountingType === 'bipv-facade') {
      const isEastWest =
        orient.key === 'E' ||
        orient.key === 'W' ||
        orient.key === 'NE' ||
        orient.key === 'NW' ||
        orient.key === 'SE' ||
        orient.key === 'SW';
      const facingSunHemi =
        (orient.key === 'N' && sunIsNorth) || (orient.key === 'S' && !sunIsNorth);
      const beamBonus = isEastWest ? 0.24 : facingSunHemi ? 0.28 : 0.08;
      poaFactor = 0.36 + beamBonus;
    } else {
      const tiltPenalty = Math.cos(Math.abs(effectiveTiltDeg - idealTiltForMonth) * DEG2RAD);
      const azimuthAlign = 0.5 * (1 + Math.cos(azDiffRad));
      const tiltMagnitude = Math.sin(tiltRad);
      const beamRatio =
        0.88 +
        0.16 * tiltPenalty * (0.78 + 0.22 * azimuthAlign) -
        0.12 * tiltMagnitude * (1 - azimuthAlign);
      poaFactor = Math.max(0.74, Math.min(1.09, 0.4 + 0.6 * beamRatio));
    }

    sumOrientationRatio += poaFactor;

    const poaKwhM2Day = localInsolationKwhM2Day * m.ghiFactor * poaFactor;
    const pvKwh =
      capacityKwp *
      poaKwhM2Day *
      m.days *
      pr *
      thermalRetention *
      shadingFactor *
      bifacialBoost;

    const buildingLoadKwh = Math.max(100, input.buildingMonthlyKwh * m.loadFactor);
    const netGridKwh = Math.max(0, buildingLoadKwh - pvKwh);
    const offsetPct = Math.min(100, (pvKwh / buildingLoadKwh) * 100);

    annualPvKwh += pvKwh;
    annualBuildingKwh += buildingLoadKwh;

    return {
      month: m.short,
      days: m.days,
      poaKwhM2Day: Number(poaKwhM2Day.toFixed(2)),
      pvKwh: Math.round(pvKwh),
      buildingLoadKwh: Math.round(buildingLoadKwh),
      netGridKwh: Math.round(netGridKwh),
      offsetPct: Number(offsetPct.toFixed(1)),
    };
  });

  const safeArea = Math.max(1, input.buildingAreaM2);
  const monthlyAvgPvKwh = annualPvKwh / 12;
  const annualNetGridKwh = Math.max(0, annualBuildingKwh - annualPvKwh);
  const solarOffsetPct =
    annualBuildingKwh > 0 ? Math.min(100, (annualPvKwh / annualBuildingKwh) * 100) : 0;
  const baselineIkeMonth = input.buildingMonthlyKwh / safeArea;
  const netIkeMonthAfterPv = Math.max(0, (input.buildingMonthlyKwh - monthlyAvgPvKwh) / safeArea);
  const effectiveAnnualOffsetKwh = Math.min(annualPvKwh, annualBuildingKwh);
  const annualSavingsRp = effectiveAnnualOffsetKwh * Math.max(1, input.tariffRpPerKwh);
  const annualCo2AvoidedTon = (annualPvKwh * Math.max(0.05, input.emissionFactorKgPerKwh)) / 1000;
  const estimatedCapexRp = capacityKwp * 1000 * tech.capexRpPerWp;
  const paybackYears = annualSavingsRp > 0 ? estimatedCapexRp / annualSavingsRp : 0;

  const annualComparison: AnnualComparisonItem[] = [
    {
      label: 'Total Beban Energi Gedung (IKE)',
      shortLabel: 'Beban Gedung',
      kwh: Math.round(annualBuildingKwh),
      fill: '#B85D38',
      note: 'Konsumsi listrik tahunan proyek berdasarkan kalkulator IKE',
    },
    {
      label: 'Estimasi Produksi PLTS Tahunan',
      shortLabel: 'Output PLTS',
      kwh: Math.round(annualPvKwh),
      fill: '#1E5643',
      note: `Kontribusi energi terbarukan (${solarOffsetPct.toFixed(1)}% dari beban gedung)`,
    },
    {
      label: 'Sisa Kebutuhan Grid PLN',
      shortLabel: 'Grid PLN Neto',
      kwh: Math.round(annualNetGridKwh),
      fill: '#515C55',
      note: 'Beban listrik bersih dari jaringan PLN setelah offset PLTS',
    },
  ];

  return {
    capacityKwp,
    panelEfficiencyPct: Number((efficiency * 100).toFixed(1)),
    localInsolationKwhM2Day,
    insolationSource,
    optimalTiltDeg,
    optimalAzimuthLabel,
    shadingFactor,
    shadingDeratePct: totalShadingLossPct,
    passiveShadingImpactPct,
    orientationFactor: sumOrientationRatio / 12,
    annualPvKwh,
    monthlyAvgPvKwh,
    annualBuildingKwh,
    annualNetGridKwh,
    specificYieldKwhPerKwp: capacityKwp > 0 ? annualPvKwh / capacityKwp : 0,
    solarOffsetPct,
    baselineIkeMonth,
    netIkeMonthAfterPv,
    annualSavingsRp,
    annualCo2AvoidedTon,
    estimatedCapexRp,
    paybackYears,
    monthlySeries,
    annualComparison,
  };
}
