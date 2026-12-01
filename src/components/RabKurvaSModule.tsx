import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  Lock,
  Printer,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatIdr,
  RAB_DIVISIONS,
  resolveDivisionForItem,
  type RabDivisionId,
} from '../data/rabAhspData';
import { exportKurvaSExcel, type RabBoqLineItem } from '../utils/rabExcelExport';
import { exportKurvaSPdf } from '../utils/rabPdfExport';
import {
  buildDefaultDivisionSchedule,
  computeKurvaSData,
  type DailyFieldReportRecord,
  type DivisionScheduleWindow,
} from '../types/rabFieldOps';

interface RabKurvaSModuleProps {
  projectName: string;
  cityLabel: string;
  items: RabBoqLineItem[];
  sourceLabel: string;
  totalWeeks: number;
  onChangeTotalWeeks: (weeks: number) => void;
  scheduleWindows: Record<RabDivisionId, DivisionScheduleWindow>;
  onChangeScheduleWindows: (next: Record<RabDivisionId, DivisionScheduleWindow>) => void;
  dailyReports: DailyFieldReportRecord[];
  isSignedIn: boolean;
  onRequireAuthForExport: (label: string) => boolean;
  onGoToDailyReport: () => void;
  onLoadSample13Divisions?: () => void;
  onNotify: (title: string, msg: string) => void;
}

export const RabKurvaSModule: React.FC<RabKurvaSModuleProps> = ({
  projectName,
  cityLabel,
  items,
  sourceLabel,
  totalWeeks,
  onChangeTotalWeeks,
  scheduleWindows,
  onChangeScheduleWindows,
  dailyReports,
  isSignedIn,
  onRequireAuthForExport,
  onGoToDailyReport,
  onLoadSample13Divisions,
  onNotify,
}) => {
  const [inspectWeek, setInspectWeek] = useState<number>(4);
  const [tableView, setTableView] = useState<'division' | 'item'>('division');
  const [chartMode, setChartMode] = useState<'scurve' | 'deviation'>('scurve');

  const isBaselinePreview = items.length === 0;

  // When RAB has 0 items yet, use standard 13-division reference weights so Recharts Kurva S is always live & interactive
  const effectiveItems = useMemo<RabBoqLineItem[]>(() => {
    if (items.length > 0) return items;
    const stdWeights: Record<RabDivisionId, number> = {
      'div-1': 3,
      'div-2': 5,
      'div-3': 10,
      'div-4': 26,
      'div-5': 11,
      'div-6': 9,
      'div-7': 5,
      'div-8': 6,
      'div-9': 7,
      'div-10': 4,
      'div-11': 6,
      'div-12': 3,
      'div-13': 5,
    };
    return RAB_DIVISIONS.map((div) => {
      const w = stdWeights[div.id] || 5;
      const unitPrice = w * 10_000_000;
      return {
        id: `baseline-${div.id}`,
        hspkId: `baseline-${div.id}`,
        code: `BASE.${div.roman}`,
        name: `Acuan Baseline ${div.label}`,
        category: div.label,
        division: div.id,
        floor: div.defaultFloor,
        unit: 'ls',
        volumeHps: 1,
        unitPriceHps: unitPrice,
        contractUnitPrice: unitPrice,
        auditPhysicalVolume: 1,
      };
    });
  }, [items]);

  const kurva = useMemo(
    () =>
      computeKurvaSData({
        items: effectiveItems,
        totalWeeks,
        scheduleWindows,
        dailyReports,
        activeWeek: Math.min(totalWeeks, Math.max(1, inspectWeek)),
      }),
    [effectiveItems, totalWeeks, scheduleWindows, dailyReports, inspectWeek]
  );

  const activeDivisions = useMemo(
    () => kurva.divisionRows.filter((d) => d.itemCount > 0),
    [kurva.divisionRows]
  );

  // Per-item automatic weight (%) from total RAB & cumulative actual progress from daily reports
  const itemWeightRows = useMemo(() => {
    const cumByItem = new Map<string, number>();
    for (const rep of dailyReports) {
      for (const lg of rep.progressLogs) {
        cumByItem.set(lg.boqItemId, (cumByItem.get(lg.boqItemId) || 0) + lg.todayVolume);
      }
    }
    return effectiveItems.map((it) => {
      const div = resolveDivisionForItem({
        division: it.division,
        category: it.category,
        name: it.name,
      });
      const subtotal = it.volumeHps * it.unitPriceHps;
      const weightPct = kurva.totalRabNetto > 0 ? (subtotal / kurva.totalRabNetto) * 100 : 0;
      const actualVol = cumByItem.get(it.id) || 0;
      const completionPct =
        it.volumeHps > 0 ? Math.min(100, (actualVol / it.volumeHps) * 100) : 0;
      const actualWeightPct = (completionPct / 100) * weightPct;
      return {
        id: it.id,
        code: it.code,
        name: it.name,
        divisionRoman: div.roman,
        divisionShort: div.shortName,
        floor: it.floor || div.defaultFloor,
        unit: it.unit,
        rabVolume: it.volumeHps,
        actualVolume: actualVol,
        subtotal,
        weightPct,
        completionPct,
        actualWeightPct,
      };
    });
  }, [effectiveItems, dailyReports, kurva.totalRabNetto]);

  const handleAutoDistribute = () => {
    const next = buildDefaultDivisionSchedule(totalWeeks);
    onChangeScheduleWindows(next);
    onNotify(
      'Distribusi Kurva S Otomatis Diterapkan',
      `Jadwal 13 Divisi didistribusikan normal sepanjang ${totalWeeks} minggu.`
    );
  };

  const handleUpdateWindow = (
    divId: RabDivisionId,
    field: 'startWeek' | 'endWeek',
    val: number
  ) => {
    const clamped = Math.max(1, Math.min(totalWeeks, val || 1));
    const cur = scheduleWindows[divId] || { startWeek: 1, endWeek: Math.min(4, totalWeeks) };
    const nextWin: DivisionScheduleWindow =
      field === 'startWeek'
        ? { startWeek: clamped, endWeek: Math.max(clamped, cur.endWeek) }
        : { startWeek: Math.min(cur.startWeek, clamped), endWeek: clamped };
    onChangeScheduleWindows({
      ...scheduleWindows,
      [divId]: nextWin,
    });
  };

  const handleExportExcel = () => {
    if (!onRequireAuthForExport('Ekspor Jadwal & Kurva S (.xlsx)')) return;
    const file = exportKurvaSExcel({
      projectName: projectName || 'Proyek Gedung',
      cityLabel,
      totalWeeks,
      totalRabNetto: kurva.totalRabNetto,
      divisions: kurva.divisionRows.map((d) => ({
        roman: d.roman,
        label: d.label,
        subtotal: d.subtotal,
        weightPct: d.weightPct,
        startWeek: d.startWeek,
        endWeek: d.endWeek,
        actualProgressPct: d.actualDivisionCompletionPct,
      })),
      weeks: kurva.weeklySeries.map((w) => ({
        week: w.week,
        planWeeklyPct: w.planWeeklyPct,
        planCumPct: w.planCumPct,
        actualWeeklyPct: w.actualWeeklyPct,
        actualCumPct: w.actualCumPct,
        deviationPct: w.deviationPct,
      })),
    });
    onNotify('Kurva S Diekspor ke Excel', `File ${file} berhasil diunduh.`);
  };

  const effectiveEvalWeek = Math.min(totalWeeks, Math.max(1, inspectWeek));

  const handleExportPdf = () => {
    const statusLabel =
      kurva.status === 'ahead'
        ? 'Lebih Cepat (Ahead)'
        : kurva.status === 'delay'
        ? 'Terlambat (< -5%)'
        : 'Sesuai Jadwal';
    const file = exportKurvaSPdf({
      projectName: projectName || 'Proyek Gedung',
      cityLabel,
      totalWeeks,
      evalWeek: effectiveEvalWeek,
      totalRabNetto: kurva.totalRabNetto,
      planCumPct: kurva.currentPlanCumPct,
      actualCumPct: kurva.currentActualCumPct,
      deviationPct: kurva.currentDeviationPct,
      statusLabel,
      divisions: activeDivisions.map((d) => ({
        roman: d.roman,
        label: d.shortName,
        subtotal: d.subtotal,
        weightPct: d.weightPct,
        startWeek: d.startWeek,
        endWeek: d.endWeek,
        actualCompletionPct: d.actualDivisionCompletionPct,
        actualWeightPct: d.actualWeightPct,
      })),
      weeks: kurva.weeklySeries.map((w) => ({
        week: w.week,
        planWeeklyPct: w.planWeeklyPct,
        planCumPct: w.planCumPct,
        actualWeeklyPct: w.actualWeeklyPct,
        actualCumPct: w.actualCumPct,
        deviationPct: w.deviationPct,
      })),
    });
    onNotify('Kurva S Diekspor ke PDF', `File ${file} berhasil diunduh.`);
  };

  return (
    <div className="space-y-5">
      {/* Header Control Bar */}
      <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-mono-data text-[#1E5643] dark:text-[#34D399]">
              Jadwal Pelaksanaan &amp; Pengendalian Progres · Sumber: {sourceLabel}
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              Kurva S (Rencana vs Realisasi)
            </h2>
            <p className="text-xs text-[#515C55] dark:text-[#96A39B] max-w-2xl">
              Bobot (%) setiap pekerjaan dan divisi dihitung otomatis dari total RAB netto, sedangkan Kurva Realisasi tersinkron langsung dari input volume pada tab <strong>Laporan Harian</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoDistribute}
              className="px-3.5 py-2 rounded-xl bg-white/85 dark:bg-[#141A17]/85 border border-[#D8D5CD] dark:border-white/15 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer hover:border-[#1E5643]/40"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
              <span>Distribusi Normal Otomatis</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3.5 py-2 rounded-xl bg-white/85 dark:bg-[#141A17]/85 border border-[#D8D5CD] dark:border-white/15 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer hover:border-[#1E5643]/40"
            >
              <Printer className="w-3.5 h-3.5 text-[#B85D38]" />
              <span>Ekspor PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-4 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:text-[#0B1411] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor Kurva S (.xlsx)</span>
              {!isSignedIn && <Lock className="w-3 h-3 opacity-80" />}
            </button>
          </div>
        </div>

        {/* Project Duration + Evaluation Week Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-3 border-t border-[#E4DFD5]/80 dark:border-white/10 items-end">
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
              Durasi Proyek (Minggu)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={4}
                max={52}
                value={totalWeeks}
                onChange={(e) => {
                  const nextW = Math.max(4, Math.min(52, Number(e.target.value) || 16));
                  onChangeTotalWeeks(nextW);
                }}
                className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-sm font-semibold"
              />
              <span className="text-xs text-[#647068] whitespace-nowrap">Minggu</span>
            </div>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
              Evaluasi Minggu Berjalan (M1 – M{totalWeeks})
            </label>
            <div className="flex items-center gap-2.5">
              <input
                type="range"
                min={1}
                max={totalWeeks}
                value={effectiveEvalWeek}
                onChange={(e) => setInspectWeek(Number(e.target.value))}
                className="flex-1 accent-[#1E5643] cursor-pointer"
              />
              <span className="font-mono-data text-xs font-bold text-[#1E5643] dark:text-[#34D399] w-20 text-right">
                Minggu {effectiveEvalWeek}
              </span>
            </div>
          </div>

          <div className="sm:col-span-5 flex flex-wrap items-center justify-end gap-2">
            <span className="text-[11px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
              Total RAB Netto: <strong>{formatIdr(kurva.totalRabNetto)}</strong> · {dailyReports.length} laporan harian
            </span>
            <button
              type="button"
              onClick={onGoToDailyReport}
              className="px-3 py-1.5 rounded-xl bg-[#B85D38] hover:bg-[#9E4A2A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Input Realisasi Harian →</span>
            </button>
          </div>
        </div>
      </div>

      {/* Baseline Preview Callout when RAB has 0 items yet (Chart remains live & interactive) */}
      {isBaselinePreview && (
        <div className="rab-glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border border-[#1E5643]/25 dark:border-[#34D399]/25">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1E5643]/12 text-[#1E5643] dark:text-[#34D399] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#171B18] dark:text-[#EEF1EF]">
                Pratinjau Baseline 13 Divisi — RAB Sumber Belum Memiliki Item
              </p>
              <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">
                Grafik Recharts menampilkan distribusi bobot standar 13 divisi (100%). Tambahkan pekerjaan di tab <strong>Rencana Anggaran Biaya</strong> atau muat paket contoh untuk bobot proyek aktual.
              </p>
            </div>
          </div>
          {onLoadSample13Divisions && (
            <button
              type="button"
              onClick={onLoadSample13Divisions}
              className="px-3.5 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:text-[#0B1411] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Muat Paket Contoh 13 Divisi
            </button>
          )}
        </div>
      )}

      <>
          {/* 4 KPI Status Progres Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <div className="rab-glass-panel rounded-2xl p-4">
              <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">
                Rencana Kumulatif (Minggu {effectiveEvalWeek})
              </p>
              <p className="font-mono-data text-2xl font-bold text-[#171B18] dark:text-[#EEF1EF] mt-1 tabular-nums">
                {kurva.currentPlanCumPct.toFixed(2)}%
              </p>
              <p className="text-[10.5px] font-mono-data text-[#647068] mt-0.5">
                Target S-Curve s/d M{effectiveEvalWeek}
              </p>
            </div>

            <div className="rab-glass-panel rounded-2xl p-4">
              <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">
                Realisasi Aktual Kumulatif
              </p>
              <p className="font-mono-data text-2xl font-bold text-[#1E5643] dark:text-[#34D399] mt-1 tabular-nums">
                {kurva.currentActualCumPct.toFixed(2)}%
              </p>
              <p className="text-[10.5px] font-mono-data text-[#647068] mt-0.5">
                {kurva.latestReportedWeek > 0
                  ? `Tercatat s/d Minggu ${kurva.latestReportedWeek}`
                  : 'Belum ada input progres harian'}
              </p>
            </div>

            <div className="rab-glass-panel rounded-2xl p-4">
              <p className="text-[11px] text-[#515C55] dark:text-[#96A39B]">
                Deviasi Progres (+/- %)
              </p>
              <p
                className={`font-mono-data text-2xl font-bold mt-1 tabular-nums ${
                  kurva.status === 'delay'
                    ? 'text-[#B85D38] dark:text-[#F09A79]'
                    : 'text-[#1E5643] dark:text-[#34D399]'
                }`}
              >
                {kurva.currentDeviationPct >= 0
                  ? `+${kurva.currentDeviationPct.toFixed(2)}%`
                  : `${kurva.currentDeviationPct.toFixed(2)}%`}
              </p>
              <p className="text-[10.5px] font-mono-data text-[#647068] mt-0.5">
                Realisasi dikurangi Rencana
              </p>
            </div>

            <div
              className={`rounded-2xl p-4 border flex flex-col justify-between ${
                kurva.status === 'delay'
                  ? 'bg-[#B85D38]/12 border-[#B85D38]/40 text-[#5B210E] dark:text-[#FFD6C6]'
                  : kurva.status === 'ahead'
                  ? 'bg-[#1E5643]/12 border-[#1E5643]/40 text-[#113126] dark:text-[#C5F2DE]'
                  : 'bg-sky-500/10 border-sky-500/35 text-slate-900 dark:text-sky-100'
              }`}
            >
              <p className="text-[11px] font-semibold">Status Pengendalian Jadwal</p>
              <div className="flex items-center gap-2 mt-1">
                {kurva.status === 'delay' ? (
                  <AlertTriangle className="w-5 h-5 text-[#B85D38] shrink-0" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-[#1E5643] dark:text-[#34D399] shrink-0" />
                )}
                <span className="text-sm font-bold">
                  {kurva.status === 'ahead'
                    ? 'Lebih Cepat (Ahead)'
                    : kurva.status === 'delay'
                    ? 'Terlambat / Kritis (< -5%)'
                    : 'Sesuai Jadwal (On-Track)'}
                </span>
              </div>
              <p className="text-[10.5px] opacity-80 mt-0.5">
                {kurva.status === 'delay'
                  ? 'Perlu percepatan tenaga/shift kerja.'
                  : 'Progres fisik terkendali sesuai rencana.'}
              </p>
            </div>
          </div>

          {/* Interactive Recharts Kurva S Chart */}
          <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {chartMode === 'scurve'
                    ? 'Grafik Kurva S Kumulatif (Rencana vs Realisasi)'
                    : 'Grafik Deviasi Progres Kumulatif per Minggu (+/- %)'}
                </h3>
                <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                  Visualisasi interaktif Recharts — arahkan kursor ke tiap minggu untuk melihat bobot mingguan, kumulatif rencana, realisasi aktual, dan deviasi (+/- %).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl p-0.5 bg-white/80 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setChartMode('scurve')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                      chartMode === 'scurve'
                        ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    Kurva S Kumulatif
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('deviation')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                      chartMode === 'deviation'
                        ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    Deviasi (+/- %)
                  </button>
                </div>
                <span className="text-[11px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
                  M1–M{totalWeeks} · Evaluasi M{effectiveEvalWeek}
                </span>
              </div>
            </div>

            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'scurve' ? (
                  <ComposedChart
                    data={kurva.weeklySeries}
                    margin={{ top: 14, right: 18, left: 0, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="planCurveFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1E5643" stopOpacity={0.24} />
                        <stop offset="95%" stopColor="#1E5643" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,112,104,0.22)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#515C55' }} />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: '#515C55' }}
                    />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0]?.payload as
                          | {
                              week: number;
                              planWeeklyPct: number;
                              planCumPct: number;
                              actualWeeklyPct: number;
                              actualCumPct: number;
                              deviationPct: number;
                            }
                          | undefined;
                        if (!row) return null;
                        const dev = row.deviationPct;
                        const isDelay = dev < -5;
                        const isAhead = dev >= 1;
                        return (
                          <div className="rounded-2xl bg-white/95 dark:bg-[#101714]/95 border border-[#D8D5CD] dark:border-white/15 shadow-lg p-3 text-xs space-y-1.5 min-w-[215px]">
                            <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#E4DFD5] dark:border-white/10">
                              <span className="font-bold text-[#171B18] dark:text-[#EEF1EF]">
                                Minggu ke-{String(label).replace('M', '')}
                              </span>
                              <span
                                className={`font-mono-data text-[10.5px] font-bold px-2 py-0.5 rounded-md ${
                                  isDelay
                                    ? 'bg-[#B85D38]/15 text-[#B85D38]'
                                    : isAhead
                                    ? 'bg-[#1E5643]/15 text-[#1E5643] dark:text-[#34D399]'
                                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                }`}
                              >
                                {dev >= 0 ? `+${dev.toFixed(2)}%` : `${dev.toFixed(2)}%`}
                              </span>
                            </div>
                            <div className="flex justify-between font-mono-data">
                              <span className="text-[#515C55] dark:text-[#96A39B]">Rencana Kumulatif</span>
                              <span className="font-bold text-[#1E5643] dark:text-[#34D399]">
                                {row.planCumPct.toFixed(2)}%
                              </span>
                            </div>
                            <div className="flex justify-between font-mono-data">
                              <span className="text-[#515C55] dark:text-[#96A39B]">Realisasi Kumulatif</span>
                              <span className="font-bold text-[#B85D38] dark:text-[#F09A79]">
                                {row.actualCumPct.toFixed(2)}%
                              </span>
                            </div>
                            <div className="flex justify-between font-mono-data text-[11px] pt-1 border-t border-[#E4DFD5]/70 dark:border-white/10">
                              <span className="text-[#647068]">Bobot Mingguan (R / A)</span>
                              <span className="text-[#171B18] dark:text-[#EEF1EF]">
                                {row.planWeeklyPct.toFixed(2)}% / {row.actualWeeklyPct.toFixed(2)}%
                              </span>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <ReferenceLine
                      x={`M${effectiveEvalWeek}`}
                      stroke="#B85D38"
                      strokeDasharray="4 4"
                      label={{
                        value: `M${effectiveEvalWeek}`,
                        position: 'top',
                        fill: '#B85D38',
                        fontSize: 11,
                      }}
                    />
                    <Bar
                      dataKey="planWeeklyPct"
                      name="Bobot Rencana Mingguan (%)"
                      fill="rgba(30,86,67,0.22)"
                      radius={[4, 4, 0, 0]}
                      barSize={14}
                    />
                    <Bar
                      dataKey="actualWeeklyPct"
                      name="Bobot Realisasi Mingguan (%)"
                      fill="rgba(184,93,56,0.35)"
                      radius={[4, 4, 0, 0]}
                      barSize={14}
                    />
                    <Area
                      type="monotone"
                      dataKey="planCumPct"
                      name="Kurva S Rencana Kumulatif (%)"
                      stroke="#1E5643"
                      strokeWidth={2.6}
                      fill="url(#planCurveFill)"
                      dot={{ r: 3, fill: '#1E5643' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="actualCumPct"
                      name="Kurva S Realisasi Aktual (%)"
                      stroke="#B85D38"
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#B85D38' }}
                      activeDot={{ r: 6 }}
                    />
                  </ComposedChart>
                ) : (
                  <ComposedChart
                    data={kurva.weeklySeries}
                    margin={{ top: 14, right: 18, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,112,104,0.22)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#515C55' }} />
                    <YAxis
                      tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}%`}
                      tick={{ fontSize: 11, fill: '#515C55' }}
                    />
                    <Tooltip
                      formatter={(val, name) => [
                        `${Number(val ?? 0) >= 0 ? '+' : ''}${Number(val ?? 0).toFixed(2)}%`,
                        String(name),
                      ]}
                      labelFormatter={(lbl) => `Minggu ke-${String(lbl).replace('M', '')}`}
                      contentStyle={{
                        borderRadius: 14,
                        borderColor: '#E4DFD5',
                        fontSize: 12,
                        backgroundColor: 'rgba(255,255,255,0.96)',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <ReferenceLine y={0} stroke="#515C55" strokeWidth={1.2} />
                    <ReferenceLine
                      y={-5}
                      stroke="#B85D38"
                      strokeDasharray="4 4"
                      label={{
                        value: 'Batas Kritis (-5%)',
                        position: 'insideBottomRight',
                        fill: '#B85D38',
                        fontSize: 10.5,
                      }}
                    />
                    <ReferenceLine x={`M${effectiveEvalWeek}`} stroke="#1E5643" strokeDasharray="4 4" />
                    <Bar
                      dataKey="deviationPct"
                      name="Deviasi Kumulatif (Realisasi - Rencana %)"
                      radius={[4, 4, 4, 4]}
                      barSize={22}
                    >
                      {kurva.weeklySeries.map((entry) => (
                        <Cell
                          key={`dev-${entry.week}`}
                          fill={
                            entry.deviationPct < -5
                              ? '#B85D38'
                              : entry.deviationPct >= 0
                              ? '#1E5643'
                              : '#0284C7'
                          }
                        />
                      ))}
                    </Bar>
                  </ComposedChart>
                )}
              </ResponsiveContainer>
            </div>

            {/* Interactive Weekly Deviation Strip (Click any week to focus evaluation marker) */}
            <div className="pt-3 border-t border-[#E4DFD5]/75 dark:border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD]">
                  Rincian Mingguan (Klik Minggu untuk Memindahkan Garis Evaluasi)
                </span>
                <span className="text-[10.5px] font-mono-data text-[#647068]">
                  R = Rencana · A = Realisasi · Δ = Deviasi
                </span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {kurva.weeklySeries.map((wk) => {
                  const isActive = wk.week === effectiveEvalWeek;
                  const isDelay = wk.deviationPct < -5;
                  const isAhead = wk.deviationPct >= 0;
                  return (
                    <button
                      key={wk.week}
                      type="button"
                      onClick={() => setInspectWeek(wk.week)}
                      className={`shrink-0 min-w-[92px] rounded-xl px-2.5 py-2 text-left border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#1E5643]/12 dark:bg-[#34D399]/15 border-[#1E5643] dark:border-[#34D399] shadow-xs'
                          : 'bg-white/70 dark:bg-[#0D110F]/70 border-[#E4DFD5] dark:border-white/10 hover:border-[#1E5643]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-data text-[11px] font-bold text-[#171B18] dark:text-[#EEF1EF]">
                          {wk.label}
                        </span>
                        <span
                          className={`font-mono-data text-[10px] font-bold ${
                            isDelay
                              ? 'text-[#B85D38] dark:text-[#F09A79]'
                              : isAhead
                              ? 'text-[#1E5643] dark:text-[#34D399]'
                              : 'text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {wk.deviationPct >= 0
                            ? `+${wk.deviationPct.toFixed(1)}%`
                            : `${wk.deviationPct.toFixed(1)}%`}
                        </span>
                      </div>
                      <p className="font-mono-data text-[10px] text-[#515C55] dark:text-[#96A39B] mt-0.5 tabular-nums">
                        R {wk.planCumPct.toFixed(1)}% · A {wk.actualCumPct.toFixed(1)}%
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Division Schedule OR Per-Item Automatic Weight (%) Table */}
          <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {tableView === 'division'
                    ? `Tabel Bobot & Jadwal Pelaksanaan per Divisi (${activeDivisions.length} Divisi Aktif)`
                    : `Rincian Bobot (%) & Realisasi Setiap Pekerjaan (${itemWeightRows.length} Item)`}
                </h3>
                <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
                  {tableView === 'division'
                    ? 'Atur minggu mulai dan minggu selesai tiap divisi; grafik Kurva S langsung menyesuaikan secara real-time.'
                    : 'Bobot (%) tiap item dihitung otomatis terhadap Total RAB Netto dan realisasi volume diambil langsung dari Laporan Harian.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl p-0.5 bg-white/80 dark:bg-[#0D110F]/80 border border-[#D8D5CD] dark:border-white/15 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTableView('division')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                      tableView === 'division'
                        ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    Jadwal 13 Divisi
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableView('item')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                      tableView === 'item'
                        ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                        : 'text-[#515C55] dark:text-[#96A39B]'
                    }`}
                  >
                    Bobot Per Pekerjaan
                  </button>
                </div>
                <span className="font-mono-data text-xs font-semibold text-[#1E5643] dark:text-[#34D399]">
                  Total Bobot: 100.00%
                </span>
              </div>
            </div>

            {tableView === 'division' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#D8D5CD] dark:border-white/15 text-[#515C55] dark:text-[#96A39B]">
                      <th className="py-2.5 pr-2 font-semibold">Divisi Pekerjaan</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Biaya (Rp)</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Bobot</th>
                      <th className="py-2.5 px-2 font-semibold text-center">Mulai</th>
                      <th className="py-2.5 px-2 font-semibold text-center">Selesai</th>
                      <th className="py-2.5 px-2 font-semibold min-w-[200px]">
                        Rentang Jadwal (M1 – M{totalWeeks})
                      </th>
                      <th className="py-2.5 pl-2 font-semibold text-right">Realisasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4DFD5]/70 dark:divide-white/10">
                    {activeDivisions.map((div) => {
                      const leftPct = ((div.startWeek - 1) / totalWeeks) * 100;
                      const widthPct = ((div.endWeek - div.startWeek + 1) / totalWeeks) * 100;
                      return (
                        <tr key={div.id} className="hover:bg-[#1E5643]/6 dark:hover:bg-[#34D399]/8">
                          <td className="py-2.5 pr-2 font-medium text-[#171B18] dark:text-[#EEF1EF]">
                            <span className="font-mono-data font-bold text-[#1E5643] dark:text-[#34D399] mr-1.5">
                              {div.roman}.
                            </span>
                            {div.shortName}
                            <span className="text-[10.5px] text-[#647068] ml-1.5">
                              ({div.itemCount} item)
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-data tabular-nums whitespace-nowrap">
                            {formatIdr(div.subtotal)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-data font-bold text-[#1E5643] dark:text-[#34D399] tabular-nums">
                            {div.weightPct.toFixed(2)}%
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <input
                              type="number"
                              min={1}
                              max={totalWeeks}
                              value={div.startWeek}
                              onChange={(e) =>
                                handleUpdateWindow(div.id, 'startWeek', Number(e.target.value))
                              }
                              className="w-14 px-1.5 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-center"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <input
                              type="number"
                              min={div.startWeek}
                              max={totalWeeks}
                              value={div.endWeek}
                              onChange={(e) =>
                                handleUpdateWindow(div.id, 'endWeek', Number(e.target.value))
                              }
                              className="w-14 px-1.5 py-1 rounded-lg bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-center"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="relative h-5 rounded-md bg-[#ECEAE3]/80 dark:bg-white/10 overflow-hidden">
                              <div
                                className="absolute top-0.5 bottom-0.5 rounded bg-[#1E5643]/80 dark:bg-[#34D399]/80 flex items-center justify-center text-[9.5px] font-mono-data text-white dark:text-[#0B1411] font-semibold"
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${Math.max(6, widthPct)}%`,
                                }}
                              >
                                M{div.startWeek}–M{div.endWeek}
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono-data tabular-nums whitespace-nowrap">
                            <span className="font-semibold text-[#B85D38] dark:text-[#F09A79]">
                              {div.actualDivisionCompletionPct.toFixed(1)}%
                            </span>
                            <span className="block text-[10px] text-[#647068]">
                              ({div.actualWeightPct.toFixed(2)}% bobot)
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#D8D5CD] dark:border-white/15 text-[#515C55] dark:text-[#96A39B]">
                      <th className="py-2.5 pr-2 font-semibold">Divisi</th>
                      <th className="py-2.5 px-2 font-semibold">Uraian Pekerjaan</th>
                      <th className="py-2.5 px-2 font-semibold">Lantai</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Biaya (Rp)</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Bobot RAB</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Vol Realisasi / RAB</th>
                      <th className="py-2.5 pl-2 font-semibold text-right">Bobot Realisasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4DFD5]/70 dark:divide-white/10">
                    {itemWeightRows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#1E5643]/6 dark:hover:bg-[#34D399]/8">
                        <td className="py-2.5 pr-2 font-mono-data font-bold text-[#1E5643] dark:text-[#34D399] whitespace-nowrap">
                          {row.divisionRoman} · {row.divisionShort}
                        </td>
                        <td className="py-2.5 px-2 text-[#171B18] dark:text-[#EEF1EF] min-w-[220px]">
                          <p className="font-medium leading-snug">{row.name}</p>
                          <span className="font-mono-data text-[10px] text-[#647068]">
                            {row.code}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-[#515C55] dark:text-[#96A39B] whitespace-nowrap">
                          {row.floor}
                        </td>
                        <td className="py-2.5 px-2 font-mono-data text-right tabular-nums whitespace-nowrap">
                          {formatIdr(row.subtotal)}
                        </td>
                        <td className="py-2.5 px-2 font-mono-data text-right font-bold text-[#1E5643] dark:text-[#34D399] tabular-nums">
                          {row.weightPct.toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-2 font-mono-data text-right tabular-nums whitespace-nowrap">
                          {row.actualVolume.toFixed(1)} / {row.rabVolume.toFixed(1)} {row.unit}
                          <span className="block text-[10px] text-[#647068]">
                            ({row.completionPct.toFixed(1)}% fisik)
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 font-mono-data text-right font-semibold text-[#B85D38] dark:text-[#F09A79] tabular-nums">
                          {row.actualWeightPct.toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
      </>
    </div>
  );
};
