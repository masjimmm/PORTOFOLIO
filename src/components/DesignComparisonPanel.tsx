import React, { useRef, useState } from 'react';
import { ArrowRight, GitCompareArrows, ImageDown, RotateCcw, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getUnitLabels,
  toDisplayCo2Ton,
  toDisplayFlux,
  toDisplayIke,
  toDisplayU,
  type UnitSystem,
} from '../utils/units';
import { exportComparisonChartPng } from '../utils/exportChartPng';

export interface OttvCompareEntry {
  label: string;
  city: string;
  typologyName?: string;
  limit?: number;
  wwrPct: number;
  glassName: string;
  shadingName: string;
  avg: number;
  maxVal: number;
  maxDir: string;
  passCount: number;
  activeCount: number;
  pass: boolean;
  directions: { short: string; name: string; tot: number }[];
}

export interface RttvCompareEntry {
  label: string;
  city: string;
  srr: number;
  ur: number;
  sc: number;
  total: number;
  limit: number;
  pass: boolean;
}

export interface IkeCompareEntry {
  label: string;
  typologyName: string;
  totalKwh: number;
  ikeMonth: number;
  costYear: number;
  costLabel: string;
  co2Ton: number;
  status: string;
  efLimit: number;
}

interface DesignComparisonPanelProps {
  activeModule: 'ottv' | 'rttv' | 'ike';
  unitSystem: UnitSystem;
  ottvA: OttvCompareEntry | null;
  ottvB: OttvCompareEntry | null;
  rttvA: RttvCompareEntry | null;
  rttvB: RttvCompareEntry | null;
  ikeA: IkeCompareEntry | null;
  ikeB: IkeCompareEntry | null;
  onCaptureA: () => void;
  onCaptureB: () => void;
  onLoadSample: () => void;
  onClear: () => void;
  onNotify?: (title: string, msg: string) => void;
}

export const DesignComparisonPanel: React.FC<DesignComparisonPanelProps> = ({
  activeModule,
  unitSystem,
  ottvA,
  ottvB,
  rttvA,
  rttvB,
  ikeA,
  ikeB,
  onCaptureA,
  onCaptureB,
  onLoadSample,
  onClear,
  onNotify,
}) => {
  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const [exportingPng, setExportingPng] = useState(false);

  const lbl = getUnitLabels(unitSystem);
  const fluxDec = unitSystem === 'metric' ? 1 : 2;

  const hasAny =
    activeModule === 'ottv'
      ? Boolean(ottvA || ottvB)
      : activeModule === 'rttv'
      ? Boolean(rttvA || rttvB)
      : Boolean(ikeA || ikeB);

  const canExportPng =
    activeModule === 'ottv'
      ? Boolean(ottvA && ottvB)
      : activeModule === 'rttv'
      ? Boolean(rttvA && rttvB)
      : Boolean(ikeA && ikeB);

  const moduleTitle =
    activeModule === 'ottv' ? 'OTTV' : activeModule === 'rttv' ? 'RTTV' : 'IKE';

  const handleDownloadPng = async () => {
    if (!canExportPng || exportingPng) return;
    setExportingPng(true);
    try {
      if (activeModule === 'ottv' && ottvA && ottvB) {
        const deltaSi = ottvA.avg - ottvB.avg;
        const pct = ottvA.avg > 0 ? (deltaSi / ottvA.avg) * 100 : 0;
        const ottvLimitSi = ottvB.limit ?? ottvA.limit ?? 35;
        const typoSubtitle = ottvB.typologyName ? `Tipologi: ${ottvB.typologyName}  |  ` : '';
        const file = await exportComparisonChartPng(chartWrapRef.current, {
          filePrefix: 'Grafik-Perbandingan-OTTV',
          title: 'Perbandingan OTTV 8 Mata Angin — Desain A vs Desain B',
          subtitle: `${typoSubtitle}Kota: ${ottvB.city}  |  Acuan SNI 6389:2020 (Batas <= ${toDisplayFlux(ottvLimitSi, unitSystem).toFixed(fluxDec)} ${lbl.flux})  |  Satuan: ${lbl.systemName}`,
          kpiItems: [
            {
              label: 'Desain A · Baseline (Lama)',
              value: `${toDisplayFlux(ottvA.avg, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
              accent: 'ink',
            },
            {
              label: 'Desain B · Optimasi (Baru)',
              value: `${toDisplayFlux(ottvB.avg, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
              accent: 'emerald',
            },
            {
              label: 'Efisiensi Termal Selubung',
              value:
                deltaSi >= 0
                  ? `−${toDisplayFlux(deltaSi, unitSystem).toFixed(fluxDec)} ${lbl.flux} (${pct.toFixed(1)}%)`
                  : `+${toDisplayFlux(Math.abs(deltaSi), unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
              accent: deltaSi >= 0 ? 'emerald' : 'alert',
            },
          ],
          legendItems: [
            { label: 'Desain A (Lama)', color: '#9E4A2A' },
            { label: 'Desain B (Baru)', color: '#1F5C46' },
          ],
        });
        onNotify?.('Grafik PNG Diunduh', `Berkas ${file} (resolusi tinggi 3×) siap dilampirkan ke laporan.`);
      } else if (activeModule === 'rttv' && rttvA && rttvB) {
        const deltaSi = rttvA.total - rttvB.total;
        const pct = rttvA.total > 0 ? (deltaSi / rttvA.total) * 100 : 0;
        const file = await exportComparisonChartPng(chartWrapRef.current, {
          filePrefix: 'Grafik-Perbandingan-RTTV',
          title: 'Perbandingan RTTV Selubung Atap — Desain A vs Desain B',
          subtitle: `Kota: ${rttvB.city}  |  SNI 6389:2020 Pasal 4.4 (Batas <= ${toDisplayFlux(rttvB.limit, unitSystem).toFixed(fluxDec)} ${lbl.flux})  |  Satuan: ${lbl.systemName}`,
          kpiItems: [
            {
              label: 'Desain A · Atap Lama',
              value: `${toDisplayFlux(rttvA.total, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
              accent: 'ink',
            },
            {
              label: 'Desain B · Atap Baru',
              value: `${toDisplayFlux(rttvB.total, unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
              accent: 'emerald',
            },
            {
              label: 'Penurunan Panas Atap',
              value:
                deltaSi >= 0
                  ? `−${toDisplayFlux(deltaSi, unitSystem).toFixed(fluxDec)} ${lbl.flux} (${pct.toFixed(1)}%)`
                  : `+${toDisplayFlux(Math.abs(deltaSi), unitSystem).toFixed(fluxDec)} ${lbl.flux}`,
              accent: deltaSi >= 0 ? 'emerald' : 'alert',
            },
          ],
          legendItems: [
            { label: 'Desain A (Atap Lama)', color: '#9E4A2A' },
            { label: 'Desain B (Atap Baru)', color: '#1F5C46' },
          ],
        });
        onNotify?.('Grafik PNG Diunduh', `Berkas ${file} (resolusi tinggi 3×) siap dilampirkan ke laporan.`);
      } else if (activeModule === 'ike' && ikeA && ikeB) {
        const deltaSi = ikeA.ikeMonth - ikeB.ikeMonth;
        const pct = ikeA.ikeMonth > 0 ? (deltaSi / ikeA.ikeMonth) * 100 : 0;
        const costSaved = ikeA.costYear - ikeB.costYear;
        const file = await exportComparisonChartPng(chartWrapRef.current, {
          filePrefix: 'Grafik-Perbandingan-IKE',
          title: 'Perbandingan IKE Bulanan — Desain A vs Desain B',
          subtitle: `Tipologi: ${ikeB.typologyName}  |  Permen ESDM No. 13/2012  |  Satuan: ${lbl.systemName}`,
          kpiItems: [
            {
              label: 'Desain A · Baseline',
              value: `${toDisplayIke(ikeA.ikeMonth, unitSystem).toFixed(2)} ${lbl.ikeMonth}`,
              accent: 'ink',
            },
            {
              label: 'Desain B · Optimasi',
              value: `${toDisplayIke(ikeB.ikeMonth, unitSystem).toFixed(2)} ${lbl.ikeMonth}`,
              accent: 'emerald',
            },
            {
              label: 'Penghematan Energi & Biaya',
              value: `${deltaSi >= 0 ? `−${pct.toFixed(1)}%` : `+${Math.abs(pct).toFixed(1)}%`} (${costSaved >= 0 ? 'Hemat' : 'Tambah'} Rp ${Math.round(Math.abs(costSaved) / 1e6).toLocaleString('id-ID')} Jt/thn)`,
              accent: deltaSi >= 0 ? 'emerald' : 'alert',
            },
          ],
          legendItems: [
            { label: 'Desain A (Baseline)', color: '#9E4A2A' },
            { label: 'Desain B (Optimasi)', color: '#1F5C46' },
          ],
        });
        onNotify?.('Grafik PNG Diunduh', `Berkas ${file} (resolusi tinggi 3×) siap dilampirkan ke laporan.`);
      }
    } catch (err) {
      onNotify?.(
        'Gagal Ekspor PNG',
        err instanceof Error ? err.message : 'Terjadi kendala saat membuat gambar grafik.'
      );
    } finally {
      setExportingPng(false);
    }
  };

  const renderOttvComparison = () => {
    const a = ottvA;
    const b = ottvB;
    const deltaSi = a && b ? a.avg - b.avg : null;
    const pctSaved = a && b && a.avg > 0 ? ((a.avg - b.avg) / a.avg) * 100 : null;
    const improved = deltaSi !== null && deltaSi > 0;

    const ottvLimitSi = b?.limit ?? a?.limit ?? 35;
    const sniLimitDisp = Number(toDisplayFlux(ottvLimitSi, unitSystem).toFixed(fluxDec));
    const chartData =
      a && b
        ? a.directions.map((da, idx) => {
            const db = b.directions[idx];
            return {
              arah: da.short,
              nama: da.name,
              desainA: Number(toDisplayFlux(da.tot, unitSystem).toFixed(fluxDec)),
              desainB: Number(toDisplayFlux(db.tot, unitSystem).toFixed(fluxDec)),
            };
          })
        : [];

    const maxChartVal = Math.max(
      sniLimitDisp * 1.25,
      ...chartData.map((d) => Math.max(d.desainA, d.desainB))
    );

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Slot A */}
          <div className="p-4 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] space-y-1.5">
            <p className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
              Desain A · Baseline (Lama)
            </p>
            {a ? (
              <>
                <p className="font-mono-data text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {toDisplayFlux(a.avg, unitSystem).toFixed(fluxDec)} {lbl.flux}
                </p>
                <p className="text-xs text-[#515C55] dark:text-[#A4B0A9]">
                  {a.city} · {a.pass ? 'Lulus SNI' : 'Tidak Lulus'} ({a.passCount}/{a.activeCount})
                </p>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate">
                  {a.glassName} · {a.shadingName}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#647068] dark:text-[#8E9B93] pt-1">
                Belum disimpan. Klik &ldquo;Simpan Desain A&rdquo; dengan parameter awal Anda.
              </p>
            )}
          </div>

          {/* Slot B */}
          <div className="p-4 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] space-y-1.5">
            <p className="text-[11px] font-mono-data text-[#1F5C46] dark:text-[#34D399]">
              Desain B · Optimasi (Baru)
            </p>
            {b ? (
              <>
                <p className="font-mono-data text-2xl font-semibold text-[#1F5C46] dark:text-[#34D399]">
                  {toDisplayFlux(b.avg, unitSystem).toFixed(fluxDec)} {lbl.flux}
                </p>
                <p className="text-xs text-[#515C55] dark:text-[#A4B0A9]">
                  {b.city} · {b.pass ? 'Lulus SNI' : 'Tidak Lulus'} ({b.passCount}/{b.activeCount})
                </p>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate">
                  {b.glassName} · {b.shadingName}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#647068] dark:text-[#8E9B93] pt-1">
                Ubah parameter selubung lalu klik &ldquo;Simpan Desain B&rdquo;.
              </p>
            )}
          </div>

          {/* Delta Efficiency Card */}
          <div className="p-4 rounded-lg bg-[#EDF6F2] dark:bg-[#152821] border border-[#C6E1D5] dark:border-[#245340] space-y-1.5">
            <p className="text-[11px] font-mono-data text-[#1F5C46] dark:text-[#6EE7B7]">
              Selisih &amp; Efisiensi Termal
            </p>
            {deltaSi !== null && pctSaved !== null ? (
              <>
                <p
                  className={`font-mono-data text-2xl font-semibold ${
                    improved
                      ? 'text-[#1F5C46] dark:text-[#34D399]'
                      : 'text-[#9E4A2A] dark:text-[#F09A79]'
                  }`}
                >
                  {improved
                    ? `−${toDisplayFlux(deltaSi, unitSystem).toFixed(fluxDec)}`
                    : `+${toDisplayFlux(Math.abs(deltaSi), unitSystem).toFixed(fluxDec)}`}{' '}
                  {lbl.flux}
                </p>
                <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
                  {improved
                    ? `Lebih efisien ${pctSaved.toFixed(1)}% dibanding Desain A`
                    : `Beban termal meningkat ${Math.abs(pctSaved).toFixed(1)}%`}
                </p>
                <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9] inline-flex items-center gap-1">
                  <span>{a?.pass ? 'Lulus' : 'Kritis'}</span>
                  <ArrowRight className="w-3 h-3" />
                  <span>{b?.pass ? 'Lulus SNI' : 'Kritis'}</span>
                </p>
              </>
            ) : (
              <p className="text-xs text-[#515C55] dark:text-[#A4B0A9] pt-1">
                Simpan Desain A dan Desain B untuk melihat perbandingan efisiensi.
              </p>
            )}
          </div>
        </div>

        {/* Interactive Recharts 8-Direction Grouped BarChart */}
        {a && b && (
          <div className="space-y-2.5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                Grafik perbandingan OTTV 8 mata angin ({lbl.flux}) — Recharts
              </span>
              <span className="font-mono-data text-[11px] text-[#9E4A2A] dark:text-[#F09A79]">
                Target SNI{(b?.typologyName || a?.typologyName) ? ` (${b?.typologyName || a?.typologyName})` : ''}: ≤ {sniLimitDisp} {lbl.flux}
              </span>
            </div>

            <div ref={chartWrapRef} className="w-full h-64 sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 14, right: 16, left: 0, bottom: 4 }}
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#DFDDD6" vertical={false} />
                  <XAxis
                    dataKey="arah"
                    tick={{ fontSize: 11, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                    axisLine={{ stroke: '#DFDDD6' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, Math.ceil(maxChartVal * 1.12)]}
                    tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(31, 92, 70, 0.06)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length < 2) return null;
                      const row = payload[0].payload as {
                        nama: string;
                        arah: string;
                        desainA: number;
                        desainB: number;
                      };
                      const diff = row.desainA - row.desainB;
                      const pct = row.desainA > 0 ? (diff / row.desainA) * 100 : 0;
                      return (
                        <div className="rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] px-3 py-2.5 shadow-sm text-xs space-y-1">
                          <p className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                            Tampak {row.nama} ({row.arah})
                          </p>
                          <p className="font-mono-data text-[#9E4A2A] dark:text-[#F09A79]">
                            Desain A: {row.desainA.toFixed(fluxDec)} {lbl.flux}
                          </p>
                          <p className="font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                            Desain B: {row.desainB.toFixed(fluxDec)} {lbl.flux}
                          </p>
                          <p className="font-mono-data text-[11px] text-[#515C55] dark:text-[#A4B0A9] pt-0.5 border-t border-[#ECEAE3] dark:border-[#222B26]">
                            {diff >= 0
                              ? `Hemat ${diff.toFixed(fluxDec)} ${lbl.flux} (${pct.toFixed(1)}%)`
                              : `Naik +${Math.abs(diff).toFixed(fluxDec)} ${lbl.flux}`}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '11px', fontFamily: 'Plus Jakarta Sans' }}
                  />
                  <ReferenceLine
                    y={sniLimitDisp}
                    stroke="#9E4A2A"
                    strokeDasharray="5 3"
                    strokeWidth={1.5}
                    label={{
                      value: `SNI ${sniLimitDisp}`,
                      position: 'insideTopRight',
                      fill: '#9E4A2A',
                      fontSize: 10,
                      fontFamily: 'JetBrains Mono',
                    }}
                  />
                  <Bar
                    dataKey="desainA"
                    name="Desain A (Lama)"
                    fill="#9E4A2A"
                    fillOpacity={0.78}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                  />
                  <Bar
                    dataKey="desainB"
                    name="Desain B (Baru)"
                    fill="#1F5C46"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderRttvComparison = () => {
    const a = rttvA;
    const b = rttvB;
    const deltaSi = a && b ? a.total - b.total : null;
    const pctSaved = a && b && a.total > 0 ? ((a.total - b.total) / a.total) * 100 : null;
    const improved = deltaSi !== null && deltaSi > 0;

    const rttvLimitSi = b?.limit ?? a?.limit ?? 35;
    const rttvLimitDisp = Number(toDisplayFlux(rttvLimitSi, unitSystem).toFixed(fluxDec));

    const rttvChartData =
      a && b
        ? [
            {
              name: 'Desain A (Atap Lama)',
              rttv: Number(toDisplayFlux(a.total, unitSystem).toFixed(fluxDec)),
              fill: '#9E4A2A',
              srr: a.srr,
            },
            {
              name: 'Desain B (Atap Baru)',
              rttv: Number(toDisplayFlux(b.total, unitSystem).toFixed(fluxDec)),
              fill: '#1F5C46',
              srr: b.srr,
            },
          ]
        : [];

    const maxRttvVal = Math.max(rttvLimitDisp * 1.25, ...rttvChartData.map((d) => d.rttv));

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] space-y-1.5">
            <p className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
              Desain A · Atap Lama
            </p>
            {a ? (
              <>
                <p className="font-mono-data text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {toDisplayFlux(a.total, unitSystem).toFixed(fluxDec)} {lbl.flux}
                </p>
                <p className="text-xs text-[#515C55] dark:text-[#A4B0A9]">
                  {a.city} · Skylight {a.srr.toFixed(1)}% · Ur {toDisplayU(a.ur, unitSystem).toFixed(2)} · SC {a.sc.toFixed(2)}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#647068] pt-1">Belum disimpan.</p>
            )}
          </div>

          <div className="p-4 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] space-y-1.5">
            <p className="text-[11px] font-mono-data text-[#1F5C46] dark:text-[#34D399]">
              Desain B · Atap Baru
            </p>
            {b ? (
              <>
                <p className="font-mono-data text-2xl font-semibold text-[#1F5C46] dark:text-[#34D399]">
                  {toDisplayFlux(b.total, unitSystem).toFixed(fluxDec)} {lbl.flux}
                </p>
                <p className="text-xs text-[#515C55] dark:text-[#A4B0A9]">
                  {b.city} · Skylight {b.srr.toFixed(1)}% · Ur {toDisplayU(b.ur, unitSystem).toFixed(2)} · SC {b.sc.toFixed(2)}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#647068] pt-1">Belum disimpan.</p>
            )}
          </div>

          <div className="p-4 rounded-lg bg-[#EDF6F2] dark:bg-[#152821] border border-[#C6E1D5] dark:border-[#245340] space-y-1.5">
            <p className="text-[11px] font-mono-data text-[#1F5C46] dark:text-[#6EE7B7]">
              Efisiensi Selubung Atap
            </p>
            {deltaSi !== null && pctSaved !== null ? (
              <>
                <p
                  className={`font-mono-data text-2xl font-semibold ${
                    improved
                      ? 'text-[#1F5C46] dark:text-[#34D399]'
                      : 'text-[#9E4A2A] dark:text-[#F09A79]'
                  }`}
                >
                  {improved
                    ? `−${toDisplayFlux(deltaSi, unitSystem).toFixed(fluxDec)}`
                    : `+${toDisplayFlux(Math.abs(deltaSi), unitSystem).toFixed(fluxDec)}`}{' '}
                  {lbl.flux}
                </p>
                <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
                  {improved
                    ? `Penurunan panas atap ${pctSaved.toFixed(1)}%`
                    : `Kenaikan panas atap ${Math.abs(pctSaved).toFixed(1)}%`}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#515C55] dark:text-[#A4B0A9] pt-1">
                Simpan Desain A dan B untuk melihat selisih.
              </p>
            )}
          </div>
        </div>

        {/* Interactive Recharts RTTV BarChart */}
        {a && b && (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                Grafik perbandingan RTTV ({lbl.flux}) — Recharts
              </span>
              <span className="font-mono-data text-[11px] text-[#9E4A2A] dark:text-[#F09A79]">
                Batas SNI: {rttvLimitDisp} {lbl.flux}
              </span>
            </div>
            <div ref={chartWrapRef} className="w-full h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={rttvChartData}
                  margin={{ top: 14, right: 20, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#DFDDD6" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fontFamily: 'Plus Jakarta Sans', fill: '#647068' }}
                    axisLine={{ stroke: '#DFDDD6' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, Math.ceil(maxRttvVal * 1.15)]}
                    tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(31, 92, 70, 0.06)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload[0]) return null;
                      const item = payload[0].payload as { name: string; rttv: number; srr: number };
                      return (
                        <div className="rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] px-3 py-2 shadow-sm text-xs space-y-0.5">
                          <p className="font-medium text-[#171B18] dark:text-[#EEF1EF]">{item.name}</p>
                          <p className="font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                            RTTV: {item.rttv.toFixed(fluxDec)} {lbl.flux}
                          </p>
                          <p className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                            Rasio skylight: {item.srr.toFixed(1)}%
                          </p>
                        </div>
                      );
                    }}
                  />
                  <ReferenceLine
                    y={rttvLimitDisp}
                    stroke="#9E4A2A"
                    strokeDasharray="5 3"
                    strokeWidth={1.5}
                    label={{
                      value: `SNI ${rttvLimitDisp}`,
                      position: 'insideTopRight',
                      fill: '#9E4A2A',
                      fontSize: 10,
                      fontFamily: 'JetBrains Mono',
                    }}
                  />
                  <Bar dataKey="rttv" radius={[4, 4, 0, 0]} maxBarSize={68}>
                    {rttvChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.fill} fillOpacity={idx === 0 ? 0.8 : 1} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderIkeComparison = () => {
    const a = ikeA;
    const b = ikeB;
    const deltaSi = a && b ? a.ikeMonth - b.ikeMonth : null;
    const pctSaved = a && b && a.ikeMonth > 0 ? ((a.ikeMonth - b.ikeMonth) / a.ikeMonth) * 100 : null;
    const costSaved = a && b ? a.costYear - b.costYear : null;
    const co2SavedSi = a && b ? a.co2Ton - b.co2Ton : null;
    const improved = deltaSi !== null && deltaSi > 0;

    const efLimitDisp = Number(
      toDisplayIke(b?.efLimit ?? a?.efLimit ?? 14, unitSystem).toFixed(2)
    );
    const ikeChartData =
      a && b
        ? [
            {
              name: 'Desain A (Baseline)',
              ike: Number(toDisplayIke(a.ikeMonth, unitSystem).toFixed(2)),
              fill: '#9E4A2A',
              costLabel: a.costLabel,
              status: a.status,
            },
            {
              name: 'Desain B (Optimasi)',
              ike: Number(toDisplayIke(b.ikeMonth, unitSystem).toFixed(2)),
              fill: '#1F5C46',
              costLabel: b.costLabel,
              status: b.status,
            },
          ]
        : [];

    const maxIkeVal = Math.max(efLimitDisp * 1.25, ...ikeChartData.map((d) => d.ike));

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] space-y-1.5">
            <p className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
              Desain A · Konsumsi Baseline
            </p>
            {a ? (
              <>
                <p className="font-mono-data text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {toDisplayIke(a.ikeMonth, unitSystem).toFixed(2)} {lbl.ikeMonth}
                </p>
                <p className="text-xs text-[#515C55] dark:text-[#A4B0A9]">
                  {a.status} · {a.costLabel}/thn · {Math.round(toDisplayCo2Ton(a.co2Ton, unitSystem))}{' '}
                  {lbl.co2Ton}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#647068] pt-1">Belum disimpan.</p>
            )}
          </div>

          <div className="p-4 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] space-y-1.5">
            <p className="text-[11px] font-mono-data text-[#1F5C46] dark:text-[#34D399]">
              Desain B · Konsumsi Efisien
            </p>
            {b ? (
              <>
                <p className="font-mono-data text-2xl font-semibold text-[#1F5C46] dark:text-[#34D399]">
                  {toDisplayIke(b.ikeMonth, unitSystem).toFixed(2)} {lbl.ikeMonth}
                </p>
                <p className="text-xs text-[#515C55] dark:text-[#A4B0A9]">
                  {b.status} · {b.costLabel}/thn · {Math.round(toDisplayCo2Ton(b.co2Ton, unitSystem))}{' '}
                  {lbl.co2Ton}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#647068] pt-1">Belum disimpan.</p>
            )}
          </div>

          <div className="p-4 rounded-lg bg-[#EDF6F2] dark:bg-[#152821] border border-[#C6E1D5] dark:border-[#245340] space-y-1.5">
            <p className="text-[11px] font-mono-data text-[#1F5C46] dark:text-[#6EE7B7]">
              Penghematan Energi &amp; Biaya
            </p>
            {deltaSi !== null && pctSaved !== null && costSaved !== null && co2SavedSi !== null ? (
              <>
                <p
                  className={`font-mono-data text-2xl font-semibold ${
                    improved
                      ? 'text-[#1F5C46] dark:text-[#34D399]'
                      : 'text-[#9E4A2A] dark:text-[#F09A79]'
                  }`}
                >
                  {improved ? `−${pctSaved.toFixed(1)}%` : `+${Math.abs(pctSaved).toFixed(1)}%`} IKE
                </p>
                <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
                  {costSaved >= 0
                    ? `Hemat Rp ${Math.round(costSaved / 1e6).toLocaleString('id-ID')} Jt/thn`
                    : `Tambah Rp ${Math.round(Math.abs(costSaved) / 1e6).toLocaleString('id-ID')} Jt/thn`}
                </p>
                <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
                  Reduksi emisi:{' '}
                  {Math.round(toDisplayCo2Ton(co2SavedSi, unitSystem)).toLocaleString('id-ID')}{' '}
                  {lbl.co2Ton}/thn
                </p>
              </>
            ) : (
              <p className="text-xs text-[#515C55] dark:text-[#A4B0A9] pt-1">
                Simpan Desain A dan B untuk melihat penghematan.
              </p>
            )}
          </div>
        </div>

        {/* Interactive Recharts IKE BarChart */}
        {a && b && (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                Grafik perbandingan IKE bulanan ({lbl.ikeMonth}) — Recharts
              </span>
              <span className="font-mono-data text-[11px] text-[#1F5C46] dark:text-[#34D399]">
                Batas Efisien ESDM: {efLimitDisp} {lbl.ikeMonth}
              </span>
            </div>
            <div ref={chartWrapRef} className="w-full h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={ikeChartData}
                  margin={{ top: 14, right: 20, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#DFDDD6" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fontFamily: 'Plus Jakarta Sans', fill: '#647068' }}
                    axisLine={{ stroke: '#DFDDD6' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, Number((maxIkeVal * 1.15).toFixed(1))]}
                    tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(31, 92, 70, 0.06)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload[0]) return null;
                      const item = payload[0].payload as {
                        name: string;
                        ike: number;
                        costLabel: string;
                        status: string;
                      };
                      return (
                        <div className="rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] px-3 py-2 shadow-sm text-xs space-y-0.5">
                          <p className="font-medium text-[#171B18] dark:text-[#EEF1EF]">{item.name}</p>
                          <p className="font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                            IKE: {item.ike.toFixed(2)} {lbl.ikeMonth}
                          </p>
                          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                            {item.status} · {item.costLabel}/thn
                          </p>
                        </div>
                      );
                    }}
                  />
                  <ReferenceLine
                    y={efLimitDisp}
                    stroke="#1F5C46"
                    strokeDasharray="5 3"
                    strokeWidth={1.5}
                    label={{
                      value: `Efisien ${efLimitDisp}`,
                      position: 'insideTopRight',
                      fill: '#1F5C46',
                      fontSize: 10,
                      fontFamily: 'JetBrains Mono',
                    }}
                  />
                  <Bar dataKey="ike" radius={[4, 4, 0, 0]} maxBarSize={68}>
                    {ikeChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.fill} fillOpacity={idx === 0 ? 0.8 : 1} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#ECEAE3] dark:border-[#222B26] pb-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
            <GitCompareArrows className="w-4 h-4 text-[#1F5C46] dark:text-[#34D399]" />
            <span>Perbandingan Desain {moduleTitle} (Desain Lama vs Desain Baru)</span>
          </div>
          <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
            Rekam konfigurasi awal sebagai Desain A, ubah parameter material/beban, lalu rekam sebagai Desain B untuk melihat grafik efisiensi secara interaktif.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          <button
            type="button"
            onClick={onCaptureA}
            className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-[#171B18] dark:text-[#EEF1EF] hover:border-[#9E4A2A] transition-colors whitespace-nowrap cursor-pointer"
          >
            Simpan Desain A
          </button>
          <button
            type="button"
            onClick={onCaptureB}
            className="px-3 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] transition-colors whitespace-nowrap cursor-pointer"
          >
            Simpan Desain B
          </button>
          <button
            type="button"
            onClick={onLoadSample}
            className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-[#1F5C46] dark:text-[#34D399] hover:bg-[#EDF6F2] dark:hover:bg-[#152821] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Muat Contoh</span>
          </button>
          {canExportPng && (
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={exportingPng}
              className="px-3 py-1.5 rounded-lg border border-[#1F5C46]/40 dark:border-[#34D399]/40 bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399] hover:border-[#1F5C46] dark:hover:border-[#34D399] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <ImageDown className="w-3.5 h-3.5" />
              <span>{exportingPng ? 'Menyiapkan PNG...' : 'Unduh PNG (HD)'}</span>
            </button>
          )}
          {hasAny && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Reset perbandingan"
              className="p-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-[#647068] hover:text-[#9E4A2A] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {activeModule === 'ottv' && renderOttvComparison()}
      {activeModule === 'rttv' && renderRttvComparison()}
      {activeModule === 'ike' && renderIkeComparison()}
    </div>
  );
};
