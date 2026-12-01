import {
  RAB_DIVISIONS,
  resolveDivisionForItem,
  type RabDivisionId,
} from '../data/rabAhspData';
import type { RabBoqLineItem } from '../utils/rabExcelExport';

export type WeatherCondition = 'Cerah' | 'Berawan / Mendung' | 'Hujan Ringan' | 'Hujan Deras';

export interface DivisionScheduleWindow {
  startWeek: number;
  endWeek: number;
}

export interface DailyProgressItemLog {
  boqItemId: string;
  floor: string;
  todayVolume: number;
}

export interface DailyWorkforceRow {
  id: string;
  role: string;
  count: number;
  note: string;
}

export interface DailyEquipmentRow {
  id: string;
  name: string;
  qty: number;
  unit: string;
  status: 'Beroperasi' | 'Standby' | 'Perawatan';
}

export interface DailyMaterialRow {
  id: string;
  name: string;
  volume: number;
  unit: string;
  supplier: string;
  qcStatus: 'Diterima' | 'Perlu Perbaikan' | 'Ditolak';
}

export interface DailyPhotoDoc {
  id: string;
  dataUrl: string;
  caption: string;
  floor: string;
  takenAt: string;
}

export interface DailyK3CheckItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface DailyFieldReportRecord {
  id: string;
  reportDate: string; // YYYY-MM-DD
  dayNumber: number;
  weekNumber: number;
  effectiveHours: number;
  weatherMorning: WeatherCondition;
  weatherNoon: WeatherCondition;
  weatherAfternoon: WeatherCondition;
  progressLogs: DailyProgressItemLog[];
  workforce: DailyWorkforceRow[];
  equipment: DailyEquipmentRow[];
  materials: DailyMaterialRow[];
  k3Checklist: DailyK3CheckItem[];
  k3Notes: string;
  fieldIssues: string;
  supervisorNote: string;
  photos: DailyPhotoDoc[];
}

export const DEFAULT_K3_CHECKLIST: DailyK3CheckItem[] = [
  { id: 'k3-apd', label: 'Kelengkapan APD Wajib (Helm, Rompi, Sepatu Safety)', checked: true },
  { id: 'k3-rambu', label: 'Rambu Keselamatan & Barikade Area Galian/Ketinggian', checked: true },
  { id: 'k3-perancah', label: 'Pemeriksaan Perancah / Scaffolding & Body Harness', checked: true },
  { id: 'k3-housekeeping', label: 'Kerapian Area Kerja (Housekeeping) & P3K Tersedia', checked: true },
];

export const DEFAULT_WORKFORCE_ROLES: DailyWorkforceRow[] = [
  { id: 'wf-1', role: 'Mandor Lapangan', count: 1, note: 'Pengawasan regu' },
  { id: 'wf-2', role: 'Kepala Tukang', count: 2, note: 'Kontrol mutu pasangan & struktur' },
  { id: 'wf-3', role: 'Tukang Batu / Besi / Kayu', count: 8, note: 'Pekerjaan utama' },
  { id: 'wf-4', role: 'Tukang MEP / Plumbing', count: 2, note: 'Instalasi utilitas' },
  { id: 'wf-5', role: 'Pekerja / Pembantu Tukang', count: 10, note: 'Dukungan logistik & cor' },
  { id: 'wf-6', role: 'Petugas K3 Konstruksi', count: 1, note: 'Safety briefing pagi' },
];

export const DEFAULT_EQUIPMENT_ROWS: DailyEquipmentRow[] = [
  { id: 'eq-1', name: 'Concrete Vibrator', qty: 2, unit: 'unit', status: 'Beroperasi' },
  { id: 'eq-2', name: 'Scaffolding Main Frame', qty: 40, unit: 'set', status: 'Beroperasi' },
  { id: 'eq-3', name: 'Bar Bender & Bar Cutter', qty: 1, unit: 'unit', status: 'Standby' },
];

export function createBlankDailyReport(
  reportDate: string,
  dayNumber = 1,
  weekNumber = 1
): DailyFieldReportRecord {
  return {
    id: `dlr_${reportDate}_${Math.random().toString(36).slice(2, 6)}`,
    reportDate,
    dayNumber,
    weekNumber,
    effectiveHours: 8,
    weatherMorning: 'Cerah',
    weatherNoon: 'Cerah',
    weatherAfternoon: 'Berawan / Mendung',
    progressLogs: [],
    workforce: DEFAULT_WORKFORCE_ROLES.map((w) => ({ ...w })),
    equipment: DEFAULT_EQUIPMENT_ROWS.map((e) => ({ ...e })),
    materials: [],
    k3Checklist: DEFAULT_K3_CHECKLIST.map((c) => ({ ...c })),
    k3Notes: 'Safety morning talk dilaksanakan pukul 07.45 WIB; seluruh pekerja mengenakan APD lengkap.',
    fieldIssues: '',
    supervisorNote: '',
    photos: [],
  };
}

/**
 * Generates realistic sequential S-curve windows across Divisi I–XIII for any totalWeeks duration.
 */
export function buildDefaultDivisionSchedule(
  totalWeeks: number
): Record<RabDivisionId, DivisionScheduleWindow> {
  const w = Math.max(4, Math.min(52, totalWeeks));
  const span = (startFrac: number, endFrac: number): DivisionScheduleWindow => {
    const startWeek = Math.max(1, Math.min(w, Math.round(startFrac * w) || 1));
    const endWeek = Math.max(startWeek, Math.min(w, Math.round(endFrac * w) || startWeek));
    return { startWeek, endWeek };
  };

  return {
    'div-1': span(0.0, 0.14), // Persiapan
    'div-2': span(0.06, 0.22), // Tanah
    'div-3': span(0.12, 0.32), // Pondasi
    'div-4': span(0.22, 0.62), // Beton Struktur
    'div-5': span(0.38, 0.72), // Dinding
    'div-6': span(0.50, 0.76), // Atap
    'div-7': span(0.62, 0.86), // Plafond
    'div-8': span(0.45, 0.85), // Plumbing
    'div-9': span(0.50, 0.90), // Elektrikal
    'div-10': span(0.75, 0.95), // Pengecatan
    'div-11': span(0.55, 0.88), // Fasad
    'div-12': span(0.78, 0.98), // Halaman
    'div-13': span(0.72, 1.0), // Finishing
  };
}

/**
 * Bell-curve weight distribution across [startWeek..endWeek] so plan curve forms a smooth S-curve.
 */
function bellDistribution(count: number): number[] {
  if (count <= 1) return [1];
  const raw: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count; // 0..1
    const bell = Math.sin(Math.PI * t);
    raw.push(0.35 + bell * bell);
  }
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => v / sum);
}

export interface ComputedKurvaSResult {
  totalRabNetto: number;
  divisionRows: {
    id: RabDivisionId;
    roman: string;
    label: string;
    shortName: string;
    itemCount: number;
    subtotal: number;
    weightPct: number;
    startWeek: number;
    endWeek: number;
    actualWeightPct: number;
    actualDivisionCompletionPct: number;
  }[];
  weeklySeries: {
    week: number;
    label: string;
    planWeeklyPct: number;
    planCumPct: number;
    actualWeeklyPct: number;
    actualCumPct: number;
    deviationPct: number;
  }[];
  latestReportedWeek: number;
  currentPlanCumPct: number;
  currentActualCumPct: number;
  currentDeviationPct: number;
  status: 'ahead' | 'ontrack' | 'delay';
}

export function computeKurvaSData(params: {
  items: RabBoqLineItem[];
  totalWeeks: number;
  scheduleWindows: Record<RabDivisionId, DivisionScheduleWindow>;
  dailyReports: DailyFieldReportRecord[];
  activeWeek?: number;
}): ComputedKurvaSResult {
  const { items, totalWeeks, scheduleWindows, dailyReports } = params;
  const wCount = Math.max(4, Math.min(52, totalWeeks));

  const totalRabNetto = items.reduce((s, it) => s + it.volumeHps * it.unitPriceHps, 0);

  // Aggregate actual volume per boqItemId per week from daily reports (clamped at rab volume)
  const itemById = new Map<string, RabBoqLineItem>();
  items.forEach((it) => itemById.set(it.id, it));

  const sortedReports = [...dailyReports].sort((a, b) =>
    a.reportDate.localeCompare(b.reportDate)
  );

  // Track cumulative volume per item to clamp total <= volumeHps cleanly
  const runningItemVol = new Map<string, number>();
  const actualWeeklyWeight = new Array<number>(wCount).fill(0);
  const actualDivWeight = new Map<RabDivisionId, number>();
  let latestReportedWeek = 0;

  for (const rep of sortedReports) {
    const wkIdx = Math.max(0, Math.min(wCount - 1, (rep.weekNumber || 1) - 1));
    if (rep.progressLogs.some((p) => p.todayVolume > 0)) {
      latestReportedWeek = Math.max(latestReportedWeek, wkIdx + 1);
    }
    for (const log of rep.progressLogs) {
      if (log.todayVolume <= 0) continue;
      const line = itemById.get(log.boqItemId);
      if (!line || line.volumeHps <= 0 || totalRabNetto <= 0) continue;

      const prevVol = runningItemVol.get(line.id) || 0;
      const cappedAdd = Math.max(0, Math.min(log.todayVolume, line.volumeHps - prevVol));
      runningItemVol.set(line.id, prevVol + cappedAdd);

      const lineTotalCost = line.volumeHps * line.unitPriceHps;
      const lineWeightPct = (lineTotalCost / totalRabNetto) * 100;
      const deltaWeightPct = (cappedAdd / line.volumeHps) * lineWeightPct;

      actualWeeklyWeight[wkIdx] += deltaWeightPct;
      const div = resolveDivisionForItem({
        division: line.division,
        category: line.category,
        name: line.name,
      });
      actualDivWeight.set(div.id, (actualDivWeight.get(div.id) || 0) + deltaWeightPct);
    }
  }

  // Compute plan weekly weights per division
  const planWeeklyWeight = new Array<number>(wCount).fill(0);

  const divisionRows = RAB_DIVISIONS.map((div) => {
    const divItems = items.filter(
      (it) =>
        resolveDivisionForItem({
          division: it.division,
          category: it.category,
          name: it.name,
        }).id === div.id
    );
    const subtotal = divItems.reduce((s, it) => s + it.volumeHps * it.unitPriceHps, 0);
    const weightPct = totalRabNetto > 0 ? (subtotal / totalRabNetto) * 100 : 0;
    const win = scheduleWindows[div.id] || { startWeek: 1, endWeek: Math.min(4, wCount) };
    const startW = Math.max(1, Math.min(wCount, win.startWeek));
    const endW = Math.max(startW, Math.min(wCount, win.endWeek));
    const len = endW - startW + 1;
    const dist = bellDistribution(len);
    for (let i = 0; i < len; i++) {
      planWeeklyWeight[startW - 1 + i] += weightPct * dist[i];
    }

    const actW = actualDivWeight.get(div.id) || 0;
    const actDivPct = weightPct > 0 ? Math.min(100, (actW / weightPct) * 100) : 0;

    return {
      id: div.id,
      roman: div.roman,
      label: div.label,
      shortName: div.shortName,
      itemCount: divItems.length,
      subtotal,
      weightPct,
      startWeek: startW,
      endWeek: endW,
      actualWeightPct: actW,
      actualDivisionCompletionPct: actDivPct,
    };
  });

  // Build weekly cumulative series
  let planCum = 0;
  let actualCum = 0;
  const weeklySeries = Array.from({ length: wCount }, (_, idx) => {
    const pw = planWeeklyWeight[idx];
    const aw = actualWeeklyWeight[idx];
    planCum = Math.min(100, planCum + pw);
    actualCum = Math.min(100, actualCum + aw);
    // Keep final plan week clean at 100% if items exist
    if (idx === wCount - 1 && totalRabNetto > 0) {
      planCum = 100;
    }
    const dev = actualCum - planCum;
    return {
      week: idx + 1,
      label: `M${idx + 1}`,
      planWeeklyPct: Number(pw.toFixed(2)),
      planCumPct: Number(planCum.toFixed(2)),
      actualWeeklyPct: Number(aw.toFixed(2)),
      actualCumPct: Number(actualCum.toFixed(2)),
      deviationPct: Number(dev.toFixed(2)),
    };
  });

  const evalWeek = Math.max(
    1,
    Math.min(wCount, params.activeWeek || latestReportedWeek || 1)
  );
  const evalPoint = weeklySeries[evalWeek - 1] || {
    planCumPct: 0,
    actualCumPct: 0,
    deviationPct: 0,
  };

  const currentDeviationPct = Number(
    (evalPoint.actualCumPct - evalPoint.planCumPct).toFixed(2)
  );
  const status: 'ahead' | 'ontrack' | 'delay' =
    currentDeviationPct > 1
      ? 'ahead'
      : currentDeviationPct < -5
      ? 'delay'
      : 'ontrack';

  return {
    totalRabNetto,
    divisionRows,
    weeklySeries,
    latestReportedWeek,
    currentPlanCumPct: evalPoint.planCumPct,
    currentActualCumPct: evalPoint.actualCumPct,
    currentDeviationPct,
    status,
  };
}
