import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Download, Loader2, ThermometerSun } from 'lucide-react';
import type { ClimateScenario } from '../utils/climateScenarios';
import {
  fetchMonthlySiteClimate,
  type SiteMonthlyClimateArchive,
} from '../utils/exportClimateCsv';
import { MONTH_FULL_ID, MONTH_SHORT_ID } from '../utils/historicalThermalGrid';

interface PassiveMonthlyTempChartProps {
  lat: number;
  lng: number;
  locationName: string;
  sniCity: string;
  selectedMonthIndex: number;
  onSelectMonthIndex: (monthIndex: number) => void;
  activeScenario?: ClimateScenario | null;
  onArchiveLoaded?: (archive: SiteMonthlyClimateArchive | null) => void;
  onExportCsv: () => void;
  exportingCsv: boolean;
}

type ComfortBandKey = 'cool' | 'comfort' | 'warm' | 'hot';

interface ComfortBandDef {
  key: ComfortBandKey;
  label: string;
  rangeLabel: string;
  minC: number;
  maxC: number;
  color: string;
  fill: string;
  significance: string;
}

const TROPICAL_COMFORT_BANDS: ComfortBandDef[] = [
  {
    key: 'cool',
    label: 'Sejuk Nyaman',
    rangeLabel: '≤ 24.5 °C',
    minC: 18,
    maxC: 24.5,
    color: '#0E7490',
    fill: '#0E7490',
    significance:
      'Beban pendinginan mekanis minimal; optimalkan bukaan ventilasi alami & pencahayaan siang.',
  },
  {
    key: 'comfort',
    label: 'Zona Nyaman Tropis',
    rangeLabel: '24.5 – 27.0 °C',
    minC: 24.5,
    maxC: 27.0,
    color: '#1E5643',
    fill: '#1E5643',
    significance:
      'Rentang termal ideal SNI 6390:2020 untuk arsitektur tropis lembap dengan ventilasi silang 0,5–0,8 m/s.',
  },
  {
    key: 'warm',
    label: 'Hangat Transisi',
    rangeLabel: '27.0 – 29.5 °C',
    minC: 27.0,
    maxC: 29.5,
    color: '#C98A2C',
    fill: '#C98A2C',
    significance:
      'Beban radiasi meningkat; overstek ≥ 1,1 m, sirip vertikal, dan kaca Low-E (SHGC ≤ 0,40) sangat efektif.',
  },
  {
    key: 'hot',
    label: 'Beban Panas Tinggi',
    rangeLabel: '> 29.5 °C',
    minC: 29.5,
    maxC: 39,
    color: '#B85D38',
    fill: '#B85D38',
    significance:
      'Risiko overheating & lonjakan beban AC puncak; wajib selubung OTTV ≤ 35 W/m² serta insulasi atap ganda.',
  },
];

function classifyComfortBand(tempC: number): ComfortBandDef {
  if (tempC <= 24.5) return TROPICAL_COMFORT_BANDS[0];
  if (tempC <= 27.0) return TROPICAL_COMFORT_BANDS[1];
  if (tempC <= 29.5) return TROPICAL_COMFORT_BANDS[2];
  return TROPICAL_COMFORT_BANDS[3];
}

function buildFallbackArchive(lat: number, lng: number): SiteMonthlyClimateArchive {
  // Deterministic tropical fallback curve when Open-Meteo Archive is unreachable
  const absLat = Math.abs(lat);
  const baseMean = Math.max(22.5, Math.min(28.4, 27.8 - absLat * 0.08));
  const seasonalOffsets = [-0.6, -0.5, -0.2, 0.2, 0.3, -0.1, -0.4, -0.2, 0.4, 0.9, 0.5, -0.3];

  const months = seasonalOffsets.map((off, idx) => {
    const meanTempC = Number((baseMean + off).toFixed(2));
    const maxTempC = Number((meanTempC + 4.1 + (off > 0 ? 0.5 : 0)).toFixed(2));
    const minTempC = Number((meanTempC - 3.6).toFixed(2));
    return {
      monthIndex: idx,
      monthShort: MONTH_SHORT_ID[idx],
      monthName: MONTH_FULL_ID[idx],
      meanTempC,
      maxTempC,
      minTempC,
      meanHumidityPct: Math.round(78 - off * 4),
      meanSolarMj: Number((17.6 + off * 1.4).toFixed(2)),
      cddBase25: Math.max(0, (meanTempC - 25) * 30),
      sampleDays: 30,
    };
  });

  return {
    year: 2025,
    latitude: lat,
    longitude: lng,
    months,
    annualMeanTempC: months.reduce((s, m) => s + m.meanTempC, 0) / 12,
    annualMaxTempC: months.reduce((s, m) => s + m.maxTempC, 0) / 12,
    annualMinTempC: months.reduce((s, m) => s + m.minTempC, 0) / 12,
    annualMeanHumidityPct: 78,
    annualMeanSolarMj: 17.6,
    annualTotalCdd25: months.reduce((s, m) => s + m.cddBase25, 0),
  };
}

export const PassiveMonthlyTempChart: React.FC<PassiveMonthlyTempChartProps> = ({
  lat,
  lng,
  locationName,
  sniCity,
  selectedMonthIndex,
  onSelectMonthIndex,
  activeScenario = null,
  onArchiveLoaded,
  onExportCsv,
  exportingCsv,
}) => {
  const [archive, setArchive] = useState<SiteMonthlyClimateArchive | null>(null);
  const [loading, setLoading] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const [highlightedBand, setHighlightedBand] = useState<ComfortBandKey | null>(null);

  const roundedLat = Number(lat.toFixed(2));
  const roundedLng = Number(lng.toFixed(2));

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setUsingFallback(false);

    fetchMonthlySiteClimate(lat, lng)
      .then((res) => {
        if (!cancelled) {
          setArchive(res);
          onArchiveLoaded?.(res);
        }
      })
      .catch(() => {
        if (!cancelled) {
          const fb = buildFallbackArchive(lat, lng);
          setArchive(fb);
          setUsingFallback(true);
          onArchiveLoaded?.(fb);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [roundedLat, roundedLng, lat, lng, onArchiveLoaded]);

  const scenarioDeltaC = activeScenario?.tempDeltaC ?? 0;

  const chartData = useMemo(() => {
    if (!archive) return [];
    return archive.months.map((m) => {
      const scenarioMeanC = Number((m.meanTempC + scenarioDeltaC).toFixed(2));
      const evaluatedMean = activeScenario ? scenarioMeanC : m.meanTempC;
      const band = classifyComfortBand(evaluatedMean);
      return {
        monthIndex: m.monthIndex,
        monthShort: m.monthShort,
        monthName: m.monthName,
        maxTempC: Number(m.maxTempC.toFixed(1)),
        meanTempC: Number(m.meanTempC.toFixed(1)),
        minTempC: Number(m.minTempC.toFixed(1)),
        scenarioMeanC: Number(scenarioMeanC.toFixed(1)),
        humidityPct: m.meanHumidityPct !== null ? Math.round(m.meanHumidityPct) : null,
        solarMj: m.meanSolarMj !== null ? Number(m.meanSolarMj.toFixed(1)) : null,
        bandKey: band.key,
        bandLabel: band.label,
        bandColor: band.color,
      };
    });
  }, [archive, activeScenario, scenarioDeltaC]);

  const bandCounts = useMemo(() => {
    const counts: Record<ComfortBandKey, number> = {
      cool: 0,
      comfort: 0,
      warm: 0,
      hot: 0,
    };
    for (const row of chartData) {
      counts[row.bandKey] += 1;
    }
    return counts;
  }, [chartData]);

  const yDomain = useMemo<[number, number]>(() => {
    if (chartData.length === 0) return [20, 36];
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (const d of chartData) {
      minVal = Math.min(minVal, d.minTempC, d.meanTempC, d.scenarioMeanC);
      maxVal = Math.max(maxVal, d.maxTempC, d.meanTempC, d.scenarioMeanC);
    }
    return [Math.max(14, Math.floor(minVal - 2)), Math.min(42, Math.ceil(maxVal + 2))];
  }, [chartData]);

  const activeMonthRow = chartData[selectedMonthIndex] || chartData[5] || null;
  const activeBand = activeMonthRow
    ? TROPICAL_COMFORT_BANDS.find((b) => b.key === activeMonthRow.bandKey) ||
      TROPICAL_COMFORT_BANDS[1]
    : TROPICAL_COMFORT_BANDS[1];

  const hottestMonth = useMemo(() => {
    if (chartData.length === 0) return null;
    return chartData.reduce((best, cur) => (cur.maxTempC > best.maxTempC ? cur : best), chartData[0]);
  }, [chartData]);

  const coolestMonth = useMemo(() => {
    if (chartData.length === 0) return null;
    return chartData.reduce((best, cur) => (cur.minTempC < best.minTempC ? cur : best), chartData[0]);
  }, [chartData]);

  return (
    <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-6 sm:p-7 shadow-sm space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4DFD5] dark:border-[#222B26] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            <ThermometerSun className="w-4 h-4 text-[#B85D38] dark:text-[#F09A79] shrink-0" />
            <span>Profil Suhu Historis 12 Bulan &amp; Zona Kenyamanan Tropis</span>
            {archive && (
              <span className="font-mono-data text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#242D28] text-[#515C55] dark:text-[#A4B0A9]">
                {usingFallback ? 'Model Tropis Lokal' : `Arsip ERA5 ${archive.year}`}
              </span>
            )}
          </div>
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Variasi suhu maksimum, rata-rata, dan minimum bulanan di{' '}
            <strong className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
              {locationName}
            </strong>{' '}
            (Acuan SNI: {sniCity}). Klik titik bulan untuk menyinkronkan potongan pasif.
          </p>
        </div>

        <button
          type="button"
          disabled={exportingCsv}
          onClick={onExportCsv}
          className="no-print px-3.5 py-2 rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] bg-[#F7F5F0] dark:bg-[#0D110F] hover:border-[#1E5643] dark:hover:border-[#34D399] hover:bg-white dark:hover:bg-[#171E1B] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          {exportingCsv ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1E5643] dark:text-[#34D399]" />
              <span>Menyiapkan CSV...</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
              <span>Ekspor CSV (12 Bln + SNI)</span>
            </>
          )}
        </button>
      </div>

      {/* Compact Annual & Active Month Telemetry Strip */}
      {archive && activeMonthRow && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#222B26] px-3.5 py-2.5">
            <span className="text-[11px] text-[#647068] dark:text-[#8E9B93] flex items-center gap-1">
              <Calendar className="w-3 h-3 text-[#1E5643] dark:text-[#34D399]" />
              Bulan Aktif ({activeMonthRow.monthShort})
            </span>
            <p className="font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
              {activeScenario ? activeMonthRow.scenarioMeanC.toFixed(1) : activeMonthRow.meanTempC.toFixed(1)} °C
            </p>
            <p className="text-[10.5px] font-medium mt-0.5" style={{ color: activeBand.color }}>
              {activeBand.label}
            </p>
          </div>

          <div className="rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#222B26] px-3.5 py-2.5">
            <span className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Rata-Rata Tahunan
            </span>
            <p className="font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
              {archive.annualMeanTempC.toFixed(1)} °C
            </p>
            <p className="font-mono-data text-[10.5px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
              CDD25: {Math.round(archive.annualTotalCdd25)} °C·hr
            </p>
          </div>

          <div className="rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#222B26] px-3.5 py-2.5">
            <span className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Puncak Terpanas
            </span>
            <p className="font-mono-data tabular-nums text-base font-semibold text-[#B85D38] dark:text-[#F09A79] mt-0.5">
              {hottestMonth ? `${hottestMonth.maxTempC.toFixed(1)} °C` : '—'}
            </p>
            <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
              {hottestMonth ? hottestMonth.monthName : '—'}
            </p>
          </div>

          <div className="rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#222B26] px-3.5 py-2.5">
            <span className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Minimum Tersejuk
            </span>
            <p className="font-mono-data tabular-nums text-base font-semibold text-[#0E7490] dark:text-[#38BDF8] mt-0.5">
              {coolestMonth ? `${coolestMonth.minTempC.toFixed(1)} °C` : '—'}
            </p>
            <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
              {coolestMonth ? coolestMonth.monthName : '—'}
            </p>
          </div>
        </div>
      )}

      {/* Recharts 12-Month Historical Temperature Line Chart */}
      <div className="w-full h-[290px] sm:h-[310px] rounded-xl bg-[#FAF8F4] dark:bg-[#0F1412] border border-[#E4DFD5] dark:border-[#222B26] p-3 sm:p-4">
        {loading && chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center gap-2 text-xs text-[#647068] dark:text-[#8E9B93]">
            <Loader2 className="w-4 h-4 animate-spin text-[#1E5643] dark:text-[#34D399]" />
            <span>Memuat profil suhu historis 12 bulan...</span>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 14, right: 16, left: -12, bottom: 4 }}
              onClick={(state) => {
                if (state && typeof state.activeTooltipIndex === 'number') {
                  onSelectMonthIndex(state.activeTooltipIndex);
                }
              }}
            >
              {/* Tropical Comfort Zone Shaded Reference Bands */}
              {TROPICAL_COMFORT_BANDS.map((band) => {
                const y1 = Math.max(yDomain[0], band.minC);
                const y2 = Math.min(yDomain[1], band.maxC);
                if (y2 <= y1) return null;
                const isEmphasized = highlightedBand === band.key;
                const baseOpacity =
                  highlightedBand === null ? (band.key === 'comfort' ? 0.08 : 0.04) : isEmphasized ? 0.22 : 0.02;
                return (
                  <ReferenceArea
                    key={band.key}
                    y1={y1}
                    y2={y2}
                    fill={band.fill}
                    fillOpacity={baseOpacity}
                    strokeOpacity={0}
                  />
                );
              })}

              <CartesianGrid strokeDasharray="3 4" stroke="#DDD7CC" strokeOpacity={0.55} />
              <XAxis
                dataKey="monthShort"
                tick={{ fontSize: 11, fill: '#515C55', fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={{ stroke: '#D8D2C6' }}
                tickLine={false}
              />
              <YAxis
                domain={yDomain}
                tick={{ fontSize: 11, fill: '#515C55', fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                unit="°"
              />

              {/* SNI 6390:2020 Reference Comfort Threshold (25.0 °C) */}
              <ReferenceLine
                y={25}
                stroke="#1E5643"
                strokeDasharray="5 4"
                strokeWidth={1.3}
                label={{
                  value: 'Acuan Nyaman 25°C',
                  position: 'insideTopRight',
                  fill: '#1E5643',
                  fontSize: 10,
                  fontFamily: 'JetBrains Mono, monospace',
                }}
              />

              {/* Active Selected Month Vertical Highlight */}
              {activeMonthRow && (
                <ReferenceLine
                  x={activeMonthRow.monthShort}
                  stroke="#1E5643"
                  strokeOpacity={0.45}
                  strokeWidth={1.5}
                />
              )}

              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0].payload as (typeof chartData)[number];
                  return (
                    <div className="rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] bg-white/95 dark:bg-[#141A17]/95 backdrop-blur-md shadow-lg p-3 text-xs space-y-1.5 min-w-[200px]">
                      <div className="flex items-center justify-between gap-3 border-b border-[#ECEAE3] dark:border-[#222B26] pb-1.5">
                        <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          {row.monthName}
                        </span>
                        <span
                          className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: `${row.bandColor}18`,
                            color: row.bandColor,
                          }}
                        >
                          {row.bandLabel}
                        </span>
                      </div>
                      <div className="space-y-1 font-mono-data tabular-nums text-[11px]">
                        <div className="flex justify-between gap-4">
                          <span className="text-[#647068] dark:text-[#8E9B93]">Maksimum (Tmax)</span>
                          <span className="font-semibold text-[#B85D38]">{row.maxTempC.toFixed(1)} °C</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#647068] dark:text-[#8E9B93]">Rata-rata (Tmean)</span>
                          <span className="font-semibold text-[#1E5643] dark:text-[#34D399]">
                            {row.meanTempC.toFixed(1)} °C
                          </span>
                        </div>
                        {activeScenario && (
                          <div className="flex justify-between gap-4">
                            <span className="text-[#0E7490] dark:text-[#38BDF8]">
                              Skenario ({activeScenario.name})
                            </span>
                            <span className="font-semibold text-[#0E7490] dark:text-[#38BDF8]">
                              {row.scenarioMeanC.toFixed(1)} °C
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between gap-4">
                          <span className="text-[#647068] dark:text-[#8E9B93]">Minimum (Tmin)</span>
                          <span className="font-semibold text-[#0E7490]">{row.minTempC.toFixed(1)} °C</span>
                        </div>
                        {row.humidityPct !== null && (
                          <div className="flex justify-between gap-4 pt-1 border-t border-[#ECEAE3] dark:border-[#222B26] text-[#515C55] dark:text-[#A4B0A9]">
                            <span>RH / Radiasi</span>
                            <span>
                              {row.humidityPct}% · {row.solarMj ?? '—'} MJ/m²
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }}
              />

              <Line
                type="monotone"
                dataKey="maxTempC"
                name="Suhu Maksimum"
                stroke="#B85D38"
                strokeWidth={2}
                dot={{ r: 3, fill: '#B85D38', strokeWidth: 0 }}
                activeDot={{ r: 5, fill: '#B85D38', stroke: '#FFFFFF', strokeWidth: 2 }}
              />
              <Line
                type="monotone"
                dataKey="meanTempC"
                name="Suhu Rata-Rata"
                stroke="#1E5643"
                strokeWidth={2.6}
                dot={{ r: 3.5, fill: '#1E5643', strokeWidth: 0 }}
                activeDot={{ r: 5.5, fill: '#1E5643', stroke: '#FFFFFF', strokeWidth: 2 }}
              />
              <Line
                type="monotone"
                dataKey="minTempC"
                name="Suhu Minimum"
                stroke="#0E7490"
                strokeWidth={1.8}
                strokeDasharray="4 3"
                dot={{ r: 2.5, fill: '#0E7490', strokeWidth: 0 }}
                activeDot={{ r: 4.5, fill: '#0E7490', stroke: '#FFFFFF', strokeWidth: 2 }}
              />
              {activeScenario && (
                <Line
                  type="monotone"
                  dataKey="scenarioMeanC"
                  name={`Skenario: ${activeScenario.name}`}
                  stroke="#C98A2C"
                  strokeWidth={2.2}
                  strokeDasharray="6 3"
                  dot={{ r: 3, fill: '#C98A2C', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#C98A2C', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Series Key Line Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[#B85D38] rounded-full inline-block" />
            <span>Tmax (Puncak Siang)</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#171B18] dark:text-[#EEF1EF]">
            <span className="w-4 h-0.5 bg-[#1E5643] rounded-full inline-block" />
            <span>Tmean (Rata-Rata Bulanan)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 border-t-2 border-dashed border-[#0E7490] inline-block" />
            <span>Tmin (Dini Hari)</span>
          </span>
          {activeScenario && (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#C98A2C]">
              <span className="w-4 h-0.5 border-t-2 border-dashed border-[#C98A2C] inline-block" />
              <span>Proyeksi {activeScenario.name}</span>
            </span>
          )}
        </div>
        <span className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
          Klik pita legenda di bawah untuk menyorot zona kenyamanan pada grafik
        </span>
      </div>

      {/* Dynamic Tropical Comfort Zone Legend */}
      <div className="space-y-2.5 pt-2 border-t border-[#E4DFD5] dark:border-[#222B26]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Legenda Dinamis Zona Kenyamanan Termal Tropis (Acuan SNI 6390:2020)
          </p>
          {highlightedBand && (
            <button
              type="button"
              onClick={() => setHighlightedBand(null)}
              className="text-[11px] font-medium text-[#1E5643] dark:text-[#34D399] hover:underline cursor-pointer"
            >
              Tampilkan semua zona
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {TROPICAL_COMFORT_BANDS.map((band) => {
            const count = bandCounts[band.key];
            const isSelected = highlightedBand === band.key;
            const isActiveMonthBand = activeBand.key === band.key;
            return (
              <button
                key={band.key}
                type="button"
                onClick={() =>
                  setHighlightedBand((prev) => (prev === band.key ? null : band.key))
                }
                onMouseEnter={() => setHighlightedBand(band.key)}
                onMouseLeave={() => setHighlightedBand(null)}
                aria-pressed={isSelected}
                className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer space-y-1.5 ${
                  isSelected
                    ? 'border-[#1E5643] dark:border-[#34D399] bg-[#F7F5F0] dark:bg-[#152821] shadow-xs'
                    : isActiveMonthBand
                    ? 'border-[#D5CEC2] dark:border-[#2E3C35] bg-[#FAF8F4] dark:bg-[#111815]'
                    : 'border-[#E4DFD5] dark:border-[#222B26] bg-white dark:bg-[#141A17] hover:border-[#C8C0B2] dark:hover:border-[#324039]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: band.color }}
                    />
                    <span className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                      {band.label}
                    </span>
                  </div>
                  <span className="font-mono-data text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md bg-[#F7F5F0] dark:bg-[#0D110F] text-[#39433D] dark:text-[#C5D0C9] shrink-0">
                    {count} bln
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 font-mono-data text-[10.5px]">
                  <span style={{ color: band.color }} className="font-semibold">
                    {band.rangeLabel}
                  </span>
                  {isActiveMonthBand && activeMonthRow && (
                    <span className="text-[10px] text-[#1E5643] dark:text-[#34D399]">
                      ● {activeMonthRow.monthShort} aktif
                    </span>
                  )}
                </div>

                <p className="text-[11px] leading-relaxed text-[#515C55] dark:text-[#96A39B]">
                  {band.significance}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
