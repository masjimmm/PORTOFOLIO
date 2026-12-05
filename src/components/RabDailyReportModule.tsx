import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CloudRain,
  Download,
  HardHat,
  Lock,
  Package,
  Plus,
  Printer,
  ShieldCheck,
  Sun,
  Trash2,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import { resolveDivisionForItem } from '../data/rabAhspData';
import {
  exportDailyFieldReportExcel,
  type RabBoqLineItem,
} from '../utils/rabExcelExport';
import { exportDailyFieldReportPdf } from '../utils/rabPdfExport';
import {
  createBlankDailyReport,
  type DailyFieldReportRecord,
  type WeatherCondition,
} from '../types/rabFieldOps';

interface RabDailyReportModuleProps {
  projectName: string;
  cityLabel: string;
  items: RabBoqLineItem[];
  floors: string[];
  totalWeeks: number;
  dailyReports: DailyFieldReportRecord[];
  onChangeDailyReports: (next: DailyFieldReportRecord[]) => void;
  isSignedIn: boolean;
  onRequireAuthForExport: (label: string) => boolean;
  onGoToKurvaS: () => void;
  onLoadSample13Divisions?: () => void;
  onNotify: (title: string, msg: string) => void;
}

const WEATHER_OPTIONS: WeatherCondition[] = [
  'Cerah',
  'Berawan / Mendung',
  'Hujan Ringan',
  'Hujan Deras',
];

export const RabDailyReportModule: React.FC<RabDailyReportModuleProps> = ({
  projectName,
  cityLabel,
  items,
  floors,
  totalWeeks,
  dailyReports,
  onChangeDailyReports,
  isSignedIn,
  onRequireAuthForExport,
  onGoToKurvaS,
  onLoadSample13Divisions,
  onNotify,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedReportId, setSelectedReportId] = useState<string>(
    () => dailyReports[0]?.id || ''
  );

  // Quick-add states for progress, workforce, equipment, materials, photos
  const [floorFilter, setFloorFilter] = useState<string>('Semua');
  const [pickItemId, setPickItemId] = useState<string>(() => items[0]?.id || '');
  const [pickTodayVol, setPickTodayVol] = useState<number>(2);

  const [newWfRole, setNewWfRole] = useState('');
  const [newWfCount, setNewWfCount] = useState(2);
  const [newEqName, setNewEqName] = useState('');
  const [newEqQty, setNewEqQty] = useState(1);

  const [matName, setMatName] = useState('');
  const [matVol, setMatVol] = useState(10);
  const [matUnit, setMatUnit] = useState('m³');
  const [matSupplier, setMatSupplier] = useState('');
  const [matQc, setMatQc] = useState<'Diterima' | 'Perlu Perbaikan' | 'Ditolak'>('Diterima');

  const [photoFloor, setPhotoFloor] = useState<string>(() => floors[1] || 'Lantai 1');
  const [photoCaption, setPhotoCaption] = useState<string>('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const activeReport = useMemo<DailyFieldReportRecord>(() => {
    const found = dailyReports.find((r) => r.id === selectedReportId);
    return found || dailyReports[0] || createBlankDailyReport(todayIso, 1, 1);
  }, [dailyReports, selectedReportId, todayIso]);

  const updateActiveReport = (
    updater: (prev: DailyFieldReportRecord) => DailyFieldReportRecord
  ) => {
    const exists = dailyReports.some((r) => r.id === activeReport.id);
    if (!exists) {
      const updated = updater(activeReport);
      onChangeDailyReports([updated, ...dailyReports]);
      setSelectedReportId(updated.id);
      return;
    }
    onChangeDailyReports(
      dailyReports.map((r) => (r.id === activeReport.id ? updater(r) : r))
    );
  };

  const handleCreateNewReportDay = () => {
    const sorted = [...dailyReports].sort((a, b) => a.reportDate.localeCompare(b.reportDate));
    const last = sorted[sorted.length - 1];
    let nextDate = todayIso;
    if (last) {
      const d = new Date(`${last.reportDate}T00:00:00`);
      d.setDate(d.getDate() + 1);
      nextDate = d.toISOString().slice(0, 10);
    }
    const nextDay = (last?.dayNumber || 0) + 1;
    const nextWeek = Math.min(totalWeeks, Math.max(1, Math.ceil(nextDay / 7)));
    const fresh = createBlankDailyReport(nextDate, nextDay, nextWeek);
    onChangeDailyReports([fresh, ...dailyReports]);
    setSelectedReportId(fresh.id);
    onNotify(
      'Laporan Harian Baru Dibuat',
      `Hari ke-${nextDay} (Minggu ${nextWeek} · ${nextDate}) siap diisi.`
    );
  };

  const totalRabNetto = useMemo(
    () => items.reduce((s, it) => s + it.volumeHps * it.unitPriceHps, 0),
    [items]
  );

  // Compute previous cumulative volumes strictly from reports BEFORE activeReport.reportDate
  const prevVolumeByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const rep of dailyReports) {
      if (rep.id === activeReport.id) continue;
      if (rep.reportDate > activeReport.reportDate) continue;
      for (const lg of rep.progressLogs) {
        map.set(lg.boqItemId, (map.get(lg.boqItemId) || 0) + lg.todayVolume);
      }
    }
    return map;
  }, [dailyReports, activeReport.id, activeReport.reportDate]);

  const filteredBoqForPicker = useMemo(() => {
    if (floorFilter === 'Semua') return items;
    return items.filter((it) => {
      const div = resolveDivisionForItem({
        division: it.division,
        category: it.category,
        name: it.name,
      });
      return (it.floor || div.defaultFloor) === floorFilter;
    });
  }, [items, floorFilter]);

  const effectivePickId = filteredBoqForPicker.some((i) => i.id === pickItemId)
    ? pickItemId
    : filteredBoqForPicker[0]?.id || '';

  const handleAddDailyProgress = () => {
    const target = items.find((i) => i.id === effectivePickId);
    if (!target) {
      onNotify('Item Belum Dipilih', 'Pilih pekerjaan dari RAB terlebih dahulu.');
      return;
    }
    const addVol = Math.max(0.01, Number(pickTodayVol) || 0);
    const div = resolveDivisionForItem({
      division: target.division,
      category: target.category,
      name: target.name,
    });
    const fl = target.floor || div.defaultFloor;

    updateActiveReport((prev) => {
      const existing = prev.progressLogs.find((p) => p.boqItemId === target.id);
      const nextLogs = existing
        ? prev.progressLogs.map((p) =>
            p.boqItemId === target.id
              ? { ...p, todayVolume: Number((p.todayVolume + addVol).toFixed(3)) }
              : p
          )
        : [
            ...prev.progressLogs,
            { boqItemId: target.id, floor: fl, todayVolume: Number(addVol.toFixed(3)) },
          ];
      return { ...prev, progressLogs: nextLogs };
    });

    onNotify(
      'Progres Harian Disimpan & Kurva S Diperbarui',
      `+${addVol} ${target.unit} (${fl}) tercatat pada Minggu ${activeReport.weekNumber}.`
    );
  };

  // Enriched progress rows for table & Excel export
  const enrichedProgressRows = useMemo(() => {
    return activeReport.progressLogs.map((log) => {
      const item = items.find((i) => i.id === log.boqItemId);
      const rabVol = item?.volumeHps || 0;
      const prevVol = prevVolumeByItem.get(log.boqItemId) || 0;
      const cumVol = prevVol + log.todayVolume;
      const remVol = Math.max(0, rabVol - cumVol);
      const itemWeightPct =
        item && totalRabNetto > 0
          ? ((item.volumeHps * item.unitPriceHps) / totalRabNetto) * 100
          : 0;
      const clampedRatio = rabVol > 0 ? Math.min(1, cumVol / rabVol) : 0;
      const todayRatio =
        rabVol > 0 ? Math.min(Math.max(0, rabVol - prevVol), log.todayVolume) / rabVol : 0;

      return {
        boqItemId: log.boqItemId,
        floor: log.floor,
        code: item?.code || '-',
        name: item?.name || 'Item RAB dihapus',
        unit: item?.unit || '-',
        rabVolume: rabVol,
        prevVolume: Number(prevVol.toFixed(2)),
        todayVolume: log.todayVolume,
        cumVolume: Number(cumVol.toFixed(2)),
        remainingVolume: Number(remVol.toFixed(2)),
        todayWeightPct: todayRatio * itemWeightPct,
        weightContributionPct: clampedRatio * itemWeightPct,
      };
    });
  }, [activeReport.progressLogs, items, prevVolumeByItem, totalRabNetto]);

  const totalTodayWeightPct = useMemo(
    () => enrichedProgressRows.reduce((s, r) => s + r.todayWeightPct, 0),
    [enrichedProgressRows]
  );

  const totalPersonnel = useMemo(
    () => activeReport.workforce.reduce((s, w) => s + (w.count || 0), 0),
    [activeReport.workforce]
  );

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    files.slice(0, 6).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        updateActiveReport((prev) => ({
          ...prev,
          photos: [
            ...prev.photos,
            {
              id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              dataUrl: result,
              caption: photoCaption.trim() || file.name.replace(/\.[^.]+$/, ''),
              floor: photoFloor,
              takenAt: new Date().toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
              }),
            },
          ],
        }));
      };
      reader.readAsDataURL(file);
    });
    setPhotoCaption('');
    if (photoInputRef.current) photoInputRef.current.value = '';
    onNotify('Foto Dokumentasi Ditambahkan', `${files.length} foto progres tersimpan di laporan.`);
  };

  const handleExportExcel = () => {
    if (!onRequireAuthForExport('Ekspor Laporan Harian Lapangan (.xlsx)')) return;
    const file = exportDailyFieldReportExcel({
      projectName: projectName || 'Proyek Gedung',
      cityLabel,
      reportDate: activeReport.reportDate,
      dayNumber: activeReport.dayNumber,
      weekNumber: activeReport.weekNumber,
      effectiveHours: activeReport.effectiveHours,
      weatherMorning: activeReport.weatherMorning,
      weatherNoon: activeReport.weatherNoon,
      weatherAfternoon: activeReport.weatherAfternoon,
      k3Notes: activeReport.k3Notes,
      fieldIssues: activeReport.fieldIssues,
      supervisorNote: activeReport.supervisorNote,
      k3Checklist: activeReport.k3Checklist.map((c) => ({ label: c.label, checked: c.checked })),
      progressEntries: enrichedProgressRows,
      workforce: activeReport.workforce.map((w) => ({
        role: w.role,
        count: w.count,
        note: w.note,
      })),
      equipment: activeReport.equipment.map((e) => ({
        name: e.name,
        qty: e.qty,
        unit: e.unit,
        status: e.status,
      })),
      materials: activeReport.materials.map((m) => ({
        name: m.name,
        volume: m.volume,
        unit: m.unit,
        supplier: m.supplier,
        qcStatus: m.qcStatus,
      })),
    });
    onNotify('Laporan Harian Diekspor ke Excel', `File ${file} berhasil diunduh.`);
  };

  const handleExportPdf = () => {
    const file = exportDailyFieldReportPdf({
      projectName: projectName || 'Proyek Gedung',
      cityLabel,
      reportDate: activeReport.reportDate,
      dayNumber: activeReport.dayNumber,
      weekNumber: activeReport.weekNumber,
      effectiveHours: activeReport.effectiveHours,
      weatherMorning: activeReport.weatherMorning,
      weatherNoon: activeReport.weatherNoon,
      weatherAfternoon: activeReport.weatherAfternoon,
      k3Notes: activeReport.k3Notes,
      fieldIssues: activeReport.fieldIssues,
      supervisorNote: activeReport.supervisorNote,
      k3Checklist: activeReport.k3Checklist.map((c) => ({ label: c.label, checked: c.checked })),
      progressEntries: enrichedProgressRows,
      workforce: activeReport.workforce.map((w) => ({
        role: w.role,
        count: w.count,
        note: w.note,
      })),
      equipment: activeReport.equipment.map((e) => ({
        name: e.name,
        qty: e.qty,
        unit: e.unit,
        status: e.status,
      })),
      materials: activeReport.materials.map((m) => ({
        name: m.name,
        volume: m.volume,
        unit: m.unit,
        supplier: m.supplier,
        qcStatus: m.qcStatus,
      })),
      photos: activeReport.photos.map((p) => ({
        dataUrl: p.dataUrl,
        caption: p.caption,
        floor: p.floor,
        takenAt: p.takenAt,
      })),
    });
    onNotify('Laporan Harian Diekspor ke PDF', `File ${file} berhasil diunduh.`);
  };

  return (
    <div className="space-y-5">
      {/* 1. Header & Date History Selector */}
      <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-mono-data text-[#1E5643] dark:text-[#34D399]">
              Administrasi &amp; Pengawasan Lapangan · Sinkron Otomatis ke Kurva S Realisasi
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              Laporan Harian Lapangan
            </h2>
            <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
              Catat cuaca (pagi/siang/sore), realisasi volume harian per lantai, tenaga kerja &amp; alat, material masuk QC, inspeksi K3, dan dokumentasi foto.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCreateNewReportDay}
              className="px-3.5 py-2 rounded-xl bg-white/85 dark:bg-[#141A17]/85 border border-[#1E5643]/40 text-[#1E5643] dark:text-[#34D399] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Hari Baru</span>
            </button>
            <button
              type="button"
              onClick={onGoToKurvaS}
              className="px-3.5 py-2 rounded-xl bg-white/85 dark:bg-[#141A17]/85 border border-[#D8D5CD] dark:border-white/15 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
              <span>Lihat Kurva S</span>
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
              className="px-4 py-2 rounded-xl bg-[#B85D38] hover:bg-[#9E4A2A] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor Excel (.xlsx)</span>
              {!isSignedIn && <Lock className="w-3 h-3 opacity-80" />}
            </button>
          </div>
        </div>

        {/* Arsip Tanggal Laporan */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E4DFD5]/80 dark:border-white/10">
          <span className="text-[11px] font-semibold text-[#515C55] dark:text-[#96A39B] inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" /> Arsip Laporan ({dailyReports.length}):
          </span>
          {dailyReports.map((rep) => {
            const active = rep.id === activeReport.id;
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedReportId(rep.id)}
                className={`px-3 py-1 rounded-xl text-xs font-mono-data font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                    : 'bg-white/75 dark:bg-[#0D110F]/70 border border-[#D8D5CD] dark:border-white/15 text-[#424D46] dark:text-[#B9C4BD]'
                }`}
              >
                H-{rep.dayNumber} · M{rep.weekNumber} ({rep.reportDate})
              </button>
            );
          })}
        </div>

        {/* Data Umum Harian + Cuaca Pagi/Siang/Sore */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2 text-xs">
          <div>
            <label className="block text-[10.5px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
              Tanggal Laporan
            </label>
            <input
              type="date"
              value={activeReport.reportDate}
              onChange={(e) =>
                updateActiveReport((p) => ({ ...p, reportDate: e.target.value }))
              }
              className="w-full px-2.5 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
              Hari Ke-
            </label>
            <input
              type="number"
              min={1}
              value={activeReport.dayNumber}
              onChange={(e) =>
                updateActiveReport((p) => ({
                  ...p,
                  dayNumber: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="w-full px-2.5 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
              Minggu Ke- (Kurva S)
            </label>
            <input
              type="number"
              min={1}
              max={totalWeeks}
              value={activeReport.weekNumber}
              onChange={(e) =>
                updateActiveReport((p) => ({
                  ...p,
                  weekNumber: Math.max(1, Math.min(totalWeeks, Number(e.target.value) || 1)),
                }))
              }
              className="w-full px-2.5 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#1E5643]/40 font-mono-data text-xs font-bold text-[#1E5643] dark:text-[#34D399]"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
              Jam Kerja Efektif
            </label>
            <input
              type="number"
              min={0}
              max={24}
              step="0.5"
              value={activeReport.effectiveHours}
              onChange={(e) =>
                updateActiveReport((p) => ({
                  ...p,
                  effectiveHours: Math.max(0, Math.min(24, Number(e.target.value) || 0)),
                }))
              }
              className="w-full px-2.5 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs"
            />
          </div>
          {(
            [
              { key: 'weatherMorning', label: 'Cuaca Pagi' },
              { key: 'weatherNoon', label: 'Cuaca Siang' },
              { key: 'weatherAfternoon', label: 'Cuaca Sore' },
            ] as const
          ).map((wf) => (
            <div key={wf.key}>
              <label className="block text-[10.5px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1 flex items-center gap-1">
                {activeReport[wf.key].includes('Hujan') ? (
                  <CloudRain className="w-3 h-3 text-sky-600" />
                ) : (
                  <Sun className="w-3 h-3 text-amber-500" />
                )}
                <span>{wf.label}</span>
              </label>
              <select
                value={activeReport[wf.key]}
                onChange={(e) =>
                  updateActiveReport((p) => ({
                    ...p,
                    [wf.key]: e.target.value as WeatherCondition,
                  }))
                }
                className="w-full px-2 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 text-xs"
              >
                {WEATHER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Input Progres Volume Harian per Lantai (Terhubung ke RAB & Kurva S) */}
      <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              1. Input Progres Volume Harian per Lantai
            </h3>
            <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
              Volume yang diinput di sini langsung dihitung menjadi bobot realisasi Minggu ke-{activeReport.weekNumber} pada grafik <strong>Kurva S</strong>.
            </p>
          </div>
          <span className="font-mono-data text-xs font-bold text-[#1E5643] dark:text-[#34D399]">
            Tambahan Bobot Hari Ini: +{totalTodayWeightPct.toFixed(2)}%
          </span>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D8D5CD] dark:border-white/15 p-5 text-center space-y-2.5 text-xs">
            <p className="text-[#515C55] dark:text-[#96A39B]">
              Belum ada item pekerjaan pada RAB untuk diinput progres hariannya.
            </p>
            {onLoadSample13Divisions && (
              <button
                type="button"
                onClick={onLoadSample13Divisions}
                className="px-3.5 py-2 rounded-xl bg-[#1E5643] text-white font-semibold cursor-pointer"
              >
                Muat Paket Contoh 13 Divisi ke RAB
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
              <div className="lg:col-span-3">
                <label className="block text-[10.5px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                  Filter Lantai / Zona
                </label>
                <select
                  value={floorFilter}
                  onChange={(e) => setFloorFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 text-xs"
                >
                  <option value="Semua">Semua Lantai ({items.length} item)</option>
                  {floors.map((fl) => (
                    <option key={fl} value={fl}>
                      {fl}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-5">
                <label className="block text-[10.5px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                  Pilih Item Pekerjaan dari RAB
                </label>
                <select
                  value={effectivePickId}
                  onChange={(e) => setPickItemId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 text-xs"
                >
                  {filteredBoqForPicker.map((it) => (
                    <option key={it.id} value={it.id}>
                      [{it.floor || 'Lantai 1'}] {it.code} — {it.name} (RAB: {it.volumeHps} {it.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[10.5px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                  Volume Hari Ini
                </label>
                <input
                  type="number"
                  min={0.1}
                  step="0.5"
                  value={pickTodayVol}
                  onChange={(e) => setPickTodayVol(Math.max(0.1, Number(e.target.value) || 0.1))}
                  className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs font-semibold"
                />
              </div>
              <div className="lg:col-span-2">
                <button
                  type="button"
                  onClick={handleAddDailyProgress}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:text-[#0B1411] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Catat Progres</span>
                </button>
              </div>
            </div>

            {enrichedProgressRows.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#D8D5CD] dark:border-white/15 text-[#515C55] dark:text-[#96A39B]">
                      <th className="py-2 pr-2 font-semibold">Lantai</th>
                      <th className="py-2 px-2 font-semibold">Pekerjaan</th>
                      <th className="py-2 px-2 font-semibold text-right">Vol RAB</th>
                      <th className="py-2 px-2 font-semibold text-right">Sblm</th>
                      <th className="py-2 px-2 font-semibold text-right">Hari Ini</th>
                      <th className="py-2 px-2 font-semibold text-right">Kumulatif</th>
                      <th className="py-2 px-2 font-semibold text-right">Sisa</th>
                      <th className="py-2 px-2 font-semibold text-right">Bobot Kurva S</th>
                      <th className="py-2 pl-2 font-semibold text-right">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4DFD5]/70 dark:divide-white/10">
                    {enrichedProgressRows.map((row) => (
                      <tr key={row.boqItemId}>
                        <td className="py-2 pr-2 font-semibold text-[#1E5643] dark:text-[#34D399] whitespace-nowrap">
                          {row.floor}
                        </td>
                        <td className="py-2 px-2 text-[#171B18] dark:text-[#EEF1EF]">
                          <p className="font-medium leading-snug">{row.name}</p>
                          <p className="font-mono-data text-[10px] text-[#647068]">
                            {row.code} · {row.unit}
                          </p>
                        </td>
                        <td className="py-2 px-2 text-right font-mono-data tabular-nums">
                          {row.rabVolume}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-data text-[#647068] tabular-nums">
                          {row.prevVolume}
                        </td>
                        <td className="py-2 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={row.todayVolume}
                            onChange={(e) => {
                              const v = Math.max(0, Number(e.target.value) || 0);
                              updateActiveReport((prev) => ({
                                ...prev,
                                progressLogs: prev.progressLogs.map((lg) =>
                                  lg.boqItemId === row.boqItemId ? { ...lg, todayVolume: v } : lg
                                ),
                              }));
                            }}
                            className="w-20 px-2 py-1 rounded-lg bg-white/90 dark:bg-[#0D110F]/90 border border-[#1E5643]/40 font-mono-data text-right font-bold text-[#1E5643] dark:text-[#34D399]"
                          />
                        </td>
                        <td className="py-2 px-2 text-right font-mono-data font-semibold tabular-nums">
                          {row.cumVolume}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-data text-[#647068] tabular-nums">
                          {row.remainingVolume}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-data font-bold text-[#B85D38] dark:text-[#F09A79] tabular-nums">
                          {row.weightContributionPct.toFixed(2)}%
                        </td>
                        <td className="py-2 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveReport((prev) => ({
                                ...prev,
                                progressLogs: prev.progressLogs.filter(
                                  (lg) => lg.boqItemId !== row.boqItemId
                                ),
                              }))
                            }
                            aria-label="Hapus progres"
                            className="p-1.5 rounded-lg text-[#647068] hover:text-[#B85D38] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* 3. Rekap Tenaga Kerja & Peralatan (2 Columns) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Tenaga Kerja */}
        <div className="rab-glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
              <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                2. Rekap Tenaga Kerja
              </h3>
            </div>
            <span className="font-mono-data text-xs font-bold text-[#1E5643] dark:text-[#34D399]">
              Total: {totalPersonnel} Orang
            </span>
          </div>

          <div className="space-y-2">
            {activeReport.workforce.map((wf) => (
              <div
                key={wf.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/70 dark:bg-[#0D110F]/60 border border-[#E4DFD5] dark:border-white/10 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                    {wf.role}
                  </p>
                  <p className="text-[10.5px] text-[#647068] truncate">{wf.note}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    min={0}
                    value={wf.count}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      updateActiveReport((prev) => ({
                        ...prev,
                        workforce: prev.workforce.map((w) =>
                          w.id === wf.id ? { ...w, count: v } : w
                        ),
                      }));
                    }}
                    className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 font-mono-data text-right font-semibold"
                  />
                  <span className="text-[10.5px] text-[#647068]">org</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveReport((prev) => ({
                        ...prev,
                        workforce: prev.workforce.filter((w) => w.id !== wf.id),
                      }))
                    }
                    className="p-1 text-[#647068] hover:text-[#B85D38] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={newWfRole}
              onChange={(e) => setNewWfRole(e.target.value)}
              placeholder="Tambah peran (misal: Tukang Las)"
              className="flex-1 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 text-xs"
            />
            <input
              type="number"
              min={1}
              value={newWfCount}
              onChange={(e) => setNewWfCount(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 px-2 py-1.5 rounded-xl bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs text-right"
            />
            <button
              type="button"
              onClick={() => {
                if (!newWfRole.trim()) return;
                updateActiveReport((prev) => ({
                  ...prev,
                  workforce: [
                    ...prev.workforce,
                    {
                      id: `wf_${Date.now()}`,
                      role: newWfRole.trim(),
                      count: newWfCount,
                      note: 'Personil tambahan lapangan',
                    },
                  ],
                }));
                setNewWfRole('');
              }}
              className="px-3 py-1.5 rounded-xl bg-[#1E5643] text-white text-xs font-semibold cursor-pointer"
            >
              + Tambah
            </button>
          </div>
        </div>

        {/* Peralatan */}
        <div className="rab-glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
              <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                3. Rekap Peralatan Lapangan
              </h3>
            </div>
            <span className="font-mono-data text-xs text-[#647068]">
              {activeReport.equipment.length} jenis alat
            </span>
          </div>

          <div className="space-y-2">
            {activeReport.equipment.map((eq) => (
              <div
                key={eq.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/70 dark:bg-[#0D110F]/60 border border-[#E4DFD5] dark:border-white/10 text-xs"
              >
                <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {eq.name}
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={eq.qty}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      updateActiveReport((prev) => ({
                        ...prev,
                        equipment: prev.equipment.map((it) =>
                          it.id === eq.id ? { ...it, qty: v } : it
                        ),
                      }));
                    }}
                    className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 font-mono-data text-right"
                  />
                  <select
                    value={eq.status}
                    onChange={(e) =>
                      updateActiveReport((prev) => ({
                        ...prev,
                        equipment: prev.equipment.map((it) =>
                          it.id === eq.id
                            ? {
                                ...it,
                                status: e.target.value as 'Beroperasi' | 'Standby' | 'Perawatan',
                              }
                            : it
                        ),
                      }))
                    }
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#141A17] border border-[#D8D5CD] dark:border-white/15 text-[11px]"
                  >
                    <option value="Beroperasi">Beroperasi</option>
                    <option value="Standby">Standby</option>
                    <option value="Perawatan">Perawatan</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveReport((prev) => ({
                        ...prev,
                        equipment: prev.equipment.filter((it) => it.id !== eq.id),
                      }))
                    }
                    className="p-1 text-[#647068] hover:text-[#B85D38] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={newEqName}
              onChange={(e) => setNewEqName(e.target.value)}
              placeholder="Tambah alat (misal: Concrete Pump / Molen)"
              className="flex-1 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 text-xs"
            />
            <input
              type="number"
              min={1}
              value={newEqQty}
              onChange={(e) => setNewEqQty(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 px-2 py-1.5 rounded-xl bg-white/85 dark:bg-[#0D110F]/85 border border-[#D8D5CD] dark:border-white/15 font-mono-data text-xs text-right"
            />
            <button
              type="button"
              onClick={() => {
                if (!newEqName.trim()) return;
                updateActiveReport((prev) => ({
                  ...prev,
                  equipment: [
                    ...prev.equipment,
                    {
                      id: `eq_${Date.now()}`,
                      name: newEqName.trim(),
                      qty: newEqQty,
                      unit: 'unit',
                      status: 'Beroperasi',
                    },
                  ],
                }));
                setNewEqName('');
              }}
              className="px-3 py-1.5 rounded-xl bg-[#1E5643] text-white text-xs font-semibold cursor-pointer"
            >
              + Tambah
            </button>
          </div>
        </div>
      </div>

      {/* 4. Log Material Masuk & QC */}
      <div className="rab-glass-panel rounded-3xl p-5 sm:p-6 space-y-3.5">
        <div className="flex items-center gap-2">
          <Package className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
          <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            4. Log Material Masuk &amp; Kontrol Mutu (QC)
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end text-xs">
          <div className="col-span-2 sm:col-span-4">
            <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
              Nama Material
            </label>
            <input
              type="text"
              value={matName}
              onChange={(e) => setMatName(e.target.value)}
              placeholder="Misal: Beton Ready Mix K-300 / Besi D16"
              className="w-full px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15"
            />
          </div>
          <div className="col-span-1 sm:col-span-1">
            <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
              Vol
            </label>
            <input
              type="number"
              min={0.1}
              step="0.5"
              value={matVol}
              onChange={(e) => setMatVol(Math.max(0.1, Number(e.target.value) || 1))}
              className="w-full px-2 py-1.5 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 font-mono-data"
            />
          </div>
          <div className="col-span-1 sm:col-span-1">
            <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
              Sat
            </label>
            <input
              type="text"
              value={matUnit}
              onChange={(e) => setMatUnit(e.target.value)}
              className="w-full px-2 py-1.5 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15 font-mono-data"
            />
          </div>
          <div className="col-span-2 sm:col-span-2">
            <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
              Pemasok / Vendor
            </label>
            <input
              type="text"
              value={matSupplier}
              onChange={(e) => setMatSupplier(e.target.value)}
              placeholder="PT Batching / Depo"
              className="w-full px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15"
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
              Status QC
            </label>
            <select
              value={matQc}
              onChange={(e) =>
                setMatQc(e.target.value as 'Diterima' | 'Perlu Perbaikan' | 'Ditolak')
              }
              className="w-full px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15"
            >
              <option value="Diterima">Diterima (OK)</option>
              <option value="Perlu Perbaikan">Perlu Perbaikan</option>
              <option value="Ditolak">Ditolak</option>
            </select>
          </div>
          <div className="col-span-1 sm:col-span-2">
            <button
              type="button"
              onClick={() => {
                if (!matName.trim()) return;
                updateActiveReport((prev) => ({
                  ...prev,
                  materials: [
                    ...prev.materials,
                    {
                      id: `mat_${Date.now()}`,
                      name: matName.trim(),
                      volume: matVol,
                      unit: matUnit || 'unit',
                      supplier: matSupplier.trim() || '-',
                      qcStatus: matQc,
                    },
                  ],
                }));
                setMatName('');
                setMatSupplier('');
              }}
              className="w-full px-3 py-1.5 rounded-xl bg-[#1E5643] text-white font-semibold cursor-pointer"
            >
              + Catat Material
            </button>
          </div>
        </div>

        {activeReport.materials.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D8D5CD] dark:border-white/15 text-[#515C55] dark:text-[#96A39B]">
                  <th className="py-2 pr-2 font-semibold">Material</th>
                  <th className="py-2 px-2 font-semibold text-right">Volume</th>
                  <th className="py-2 px-2 font-semibold">Pemasok</th>
                  <th className="py-2 px-2 font-semibold">Status QC</th>
                  <th className="py-2 pl-2 font-semibold text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DFD5]/70 dark:divide-white/10">
                {activeReport.materials.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 pr-2 font-medium text-[#171B18] dark:text-[#EEF1EF]">
                      {m.name}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-data tabular-nums">
                      {m.volume} {m.unit}
                    </td>
                    <td className="py-2 px-2 text-[#515C55] dark:text-[#96A39B]">
                      {m.supplier}
                    </td>
                    <td className="py-2 px-2 font-semibold">
                      <span
                        className={
                          m.qcStatus === 'Diterima'
                            ? 'text-[#1E5643] dark:text-[#34D399]'
                            : m.qcStatus === 'Ditolak'
                            ? 'text-[#B85D38] dark:text-[#F09A79]'
                            : 'text-amber-600 dark:text-amber-300'
                        }
                      >
                        {m.qcStatus}
                      </span>
                    </td>
                    <td className="py-2 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveReport((prev) => ({
                            ...prev,
                            materials: prev.materials.filter((it) => it.id !== m.id),
                          }))
                        }
                        className="p-1 text-[#647068] hover:text-[#B85D38] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. Catatan K3 Konstruksi, Kendala Lapangan & Foto Dokumentasi */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* K3 & Field Constraints */}
        <div className="lg:col-span-6 rab-glass-panel rounded-3xl p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <HardHat className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
            <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              5. Inspeksi K3 &amp; Kendala Lapangan
            </h3>
          </div>

          <div className="space-y-1.5">
            {activeReport.k3Checklist.map((chk) => (
              <label
                key={chk.id}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/70 dark:bg-[#0D110F]/60 border border-[#E4DFD5] dark:border-white/10 text-xs cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={chk.checked}
                  onChange={() =>
                    updateActiveReport((prev) => ({
                      ...prev,
                      k3Checklist: prev.k3Checklist.map((c) =>
                        c.id === chk.id ? { ...c, checked: !c.checked } : c
                      ),
                    }))
                  }
                  className="accent-[#1E5643] w-4 h-4 cursor-pointer"
                />
                <span className="flex-1 text-[#171B18] dark:text-[#EEF1EF]">{chk.label}</span>
                {chk.checked && (
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399] shrink-0" />
                )}
              </label>
            ))}
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                Catatan K3 Konstruksi
              </label>
              <textarea
                rows={2}
                value={activeReport.k3Notes}
                onChange={(e) =>
                  updateActiveReport((p) => ({ ...p, k3Notes: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                Kendala / Hambatan Lapangan
              </label>
              <textarea
                rows={2}
                value={activeReport.fieldIssues}
                onChange={(e) =>
                  updateActiveReport((p) => ({ ...p, fieldIssues: e.target.value }))
                }
                placeholder="Misal: Hujan deras pukul 15.00 menunda pengecoran balok Lantai 2."
                className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#424D46] dark:text-[#B9C4BD] mb-1">
                Instruksi Direksi / Pengawas
              </label>
              <textarea
                rows={2}
                value={activeReport.supervisorNote}
                onChange={(e) =>
                  updateActiveReport((p) => ({ ...p, supervisorNote: e.target.value }))
                }
                placeholder="Misal: Lakukan uji slump beton & tambah curing membran pada pelat."
                className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15"
              />
            </div>
          </div>
        </div>

        {/* Foto Dokumentasi Progres */}
        <div className="lg:col-span-6 rab-glass-panel rounded-3xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
              <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                6. Foto Dokumentasi Lapangan ({activeReport.photos.length})
              </h3>
            </div>
            <CheckCircle2 className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs">
            <div className="sm:col-span-4">
              <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                Lokasi / Lantai Foto
              </label>
              <select
                value={photoFloor}
                onChange={(e) => setPhotoFloor(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15"
              >
                {floors.map((fl) => (
                  <option key={fl} value={fl}>
                    {fl}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-5">
              <label className="block text-[10.5px] font-semibold text-[#515C55] dark:text-[#96A39B] mb-1">
                Keterangan Foto
              </label>
              <input
                type="text"
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                placeholder="Misal: Pembesian kolom As B-3"
                className="w-full px-2.5 py-2 rounded-xl bg-white/90 dark:bg-[#0D110F]/90 border border-[#D8D5CD] dark:border-white/15"
              />
            </div>
            <div className="sm:col-span-3">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="w-full px-3 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:text-[#0B1411] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Unggah</span>
              </button>
            </div>
          </div>

          {activeReport.photos.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#D8D5CD] dark:border-white/15 p-8 text-center text-xs text-[#647068] space-y-1.5">
              <ClipboardCheck className="w-6 h-6 mx-auto opacity-60" />
              <p>Belum ada foto dokumentasi untuk tanggal {activeReport.reportDate}.</p>
              <p className="text-[11px]">
                Klik tombol <strong>Unggah</strong> di atas untuk melampirkan foto progres dari HP atau komputer.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeReport.photos.map((ph) => (
                <div
                  key={ph.id}
                  className="rounded-2xl overflow-hidden bg-white/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/12"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-200/70 dark:bg-slate-800/70">
                    <img
                      src={ph.dataUrl}
                      alt={ph.caption}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveReport((prev) => ({
                          ...prev,
                          photos: prev.photos.filter((p) => p.id !== ph.id),
                        }))
                      }
                      aria-label="Hapus foto dokumentasi"
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/65 text-white hover:bg-[#B85D38] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="p-2.5 text-xs space-y-0.5">
                    <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
                      {ph.caption}
                    </p>
                    <p className="text-[10.5px] font-mono-data text-[#647068]">
                      {ph.floor} · {ph.takenAt}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
