// xlsx diimpor dinamis di fungsi ekspor agar tidak membebani bundle awal/reload.
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';

export const LOCAL_OTTV_DB_KEY = 'jj_ottv_database_records_v1';
export const APPS_SCRIPT_URL_KEY = 'jj_ottv_apps_script_url_v1';

export interface OttvFacadeExportRow {
  key: string;
  code: string;
  name: string;
  areaM2: number;
  wwrPct: number;
  alphaEff: number;
  uw: number;
  tdek: number;
  ufSys: number;
  sck: number;
  sceff: number;
  scTotal: number;
  sf: number;
  cw: number;
  cg: number;
  rg: number;
  tot: number;
  pass: boolean;
  glassName: string;
  shadingLabel: string;
}

export interface OttvDatabaseRecord {
  id: string;
  userId?: string;
  projectName: string;
  city: string;
  typologyKey: string;
  typologyName: string;
  activeDirectionsCount: number;
  ottvTotal: number;
  ottvTarget: number;
  pass: boolean;
  totalAreaM2: number;
  avgWwrPct: number;
  cw: number;
  cg: number;
  rg: number;
  criticalDir: string;
  facadesPayload: string;
  createdAtIso: string;
  source?: 'cloud' | 'local' | 'sheets';
}

export interface OttvActiveExportSnapshot {
  projectName: string;
  city: string;
  typologyKey: string;
  typologyName: string;
  ottvTotal: number;
  ottvTarget: number;
  pass: boolean;
  totalAreaM2: number;
  avgWwrPct: number;
  cw: number;
  cg: number;
  rg: number;
  criticalDir: string;
  activeRows: OttvFacadeExportRow[];
}

export function loadLocalOttvRecords(): OttvDatabaseRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_OTTV_DB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OttvDatabaseRecord =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.projectName === 'string' &&
        typeof item.ottvTotal === 'number'
    );
  } catch {
    return [];
  }
}

export function saveLocalOttvRecords(records: OttvDatabaseRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_OTTV_DB_KEY, JSON.stringify(records.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedAppsScriptUrl(): string {
  try {
    return window.localStorage.getItem(APPS_SCRIPT_URL_KEY) || '';
  } catch {
    return '';
  }
}

export function saveAppsScriptUrl(url: string): void {
  try {
    if (!url.trim()) {
      window.localStorage.removeItem(APPS_SCRIPT_URL_KEY);
    } else {
      window.localStorage.setItem(APPS_SCRIPT_URL_KEY, url.trim());
    }
  } catch {
    // ignore
  }
}

export function validateAppsScriptUrl(rawUrl: string): { valid: boolean; reason?: string; cleanUrl?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Masukkan URL Web App Google Apps Script terlebih dahulu.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, reason: 'URL Web App wajib menggunakan protokol HTTPS.' };
    }
    const isGoogleScriptHost =
      parsed.hostname === 'script.google.com' || parsed.hostname === 'script.googleusercontent.com';
    if (!isGoogleScriptHost) {
      return {
        valid: false,
        reason: 'Gunakan URL Web App resmi Google Apps Script (https://script.google.com/macros/s/.../exec).',
      };
    }
    return { valid: true, cleanUrl: parsed.toString() };
  } catch {
    return { valid: false, reason: 'Format URL tidak valid.' };
  }
}

export function subscribeUserOttvRecords(
  uid: string,
  onData: (records: OttvDatabaseRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const colRef = collection(db, 'users', uid, 'ottvRecords');
  const q = query(colRef, where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: OttvDatabaseRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId || uid),
            projectName: String(data.projectName || 'Proyek OTTV'),
            city: String(data.city || 'Jakarta'),
            typologyKey: String(data.typologyKey || 'perkantoran'),
            typologyName: String(data.typologyName || 'Perkantoran'),
            activeDirectionsCount: Number(data.activeDirectionsCount || 4),
            ottvTotal: Number(data.ottvTotal || 0),
            ottvTarget: Number(data.ottvTarget || 35),
            pass: Boolean(data.pass),
            totalAreaM2: Number(data.totalAreaM2 || 0),
            avgWwrPct: Number(data.avgWwrPct || 0),
            cw: Number(data.cw || 0),
            cg: Number(data.cg || 0),
            rg: Number(data.rg || 0),
            criticalDir: String(data.criticalDir || 'Barat'),
            facadesPayload: String(data.facadesPayload || '{}'),
            createdAtIso: String(data.createdAtIso || new Date().toISOString()),
            source: 'cloud' as const,
          };
        })
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function saveCloudOttvRecord(
  uid: string,
  record: Omit<OttvDatabaseRecord, 'id' | 'userId' | 'source'>
): Promise<string> {
  const recordId = `ottv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const docRef = doc(db, 'users', uid, 'ottvRecords', recordId);

  const clampNum = (v: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Number.isFinite(v) ? Number(v.toFixed(2)) : min));

  const payload = {
    userId: uid,
    projectName: record.projectName.trim().slice(0, 160) || 'Proyek OTTV SNI',
    city: record.city.trim().slice(0, 80) || 'Jakarta',
    typologyKey: record.typologyKey.trim().slice(0, 48) || 'perkantoran',
    typologyName: record.typologyName.trim().slice(0, 120) || 'Perkantoran',
    activeDirectionsCount: Math.min(8, Math.max(1, Math.round(record.activeDirectionsCount))),
    ottvTotal: clampNum(record.ottvTotal, 0, 500),
    ottvTarget: clampNum(record.ottvTarget, 1, 200),
    pass: Boolean(record.pass),
    totalAreaM2: clampNum(record.totalAreaM2, 0, 10000000),
    avgWwrPct: clampNum(record.avgWwrPct, 0, 100),
    cw: clampNum(record.cw, 0, 500),
    cg: clampNum(record.cg, 0, 500),
    rg: clampNum(record.rg, 0, 500),
    criticalDir: record.criticalDir.trim().slice(0, 32) || 'Barat',
    facadesPayload: record.facadesPayload.slice(0, 15900),
    createdAtIso: record.createdAtIso.slice(0, 40),
    createdAt: serverTimestamp(),
  };

  await setDoc(docRef, payload);
  return recordId;
}

export async function deleteCloudOttvRecord(uid: string, recordId: string): Promise<void> {
  const docRef = doc(db, 'users', uid, 'ottvRecords', recordId);
  await deleteDoc(docRef);
}

/**
 * Push OTTV database records and the active project facade breakdown to a user's Google Apps Script Web App.
 * Uses text/plain payload to avoid CORS preflight failures on Google Apps Script endpoints.
 */
export async function pushOttvRecordsToAppsScript(
  webAppUrl: string,
  activeSnapshot: OttvActiveExportSnapshot,
  records: OttvDatabaseRecord[]
): Promise<{ ok: boolean; message: string; syncedCount: number }> {
  const validation = validateAppsScriptUrl(webAppUrl);
  if (!validation.valid || !validation.cleanUrl) {
    throw new Error(validation.reason || 'URL Google Apps Script tidak valid.');
  }

  const bodyPayload = JSON.stringify({
    action: 'sync_ottv_database',
    standard: 'SNI 6389:2020',
    syncedAt: new Date().toISOString(),
    activeProject: activeSnapshot,
    records: records.map((r) => ({
      id: r.id,
      projectName: r.projectName,
      city: r.city,
      typologyKey: r.typologyKey,
      typologyName: r.typologyName,
      activeDirectionsCount: r.activeDirectionsCount,
      ottvTotal: r.ottvTotal,
      ottvTarget: r.ottvTarget,
      pass: r.pass,
      totalAreaM2: r.totalAreaM2,
      avgWwrPct: r.avgWwrPct,
      cw: r.cw,
      cg: r.cg,
      rg: r.rg,
      criticalDir: r.criticalDir,
      createdAtIso: r.createdAtIso,
      facadesPayload: r.facadesPayload,
    })),
  });

  try {
    const response = await fetch(validation.cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: bodyPayload,
      redirect: 'follow',
    });

    if (response.ok) {
      let jsonResp: { message?: string; syncedCount?: number } | null = null;
      try {
        jsonResp = await response.json();
      } catch {
        jsonResp = null;
      }
      return {
        ok: true,
        message:
          jsonResp?.message ||
          `Berhasil sinkronisasi ${records.length} data proyek & ${activeSnapshot.activeRows.length} rincian tampak ke Google Sheets.`,
        syncedCount: jsonResp?.syncedCount ?? records.length,
      };
    }
    throw new Error(`HTTP ${response.status}: Endpoint Apps Script menolak permintaan.`);
  } catch (err) {
    // Fallback for Apps Script deployments where redirect strips CORS headers: fire-and-forget no-cors POST
    if (err instanceof TypeError) {
      await fetch(validation.cleanUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyPayload,
      });
      return {
        ok: true,
        message:
          'Permintaan sinkronisasi dikirim ke Google Apps Script (mode lintas-origin). Periksa tab Database_OTTV_SNI di Google Sheets Anda.',
        syncedCount: records.length,
      };
    }
    throw err;
  }
}

export async function pullOttvRecordsFromAppsScript(webAppUrl: string): Promise<OttvDatabaseRecord[]> {
  const validation = validateAppsScriptUrl(webAppUrl);
  if (!validation.valid || !validation.cleanUrl) {
    throw new Error(validation.reason || 'URL Google Apps Script tidak valid.');
  }

  const url = new URL(validation.cleanUrl);
  url.searchParams.set('action', 'get_ottv_database');

  const response = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
  if (!response.ok) {
    throw new Error(`Gagal menarik data dari Google Sheets (HTTP ${response.status}).`);
  }
  const data = await response.json();
  const rows = Array.isArray(data?.records) ? data.records : [];

  return rows
    .filter((r: Record<string, unknown>) => r && typeof r.projectName === 'string')
    .map((r: Record<string, unknown>, idx: number): OttvDatabaseRecord => ({
      id: typeof r.id === 'string' && r.id ? r.id : `sheet_${Date.now()}_${idx}`,
      projectName: String(r.projectName || 'Proyek Google Sheets'),
      city: String(r.city || 'Jakarta'),
      typologyKey: String(r.typologyKey || 'perkantoran'),
      typologyName: String(r.typologyName || 'Perkantoran'),
      activeDirectionsCount: Math.min(8, Math.max(1, Number(r.activeDirectionsCount || 4))),
      ottvTotal: Number(r.ottvTotal || 0),
      ottvTarget: Number(r.ottvTarget || 35),
      pass: Boolean(r.pass),
      totalAreaM2: Number(r.totalAreaM2 || 0),
      avgWwrPct: Number(r.avgWwrPct || 0),
      cw: Number(r.cw || 0),
      cg: Number(r.cg || 0),
      rg: Number(r.rg || 0),
      criticalDir: String(r.criticalDir || 'Barat'),
      facadesPayload: typeof r.facadesPayload === 'string' ? r.facadesPayload : '{}',
      createdAtIso: typeof r.createdAtIso === 'string' ? r.createdAtIso : new Date().toISOString(),
      source: 'sheets',
    }));
}

export function generateOttvAppsScriptCode(): string {
  return `/**
 * Jimmy Juan — Green Building Lab (SNI 6389:2020)
 * Google Apps Script Bridge: Database OTTV + Rincian Tampak Fasad
 *
 * Cara Deploy:
 * 1. Buka Google Sheets baru -> menu Ekstensi (Extensions) -> Apps Script.
 * 2. Hapus isi default Code.gs lalu tempel seluruh kode di bawah ini.
 * 3. Klik Terapkan (Deploy) -> Deployment Baru -> Jenis: Aplikasi Web (Web App).
 * 4. Jalankan sebagai: Saya (Me), Yang memiliki akses: Siapa saja (Anyone).
 * 5. Salin URL Web App (.../exec) lalu tempel ke panel Database OTTV di aplikasi.
 */

const SHEET_DB = 'Database_OTTV_SNI';
const SHEET_FACADES = 'Rincian_Tampak_OTTV';

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground('#1E5643')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doPost(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);

    const dbHeaders = [
      'ID', 'Tanggal_ISO', 'Nama_Proyek', 'Kota_SNI', 'Tipologi',
      'Jumlah_Tampak', 'Total_Luas_m2', 'Rata_WWR_Pct',
      'Konduksi_Dinding_Wm2', 'Konduksi_Kaca_Wm2', 'Radiasi_Kaca_Wm2',
      'OTTV_Total_Wm2', 'Target_SNI_Wm2', 'Status', 'Tampak_Kritis',
      'Tipologi_Key', 'Facades_JSON'
    ];
    const dbSheet = getOrCreateSheet_(ss, SHEET_DB, dbHeaders);

    const records = Array.isArray(payload.records) ? payload.records : [];
    const existingIds = new Set();
    const lastRow = dbSheet.getLastRow();
    if (lastRow > 1) {
      const idValues = dbSheet.getRange(2, 1, lastRow - 1, 1).getValues();
      idValues.forEach(function (row) {
        if (row[0]) existingIds.add(String(row[0]));
      });
    }

    let added = 0;
    records.forEach(function (r) {
      const id = String(r.id || ('ottv_' + Date.now()));
      if (!existingIds.has(id)) {
        dbSheet.appendRow([
          id,
          r.createdAtIso || new Date().toISOString(),
          r.projectName || 'Proyek OTTV',
          r.city || 'Jakarta',
          r.typologyName || 'Perkantoran',
          Number(r.activeDirectionsCount || 4),
          Number(r.totalAreaM2 || 0),
          Number(r.avgWwrPct || 0),
          Number(r.cw || 0),
          Number(r.cg || 0),
          Number(r.rg || 0),
          Number(r.ottvTotal || 0),
          Number(r.ottvTarget || 35),
          r.pass ? 'MEMENUHI SNI' : 'MELEBIHI BATAS',
          r.criticalDir || '-',
          r.typologyKey || 'perkantoran',
          r.facadesPayload || '{}'
        ]);
        existingIds.add(id);
        added++;
      }
    });

    if (payload.activeProject && Array.isArray(payload.activeProject.activeRows)) {
      const facHeaders = [
        'Waktu_Sinkron', 'Nama_Proyek', 'Kota', 'Arah', 'Luas_m2', 'WWR_Pct',
        'Alpha', 'Uw', 'TDEk', 'Uf', 'SCk', 'SCeff', 'SC_Total', 'SF_Wm2',
        'Konduksi_Dinding', 'Konduksi_Kaca', 'Radiasi_Kaca', 'OTTVi_Wm2', 'Status', 'Kaca', 'Peneduh'
      ];
      const facSheet = getOrCreateSheet_(ss, SHEET_FACADES, facHeaders);
      const syncTime = payload.syncedAt || new Date().toISOString();
      payload.activeProject.activeRows.forEach(function (f) {
        facSheet.appendRow([
          syncTime,
          payload.activeProject.projectName || 'Proyek Aktif',
          payload.activeProject.city || 'Jakarta',
          f.name + ' (' + f.code + ')',
          Number(f.areaM2 || 0),
          Number(f.wwrPct || 0),
          Number(f.alphaEff || 0),
          Number(f.uw || 0),
          Number(f.tdek || 0),
          Number(f.ufSys || 0),
          Number(f.sck || 0),
          Number(f.sceff || 0),
          Number(f.scTotal || 0),
          Number(f.sf || 0),
          Number(f.cw || 0),
          Number(f.cg || 0),
          Number(f.rg || 0),
          Number(f.tot || 0),
          f.pass ? 'MEMENUHI' : 'MELEBIHI',
          f.glassName || '-',
          f.shadingLabel || '-'
        ]);
      });
    }

    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      syncedCount: added,
      message: 'Sinkronisasi berhasil: ' + added + ' baris baru ditambahkan ke ' + SHEET_DB + '.'
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: String(err)
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_DB);
    if (!sheet || sheet.getLastRow() < 2) {
      return ContentService.createTextOutput(JSON.stringify({ ok: true, records: [] }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 17).getValues();
    const records = values.map(function (row) {
      return {
        id: String(row[0] || ''),
        createdAtIso: String(row[1] || new Date().toISOString()),
        projectName: String(row[2] || 'Proyek Sheets'),
        city: String(row[3] || 'Jakarta'),
        typologyName: String(row[4] || 'Perkantoran'),
        activeDirectionsCount: Number(row[5] || 4),
        totalAreaM2: Number(row[6] || 0),
        avgWwrPct: Number(row[7] || 0),
        cw: Number(row[8] || 0),
        cg: Number(row[9] || 0),
        rg: Number(row[10] || 0),
        ottvTotal: Number(row[11] || 0),
        ottvTarget: Number(row[12] || 35),
        pass: String(row[13]).indexOf('MEMENUHI') !== -1,
        criticalDir: String(row[14] || 'Barat'),
        typologyKey: String(row[15] || 'perkantoran'),
        facadesPayload: String(row[16] || '{}')
      };
    }).filter(function (item) { return item.id !== ''; });

    return ContentService.createTextOutput(JSON.stringify({ ok: true, records: records }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err), records: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
`;
}

/**
 * Generate a real multi-sheet Excel (.xlsx) workbook with:
 * 1. Database_OTTV (saved records + active calculation)
 * 2. Rincian_Tampak_Aktif (all active facade orientations)
 * 3. Template_Rumus_SNI (live Excel formulas implementing SNI 6389:2020 OTTV equations)
 * 4. Panduan_App_Script (Google Sheets + Apps Script setup guide)
 */
export async function exportOttvDatabaseToExcelXlsx(
  activeSnapshot: OttvActiveExportSnapshot,
  records: OttvDatabaseRecord[]
): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  // Sheet 1: Database_OTTV
  const dbRows: (string | number)[][] = [
    [
      'ID Rekam',
      'Tanggal (ISO)',
      'Nama Proyek',
      'Kota SNI',
      'Tipologi Bangunan',
      'Tampak Aktif',
      'Luas Total (m2)',
      'WWR Rata-rata (%)',
      'Konduksi Dinding (W/m2)',
      'Konduksi Kaca (W/m2)',
      'Radiasi Kaca (W/m2)',
      'OTTV Total (W/m2)',
      'Target SNI (W/m2)',
      'Status Kepatuhan',
      'Tampak Kritis',
    ],
  ];

  const allEntries: OttvDatabaseRecord[] =
    records.length > 0
      ? records
      : [
          {
            id: 'AKTIF_SAAT_INI',
            projectName: activeSnapshot.projectName,
            city: activeSnapshot.city,
            typologyKey: activeSnapshot.typologyKey,
            typologyName: activeSnapshot.typologyName,
            activeDirectionsCount: activeSnapshot.activeRows.length,
            ottvTotal: activeSnapshot.ottvTotal,
            ottvTarget: activeSnapshot.ottvTarget,
            pass: activeSnapshot.pass,
            totalAreaM2: activeSnapshot.totalAreaM2,
            avgWwrPct: activeSnapshot.avgWwrPct,
            cw: activeSnapshot.cw,
            cg: activeSnapshot.cg,
            rg: activeSnapshot.rg,
            criticalDir: activeSnapshot.criticalDir,
            facadesPayload: '{}',
            createdAtIso: new Date().toISOString(),
          },
        ];

  allEntries.forEach((rec) => {
    dbRows.push([
      rec.id,
      rec.createdAtIso,
      rec.projectName,
      rec.city,
      rec.typologyName,
      rec.activeDirectionsCount,
      Number(rec.totalAreaM2.toFixed(1)),
      Number(rec.avgWwrPct.toFixed(1)),
      Number(rec.cw.toFixed(2)),
      Number(rec.cg.toFixed(2)),
      Number(rec.rg.toFixed(2)),
      Number(rec.ottvTotal.toFixed(2)),
      Number(rec.ottvTarget.toFixed(1)),
      rec.pass ? 'MEMENUHI SNI' : 'MELEBIHI BATAS',
      rec.criticalDir,
    ]);
  });

  const wsDb = XLSX.utils.aoa_to_sheet(dbRows);
  wsDb['!cols'] = [
    { wch: 22 },
    { wch: 24 },
    { wch: 28 },
    { wch: 16 },
    { wch: 24 },
    { wch: 13 },
    { wch: 16 },
    { wch: 16 },
    { wch: 20 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDb, 'Database_OTTV');

  // Sheet 2: Rincian_Tampak_Aktif
  const facRows: (string | number)[][] = [
    ['RINCIAN PERHITUNGAN OTTV PER TAMPAK AKTIF — SNI 6389:2020'],
    [
      'Proyek:',
      activeSnapshot.projectName,
      'Kota:',
      activeSnapshot.city,
      'Tipologi:',
      activeSnapshot.typologyName,
      'Target (W/m2):',
      activeSnapshot.ottvTarget,
    ],
    [],
    [
      'Orientasi',
      'Kode',
      'Luas (m2)',
      'WWR (%)',
      'Alpha',
      'Uw (W/m2K)',
      'TDEk (K)',
      'Uf Sistem (W/m2K)',
      'SCk Kaca',
      'SCeff Peneduh',
      'SC Total',
      'SF (W/m2)',
      'Konduksi Dinding',
      'Konduksi Kaca',
      'Radiasi Kaca',
      'OTTVi (W/m2)',
      'Status',
      'Spesifikasi Kaca',
      'Peneduh Eksternal',
    ],
  ];

  activeSnapshot.activeRows.forEach((r) => {
    facRows.push([
      r.name,
      r.code,
      Number(r.areaM2.toFixed(1)),
      Number(r.wwrPct.toFixed(1)),
      Number(r.alphaEff.toFixed(2)),
      Number(r.uw.toFixed(3)),
      Number(r.tdek.toFixed(1)),
      Number(r.ufSys.toFixed(2)),
      Number(r.sck.toFixed(2)),
      Number(r.sceff.toFixed(2)),
      Number(r.scTotal.toFixed(3)),
      Number(r.sf.toFixed(1)),
      Number(r.cw.toFixed(2)),
      Number(r.cg.toFixed(2)),
      Number(r.rg.toFixed(2)),
      Number(r.tot.toFixed(2)),
      r.pass ? 'MEMENUHI' : 'MELEBIHI',
      r.glassName,
      r.shadingLabel,
    ]);
  });

  facRows.push([]);
  facRows.push([
    'TOTAL / RATA-RATA BERBOBOT LUAS',
    `${activeSnapshot.activeRows.length} Tampak`,
    Number(activeSnapshot.totalAreaM2.toFixed(1)),
    Number(activeSnapshot.avgWwrPct.toFixed(1)),
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    Number(activeSnapshot.cw.toFixed(2)),
    Number(activeSnapshot.cg.toFixed(2)),
    Number(activeSnapshot.rg.toFixed(2)),
    Number(activeSnapshot.ottvTotal.toFixed(2)),
    activeSnapshot.pass ? 'MEMENUHI SNI' : 'MELEBIHI BATAS',
    '',
    '',
  ]);

  const wsFac = XLSX.utils.aoa_to_sheet(facRows);
  wsFac['!cols'] = [
    { wch: 15 },
    { wch: 8 },
    { wch: 11 },
    { wch: 10 },
    { wch: 8 },
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
    { wch: 10 },
    { wch: 13 },
    { wch: 10 },
    { wch: 11 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFac, 'Rincian_Tampak_Aktif');

  // Sheet 3: Template_Rumus_SNI (Live Excel Formulas)
  const formulaRows: (string | number | { f: string; t?: string })[][] = [
    ['KALKULATOR MANDIRI OTTV SNI 6389:2020 (RUMUS EXCEL AKTIF)'],
    ['Ubah nilai pada kolom B s/d J untuk menghitung ulang OTTV otomatis di Excel / Google Sheets.'],
    [],
    [
      'Tampak',
      'Luas Ai (m2)',
      'WWR (%)',
      'Alpha',
      'Uw (W/m2K)',
      'TDEk (K)',
      'Uf (W/m2K)',
      'SCk',
      'SCeff',
      'SF (W/m2)',
      'Konduksi Dinding',
      'Konduksi Kaca',
      'Radiasi Kaca',
      'OTTVi (W/m2)',
      'Status (Target ' + activeSnapshot.ottvTarget + ')',
    ],
  ];

  const startRowExcel = 5; // 1-indexed row where first facade starts
  activeSnapshot.activeRows.forEach((r, idx) => {
    const rowNum = startRowExcel + idx;
    formulaRows.push([
      r.name,
      Number(r.areaM2.toFixed(1)),
      Number(r.wwrPct.toFixed(1)),
      Number(r.alphaEff.toFixed(2)),
      Number(r.uw.toFixed(3)),
      Number(r.tdek.toFixed(1)),
      Number(r.ufSys.toFixed(2)),
      Number(r.sck.toFixed(2)),
      Number(r.sceff.toFixed(2)),
      Number(r.sf.toFixed(1)),
      { f: `D${rowNum}*E${rowNum}*(1-C${rowNum}/100)*F${rowNum}` },
      { f: `G${rowNum}*(C${rowNum}/100)*5` },
      { f: `H${rowNum}*I${rowNum}*(C${rowNum}/100)*J${rowNum}` },
      { f: `SUM(K${rowNum}:M${rowNum})` },
      { f: `IF(N${rowNum}<=${activeSnapshot.ottvTarget},"MEMENUHI","MELEBIHI")` },
    ]);
  });

  const endRowExcel = startRowExcel + Math.max(0, activeSnapshot.activeRows.length - 1);
  formulaRows.push([]);
  formulaRows.push([
    'OTTV TOTAL BERBOBOT LUAS',
    { f: `SUM(B${startRowExcel}:B${endRowExcel})` },
    { f: `SUMPRODUCT(B${startRowExcel}:B${endRowExcel},C${startRowExcel}:C${endRowExcel})/SUM(B${startRowExcel}:B${endRowExcel})` },
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    { f: `SUMPRODUCT(B${startRowExcel}:B${endRowExcel},K${startRowExcel}:K${endRowExcel})/SUM(B${startRowExcel}:B${endRowExcel})` },
    { f: `SUMPRODUCT(B${startRowExcel}:B${endRowExcel},L${startRowExcel}:L${endRowExcel})/SUM(B${startRowExcel}:B${endRowExcel})` },
    { f: `SUMPRODUCT(B${startRowExcel}:B${endRowExcel},M${startRowExcel}:M${endRowExcel})/SUM(B${startRowExcel}:B${endRowExcel})` },
    { f: `SUMPRODUCT(B${startRowExcel}:B${endRowExcel},N${startRowExcel}:N${endRowExcel})/SUM(B${startRowExcel}:B${endRowExcel})` },
    {
      f: `IF(N${endRowExcel + 2}<=${activeSnapshot.ottvTarget},"MEMENUHI SNI","MELEBIHI BATAS")`,
    },
  ]);

  const wsFormula = XLSX.utils.aoa_to_sheet(formulaRows);
  wsFormula['!cols'] = [
    { wch: 24 },
    { wch: 13 },
    { wch: 10 },
    { wch: 9 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 9 },
    { wch: 9 },
    { wch: 11 },
    { wch: 17 },
    { wch: 15 },
    { wch: 14 },
    { wch: 14 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFormula, 'Template_Rumus_SNI');

  // Sheet 4: Panduan_App_Script
  const guideRows: string[][] = [
    ['PANDUAN INTEGRASI GOOGLE SHEETS & APPS SCRIPT — JIMMY JUAN GREEN BUILDING LAB'],
    [],
    ['Langkah', 'Instruksi Singkat'],
    ['1', 'Impor file Excel (.xlsx) ini ke Google Drive lalu buka dengan Google Sheets, atau buat Google Sheets baru.'],
    ['2', 'Klik menu Ekstensi (Extensions) -> Apps Script pada Google Sheets Anda.'],
    ['3', 'Salin kode Code.gs dari panel "Database OTTV & Sinkronisasi Google Sheets" di aplikasi ini lalu tempel di editor Apps Script.'],
    ['4', 'Klik Terapkan (Deploy) -> Deployment Baru -> pilih jenis Aplikasi Web (Web App).'],
    ['5', 'Setel "Jalankan sebagai" ke Saya (Me) dan "Yang memiliki akses" ke Siapa saja (Anyone), lalu klik Terapkan.'],
    ['6', 'Salin URL Web App (https://script.google.com/macros/s/.../exec) dan tempel pada kolom URL Apps Script di aplikasi.'],
    ['7', 'Klik "Sinkron ke Google Sheets" untuk mengirim database OTTV & rincian tampak aktif, atau "Tarik dari Sheets" untuk memuat ulang.'],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 10 }, { wch: 105 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_App_Script');

  const safeSlug = activeSnapshot.projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 36);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `Database_OTTV_SNI_${safeSlug || 'proyek'}_${dateStamp}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
