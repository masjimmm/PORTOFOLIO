import { DIRECTIONS, SNI_CITIES } from '../data/sniData';
import type { ClimateScenario } from './climateScenarios';
import { MONTH_FULL_ID, MONTH_SHORT_ID } from './historicalThermalGrid';
import type { SiteClimateSummary } from './siteClimateFetcher';
import {
  getUnitLabels,
  toDisplayDeltaT,
  toDisplayFlux,
  toDisplaySolarMj,
  toDisplayTemp,
  type UnitSystem,
} from './units';

export interface ClimateCsvExportOptions {
  preloadedArchive?: SiteMonthlyClimateArchive | null;
  activeScenario?: ClimateScenario | null;
}

export interface MonthlyClimateAverage {
  monthIndex: number; // 0..11
  monthShort: string;
  monthName: string;
  meanTempC: number;
  maxTempC: number;
  minTempC: number;
  meanHumidityPct: number | null;
  meanSolarMj: number | null;
  cddBase25: number; // Cooling Degree Days base 25°C (sum of max(0, Tmean - 25))
  sampleDays: number;
}

export interface SiteMonthlyClimateArchive {
  year: number;
  latitude: number;
  longitude: number;
  months: MonthlyClimateAverage[];
  annualMeanTempC: number;
  annualMaxTempC: number;
  annualMinTempC: number;
  annualMeanHumidityPct: number | null;
  annualMeanSolarMj: number | null;
  annualTotalCdd25: number;
}

export interface ClimateCsvExportResult {
  fileName: string;
  includedMonthlyArchive: boolean;
  archiveYear: number;
}

const ARCHIVE_YEAR = 2025;
const MONTHLY_ARCHIVE_CACHE: Record<string, SiteMonthlyClimateArchive> = {};

function archiveCacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: (string | number | null | undefined)[]): string {
  return cells.map(escapeCsvCell).join(',');
}

function slugifySiteName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return cleaned || 'tapak';
}

/**
 * Fetches 1 full calendar year (2025) of daily historical meteorological records
 * from Open-Meteo Archive API for a single site coordinate and aggregates into
 * 12 monthly averages (mean/max/min temp, RH, solar radiation, CDD base 25°C).
 */
export async function fetchMonthlySiteClimate(
  lat: number,
  lng: number
): Promise<SiteMonthlyClimateArchive> {
  const key = archiveCacheKey(lat, lng);
  if (MONTHLY_ARCHIVE_CACHE[key]) {
    return MONTHLY_ARCHIVE_CACHE[key];
  }

  const url =
    `https://archive-api.open-meteo.com/v1/archive` +
    `?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&start_date=${ARCHIVE_YEAR}-01-01&end_date=${ARCHIVE_YEAR}-12-31` +
    `&daily=temperature_2m_mean,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,shortwave_radiation_sum` +
    `&timezone=auto`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10000);
  let res: Response;
  try {
    res = await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timeoutId);
  }
  if (!res.ok) {
    throw new Error(`Layanan arsip suhu bulanan Open-Meteo merespons ${res.status}.`);
  }

  const data = await res.json();
  const daily = data?.daily;
  if (
    !daily ||
    !Array.isArray(daily.time) ||
    !Array.isArray(daily.temperature_2m_mean) ||
    daily.time.length === 0
  ) {
    throw new Error('Data arsip iklim bulanan tidak tersedia untuk koordinat ini.');
  }

  const times: string[] = daily.time;
  const tMean: (number | null)[] = daily.temperature_2m_mean || [];
  const tMax: (number | null)[] = daily.temperature_2m_max || [];
  const tMin: (number | null)[] = daily.temperature_2m_min || [];
  const rhMean: (number | null)[] = daily.relative_humidity_2m_mean || [];
  const solarSum: (number | null)[] = daily.shortwave_radiation_sum || [];

  const buckets = Array.from({ length: 12 }, () => ({
    meanSum: 0,
    meanCount: 0,
    maxSum: 0,
    maxCount: 0,
    minSum: 0,
    minCount: 0,
    rhSum: 0,
    rhCount: 0,
    solarSum: 0,
    solarCount: 0,
    cdd25: 0,
  }));

  for (let i = 0; i < times.length; i += 1) {
    const m = Number(times[i].slice(5, 7)) - 1;
    if (m < 0 || m > 11) continue;
    const b = buckets[m];

    const vMean = tMean[i];
    if (typeof vMean === 'number' && Number.isFinite(vMean)) {
      b.meanSum += vMean;
      b.meanCount += 1;
      if (vMean > 25) {
        b.cdd25 += vMean - 25;
      }
    }

    const vMax = tMax[i];
    if (typeof vMax === 'number' && Number.isFinite(vMax)) {
      b.maxSum += vMax;
      b.maxCount += 1;
    }

    const vMin = tMin[i];
    if (typeof vMin === 'number' && Number.isFinite(vMin)) {
      b.minSum += vMin;
      b.minCount += 1;
    }

    const vRh = rhMean[i];
    if (typeof vRh === 'number' && Number.isFinite(vRh)) {
      b.rhSum += vRh;
      b.rhCount += 1;
    }

    const vSolar = solarSum[i];
    if (typeof vSolar === 'number' && Number.isFinite(vSolar)) {
      b.solarSum += vSolar;
      b.solarCount += 1;
    }
  }

  const months: MonthlyClimateAverage[] = buckets.map((b, idx) => {
    const meanTempC = b.meanCount > 0 ? b.meanSum / b.meanCount : 27.0;
    const maxTempC = b.maxCount > 0 ? b.maxSum / b.maxCount : meanTempC + 3.5;
    const minTempC = b.minCount > 0 ? b.minSum / b.minCount : meanTempC - 3.5;
    const meanHumidityPct = b.rhCount > 0 ? b.rhSum / b.rhCount : null;
    const meanSolarMj = b.solarCount > 0 ? b.solarSum / b.solarCount : null;

    return {
      monthIndex: idx,
      monthShort: MONTH_SHORT_ID[idx],
      monthName: MONTH_FULL_ID[idx],
      meanTempC,
      maxTempC,
      minTempC,
      meanHumidityPct,
      meanSolarMj,
      cddBase25: b.cdd25,
      sampleDays: b.meanCount,
    };
  });

  const annualMeanTempC = months.reduce((s, m) => s + m.meanTempC, 0) / 12;
  const annualMaxTempC = months.reduce((s, m) => s + m.maxTempC, 0) / 12;
  const annualMinTempC = months.reduce((s, m) => s + m.minTempC, 0) / 12;

  const rhValid = months.filter((m) => m.meanHumidityPct !== null);
  const annualMeanHumidityPct =
    rhValid.length > 0
      ? rhValid.reduce((s, m) => s + (m.meanHumidityPct || 0), 0) / rhValid.length
      : null;

  const solarValid = months.filter((m) => m.meanSolarMj !== null);
  const annualMeanSolarMj =
    solarValid.length > 0
      ? solarValid.reduce((s, m) => s + (m.meanSolarMj || 0), 0) / solarValid.length
      : null;

  const annualTotalCdd25 = months.reduce((s, m) => s + m.cddBase25, 0);

  const archive: SiteMonthlyClimateArchive = {
    year: ARCHIVE_YEAR,
    latitude: lat,
    longitude: lng,
    months,
    annualMeanTempC,
    annualMaxTempC,
    annualMinTempC,
    annualMeanHumidityPct,
    annualMeanSolarMj,
    annualTotalCdd25,
  };

  MONTHLY_ARCHIVE_CACHE[key] = archive;
  return archive;
}

/**
 * Generates and downloads a structured 3-section UTF-8 BOM CSV file containing:
 *  1) Site Climate Metadata Header
 *  2) 12 Monthly Historical Averages + Annual Summary
 *  3) SNI 6389:2020 Table 8 Orientation & Roof Solar Factors
 */
export async function exportSiteClimateToCsv(
  climate: SiteClimateSummary,
  unitSystem: UnitSystem = 'metric',
  options: ClimateCsvExportOptions = {}
): Promise<ClimateCsvExportResult> {
  const lbl = getUnitLabels(unitSystem);
  const fluxDec = unitSystem === 'metric' ? 1 : 2;
  const isMetric = unitSystem === 'metric';
  const activeScenario = options.activeScenario ?? null;
  const solarMult = activeScenario?.solarFactorMultiplier ?? 1.0;

  let archive: SiteMonthlyClimateArchive | null = options.preloadedArchive ?? null;
  if (!archive) {
    try {
      archive = await fetchMonthlySiteClimate(climate.latitude, climate.longitude);
    } catch {
      archive = null;
    }
  }

  const sniCityObj =
    SNI_CITIES.find((c) => c.city === climate.matchedSniCity) || SNI_CITIES[0];

  const now = new Date();
  const stampDate = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const isoExported = now.toISOString();

  const elevVal =
    typeof climate.elevationM === 'number' && Number.isFinite(climate.elevationM)
      ? isMetric
        ? `${Math.round(climate.elevationM)} m`
        : `${Math.round(climate.elevationM * 3.28084)} ft`
      : 'N/A';

  const solarDailyDisplay = (mj: number) =>
    isMetric ? mj.toFixed(2) : toDisplaySolarMj(mj, unitSystem).toFixed(1);

  const cddDisplay = (cddC: number) =>
    isMetric ? cddC.toFixed(1) : (cddC * 1.8).toFixed(1);

  const lines: string[] = [];

  // =========================================================================
  // SECTION 1: SITE CLIMATE METADATA HEADER
  // =========================================================================
  lines.push(csvRow(['SECTION 1', 'METADATA IKLIM TAPAK (SITE CLIMATE METADATA)']));
  lines.push(csvRow(['Parameter', 'Nilai (Value)', 'Satuan / Catatan']));
  lines.push(csvRow(['Lokasi Tapak (Location Name)', climate.locationName, '']));
  if (climate.formattedAddress) {
    lines.push(csvRow(['Alamat Lengkap (Formatted Address)', climate.formattedAddress, '']));
  }
  lines.push(csvRow(['Wilayah / Provinsi (Admin Region)', climate.adminRegion || '-', '']));
  lines.push(csvRow(['Negara (Country)', climate.country || '-', '']));
  lines.push(csvRow(['Lintang (Latitude)', climate.latitude.toFixed(5), 'deg']));
  lines.push(csvRow(['Bujur (Longitude)', climate.longitude.toFixed(5), 'deg']));
  lines.push(csvRow(['Elevasi Tapak (Elevation)', elevVal, isMetric ? 'm dpl' : 'ft ASL']));
  lines.push(
    csvRow([
      'Kota Acuan SNI 6389:2020 (Matched SNI City)',
      climate.matchedSniCity,
      climate.nearestDistanceKm > 0 ? `Jarak ~${climate.nearestDistanceKm} km` : 'Cocok langsung',
    ])
  );
  lines.push(
    csvRow([
      'Suhu Rata-Rata 14 Hari (Observed Mean Temp)',
      toDisplayTemp(climate.avgTempC, unitSystem).toFixed(2),
      lbl.temp,
    ])
  );
  lines.push(
    csvRow([
      'Suhu Maksimum 14 Hari (Observed Max Temp)',
      toDisplayTemp(climate.maxTempC, unitSystem).toFixed(2),
      lbl.temp,
    ])
  );
  lines.push(
    csvRow([
      'Suhu Minimum 14 Hari (Observed Min Temp)',
      toDisplayTemp(climate.minTempC, unitSystem).toFixed(2),
      lbl.temp,
    ])
  );
  lines.push(
    csvRow([
      'Kelembapan Relatif 14 Hari (Observed Mean RH)',
      climate.avgHumidityPct.toFixed(1),
      '%',
    ])
  );
  lines.push(
    csvRow([
      'Radiasi Surya Harian 14 Hari (Observed Daily Solar)',
      solarDailyDisplay(climate.avgSolarMj),
      `${lbl.solarDaily}/hari`,
    ])
  );
  lines.push(
    csvRow([
      isMetric
        ? 'Selisih Suhu Puncak vs 25 °C (Delta T)'
        : 'Peak Temp Delta vs 77 °F (Delta T)',
      toDisplayDeltaT(climate.deltaTFrom25, unitSystem).toFixed(2),
      lbl.deltaT,
    ])
  );
  lines.push(csvRow(['Sistem Satuan (Unit System)', lbl.systemName, '']));
  lines.push(
    csvRow([
      'Tahun Arsip Historis Bulanan (Historical Archive Year)',
      archive ? String(archive.year) : 'Tidak tersedia (offline fallback)',
      'Open-Meteo ERA5 Reanalysis',
    ])
  );
  if (activeScenario) {
    lines.push(
      csvRow([
        'Skenario Iklim Aktif (Active Climate Scenario)',
        activeScenario.name,
        `Faktor Surya ×${activeScenario.solarFactorMultiplier.toFixed(2)} | ΔT ${activeScenario.tempDeltaC >= 0 ? '+' : ''}${activeScenario.tempDeltaC.toFixed(1)} °C`,
      ])
    );
  }
  lines.push(csvRow(['Rekomendasi Selubung (Envelope Guidance)', climate.guidance, '']));
  lines.push(csvRow(['Waktu Ekspor (Exported UTC)', isoExported, 'Green Building Lab']));
  lines.push('');

  // =========================================================================
  // SECTION 2: 12 MONTHLY HISTORICAL TEMPERATURE & CLIMATE AVERAGES
  // =========================================================================
  lines.push(
    csvRow([
      'SECTION 2',
      `RATA-RATA SUHU & IKLIM BULANAN HISTORIS (${ARCHIVE_YEAR}) — MONTHLY AVERAGES`,
    ])
  );

  const cddHeader = isMetric ? 'CDD Base 25 °C (degC-days)' : 'CDD Base 77 °F (degF-days)';
  lines.push(
    csvRow([
      'Bulan (Month)',
      'Kode',
      `Suhu Rata-Rata (${lbl.temp})`,
      `Suhu Maksimum (${lbl.temp})`,
      `Suhu Minimum (${lbl.temp})`,
      'Kelembapan Relatif (%)',
      `Radiasi Surya (${lbl.solarDaily}/hari)`,
      cddHeader,
    ])
  );

  if (archive) {
    archive.months.forEach((m) => {
      lines.push(
        csvRow([
          m.monthName,
          m.monthShort,
          toDisplayTemp(m.meanTempC, unitSystem).toFixed(2),
          toDisplayTemp(m.maxTempC, unitSystem).toFixed(2),
          toDisplayTemp(m.minTempC, unitSystem).toFixed(2),
          m.meanHumidityPct !== null ? m.meanHumidityPct.toFixed(1) : '',
          m.meanSolarMj !== null ? solarDailyDisplay(m.meanSolarMj) : '',
          cddDisplay(m.cddBase25),
        ])
      );
    });

    lines.push(
      csvRow([
        'Tahunan (Annual Mean / Total CDD)',
        'ANNUAL',
        toDisplayTemp(archive.annualMeanTempC, unitSystem).toFixed(2),
        toDisplayTemp(archive.annualMaxTempC, unitSystem).toFixed(2),
        toDisplayTemp(archive.annualMinTempC, unitSystem).toFixed(2),
        archive.annualMeanHumidityPct !== null ? archive.annualMeanHumidityPct.toFixed(1) : '',
        archive.annualMeanSolarMj !== null ? solarDailyDisplay(archive.annualMeanSolarMj) : '',
        cddDisplay(archive.annualTotalCdd25),
      ])
    );
  } else {
    lines.push(
      csvRow([
        'Catatan',
        'FALLBACK',
        'Arsip bulanan Open-Meteo tidak dapat dijangkau saat ekspor; gunakan metadata 14 hari & tabel faktor surya SNI.',
      ])
    );
  }
  lines.push('');

  // =========================================================================
  // SECTION 3: SNI 6389:2020 TABLE 8 SOLAR FACTORS (8 DIRECTIONS + ROOF)
  // =========================================================================
  lines.push(
    csvRow([
      'SECTION 3',
      `FAKTOR RADIASI SURYA SNI 6389:2020 TABEL 8 (SOLAR FACTORS) — ${sniCityObj.city}`,
    ])
  );
  lines.push(
    csvRow([
      'Orientasi (Orientation)',
      'Kode Arah',
      `Faktor Surya SF (${lbl.flux})`,
      'Faktor Surya SF SI (W/m²)',
      ...(activeScenario ? [`SF Skenario ${activeScenario.name} (W/m²)`] : []),
      'Acuan Aplikasi',
    ])
  );

  DIRECTIONS.forEach((d) => {
    const sfSi = sniCityObj[d.key];
    lines.push(
      csvRow([
        d.name,
        d.key,
        toDisplayFlux(sfSi, unitSystem).toFixed(fluxDec),
        sfSi.toFixed(1),
        ...(activeScenario ? [(sfSi * solarMult).toFixed(1)] : []),
        'OTTV Selubung Vertikal',
      ])
    );
  });

  lines.push(
    csvRow([
      'Atap / Skylight (Horizontal)',
      'ROOF',
      toDisplayFlux(sniCityObj.roof, unitSystem).toFixed(fluxDec),
      sniCityObj.roof.toFixed(1),
      ...(activeScenario ? [(sniCityObj.roof * solarMult).toFixed(1)] : []),
      'RTTV Selubung Atap',
    ])
  );

  // Assemble UTF-8 BOM CSV Blob & trigger download
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const slug = slugifySiteName(climate.locationName);
  const fileName = `iklim-tapak-${slug}-${stampDate}.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return {
    fileName,
    includedMonthlyArchive: Boolean(archive),
    archiveYear: ARCHIVE_YEAR,
  };
}
