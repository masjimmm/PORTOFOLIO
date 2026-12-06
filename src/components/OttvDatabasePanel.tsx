import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Link2,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  deleteCloudOttvRecord,
  exportOttvDatabaseToExcelXlsx,
  generateOttvAppsScriptCode,
  loadLocalOttvRecords,
  loadSavedAppsScriptUrl,
  OttvActiveExportSnapshot,
  OttvDatabaseRecord,
  pullOttvRecordsFromAppsScript,
  pushOttvRecordsToAppsScript,
  saveAppsScriptUrl,
  saveLocalOttvRecords,
  subscribeUserOttvRecords,
  validateAppsScriptUrl,
} from '../utils/ottvDatabase';
import { exportOttvToCsv, saveOttvCalculationToFirestore } from '../utils/ottvSync';

interface OttvDatabasePanelProps {
  isAdmin?: boolean;
  activeSnapshot: OttvActiveExportSnapshot;
  serializeCurrentFacades: () => string;
  onLoadRecord: (record: OttvDatabaseRecord) => void;
  userUid?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  isSignedIn?: boolean;
  isVerifiedUser?: boolean;
  onRequireAuthForExport?: (actionLabel: string) => boolean;
  onNotify: (msg: string) => void;
}

export const OttvDatabasePanel: React.FC<OttvDatabasePanelProps> = ({
  isAdmin = false,
  activeSnapshot,
  serializeCurrentFacades,
  onLoadRecord,
  userUid,
  userEmail = null,
  userName = null,
  isSignedIn = false,
  isVerifiedUser = false,
  onRequireAuthForExport,
  onNotify,
}) => {
  const [projectName, setProjectName] = useState(activeSnapshot.projectName || 'Proyek Fasad Tropis');
  const [cloudRecords, setCloudRecords] = useState<OttvDatabaseRecord[]>([]);
  const [localRecords, setLocalRecords] = useState<OttvDatabaseRecord[]>(() =>
    isAdmin ? loadLocalOttvRecords() : []
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Google Apps Script Sync State
  const [showAppsScriptPanel, setShowAppsScriptPanel] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);
  const [appsScriptUrl, setAppsScriptUrl] = useState(() => (isAdmin ? loadSavedAppsScriptUrl() : ''));
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [isPullingSheets, setIsPullingSheets] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [lastSyncNote, setLastSyncNote] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin || !userUid) {
      setCloudRecords([]);
      return;
    }
    const unsub = subscribeUserOttvRecords(
      userUid,
      (rows) => setCloudRecords(rows),
      () => {
        // Fallback silently to local records if cloud listener fails
      }
    );
    return () => unsub();
  }, [isAdmin, userUid]);

  // Merge cloud + local records without duplicate IDs
  const allRecords = useMemo(() => {
    const map = new Map<string, OttvDatabaseRecord>();
    cloudRecords.forEach((r) => map.set(r.id, r));
    localRecords.forEach((r) => {
      if (!map.has(r.id)) map.set(r.id, r);
    });
    return Array.from(map.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }, [cloudRecords, localRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allRecords;
    return allRecords.filter(
      (r) =>
        r.projectName.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.typologyName.toLowerCase().includes(q) ||
        r.criticalDir.toLowerCase().includes(q)
    );
  }, [allRecords, searchQuery]);

  const appsScriptCode = useMemo(() => generateOttvAppsScriptCode(), []);

  const handleSaveRecord = async () => {
    const trimmedName = projectName.trim() || `Proyek OTTV ${activeSnapshot.city}`;
    setIsSaving(true);
    const nowIso = new Date().toISOString();
    const facadesPayload = serializeCurrentFacades();

    const baseRecord: Omit<OttvDatabaseRecord, 'id' | 'userId' | 'source'> = {
      projectName: trimmedName,
      city: activeSnapshot.city,
      typologyKey: activeSnapshot.typologyKey,
      typologyName: activeSnapshot.typologyName,
      activeDirectionsCount: activeSnapshot.activeRows.length,
      ottvTotal: Number(activeSnapshot.ottvTotal.toFixed(2)),
      ottvTarget: Number(activeSnapshot.ottvTarget.toFixed(1)),
      pass: activeSnapshot.pass,
      totalAreaM2: Number(activeSnapshot.totalAreaM2.toFixed(1)),
      avgWwrPct: Number(activeSnapshot.avgWwrPct.toFixed(1)),
      cw: Number(activeSnapshot.cw.toFixed(2)),
      cg: Number(activeSnapshot.cg.toFixed(2)),
      rg: Number(activeSnapshot.rg.toFixed(2)),
      criticalDir: activeSnapshot.criticalDir,
      facadesPayload,
      createdAtIso: nowIso,
    };

    try {
      if (userUid && isVerifiedUser) {
        await saveOttvCalculationToFirestore({
          userId: userUid,
          userEmail: userEmail || 'pengguna@greenbuildinglab.id',
          userName: userName || 'Pengguna Lab',
          projectName: trimmedName,
          activeSnapshot,
          facadesPayload,
        });
        onNotify(`"${trimmedName}" tersimpan ke Cloud Database OTTV (Firestore).`);
      } else {
        const localEntry: OttvDatabaseRecord = {
          ...baseRecord,
          id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          source: 'local',
        };
        const next = [localEntry, ...localRecords].slice(0, 60);
        setLocalRecords(next);
        saveLocalOttvRecords(next);
        onNotify(
          `"${trimmedName}" tersimpan di Database Lokal browser. Masuk akun untuk sinkronisasi cloud otomatis.`
        );
      }
    } catch {
      const localEntry: OttvDatabaseRecord = {
        ...baseRecord,
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        source: 'local',
      };
      const next = [localEntry, ...localRecords].slice(0, 60);
      setLocalRecords(next);
      saveLocalOttvRecords(next);
      onNotify(`"${trimmedName}" tersimpan ke Database Lokal (cadangan offline).`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteRecord = async (record: OttvDatabaseRecord) => {
    try {
      if (record.source === 'cloud' && userUid) {
        await deleteCloudOttvRecord(userUid, record.id);
      } else {
        const next = localRecords.filter((r) => r.id !== record.id);
        setLocalRecords(next);
        saveLocalOttvRecords(next);
      }
      onNotify(`Data "${record.projectName}" dihapus dari Database OTTV.`);
    } catch {
      onNotify('Gagal menghapus data OTTV. Coba lagi.');
    }
  };

  const handleExportCsv = () => {
    if (!isSignedIn) {
      onRequireAuthForExport?.('Ekspor OTTV ke CSV (.csv)');
      return;
    }
    if (onRequireAuthForExport && !onRequireAuthForExport('Ekspor OTTV ke CSV (.csv)')) {
      return;
    }
    try {
      const snapshotWithTitle: OttvActiveExportSnapshot = {
        ...activeSnapshot,
        projectName: projectName.trim() || activeSnapshot.projectName,
      };
      const fileName = exportOttvToCsv(snapshotWithTitle, allRecords);
      onNotify(`File CSV (${fileName}) berhasil diunduh untuk seluruh tampak aktif.`);
    } catch {
      onNotify('Gagal mengekspor data OTTV ke CSV.');
    }
  };

  const handleExportExcel = () => {
    if (!isSignedIn) {
      onRequireAuthForExport?.('Ekspor Database OTTV ke Excel (.xlsx)');
      return;
    }
    if (onRequireAuthForExport && !onRequireAuthForExport('Ekspor Database OTTV ke Excel (.xlsx)')) {
      return;
    }
    try {
      const snapshotWithTitle: OttvActiveExportSnapshot = {
        ...activeSnapshot,
        projectName: projectName.trim() || activeSnapshot.projectName,
      };
      const fileName = exportOttvDatabaseToExcelXlsx(snapshotWithTitle, allRecords);
      onNotify(`Workbook Excel (${fileName}) berhasil dibuat dengan 4 sheet + rumus SNI aktif.`);
    } catch {
      onNotify('Gagal membuat file Excel (.xlsx).');
    }
  };

  const handleSyncToGoogleSheets = async () => {
    const check = validateAppsScriptUrl(appsScriptUrl);
    if (!check.valid) {
      onNotify(check.reason || 'URL Google Apps Script belum valid.');
      return;
    }
    saveAppsScriptUrl(appsScriptUrl);
    setIsSyncingSheets(true);
    try {
      const snapshotWithTitle: OttvActiveExportSnapshot = {
        ...activeSnapshot,
        projectName: projectName.trim() || activeSnapshot.projectName,
      };
      const payloadRecords =
        allRecords.length > 0
          ? allRecords
          : [
              {
                id: `live_${Date.now()}`,
                projectName: snapshotWithTitle.projectName,
                city: snapshotWithTitle.city,
                typologyKey: snapshotWithTitle.typologyKey,
                typologyName: snapshotWithTitle.typologyName,
                activeDirectionsCount: snapshotWithTitle.activeRows.length,
                ottvTotal: Number(snapshotWithTitle.ottvTotal.toFixed(2)),
                ottvTarget: snapshotWithTitle.ottvTarget,
                pass: snapshotWithTitle.pass,
                totalAreaM2: Number(snapshotWithTitle.totalAreaM2.toFixed(1)),
                avgWwrPct: Number(snapshotWithTitle.avgWwrPct.toFixed(1)),
                cw: Number(snapshotWithTitle.cw.toFixed(2)),
                cg: Number(snapshotWithTitle.cg.toFixed(2)),
                rg: Number(snapshotWithTitle.rg.toFixed(2)),
                criticalDir: snapshotWithTitle.criticalDir,
                facadesPayload: serializeCurrentFacades(),
                createdAtIso: new Date().toISOString(),
              },
            ];
      const res = await pushOttvRecordsToAppsScript(appsScriptUrl, snapshotWithTitle, payloadRecords);
      setLastSyncNote(res.message);
      onNotify(res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi ke Google Sheets.';
      setLastSyncNote(msg);
      onNotify(msg);
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handlePullFromGoogleSheets = async () => {
    const check = validateAppsScriptUrl(appsScriptUrl);
    if (!check.valid) {
      onNotify(check.reason || 'URL Google Apps Script belum valid.');
      return;
    }
    saveAppsScriptUrl(appsScriptUrl);
    setIsPullingSheets(true);
    try {
      const pulled = await pullOttvRecordsFromAppsScript(appsScriptUrl);
      if (pulled.length === 0) {
        onNotify('Belum ada baris proyek di tab Database_OTTV_SNI pada Google Sheets Anda.');
      } else {
        const mergedMap = new Map<string, OttvDatabaseRecord>();
        localRecords.forEach((r) => mergedMap.set(r.id, r));
        pulled.forEach((r) => mergedMap.set(r.id, r));
        const merged = Array.from(mergedMap.values()).sort((a, b) =>
          b.createdAtIso.localeCompare(a.createdAtIso)
        );
        setLocalRecords(merged);
        saveLocalOttvRecords(merged);
        setLastSyncNote(`Berhasil menarik ${pulled.length} proyek OTTV dari Google Sheets.`);
        onNotify(`Berhasil menarik ${pulled.length} proyek OTTV dari Google Sheets.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menarik data dari Google Sheets.';
      setLastSyncNote(msg);
      onNotify(msg);
    } finally {
      setIsPullingSheets(false);
    }
  };

  const handleCopyCodeGs = async () => {
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      setCopiedCode(true);
      onNotify('Kode Google Apps Script (Code.gs) disalin ke clipboard.');
      setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      onNotify('Gagal menyalin otomatis. Silakan salin dari panel kode.');
    }
  };

  const handleDownloadCodeGs = () => {
    const blob = new Blob([appsScriptCode], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'OTTV_Database_Bridge_Code.gs';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify('File OTTV_Database_Bridge_Code.gs berhasil diunduh.');
  };

  if (!isAdmin) return null;

  return (
    <section className="rounded-2xl ios-glass-card p-5 sm:p-6 space-y-5">
      {/* Header & Quick Save Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E4DFD5] dark:border-[#24302A]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono-data uppercase tracking-[0.14em] text-[#1E5643] dark:text-[#34D399]">
            <Database className="w-3.5 h-3.5" />
            <span>Database OTTV · Excel &amp; Google Apps Script</span>
          </div>
          <h3 className="text-lg sm:text-xl font-serif-editorial font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Arsip Proyek OTTV &amp; Sinkronisasi Spreadsheet
          </h3>
          <p className="text-xs text-[#647068] dark:text-[#96A39B] leading-relaxed">
            Simpan proyek selubung bangunan ke database terstruktur, ekspor workbook Excel 4-sheet dengan rumus SNI 6389:2020 aktif, atau hubungkan dua arah ke Google Sheets via Apps Script.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2.5 rounded-xl border border-[#1E5643]/35 dark:border-[#34D399]/35 bg-[#EDF6F2] dark:bg-[#152821] hover:bg-[#1E5643] hover:text-white dark:hover:bg-[#34D399] dark:hover:text-[#0B1411] text-[#1E5643] dark:text-[#6EE7B7] text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
            {!isSignedIn && <Lock className="w-3 h-3 opacity-75" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2.5 rounded-xl bg-[#1E5643] hover:bg-[#174636] dark:bg-[#2A785C] dark:hover:bg-[#34906F] text-white text-xs font-medium inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Unduh Excel</span>
            {!isSignedIn && <Lock className="w-3 h-3 opacity-75" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => setShowAppsScriptPanel((prev) => !prev)}
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              showAppsScriptPanel
                ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1E5643] dark:text-[#6EE7B7]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] bg-white/70 dark:bg-[#141A17] text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1E5643]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Google Apps Script</span>
            {showAppsScriptPanel ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Save Current Project Form */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center p-3.5 rounded-xl bg-[#F7F5F0]/90 dark:bg-[#0D110F]/80 border border-[#E4DFD5] dark:border-[#24302A]">
        <div className="md:col-span-6 space-y-1">
          <label
            htmlFor="ottv-db-project-name"
            className="block text-[11px] font-medium text-[#515C55] dark:text-[#A4B0A9]"
          >
            Nama Proyek / Alternatif Fasad untuk Disimpan
          </label>
          <input
            id="ottv-db-project-name"
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Contoh: Gedung FISIP UNSOED — Opsi Low-E + Sirip 90cm"
            className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs text-[#171B18] dark:text-[#EEF1EF] focus:outline-none focus:border-[#1E5643]"
          />
        </div>

        <div className="md:col-span-3 text-[11px] font-mono-data tabular-nums text-[#515C55] dark:text-[#96A39B] space-y-0.5">
          <div>
            Aktif:{' '}
            <strong className="text-[#171B18] dark:text-[#EEF1EF]">
              {activeSnapshot.ottvTotal.toFixed(2)} W/m²
            </strong>{' '}
 · {activeSnapshot.activeRows.length} tampak
          </div>
          <div>
            {activeSnapshot.city} · {activeSnapshot.totalAreaM2.toFixed(0)} m² ·{' '}
            <span
              className={
                activeSnapshot.pass
                  ? 'text-[#1E5643] dark:text-[#34D399] font-semibold'
                  : 'text-[#B85D38] dark:text-[#F09A79] font-semibold'
              }
            >
              {activeSnapshot.pass ? 'MEMENUHI' : 'MELEBIHI'}
            </span>
          </div>
        </div>

        <div className="md:col-span-3 flex justify-end">
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSaveRecord}
            className="w-full md:w-auto px-4 py-2.5 rounded-xl bg-[#171B18] hover:bg-[#2A332E] dark:bg-[#EEF1EF] dark:hover:bg-white text-white dark:text-[#141A17] text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan ke Database'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Google Apps Script Sync Drawer */}
      {showAppsScriptPanel && (
        <div className="rounded-xl border border-[#C6E1D5] dark:border-[#244739] bg-[#EDF6F2]/75 dark:bg-[#12221B]/80 p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h4 className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] flex items-center gap-1.5">
                <CloudUpload className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                <span>Jembatan Google Sheets</span>
              </h4>
              <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9] leading-relaxed">
                Hubungkan langsung ke Google Sheets Anda tanpa server tambahan. Deploy skrip <code className="font-mono-data">Code.gs</code> sebagai Web App, lalu tempel URL <code className="font-mono-data">/exec</code> di bawah ini.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCodeGs}
                className="px-3 py-1.5 rounded-lg border border-[#1E5643]/30 dark:border-[#34D399]/30 bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#1E5643] dark:text-[#6EE7B7] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Tersalin!' : 'Salin Code.gs'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCodeGs}
                className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Code.gs</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCodePreview((p) => !p)}
                className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{showCodePreview ? 'Tutup Kode' : 'Lihat Code.gs'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
            <div className="lg:col-span-7">
              <input
                type="url"
                value={appsScriptUrl}
                onChange={(e) => {
                  setAppsScriptUrl(e.target.value);
                  saveAppsScriptUrl(e.target.value);
                }}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                aria-label="URL Web App Google Apps Script"
                className="w-full px-3 py-2 rounded-lg border border-[#C6E1D5] dark:border-[#244739] bg-white dark:bg-[#0D110F] text-xs font-mono-data text-[#171B18] dark:text-[#EEF1EF]"
              />
            </div>
            <div className="lg:col-span-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSyncingSheets}
                onClick={handleSyncToGoogleSheets}
                className="flex-1 px-3.5 py-2 rounded-lg bg-[#1E5643] hover:bg-[#174636] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>{isSyncingSheets ? 'Mengirim...' : 'Sinkron ke Sheets'}</span>
              </button>
              <button
                type="button"
                disabled={isPullingSheets}
                onClick={handlePullFromGoogleSheets}
                className="flex-1 px-3.5 py-2 rounded-lg border border-[#1E5643] dark:border-[#34D399] bg-white dark:bg-[#141A17] text-[#1E5643] dark:text-[#6EE7B7] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isPullingSheets ? 'animate-spin' : ''}`} />
                <span>{isPullingSheets ? 'Menarik...' : 'Tarik dari Sheets'}</span>
              </button>
            </div>
          </div>

          {lastSyncNote && (
            <p className="text-[11px] font-mono-data text-[#1E5643] dark:text-[#6EE7B7] bg-white/80 dark:bg-[#0D110F]/70 px-3 py-2 rounded-lg border border-[#C6E1D5] dark:border-[#244739]">
              {lastSyncNote}
            </p>
          )}

          {showCodePreview && (
            <div className="rounded-lg border border-[#24302A] bg-[#0F1412] p-3.5 overflow-x-auto max-h-72">
              <pre className="text-[11px] font-mono-data text-[#D8E5DD] leading-relaxed whitespace-pre">
                {appsScriptCode}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Search & Records Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-[#647068] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari proyek, kota SNI, atau tipologi..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-white/80 dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
            />
          </div>
          <div className="text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
            Total arsip: <strong className="text-[#171B18] dark:text-[#EEF1EF]">{allRecords.length}</strong> proyek{' '}
            {userUid && isVerifiedUser ? '· Cloud Firestore Aktif' : '· Penyimpanan Lokal'}
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D8D5CD] dark:border-[#2A352F] p-6 text-center space-y-1.5">
            <p className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
              Belum ada proyek tersimpan di Database OTTV.
            </p>
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Klik <strong>Simpan ke Database</strong> untuk mengarsipkan konfigurasi fasad saat ini, atau klik <strong>Unduh Excel</strong> untuk mengekspor perhitungan aktif langsung ke spreadsheet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E4DFD5] dark:border-[#24302A]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F3EFE7] dark:bg-[#101714] text-[10px] font-mono-data uppercase tracking-wider text-[#515C55] dark:text-[#8E9B93] border-b border-[#E4DFD5] dark:border-[#24302A]">
                  <th className="py-2.5 px-3">Proyek &amp; Kota</th>
                  <th className="py-2.5 px-3">Tipologi</th>
                  <th className="py-2.5 px-3 text-right">Tampak / Luas</th>
                  <th className="py-2.5 px-3 text-right">OTTV / Target</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE8DF] dark:divide-[#1F2924] bg-white/75 dark:bg-[#141A17]/75">
                {filteredRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    className="hover:bg-[#F7F5F0] dark:hover:bg-[#19221E] transition-colors"
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                        {rec.projectName}
                      </div>
                      <div className="text-[10px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                        {rec.city} · {rec.createdAtIso.slice(0, 10)} ·{' '}
                        {rec.source === 'cloud'
                          ? 'Cloud'
                          : rec.source === 'sheets'
                          ? 'Sheets'
                          : 'Lokal'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[#424D46] dark:text-[#B4C0B9]">
                      <div>{rec.typologyName}</div>
                      <div className="text-[10px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                        Kritis: {rec.criticalDir} · WWR {rec.avgWwrPct.toFixed(0)}%
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-data tabular-nums text-[#171B18] dark:text-[#EEF1EF]">
                      <div>{rec.activeDirectionsCount} arah</div>
                      <div className="text-[10px] text-[#647068] dark:text-[#8E9B93]">
                        {rec.totalAreaM2.toFixed(0)} m²
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-data tabular-nums">
                      <div
                        className={`font-semibold ${
                          rec.pass
                            ? 'text-[#1E5643] dark:text-[#34D399]'
                            : 'text-[#B85D38] dark:text-[#F09A79]'
                        }`}
                      >
                        {rec.ottvTotal.toFixed(2)} W/m²
                      </div>
                      <div className="text-[10px] text-[#647068] dark:text-[#8E9B93]">
                        Target ≤ {rec.ottvTarget.toFixed(0)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-mono-data font-semibold ${
                          rec.pass
                            ? 'bg-[#EDF6F2] dark:bg-[#152821] text-[#1E5643] dark:text-[#6EE7B7]'
                            : 'bg-[#FDF0EB] dark:bg-[#2A1913] text-[#B85D38] dark:text-[#F09A79]'
                        }`}
                      >
                        {rec.pass ? 'MEMENUHI' : 'MELEBIHI'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadRecord(rec)}
                          title="Muat konfigurasi proyek ke kalkulator OTTV"
                          className="px-2.5 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] hover:border-[#1E5643] dark:hover:border-[#34D399] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                          <span>Muat</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec)}
                          aria-label={`Hapus ${rec.projectName}`}
                          className="p-1.5 rounded-lg border border-transparent text-[#647068] hover:text-[#B85D38] hover:bg-[#FDF0EB] dark:hover:bg-[#2A1913] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
