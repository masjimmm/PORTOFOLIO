export type UnitSystem = 'metric' | 'imperial';

// Exact ASHRAE / NIST SI <-> IP conversion constants
export const MM_PER_INCH = 25.4;
export const FT2_PER_M2 = 10.7639104167;
export const BTU_H_FT2_PER_W_M2 = 0.3169983306; // 1 W/m² = 0.31699833 BTU/(h·ft²)
export const U_IP_PER_SI = 0.1761101838; // 1 W/(m²·K) = 0.17611018 BTU/(h·ft²·°F)
export const R_IP_PER_SI = 5.6782633411; // 1 m²·K/W = 5.67826334 h·ft²·°F/BTU
export const K_IP_PER_SI = 0.5777893165; // 1 W/(m·K) = 0.57778932 BTU/(h·ft·°F)
export const LB_FT2_PER_KG_M2 = 0.2048161436; // 1 kg/m² = 0.20481614 lb/ft²
export const KBTU_FT2_PER_KWH_M2 = 0.3169983306; // 1 kWh/m² = 0.31699833 kBTU/ft²
export const BTU_FT2_PER_MJ_M2 = 88.0550918411; // 1 MJ/m² = 88.05509 BTU/ft²
export const LB_PER_KG = 2.2046226218;
export const SHORT_TON_PER_METRIC_TON = 1.1023113109;

export function roundNum(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

// Thickness: mm <-> in
export function toDisplayThickness(mm: number, unit: UnitSystem): number {
  return unit === 'metric' ? roundNum(mm, 1) : roundNum(mm / MM_PER_INCH, 2);
}
export function fromDisplayThickness(val: number, unit: UnitSystem): number {
  const safe = Number.isFinite(val) ? Math.max(0.05, val) : 1;
  return unit === 'metric' ? safe : safe * MM_PER_INCH;
}

// Area: m² <-> ft²
export function toDisplayArea(m2: number, unit: UnitSystem): number {
  return unit === 'metric' ? roundNum(m2, 1) : roundNum(m2 * FT2_PER_M2, 0);
}
export function fromDisplayArea(val: number, unit: UnitSystem): number {
  const safe = Number.isFinite(val) ? Math.max(0, val) : 0;
  return unit === 'metric' ? safe : safe / FT2_PER_M2;
}

// Heat flux / OTTV / RTTV / SF: W/m² <-> BTU/(h·ft²)
export function toDisplayFlux(wm2: number, unit: UnitSystem): number {
  return unit === 'metric' ? wm2 : wm2 * BTU_H_FT2_PER_W_M2;
}
export function fromDisplayFlux(val: number, unit: UnitSystem): number {
  const safe = Number.isFinite(val) ? Math.max(0, val) : 0;
  return unit === 'metric' ? safe : safe / BTU_H_FT2_PER_W_M2;
}

// U-value: W/(m²·K) <-> BTU/(h·ft²·°F)
export function toDisplayU(uSi: number, unit: UnitSystem): number {
  return unit === 'metric' ? uSi : uSi * U_IP_PER_SI;
}
export function fromDisplayU(val: number, unit: UnitSystem): number {
  const safe = Number.isFinite(val) ? Math.max(0.01, val) : 0.1;
  return unit === 'metric' ? safe : safe / U_IP_PER_SI;
}

// R-value: m²·K/W <-> h·ft²·°F/BTU
export function toDisplayR(rSi: number, unit: UnitSystem): number {
  return unit === 'metric' ? rSi : rSi * R_IP_PER_SI;
}

// Conductivity k: W/(m·K) <-> BTU/(h·ft·°F)
export function toDisplayK(kSi: number, unit: UnitSystem): number {
  return unit === 'metric' ? kSi : kSi * K_IP_PER_SI;
}
export function fromDisplayK(val: number, unit: UnitSystem): number {
  const safe = Number.isFinite(val) ? Math.max(0.01, val) : 0.04;
  return unit === 'metric' ? safe : safe / K_IP_PER_SI;
}

// Surface mass: kg/m² <-> lb/ft²
export function toDisplayMass(kgM2: number, unit: UnitSystem): number {
  return unit === 'metric' ? kgM2 : kgM2 * LB_FT2_PER_KG_M2;
}
export function fromDisplayMass(val: number, unit: UnitSystem): number {
  const safe = Number.isFinite(val) ? Math.max(0, val) : 0;
  return unit === 'metric' ? safe : safe / LB_FT2_PER_KG_M2;
}

// Temperature absolute: °C <-> °F
export function toDisplayTemp(tempC: number, unit: UnitSystem): number {
  return unit === 'metric' ? tempC : (tempC * 9) / 5 + 32;
}

// Temperature difference: K (Δ°C) <-> Δ°F
export function toDisplayDeltaT(deltaK: number, unit: UnitSystem): number {
  return unit === 'metric' ? deltaK : deltaK * 1.8;
}

// IKE / EUI: kWh/m² <-> kBTU/ft²
export function toDisplayIke(kwhM2: number, unit: UnitSystem): number {
  return unit === 'metric' ? kwhM2 : kwhM2 * KBTU_FT2_PER_KWH_M2;
}

// Solar daily irradiation: MJ/m² <-> BTU/ft²
export function toDisplaySolarMj(mjM2: number, unit: UnitSystem): number {
  return unit === 'metric' ? mjM2 : mjM2 * BTU_FT2_PER_MJ_M2;
}

// Emission factor: kg CO₂e/kWh <-> lb CO₂e/kWh
export function toDisplayEf(kgPerKwh: number, unit: UnitSystem): number {
  return unit === 'metric' ? kgPerKwh : kgPerKwh * LB_PER_KG;
}
export function fromDisplayEf(val: number, unit: UnitSystem): number {
  const safe = Number.isFinite(val) ? Math.max(0.05, val) : 0.1;
  return unit === 'metric' ? safe : safe / LB_PER_KG;
}

// CO₂ mass: metric ton <-> short ton
export function toDisplayCo2Ton(metricTon: number, unit: UnitSystem): number {
  return unit === 'metric' ? metricTon : metricTon * SHORT_TON_PER_METRIC_TON;
}

export function getUnitLabels(unit: UnitSystem) {
  if (unit === 'imperial') {
    return {
      systemName: 'Imperial (IP)',
      thickness: 'in',
      area: 'ft²',
      flux: 'BTU/h·ft²',
      fluxAscii: 'BTU/h.ft2',
      uVal: 'BTU/h·ft²·°F',
      uValAscii: 'BTU/h.ft2.F',
      rVal: 'h·ft²·°F/BTU',
      kVal: 'BTU/h·ft·°F',
      mass: 'lb/ft²',
      temp: '°F',
      deltaT: '°F',
      ikeMonth: 'kBTU/ft²/bln',
      ikeMonthAscii: 'kBTU/ft2/bln',
      ikeYear: 'kBTU/ft²/thn',
      ikeBase: 'kBTU/ft²',
      ikeBaseAscii: 'kBTU/ft2',
      solarDaily: 'BTU/ft²',
      solarKwh: 'kBTU/ft²/hari',
      ef: 'lb CO₂e/kWh',
      co2Ton: 'sh.ton CO₂e',
      co2TonAscii: 'sh.ton CO2e',
    };
  }
  return {
    systemName: 'Metrik (SI)',
    thickness: 'mm',
    area: 'm²',
    flux: 'W/m²',
    fluxAscii: 'W/m2',
    uVal: 'W/m²K',
    uValAscii: 'W/m2K',
    rVal: 'm²K/W',
    kVal: 'W/mK',
    mass: 'kg/m²',
    temp: '°C',
    deltaT: 'K',
    ikeMonth: 'kWh/m²/bln',
    ikeMonthAscii: 'kWh/m2/bln',
    ikeYear: 'kWh/m²/thn',
    ikeBase: 'kWh/m²',
    ikeBaseAscii: 'kWh/m2',
    solarDaily: 'MJ/m²',
    solarKwh: 'kWh/m²/hari',
    ef: 'kg CO₂e/kWh',
    co2Ton: 'ton CO₂e',
    co2TonAscii: 'tCO2e',
  };
}
