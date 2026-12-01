import type { IkeCriteriaItem } from '../data/sniData';

export type RetrofitCategory =
  | 'Pencahayaan'
  | 'Tata Udara'
  | 'Selubung'
  | 'Peralatan'
  | 'Utilitas'
  | 'Otomasi'
  | 'Energi Terbarukan';

export interface IkeRetrofitOption {
  id: string;
  name: string;
  shortName: string;
  category: RetrofitCategory;
  description: string;
  impactSummary: string;
  /** Fractional reduction applied to each load bucket at 100% adoption (e.g. 0.42 = -42%) */
  acReduction: number;
  lightReduction: number;
  equipReduction: number;
  utilReduction: number;
  /** Optional renewable generation offset applied to remaining total kWh (e.g. 0.12 = -12%) */
  pvOffsetPct?: number;
  /** Estimated retrofit investment per m² gross floor area (Rp/m²) for payback context */
  capexPerM2Rp: number;
  standardRef: string;
}

export const IKE_RETROFIT_CATALOG: IkeRetrofitOption[] = [
  {
    id: 'led-lighting',
    name: 'Retrofit Lampu LED + Sensor Hunian',
    shortName: 'LED + Sensor',
    category: 'Pencahayaan',
    description:
      'Penggantian armatur TL/konvensional ke LED ≥ 110 lm/W dengan sensor gerak koridor & ruang rapat; juga menurunkan beban kalor internal AC.',
    impactSummary: 'Lampu −42% · AC −4%',
    acReduction: 0.04,
    lightReduction: 0.42,
    equipReduction: 0,
    utilReduction: 0,
    capexPerM2Rp: 48000,
    standardRef: 'SNI 6197:2020',
  },
  {
    id: 'hvac-optimization',
    name: 'Optimasi HVAC (VRF/Chiller Inverter & Setpoint 25 °C)',
    shortName: 'Optimasi HVAC',
    category: 'Tata Udara',
    description:
      'Konversi kompresor ke inverter COP tinggi, pembersihan koil berkala, dan kalibrasi setpoint ruang ke 25 °C ± 1 °C.',
    impactSummary: 'AC −26%',
    acReduction: 0.26,
    lightReduction: 0,
    equipReduction: 0,
    utilReduction: 0,
    capexPerM2Rp: 175000,
    standardRef: 'SNI 6390:2020',
  },
  {
    id: 'envelope-shading',
    name: 'Selubung Kaca Low-E / Film Tolak Panas + Peneduh',
    shortName: 'Selubung & Kaca',
    category: 'Selubung',
    description:
      'Pemasangan kaca film nano-ceramic atau upgrade Low-E + sirip peneduh sisi Timur/Barat untuk menekan OTTV di bawah 35 W/m².',
    impactSummary: 'AC −16%',
    acReduction: 0.16,
    lightReduction: 0,
    equipReduction: 0,
    utilReduction: 0,
    capexPerM2Rp: 135000,
    standardRef: 'SNI 6389:2020',
  },
  {
    id: 'daylight-dimming',
    name: 'Otomasi Peredupan Cahaya Alami (Daylight Dimming)',
    shortName: 'Daylight Dimming',
    category: 'Pencahayaan',
    description:
      'Sensor fotosel otomatis meredupkan lampu zona perimeter (0–4,5 m dari jendela) saat iluminansi alami ≥ 300 lux.',
    impactSummary: 'Lampu −22% · AC −2%',
    acReduction: 0.02,
    lightReduction: 0.22,
    equipReduction: 0,
    utilReduction: 0,
    capexPerM2Rp: 36000,
    standardRef: 'SNI 6197:2020',
  },
  {
    id: 'plug-load-mgmt',
    name: 'Manajemen Beban Stopkontak, PC & Ruang Server',
    shortName: 'Smart Plug & IT',
    category: 'Peralatan',
    description:
      'Kebijakan mode tidur otomatis workstation, smart power strip, serta konsolidasi virtualisasi & penataan lorong panas/dingin server.',
    impactSummary: 'Alat −18% · AC −2%',
    acReduction: 0.02,
    lightReduction: 0,
    equipReduction: 0.18,
    utilReduction: 0,
    capexPerM2Rp: 24000,
    standardRef: 'Audit Energi ESDM',
  },
  {
    id: 'vsd-utility',
    name: 'VSD Pompa, Motor IE3 & Lift Regeneratif',
    shortName: 'VSD & Utilitas',
    category: 'Utilitas',
    description:
      'Pemasangan Variable Speed Drive pada pompa booster/chilled water, exhaust fan basemen ber-sensor CO, serta drive lift efisien.',
    impactSummary: 'Utilitas −24%',
    acReduction: 0,
    lightReduction: 0,
    equipReduction: 0,
    utilReduction: 0.24,
    capexPerM2Rp: 55000,
    standardRef: 'Permen ESDM 13/2012',
  },
  {
    id: 'bas-scheduling',
    name: 'Building Automation System (BAS) & Jadwal Operasi',
    shortName: 'Otomasi BAS',
    category: 'Otomasi',
    description:
      'Penjadwalan nyala-mati terpusat AHU, lampu area umum, dan utilitas di luar jam kerja dengan pemantauan sub-metering real-time.',
    impactSummary: 'AC −10% · Lampu −12% · Util −8%',
    acReduction: 0.1,
    lightReduction: 0.12,
    equipReduction: 0,
    utilReduction: 0.08,
    capexPerM2Rp: 68000,
    standardRef: 'ISO 50001 / GREENSHIP',
  },
  {
    id: 'rooftop-pv',
    name: 'PLTS Atap (Rooftop Solar PV · Offset 12%)',
    shortName: 'PLTS Atap 12%',
    category: 'Energi Terbarukan',
    description:
      'Pembangkit listrik tenaga surya on-grid pada area dak atap untuk mensubstitusi 12% konsumsi listrik bersih dari jaringan PLN.',
    impactSummary: 'Grid Total −12%',
    acReduction: 0,
    lightReduction: 0,
    equipReduction: 0,
    utilReduction: 0,
    pvOffsetPct: 0.12,
    capexPerM2Rp: 145000,
    standardRef: 'Permen ESDM 2/2024',
  },
];

export interface IkeWhatIfInput {
  criteria: IkeCriteriaItem;
  areaM2: number;
  tariffRpPerKwh: number;
  emissionFactorKgPerKwh: number;
  acKwh: number;
  lightKwh: number;
  equipKwh: number;
  utilKwh: number;
}

export interface IkeBandResult {
  status: 'Sangat Efisien' | 'Efisien' | 'Cukup Efisien' | 'Boros';
  tone: 'good' | 'info' | 'warn' | 'bad';
}

export function classifyIkeMonth(
  ikeMonthSi: number,
  criteria: IkeCriteriaItem
): IkeBandResult {
  if (ikeMonthSi <= criteria.se) return { status: 'Sangat Efisien', tone: 'good' };
  if (ikeMonthSi <= criteria.ef) return { status: 'Efisien', tone: 'info' };
  if (ikeMonthSi <= criteria.ce) return { status: 'Cukup Efisien', tone: 'warn' };
  return { status: 'Boros', tone: 'bad' };
}

export interface IkeWhatIfResult {
  baseline: {
    acKwh: number;
    lightKwh: number;
    equipKwh: number;
    utilKwh: number;
    totalKwh: number;
    ikeMonth: number;
    ikeYear: number;
    costYearRp: number;
    co2TonYear: number;
    band: IkeBandResult;
  };
  projected: {
    acKwh: number;
    lightKwh: number;
    equipKwh: number;
    utilKwh: number;
    grossKwhBeforePv: number;
    pvOffsetKwh: number;
    totalKwh: number;
    ikeMonth: number;
    ikeYear: number;
    costYearRp: number;
    co2TonYear: number;
    band: IkeBandResult;
  };
  delta: {
    savedKwhMonth: number;
    savedKwhYear: number;
    savedPct: number;
    savedIkeMonth: number;
    savedIkeYear: number;
    savedRpYear: number;
    savedCo2TonYear: number;
    estCapexRp: number;
    estPaybackYears: number | null;
    gapToEfMonth: number; // projected - crit.ef (<=0 means compliant)
    gapToSeMonth: number; // projected - crit.se
    meetsEfTarget: boolean;
    meetsSeTarget: boolean;
    bandImproved: boolean;
  };
  /** Individual standalone savings for each catalog option at current adoptionPct */
  standaloneById: Record<
    string,
    { savedKwhMonth: number; savedIkeMonth: number; savedRpYear: number }
  >;
}

const BAND_RANK: Record<IkeBandResult['status'], number> = {
  Boros: 0,
  'Cukup Efisien': 1,
  Efisien: 2,
  'Sangat Efisien': 3,
};

export function evaluateIkeWhatIf(
  input: IkeWhatIfInput,
  selectedIds: string[],
  adoptionPct = 100
): IkeWhatIfResult {
  const area = Math.max(1, input.areaM2);
  const tariff = Math.max(1, input.tariffRpPerKwh);
  const ef = Math.max(0.05, input.emissionFactorKgPerKwh);
  const adoption = Math.min(1, Math.max(0.25, adoptionPct / 100));

  const baseAc = Math.max(0, input.acKwh);
  const baseLight = Math.max(0, input.lightKwh);
  const baseEquip = Math.max(0, input.equipKwh);
  const baseUtil = Math.max(0, input.utilKwh);
  const baseTotal = baseAc + baseLight + baseEquip + baseUtil;
  const baseIkeMonth = baseTotal / area;
  const baseIkeYear = baseIkeMonth * 12;
  const baseCostYear = baseTotal * 12 * tariff;
  const baseCo2Ton = (baseTotal * 12 * ef) / 1000;
  const baseBand = classifyIkeMonth(baseIkeMonth, input.criteria);

  const selectedSet = new Set(selectedIds);
  const activeRetrofits = IKE_RETROFIT_CATALOG.filter((r) => selectedSet.has(r.id));

  // Multiplicative compounding per end-use category avoids double-counting beyond physical limits
  let acFactor = 1;
  let lightFactor = 1;
  let equipFactor = 1;
  let utilFactor = 1;
  let pvFactor = 0;
  let capexPerM2 = 0;

  for (const r of activeRetrofits) {
    acFactor *= 1 - r.acReduction * adoption;
    lightFactor *= 1 - r.lightReduction * adoption;
    equipFactor *= 1 - r.equipReduction * adoption;
    utilFactor *= 1 - r.utilReduction * adoption;
    if (r.pvOffsetPct) {
      pvFactor = Math.min(0.45, pvFactor + r.pvOffsetPct * adoption);
    }
    capexPerM2 += r.capexPerM2Rp * adoption;
  }

  const projAc = baseAc * acFactor;
  const projLight = baseLight * lightFactor;
  const projEquip = baseEquip * equipFactor;
  const projUtil = baseUtil * utilFactor;
  const grossKwhBeforePv = projAc + projLight + projEquip + projUtil;
  const pvOffsetKwh = grossKwhBeforePv * pvFactor;
  const projTotal = Math.max(0, grossKwhBeforePv - pvOffsetKwh);

  const projIkeMonth = projTotal / area;
  const projIkeYear = projIkeMonth * 12;
  const projCostYear = projTotal * 12 * tariff;
  const projCo2Ton = (projTotal * 12 * ef) / 1000;
  const projBand = classifyIkeMonth(projIkeMonth, input.criteria);

  const savedKwhMonth = Math.max(0, baseTotal - projTotal);
  const savedKwhYear = savedKwhMonth * 12;
  const savedPct = baseTotal > 0 ? (savedKwhMonth / baseTotal) * 100 : 0;
  const savedIkeMonth = Math.max(0, baseIkeMonth - projIkeMonth);
  const savedIkeYear = savedIkeMonth * 12;
  const savedRpYear = Math.max(0, baseCostYear - projCostYear);
  const savedCo2TonYear = Math.max(0, baseCo2Ton - projCo2Ton);
  const estCapexRp = capexPerM2 * area;
  const estPaybackYears =
    estCapexRp > 0 && savedRpYear > 0 ? estCapexRp / savedRpYear : null;

  const standaloneById: Record<
    string,
    { savedKwhMonth: number; savedIkeMonth: number; savedRpYear: number }
  > = {};

  for (const r of IKE_RETROFIT_CATALOG) {
    const sAc = baseAc * r.acReduction * adoption;
    const sLight = baseLight * r.lightReduction * adoption;
    const sEquip = baseEquip * r.equipReduction * adoption;
    const sUtil = baseUtil * r.utilReduction * adoption;
    const sPv = r.pvOffsetPct ? baseTotal * r.pvOffsetPct * adoption : 0;
    const sKwh = Math.min(baseTotal, sAc + sLight + sEquip + sUtil + sPv);
    standaloneById[r.id] = {
      savedKwhMonth: sKwh,
      savedIkeMonth: sKwh / area,
      savedRpYear: sKwh * 12 * tariff,
    };
  }

  return {
    baseline: {
      acKwh: baseAc,
      lightKwh: baseLight,
      equipKwh: baseEquip,
      utilKwh: baseUtil,
      totalKwh: baseTotal,
      ikeMonth: baseIkeMonth,
      ikeYear: baseIkeYear,
      costYearRp: baseCostYear,
      co2TonYear: baseCo2Ton,
      band: baseBand,
    },
    projected: {
      acKwh: projAc,
      lightKwh: projLight,
      equipKwh: projEquip,
      utilKwh: projUtil,
      grossKwhBeforePv,
      pvOffsetKwh,
      totalKwh: projTotal,
      ikeMonth: projIkeMonth,
      ikeYear: projIkeYear,
      costYearRp: projCostYear,
      co2TonYear: projCo2Ton,
      band: projBand,
    },
    delta: {
      savedKwhMonth,
      savedKwhYear,
      savedPct,
      savedIkeMonth,
      savedIkeYear,
      savedRpYear,
      savedCo2TonYear,
      estCapexRp,
      estPaybackYears,
      gapToEfMonth: projIkeMonth - input.criteria.ef,
      gapToSeMonth: projIkeMonth - input.criteria.se,
      meetsEfTarget: projIkeMonth <= input.criteria.ef,
      meetsSeTarget: projIkeMonth <= input.criteria.se,
      bandImproved: BAND_RANK[projBand.status] > BAND_RANK[baseBand.status],
    },
    standaloneById,
  };
}

/**
 * Automatically selects a cost-effective retrofit bundle to bring the current building
 * below the Permen ESDM 13/2012 "Efisien" target (or "Sangat Efisien" if already Efisien).
 */
export function recommendRetrofitsForTarget(
  input: IkeWhatIfInput,
  adoptionPct = 100
): string[] {
  const area = Math.max(1, input.areaM2);
  const baseTotal =
    Math.max(0, input.acKwh) +
    Math.max(0, input.lightKwh) +
    Math.max(0, input.equipKwh) +
    Math.max(0, input.utilKwh);
  const baseIke = baseTotal / area;

  // Aim for Efficient if currently above Efficient; otherwise aim for Sangat Efisien
  const goalIke = baseIke > input.criteria.ef ? input.criteria.ef : input.criteria.se;

  // Rank options by kWh saved per Rp CapEx (highest ROI first)
  const preview = evaluateIkeWhatIf(input, [], adoptionPct);
  const ranked = [...IKE_RETROFIT_CATALOG].sort((a, b) => {
    const scoreA =
      (preview.standaloneById[a.id]?.savedKwhMonth ?? 0) / Math.max(1, a.capexPerM2Rp);
    const scoreB =
      (preview.standaloneById[b.id]?.savedKwhMonth ?? 0) / Math.max(1, b.capexPerM2Rp);
    return scoreB - scoreA;
  });

  const picked: string[] = [];
  for (const opt of ranked) {
    picked.push(opt.id);
    const res = evaluateIkeWhatIf(input, picked, adoptionPct);
    if (res.projected.ikeMonth <= goalIke) {
      break;
    }
  }
  return picked;
}

export function formatRupiahCompact(amountRp: number): string {
  if (amountRp >= 1e9) {
    return `Rp ${(amountRp / 1e9).toFixed(2)} M`;
  }
  if (amountRp >= 1e6) {
    return `Rp ${Math.round(amountRp / 1e6).toLocaleString('id-ID')} Jt`;
  }
  return `Rp ${Math.round(amountRp).toLocaleString('id-ID')}`;
}
