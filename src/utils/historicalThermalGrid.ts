export interface HistoricalThermalAnchor {
  lat: number;
  lng: number;
  elevationM: number;
  monthlyMeanC: number[]; // 12 entries: 0 = Jan ... 11 = Dec
  monthlyMaxC: number[];
  annualMeanC: number;
}

export interface HistoricalThermalGrid {
  centerLat: number;
  centerLng: number;
  year: number;
  gridSize: number; // 5 (5x5 = 25 real ERA5 historical grid points)
  spanDeg: number; // half-width in degrees (~0.12° ≈ 13.3 km)
  anchors: HistoricalThermalAnchor[]; // row-major 5x5
  fetchedAt: number;
}

export interface ThermalHeatPoint {
  lat: number;
  lng: number;
  tempC: number;
  weight: number; // normalized [0.08, 1.0] mapped cool -> hot
}

export type ThermalMonthSelection = number | 'annual'; // 0..11 or 'annual'

export interface ThermalMonthSlice {
  month: ThermalMonthSelection;
  monthLabel: string;
  siteTempC: number;
  minTempC: number;
  maxTempC: number;
  meanTempC: number;
  uhiDeltaC: number; // siteTempC - minTempC
  hotspotDeltaC: number; // maxTempC - minTempC
  severity: 'cool' | 'moderate' | 'elevated';
  severityLabel: string;
  insight: string;
  points: ThermalHeatPoint[];
  bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
}

export const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export const MONTH_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const GRID_CACHE: Record<string, HistoricalThermalGrid> = {};
const GRID_SIZE = 5;
const SPAN_DEG = 0.12; // ±0.12° (~13.3 km radius around project site)
const ARCHIVE_YEAR = 2025;

function cacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

/**
 * Fetches 1 full historical year of daily temperatures from Open-Meteo Archive API
 * across a 5×5 spatial grid (25 geographic coordinates) around the project site in a
 * single batched HTTP request, then aggregates into 12 monthly averages per point.
 */
export async function fetchHistoricalThermalGrid(
  centerLat: number,
  centerLng: number
): Promise<HistoricalThermalGrid> {
  const key = cacheKey(centerLat, centerLng);
  if (GRID_CACHE[key]) {
    return GRID_CACHE[key];
  }

  const coords: { lat: number; lng: number }[] = [];
  const step = (SPAN_DEG * 2) / (GRID_SIZE - 1);

  for (let row = 0; row < GRID_SIZE; row += 1) {
    // North to South
    const lat = centerLat + SPAN_DEG - row * step;
    for (let col = 0; col < GRID_SIZE; col += 1) {
      // West to East
      const lng = centerLng - SPAN_DEG + col * step;
      coords.push({
        lat: Number(Math.max(-85, Math.min(85, lat)).toFixed(4)),
        lng: Number(lng.toFixed(4)),
      });
    }
  }

  const latParam = coords.map((c) => c.lat).join(',');
  const lngParam = coords.map((c) => c.lng).join(',');

  const url =
    `https://archive-api.open-meteo.com/v1/archive` +
    `?latitude=${latParam}&longitude=${lngParam}` +
    `&start_date=${ARCHIVE_YEAR}-01-01&end_date=${ARCHIVE_YEAR}-12-31` +
    `&daily=temperature_2m_mean,temperature_2m_max&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Gagal mengambil data historis suhu bulanan dari Open-Meteo Archive.');
  }

  const raw = await res.json();
  const list: Array<{
    latitude?: number;
    longitude?: number;
    elevation?: number;
    daily?: {
      time?: string[];
      temperature_2m_mean?: (number | null)[];
      temperature_2m_max?: (number | null)[];
    };
  }> = Array.isArray(raw) ? raw : [raw];

  if (list.length === 0) {
    throw new Error('Data grid suhu historis kosong untuk koordinat ini.');
  }

  const anchors: HistoricalThermalAnchor[] = coords.map((coord, idx) => {
    const entry = list[idx] || list[0];
    const times = entry?.daily?.time || [];
    const means = entry?.daily?.temperature_2m_mean || [];
    const maxs = entry?.daily?.temperature_2m_max || [];

    const sumMean = new Array<number>(12).fill(0);
    const cntMean = new Array<number>(12).fill(0);
    const sumMax = new Array<number>(12).fill(0);
    const cntMax = new Array<number>(12).fill(0);

    for (let d = 0; d < times.length; d += 1) {
      const m = Number(times[d].slice(5, 7)) - 1;
      if (m < 0 || m > 11) continue;
      const mv = means[d];
      const xv = maxs[d];
      if (typeof mv === 'number' && Number.isFinite(mv)) {
        sumMean[m] += mv;
        cntMean[m] += 1;
      }
      if (typeof xv === 'number' && Number.isFinite(xv)) {
        sumMax[m] += xv;
        cntMax[m] += 1;
      }
    }

    const monthlyMeanC = sumMean.map((s, m) =>
      cntMean[m] > 0 ? Number((s / cntMean[m]).toFixed(2)) : 27.0
    );
    const monthlyMaxC = sumMax.map((s, m) =>
      cntMax[m] > 0 ? Number((s / cntMax[m]).toFixed(2)) : monthlyMeanC[m] + 3.5
    );
    const annualMeanC = Number(
      (monthlyMeanC.reduce((acc, v) => acc + v, 0) / 12).toFixed(2)
    );

    return {
      lat: coord.lat,
      lng: coord.lng,
      elevationM: typeof entry?.elevation === 'number' ? entry.elevation : 0,
      monthlyMeanC,
      monthlyMaxC,
      annualMeanC,
    };
  });

  const grid: HistoricalThermalGrid = {
    centerLat,
    centerLng,
    year: ARCHIVE_YEAR,
    gridSize: GRID_SIZE,
    spanDeg: SPAN_DEG,
    anchors,
    fetchedAt: Date.now(),
  };

  GRID_CACHE[key] = grid;
  return grid;
}

function readAnchorTemp(anchor: HistoricalThermalAnchor, month: ThermalMonthSelection): number {
  if (month === 'annual') return anchor.annualMeanC;
  return anchor.monthlyMeanC[month] ?? anchor.annualMeanC;
}

/**
 * Extracts a continuous cool-to-hot interpolated thermal field and Urban Heat Island
 * summary metrics for the selected historical month (or 12-month annual average).
 */
export function buildThermalMonthSlice(
  grid: HistoricalThermalGrid,
  month: ThermalMonthSelection
): ThermalMonthSlice {
  const n = grid.gridSize;
  const anchorTemps = grid.anchors.map((a) => readAnchorTemp(a, month));

  const minTempC = Math.min(...anchorTemps);
  const maxTempC = Math.max(...anchorTemps);
  const meanTempC = anchorTemps.reduce((s, v) => s + v, 0) / Math.max(1, anchorTemps.length);

  // Center anchor of the 5x5 grid is index 12 (row 2, col 2)
  const centerIdx = Math.floor(n / 2) * n + Math.floor(n / 2);
  const siteTempC = anchorTemps[centerIdx] ?? meanTempC;

  const uhiDeltaC = Math.max(0, siteTempC - minTempC);
  const hotspotDeltaC = Math.max(0, maxTempC - minTempC);

  // Use a meaningful temperature normalization window (at least 1.5°C span so flat areas don't exaggerate noise)
  const effectiveSpan = Math.max(1.5, maxTempC - minTempC);
  const normMin = maxTempC - effectiveSpan;

  // Bilinearly densify the 5x5 real ERA5 grid into a smooth 13x13 surface for crisp GPU/Canvas rendering
  const denseN = 13;
  const points: ThermalHeatPoint[] = [];

  const north = grid.anchors[0].lat;
  const south = grid.anchors[grid.anchors.length - 1].lat;
  const west = grid.anchors[0].lng;
  const east = grid.anchors[n - 1].lng;

  for (let r = 0; r < denseN; r += 1) {
    const v = (r / (denseN - 1)) * (n - 1);
    const r0 = Math.floor(v);
    const r1 = Math.min(n - 1, r0 + 1);
    const fy = v - r0;

    for (let c = 0; c < denseN; c += 1) {
      const u = (c / (denseN - 1)) * (n - 1);
      const c0 = Math.floor(u);
      const c1 = Math.min(n - 1, c0 + 1);
      const fx = u - c0;

      const t00 = anchorTemps[r0 * n + c0];
      const t10 = anchorTemps[r0 * n + c1];
      const t01 = anchorTemps[r1 * n + c0];
      const t11 = anchorTemps[r1 * n + c1];

      const top = t00 * (1 - fx) + t10 * fx;
      const bot = t01 * (1 - fx) + t11 * fx;
      const tempC = top * (1 - fy) + bot * fy;

      const lat = north - (r / (denseN - 1)) * (north - south);
      const lng = west + (c / (denseN - 1)) * (east - west);

      // Weight strictly mapped [0.06, 1.0] from cool -> hot
      const rawNorm = (tempC - normMin) / effectiveSpan;
      const weight = Math.max(0.06, Math.min(1.0, rawNorm));

      points.push({
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        tempC: Number(tempC.toFixed(2)),
        weight: Number(weight.toFixed(4)),
      });
    }
  }

  let severity: 'cool' | 'moderate' | 'elevated' = 'cool';
  let severityLabel = 'Zona Relatif Sejuk';
  let insight =
    'Tapak berada di zona termal relatif sejuk dibandingkan koridor sekitarnya; optimalkan ventilasi silang alami dan jaga tutupan vegetasi tapak.';

  if (uhiDeltaC >= 1.8 || siteTempC >= 29.0) {
    severity = 'elevated';
    severityLabel = 'Indikasi Heat Island Tinggi';
    insight =
      'Tapak berada di kantong panas perkotaan (UHI signifikan). Prioritaskan atap reflektif (SRI tinggi / green roof), vegetasi peneduh permukaan perkerasan, serta kaca Low-E SC rendah untuk menahan beban OTTV/RTTV.';
  } else if (uhiDeltaC >= 0.8 || siteTempC >= 27.2) {
    severity = 'moderate';
    severityLabel = 'Efek Heat Island Moderat';
    insight =
      'Terdeteksi gradien panas perkotaan moderat di sekitar tapak. Kurangi perkerasan kedap gelap, tambahkan koridor angin dan peneduh fasad Barat/Timur untuk mereduksi kenaikan suhu mikro.';
  }

  const monthLabel =
    month === 'annual' ? `Rata-Rata Tahunan ${grid.year}` : `${MONTH_FULL_ID[month]} ${grid.year}`;

  return {
    month,
    monthLabel,
    siteTempC,
    minTempC,
    maxTempC,
    meanTempC,
    uhiDeltaC,
    hotspotDeltaC,
    severity,
    severityLabel,
    insight,
    points,
    bounds: { north, south, east, west },
  };
}
