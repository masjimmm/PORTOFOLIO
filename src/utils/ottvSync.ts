// xlsx diimpor dinamis di fungsi ekspor agar tidak membebani bundle awal/reload.
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { detectClientDevice, type ActiveSessionRecord } from './sessionPresence';
import {
  saveCloudOttvRecord,
  validateAppsScriptUrl,
  type OttvActiveExportSnapshot,
  type OttvDatabaseRecord,
} from './ottvDatabase';

const ADMIN_EMAIL = 'jimmyjuan0305@gmail.com';

function isCurrentUserVerifiedAdmin(): boolean {
  const u = auth.currentUser;
  return Boolean(u && u.emailVerified && u.email?.toLowerCase() === ADMIN_EMAIL);
}

export type CalculatorModuleType =
  | 'OTTV'
  | 'RTTV'
  | 'IKE'
  | 'COMFORT'
  | 'SOLAR'
  | 'CARBON'
  | 'DAYLIGHT'
  | 'RAB';

export interface CalculatorSubmissionRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  deviceLabel: string;
  calcType: CalculatorModuleType;
  projectName: string;
  city: string;
  typologyName: string;
  primaryMetric: number;
  targetMetric: number;
  pass: boolean;
  activeFacadesCount: number;
  totalAreaM2: number;
  summary: string;
  facadesPayload: string;
  createdAtIso: string;
}

export interface AdminSyncConfig {
  appsScriptUrl: string;
  autoMirrorEnabled: boolean;
}

let cachedAdminSyncConfig: { value: AdminSyncConfig; fetchedAt: number } | null = null;
// True once the sync config has been read from Firestore (or saved) at least
// once this session. Used to refuse an empty save that could overwrite a
// stored Apps Script URL when the load actually failed (e.g. quota 429).
let adminSyncConfigLoadSucceeded = false;

function clampNum(v: number, min: number, max: number, decimals = 2): number {
  const safe = Number.isFinite(v) ? v : min;
  const clamped = Math.min(max, Math.max(min, safe));
  return Number(clamped.toFixed(decimals));
}

function makeValidDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const ADMIN_SYNC_CONFIG_CACHE_KEY = 'gbl_admin_sync_config_cache_v1';

function readDeviceCachedAdminSyncConfig(): AdminSyncConfig | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(ADMIN_SYNC_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSyncConfig>;
    if (typeof parsed.appsScriptUrl !== 'string') return null;
    return {
      appsScriptUrl: parsed.appsScriptUrl,
      autoMirrorEnabled: Boolean(parsed.autoMirrorEnabled),
    };
  } catch {
    return null;
  }
}

function writeDeviceCachedAdminSyncConfig(cfg: AdminSyncConfig): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      ADMIN_SYNC_CONFIG_CACHE_KEY,
      JSON.stringify({ ...cfg, cachedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

/**
 * Admin-only: last sync config successfully loaded on this device, for instant
 * display while Firestore is re-read (and as fallback when quota is exhausted).
 */
export function getDeviceCachedAdminSyncConfig(): AdminSyncConfig | null {
  if (!isCurrentUserVerifiedAdmin()) return null;
  return readDeviceCachedAdminSyncConfig();
}

export interface AdminSyncConfigLoadResult {
  config: AdminSyncConfig;
  /** True only when Firestore was actually read (or a fresh in-memory copy used). */
  loaded: boolean;
}

/**
 * Admin-only: Load admin's Google Apps Script bridge settings from /siteSettings/syncConfig.
 * Never queries Firestore for non-admin visitors so backend URLs are strictly isolated.
 * On read failure (offline/quota) returns the device-cached config with
 * loaded=false instead of an empty config, so a stored URL never looks lost
 * and an empty save cannot silently overwrite it.
 */
export async function loadAdminSyncConfigWithStatus(
  forceRefresh = false
): Promise<AdminSyncConfigLoadResult> {
  if (!isCurrentUserVerifiedAdmin()) {
    return { config: { appsScriptUrl: '', autoMirrorEnabled: false }, loaded: false };
  }
  const now = Date.now();
  if (!forceRefresh && cachedAdminSyncConfig && now - cachedAdminSyncConfig.fetchedAt < 60_000) {
    return { config: cachedAdminSyncConfig.value, loaded: adminSyncConfigLoadSucceeded };
  }
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'syncConfig'));
    const cfg: AdminSyncConfig = snap.exists()
      ? {
          appsScriptUrl:
            typeof snap.data().appsScriptUrl === 'string' ? snap.data().appsScriptUrl : '',
          autoMirrorEnabled: Boolean(snap.data().autoMirrorEnabled),
        }
      : { appsScriptUrl: '', autoMirrorEnabled: false };
    cachedAdminSyncConfig = { value: cfg, fetchedAt: now };
    adminSyncConfigLoadSucceeded = true;
    writeDeviceCachedAdminSyncConfig(cfg);
    return { config: cfg, loaded: true };
  } catch {
    const deviceCached = readDeviceCachedAdminSyncConfig();
    if (deviceCached) return { config: deviceCached, loaded: false };
    return { config: { appsScriptUrl: '', autoMirrorEnabled: false }, loaded: false };
  }
}

export async function loadAdminSyncConfig(forceRefresh = false): Promise<AdminSyncConfig> {
  const { config } = await loadAdminSyncConfigWithStatus(forceRefresh);
  return config;
}

/**
 * Admin-only: Persist Google Apps Script Web App URL & auto-mirror flag to Firestore.
 * Saving an empty URL is refused unless allowClear is explicit, so a failed
 * load (empty field) can never overwrite the stored URL by accident.
 */
export async function saveAdminSyncConfig(
  appsScriptUrl: string,
  autoMirrorEnabled: boolean,
  options?: { allowClear?: boolean }
): Promise<AdminSyncConfig> {
  const trimmed = appsScriptUrl.trim();
  if (trimmed) {
    const check = validateAppsScriptUrl(trimmed);
    if (!check.valid) {
      throw new Error(check.reason || 'URL Google Apps Script tidak valid.');
    }
  } else if (!options?.allowClear) {
    const knownUrl =
      cachedAdminSyncConfig?.value.appsScriptUrl || readDeviceCachedAdminSyncConfig()?.appsScriptUrl;
    if (knownUrl) {
      throw new Error(
        'Kolom URL kosong, penyimpanan dibatalkan agar URL Apps Script tersimpan tidak tertimpa. Isi URL-nya, atau kosongkan secara eksplisit bila memang ingin menghapus.'
      );
    }
    if (!adminSyncConfigLoadSucceeded) {
      throw new Error(
        'URL tersimpan belum berhasil dimuat, penyimpanan kosong ditolak agar tidak menimpa data di cloud. Tunggu pemuatan selesai lalu coba lagi.'
      );
    }
  }
  const payload = {
    appsScriptUrl: trimmed.slice(0, 500),
    autoMirrorEnabled: Boolean(autoMirrorEnabled && trimmed),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'siteSettings', 'syncConfig'), payload);
  const next: AdminSyncConfig = {
    appsScriptUrl: payload.appsScriptUrl,
    autoMirrorEnabled: payload.autoMirrorEnabled,
  };
  cachedAdminSyncConfig = { value: next, fetchedAt: Date.now() };
  adminSyncConfigLoadSucceeded = true;
  writeDeviceCachedAdminSyncConfig(next);
  return next;
}

/**
 * Mirror one or more calculator submissions to the Admin's Google Apps Script Web App.
 * Uses text/plain + no-cors fallback to reliably penetrate Apps Script redirects.
 */
async function mirrorToAdminSheet(
  webAppUrl: string,
  submissions: CalculatorSubmissionRecord[],
  activeSnapshot?: OttvActiveExportSnapshot | null
): Promise<{ ok: boolean; message: string; syncedCount: number }> {
  const check = validateAppsScriptUrl(webAppUrl);
  if (!check.valid || !check.cleanUrl) {
    throw new Error(check.reason || 'URL Google Apps Script tidak valid.');
  }

  const bodyPayload = JSON.stringify({
    action: 'sync_admin_master_database',
    syncedAt: new Date().toISOString(),
    submissions,
    activeProject: activeSnapshot || null,
  });

  try {
    const res = await fetch(check.cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: bodyPayload,
      redirect: 'follow',
    });
    if (res.ok) {
      let json: { message?: string; syncedCount?: number } | null = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }
      return {
        ok: true,
        syncedCount: json?.syncedCount ?? submissions.length,
        message:
          json?.message ||
          `Berhasil menyinkronkan ${submissions.length} catatan desain pengguna ke Google Sheets Master.`,
      };
    }
    throw new Error(`HTTP ${res.status}: Endpoint Apps Script menolak permintaan.`);
  } catch (err) {
    if (err instanceof TypeError) {
      await fetch(check.cleanUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyPayload,
      });
      return {
        ok: true,
        syncedCount: submissions.length,
        message:
          'Data telah dikirim ke Google Apps Script Master (mode lintas-origin). Periksa tab Database_Pengguna_Desain di Google Sheets Anda.',
      };
    }
    throw err;
  }
}


/**
 * Admin-only: mirror login-session history to the access database spreadsheet
 * (tab Sesi_Login) through the Admin's Apps Script Web App. Dedupe/update by
 * Session_ID happens in Code.gs, so re-pushing the same sessions is safe.
 */
export async function pushAccessSessionsToAdminSheet(
  webAppUrl: string,
  sessions: ActiveSessionRecord[]
): Promise<{ ok: boolean; syncedCount: number; message: string }> {
  const check = validateAppsScriptUrl(webAppUrl);
  if (!check.valid || !check.cleanUrl) {
    throw new Error(check.reason || 'URL Google Apps Script tidak valid.');
  }
  const bodyPayload = JSON.stringify({
    action: 'sync_access_sessions',
    syncedAt: new Date().toISOString(),
    accessSessions: sessions.map((ses) => ({
      sessionId: ses.sessionId,
      createdAtIso: new Date(ses.createdAtMs).toISOString(),
      lastSeenAtIso: new Date(ses.lastSeenAtMs).toISOString(),
      displayName: ses.displayName,
      email: ses.email,
      role:
        ses.isOwnSession || ses.email.trim().toLowerCase() === ADMIN_EMAIL ? 'admin' : 'user',
      deviceLabel: ses.deviceLabel,
      os: ses.os,
      browser: ses.browser,
      activePage: ses.activePage,
      status: ses.forceLogout ? 'Dikeluarkan' : ses.online ? 'Online' : 'Tidak Aktif',
      uid: ses.uid,
    })),
  });
  try {
    const res = await fetch(check.cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: bodyPayload,
      redirect: 'follow',
    });
    if (res.ok) {
      let json: { message?: string; syncedCount?: number } | null = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }
      return {
        ok: true,
        syncedCount: json?.syncedCount ?? sessions.length,
        message:
          json?.message ||
          `Berhasil menyinkronkan ${sessions.length} sesi login ke database riwayat akses.`,
      };
    }
    throw new Error(`HTTP ${res.status}: Endpoint Apps Script menolak permintaan.`);
  } catch (err) {
    if (err instanceof TypeError) {
      await fetch(check.cleanUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyPayload,
      });
      return {
        ok: true,
        syncedCount: sessions.length,
        message:
          'Sesi login telah dikirim ke Apps Script Master. Periksa tab Sesi_Login di database riwayat akses Anda.',
      };
    }
    throw err;
  }
}

export interface LogCalculatorSubmissionParams {
  userId: string;
  userEmail: string;
  userName: string;
  calcType: CalculatorModuleType;
  projectName: string;
  city: string;
  typologyName: string;
  primaryMetric: number;
  targetMetric: number;
  pass: boolean;
  activeFacadesCount: number;
  totalAreaM2: number;
  summary: string;
  facadesPayload?: string;
  activeSnapshot?: OttvActiveExportSnapshot | null;
}

/**
 * Record any authenticated user's saved calculator design to the central admin-auditable
 * /calculatorSubmissions collection AND automatically mirror to Admin's Google Sheet if enabled.
 */
export async function logCalculatorSubmissionToAdminDb(
  params: LogCalculatorSubmissionParams
): Promise<string | null> {
  if (!params.userId) return null;
  const submissionId = makeValidDocId(`sub_${params.calcType.toLowerCase()}`);
  const createdAtIso = new Date().toISOString();
  const device = detectClientDevice();

  const record: CalculatorSubmissionRecord = {
    id: submissionId,
    userId: params.userId,
    userEmail: (params.userEmail || 'pengguna@greenbuildinglab.id').trim().slice(0, 160),
    userName: (params.userName || 'Pengguna Lab').trim().slice(0, 120),
    deviceLabel: device.deviceLabel.slice(0, 120) || 'Desktop · Web',
    calcType: params.calcType,
    projectName: (params.projectName || `Desain ${params.calcType}`).trim().slice(0, 160),
    city: (params.city || 'Indonesia').trim().slice(0, 80),
    typologyName: (params.typologyName || 'Bangunan Gedung').trim().slice(0, 120),
    primaryMetric: clampNum(params.primaryMetric, -10, 1000000000000, 2),
    targetMetric: clampNum(params.targetMetric, -10, 1000000000000, 2),
    pass: Boolean(params.pass),
    activeFacadesCount: Math.min(8, Math.max(0, Math.round(params.activeFacadesCount))),
    totalAreaM2: clampNum(params.totalAreaM2, 0, 10000000, 1),
    summary: (params.summary || `${params.calcType} ${params.primaryMetric.toFixed(2)}`).trim().slice(0, 240),
    facadesPayload: (params.facadesPayload || '{}').slice(0, 15900),
    createdAtIso: createdAtIso.slice(0, 40),
  };

  try {
    await setDoc(doc(db, 'calculatorSubmissions', submissionId), {
      userId: record.userId,
      userEmail: record.userEmail,
      userName: record.userName,
      deviceLabel: record.deviceLabel,
      calcType: record.calcType,
      projectName: record.projectName,
      city: record.city,
      typologyName: record.typologyName,
      primaryMetric: record.primaryMetric,
      targetMetric: record.targetMetric,
      pass: record.pass,
      activeFacadesCount: record.activeFacadesCount,
      totalAreaM2: record.totalAreaM2,
      summary: record.summary,
      facadesPayload: record.facadesPayload,
      createdAtIso: record.createdAtIso,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not interrupt user workflow if audit log write is denied (e.g. unverified account)
    return null;
  }

  // Non-blocking background mirror to Admin's Google Apps Script Web App ONLY when Admin is signed in
  if (isCurrentUserVerifiedAdmin()) {
    void (async () => {
      try {
        const cfg = await loadAdminSyncConfig();
        if (cfg.autoMirrorEnabled && cfg.appsScriptUrl) {
          await mirrorToAdminSheet(cfg.appsScriptUrl, [record], params.activeSnapshot);
        }
      } catch {
        // Ignore silent background sheet mirror failure
      }
    })();
  }

  return submissionId;
}

export interface SaveOttvCalculationParams {
  userId: string;
  userEmail: string;
  userName: string;
  projectName: string;
  activeSnapshot: OttvActiveExportSnapshot;
  facadesPayload: string;
}

/**
 * Primary service function: Save an OTTV calculation to the user's Firestore collection
 * (/users/{uid}/ottvRecords) AND register it in the central admin database (/calculatorSubmissions)
 * with automatic Google Sheets mirroring when configured by the administrator.
 */
export async function saveOttvCalculationToFirestore(
  params: SaveOttvCalculationParams
): Promise<{ recordId: string; submissionId: string | null }> {
  const { userId, userEmail, userName, projectName, activeSnapshot, facadesPayload } = params;
  const trimmedName = projectName.trim() || `Proyek OTTV ${activeSnapshot.city}`;
  const nowIso = new Date().toISOString();

  // Only count active facades with area > 0 for accurate metrics
  const contributingRows = activeSnapshot.activeRows.filter((r) => r.areaM2 > 0);
  const activeCount = contributingRows.length > 0 ? contributingRows.length : activeSnapshot.activeRows.length;

  const recordId = await saveCloudOttvRecord(userId, {
    projectName: trimmedName,
    city: activeSnapshot.city,
    typologyKey: activeSnapshot.typologyKey,
    typologyName: activeSnapshot.typologyName,
    activeDirectionsCount: activeCount,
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
  });

  const summary = `OTTV ${activeSnapshot.ottvTotal.toFixed(2)} W/m² (Target ≤ ${activeSnapshot.ottvTarget.toFixed(1)}) · ${activeCount} tampak · WWR ${activeSnapshot.avgWwrPct.toFixed(0)}% · Kritis: ${activeSnapshot.criticalDir}`;

  const submissionId = await logCalculatorSubmissionToAdminDb({
    userId,
    userEmail,
    userName,
    calcType: 'OTTV',
    projectName: trimmedName,
    city: activeSnapshot.city,
    typologyName: activeSnapshot.typologyName,
    primaryMetric: activeSnapshot.ottvTotal,
    targetMetric: activeSnapshot.ottvTarget,
    pass: activeSnapshot.pass,
    activeFacadesCount: activeCount,
    totalAreaM2: activeSnapshot.totalAreaM2,
    summary,
    facadesPayload,
    activeSnapshot: {
      ...activeSnapshot,
      projectName: trimmedName,
      activeRows: contributingRows.length > 0 ? contributingRows : activeSnapshot.activeRows,
    },
  });

  return { recordId, submissionId };
}

/**
 * Admin-only real-time listener for all user calculator submissions across the platform.
 */
export function subscribeAdminCalculatorSubmissions(
  onData: (rows: CalculatorSubmissionRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'calculatorSubmissions'),
    orderBy('createdAt', 'desc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CalculatorSubmissionRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || ''),
          userEmail: String(data.userEmail || ''),
          userName: String(data.userName || 'Pengguna'),
          deviceLabel: String(data.deviceLabel || 'Desktop'),
          calcType: (data.calcType as CalculatorModuleType) || 'OTTV',
          projectName: String(data.projectName || 'Proyek Tanpa Nama'),
          city: String(data.city || 'Indonesia'),
          typologyName: String(data.typologyName || '-'),
          primaryMetric: Number(data.primaryMetric || 0),
          targetMetric: Number(data.targetMetric || 35),
          pass: Boolean(data.pass),
          activeFacadesCount: Number(data.activeFacadesCount || 0),
          totalAreaM2: Number(data.totalAreaM2 || 0),
          summary: String(data.summary || ''),
          facadesPayload: String(data.facadesPayload || '{}'),
          createdAtIso: String(data.createdAtIso || new Date().toISOString()),
        };
      });
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

/**
 * Admin-only: Delete a submission entry from /calculatorSubmissions.
 */
export async function deleteAdminCalculatorSubmission(submissionId: string): Promise<void> {
  await deleteDoc(doc(db, 'calculatorSubmissions', submissionId));
}

/**
 * Admin-only: Push all collected user submissions to the Admin's Master Google Sheet.
 */
export async function pushAllSubmissionsToAdminSheet(
  webAppUrl: string,
  submissions: CalculatorSubmissionRecord[]
): Promise<{ ok: boolean; message: string; syncedCount: number }> {
  return mirrorToAdminSheet(webAppUrl, submissions, null);
}

/**
 * Export active OTTV calculation (and optional saved records) to UTF-8 BOM RFC-4180 CSV.
 * Only includes active facades with areaM2 > 0 in the facade breakdown.
 */
export function exportOttvToCsv(
  activeSnapshot: OttvActiveExportSnapshot,
  records: OttvDatabaseRecord[] = []
): string {
  const esc = (v: string | number | boolean): string => {
    const str = String(v ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };

  const validRows = activeSnapshot.activeRows.filter((r) => r.areaM2 > 0);
  const rowsToExport = validRows.length > 0 ? validRows : activeSnapshot.activeRows;

  const lines: string[] = [
    [
      'Green Building Lab — Jimmy Juan, S.Tr.T., IAI',
      'Ekspor Perhitungan OTTV (SNI 6389:2020)',
      new Date().toLocaleString('id-ID'),
    ]
      .map(esc)
      .join(','),
    '',
    ['RINGKASAN PROYEK OTTV AKTIF', activeSnapshot.projectName].map(esc).join(','),
    [
      'Kota SNI',
      activeSnapshot.city,
      'Tipologi',
      activeSnapshot.typologyName,
      'Tampak Aktif (Luas > 0)',
      rowsToExport.length,
      'Total Luas Fasad (m2)',
      activeSnapshot.totalAreaM2.toFixed(1),
    ]
      .map(esc)
      .join(','),
    [
      'OTTV Total Berbobot (W/m2)',
      activeSnapshot.ottvTotal.toFixed(2),
      'Target SNI (W/m2)',
      activeSnapshot.ottvTarget.toFixed(1),
      'Status Kepatuhan',
      activeSnapshot.pass ? 'MEMENUHI SNI' : 'MELEBIHI BATAS',
      'Tampak Kritis',
      activeSnapshot.criticalDir,
    ]
      .map(esc)
      .join(','),
    '',
    [
      'Orientasi',
      'Kode',
      'Luas Tampak (m2)',
      'WWR (%)',
      'Alpha Dinding',
      'Uw (W/m2K)',
      'TDEk (K)',
      'Uf Sistem (W/m2K)',
      'SCk Kaca',
      'SCeff Peneduh',
      'SC Total',
      'SF (W/m2)',
      'Konduksi Dinding (W/m2)',
      'Konduksi Kaca (W/m2)',
      'Radiasi Kaca (W/m2)',
      'OTTVi (W/m2)',
      'Status',
      'Spesifikasi Kaca',
      'Peneduh Eksternal',
    ]
      .map(esc)
      .join(','),
    ...rowsToExport.map((r) =>
      [
        r.name,
        r.code,
        r.areaM2.toFixed(1),
        r.wwrPct.toFixed(1),
        r.alphaEff.toFixed(2),
        r.uw.toFixed(3),
        r.tdek.toFixed(1),
        r.ufSys.toFixed(2),
        r.sck.toFixed(2),
        r.sceff.toFixed(2),
        r.scTotal.toFixed(3),
        r.sf.toFixed(1),
        r.cw.toFixed(2),
        r.cg.toFixed(2),
        r.rg.toFixed(2),
        r.tot.toFixed(2),
        r.pass ? 'MEMENUHI' : 'MELEBIHI',
        r.glassName,
        r.shadingLabel,
      ]
        .map(esc)
        .join(',')
    ),
    [
      'TOTAL / RATA-RATA BERBOBOT',
      `${rowsToExport.length} Tampak`,
      activeSnapshot.totalAreaM2.toFixed(1),
      activeSnapshot.avgWwrPct.toFixed(1),
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      activeSnapshot.cw.toFixed(2),
      activeSnapshot.cg.toFixed(2),
      activeSnapshot.rg.toFixed(2),
      activeSnapshot.ottvTotal.toFixed(2),
      activeSnapshot.pass ? 'MEMENUHI SNI' : 'MELEBIHI BATAS',
      '',
      '',
    ]
      .map(esc)
      .join(','),
  ];

  if (records.length > 0) {
    lines.push(
      '',
      ['ARSIP DATABASE OTTV TERSIMPAN'].map(esc).join(','),
      [
        'ID',
        'Tanggal (ISO)',
        'Nama Proyek',
        'Kota SNI',
        'Tipologi',
        'Tampak Aktif',
        'Luas Total (m2)',
        'WWR (%)',
        'OTTV Total (W/m2)',
        'Target SNI (W/m2)',
        'Status',
        'Tampak Kritis',
      ]
        .map(esc)
        .join(','),
      ...records.map((rec) =>
        [
          rec.id,
          rec.createdAtIso,
          rec.projectName,
          rec.city,
          rec.typologyName,
          rec.activeDirectionsCount,
          rec.totalAreaM2.toFixed(1),
          rec.avgWwrPct.toFixed(1),
          rec.ottvTotal.toFixed(2),
          rec.ottvTarget.toFixed(1),
          rec.pass ? 'MEMENUHI SNI' : 'MELEBIHI BATAS',
          rec.criticalDir,
        ]
          .map(esc)
          .join(',')
      )
    );
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const safeSlug = activeSnapshot.projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 36);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `OTTV_SNI_6389_2020_${safeSlug || 'proyek'}_${dateStamp}.csv`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return fileName;
}

/**
 * Master Admin Google Apps Script (Code.gs) ready to deploy on the Admin's Google Spreadsheet.
 * Logs every user's calculator submission (User Name, Email, Device, Module, Project, Result, JSON)
 * into Database_Pengguna_Desain and active facade details into Rincian_Tampak_OTTV.
 */
export function generateMasterAdminAppsScriptCode(): string {
  return `/**
 * ============================================================================
 * JIMMY JUAN — GREEN BUILDING LAB
 * MASTER DATABASE APPS SCRIPT (Code.gs) — LOG PENGGUNA & DESAIN KALKULATOR
 * ============================================================================
 *
 * Cara Setup Spreadsheet Database Anda (3 Menit):
 * 1. Unggah file Excel Master (.xlsx) yang Anda unduh ke Google Drive, lalu buka
 *    dengan Google Sheets (atau klik File -> Simpan sebagai Google Sheets).
 * 2. Di Google Sheets, buka menu: Ekstensi (Extensions) -> Apps Script.
 * 3. Hapus semua kode bawaan di Code.gs, lalu tempel seluruh kode ini.
 * 4. Klik Terapkan (Deploy) -> Deployment Baru -> pilih Jenis: Aplikasi Web (Web App).
 *    - Jalankan sebagai (Execute as): Saya (Me)
 *    - Yang memiliki akses (Who has access): Siapa saja (Anyone)
 * 5. Salin URL Web App (https://script.google.com/macros/s/.../exec).
 * 6. Buka Panel Admin di web -> tab "Database Desain & Excel" -> tempel URL
 *    tersebut lalu aktifkan "Sinkron Otomatis Setiap User Simpan Desain".
 *
 * Mulai saat itu, setiap pengguna yang menyimpan desain OTTV/RTTV/IKE otomatis
 * masuk ke sheet Database_Pengguna_Desain lengkap dengan nama, email, & perangkatnya!
 *
 * Riwayat akses/login (tab Log_Aktivitas_Pengunjung & Sesi_Login) ditulis ke
 * spreadsheet database tersendiri "Database Riwayat Akses Portofolio Green
 * Building Lab" di folder DATABASE Drive Anda (ACCESS_DB_SPREADSHEET_ID di
 * bawah), jadi Code.gs ini boleh tetap terpasang di spreadsheet Master lama:
 * cukup ganti kodenya dengan versi ini lalu Deploy -> Kelola deployment ->
 * Edit -> Versi baru, URL Web App tidak berubah.
 */

const SHEET_MASTER = 'Database_Pengguna_Desain';
const SHEET_FACADES = 'Rincian_Tampak_OTTV';
const SHEET_AUDIT = 'Log_Aktivitas_Pengunjung';
const SHEET_SESSIONS = 'Sesi_Login';
// Database riwayat akses tersendiri di folder DATABASE Drive pemilik:
// "Database Riwayat Akses Portofolio Green Building Lab".
const ACCESS_DB_SPREADSHEET_ID = '1uK1X76_jsaqvHmTMkRKnvTofk2_qHr3sBht7A2UbZcI';

function getAccessDb_() {
  try {
    return SpreadsheetApp.openById(ACCESS_DB_SPREADSHEET_ID);
  } catch (err) {
    return SpreadsheetApp.getActiveSpreadsheet();
  }
}

function upsertAccessSessions_(accessSessions) {
  const headers = [
    'Session_ID', 'Waktu_Login_ISO', 'Waktu_Terakhir_ISO', 'Nama', 'Email',
    'Peran', 'Perangkat', 'OS', 'Browser', 'Halaman_Terakhir', 'Status', 'UID'
  ];
  const sheet = getOrCreateSheet_(getAccessDb_(), SHEET_SESSIONS, headers);
  const rowById = {};
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    ids.forEach(function (r, i) {
      if (r[0]) rowById[String(r[0])] = i + 2;
    });
  }
  let count = 0;
  (accessSessions || []).forEach(function (ses) {
    const id = String(ses.sessionId || '');
    if (!id) return;
    const row = [
      id,
      ses.createdAtIso || new Date().toISOString(),
      ses.lastSeenAtIso || new Date().toISOString(),
      ses.displayName || 'Pengguna',
      ses.email || '-',
      ses.role || 'user',
      ses.deviceLabel || '-',
      ses.os || '-',
      ses.browser || '-',
      ses.activePage || '-',
      ses.status || 'Online',
      ses.uid || '-'
    ];
    if (rowById[id]) {
      // Perbarui waktu terakhir/status tanpa mengubah waktu login awal.
      const existing = sheet.getRange(rowById[id], 1, 1, headers.length).getValues()[0];
      row[1] = existing[1] || row[1];
      sheet.getRange(rowById[id], 1, 1, headers.length).setValues([row]);
    } else {
      sheet.appendRow(row);
      rowById[id] = sheet.getLastRow();
    }
    count++;
  });
  return count;
}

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

    const masterHeaders = [
      'ID_Submisi', 'Tanggal_ISO', 'Nama_Pengguna', 'Email_Pengguna', 'Perangkat',
      'Modul', 'Nama_Proyek', 'Kota_Lokasi', 'Tipologi', 'Tampak_Aktif',
      'Total_Luas_m2', 'Hasil_Utama', 'Target_Standar', 'Status',
      'Ringkasan_Hasil', 'Parameter_JSON'
    ];
    const masterSheet = getOrCreateSheet_(ss, SHEET_MASTER, masterHeaders);

    const existingIds = new Set();
    const lastRow = masterSheet.getLastRow();
    if (lastRow > 1) {
      const idCols = masterSheet.getRange(2, 1, lastRow - 1, 1).getValues();
      idCols.forEach(function (r) {
        if (r[0]) existingIds.add(String(r[0]));
      });
    }

    const submissions = Array.isArray(payload.submissions) ? payload.submissions : [];
    let added = 0;

    submissions.forEach(function (item) {
      const id = String(item.id || ('sub_' + Date.now()));
      if (!existingIds.has(id)) {
        masterSheet.appendRow([
          id,
          item.createdAtIso || new Date().toISOString(),
          item.userName || 'Pengguna',
          item.userEmail || '-',
          item.deviceLabel || '-',
          item.calcType || 'OTTV',
          item.projectName || 'Proyek Tanpa Nama',
          item.city || '-',
          item.typologyName || '-',
          Number(item.activeFacadesCount || 0),
          Number(item.totalAreaM2 || 0),
          Number(item.primaryMetric || 0),
          Number(item.targetMetric || 0),
          item.pass ? 'MEMENUHI' : 'MELEBIHI',
          item.summary || '-',
          item.facadesPayload || '{}'
        ]);
        existingIds.add(id);
        added++;
      }
    });

    if (payload.activeProject && Array.isArray(payload.activeProject.activeRows)) {
      const facHeaders = [
        'Waktu_Sinkron', 'Pengguna', 'Email', 'Nama_Proyek', 'Kota', 'Arah',
        'Luas_m2', 'WWR_Pct', 'Alpha', 'Uw', 'TDEk', 'Uf', 'SCk', 'SCeff',
        'SC_Total', 'SF_Wm2', 'Konduksi_Dinding', 'Konduksi_Kaca',
        'Radiasi_Kaca', 'OTTVi_Wm2', 'Status', 'Kaca', 'Peneduh'
      ];
      const facSheet = getOrCreateSheet_(ss, SHEET_FACADES, facHeaders);
      const syncTime = payload.syncedAt || new Date().toISOString();
      const firstSub = submissions[0] || {};
      payload.activeProject.activeRows.forEach(function (f) {
        if (Number(f.areaM2 || 0) <= 0) return;
        facSheet.appendRow([
          syncTime,
          firstSub.userName || '-',
          firstSub.userEmail || '-',
          payload.activeProject.projectName || 'Proyek OTTV',
          payload.activeProject.city || '-',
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

    let auditAdded = 0;
    const auditLogs = Array.isArray(payload.auditLogs) ? payload.auditLogs : [];
    if (auditLogs.length > 0) {
      const auditHeaders = [
        'Log_ID', 'Waktu_ISO', 'Status_Sesi', 'Nama', 'Email', 'Visitor_ID',
        'Aksi', 'Kalkulator', 'Kota', 'Tipologi', 'Luas_m2', 'Metrik_Utama',
        'Label_Metrik', 'Status', 'Perangkat', 'Ringkasan', 'Parameter_JSON'
      ];
      const auditSheet = getOrCreateSheet_(getAccessDb_(), SHEET_AUDIT, auditHeaders);
      const existingAuditIds = new Set();
      const lastAuditRow = auditSheet.getLastRow();
      if (lastAuditRow > 1) {
        const auditIdCols = auditSheet.getRange(2, 1, lastAuditRow - 1, 1).getValues();
        auditIdCols.forEach(function (r) {
          if (r[0]) existingAuditIds.add(String(r[0]));
        });
      }
      auditLogs.forEach(function (log) {
        const lid = String(log.logId || ('aud_' + Date.now()));
        if (!existingAuditIds.has(lid)) {
          auditSheet.appendRow([
            lid,
            log.createdAtIso || new Date().toISOString(),
            log.sessionStatus || 'guest',
            log.userName || 'Pengunjung Publik',
            log.userEmail || '-',
            log.visitorId || '-',
            log.actionType || 'CALC_UPDATE',
            log.calcType || 'OTTV',
            log.city || '-',
            log.typologyName || '-',
            Number(log.areaM2 || 0),
            Number(log.primaryMetric || 0),
            log.metricLabel || '-',
            log.pass ? 'MEMENUHI' : 'PERLU_OPTIMASI',
            log.deviceLabel || '-',
            log.summary || '-',
            log.parametersPayload || '{}'
          ]);
          existingAuditIds.add(lid);
          auditAdded++;
        }
      });
    }

    let sessionsSynced = 0;
    if (Array.isArray(payload.accessSessions) && payload.accessSessions.length > 0) {
      sessionsSynced = upsertAccessSessions_(payload.accessSessions);
    }
    if (payload.action === 'audit_event' && payload.eventType === 'USER_LOGIN') {
      const p = payload.payload || {};
      sessionsSynced += upsertAccessSessions_([{
        sessionId: p.sessionId || ('ses_login_' + Date.now()),
        createdAtIso: payload.timestampIso || new Date().toISOString(),
        lastSeenAtIso: payload.timestampIso || new Date().toISOString(),
        displayName: p.displayName || 'Pengguna',
        email: p.email || '-',
        role: p.role || 'user',
        deviceLabel: payload.deviceLabel || '-',
        os: payload.os || '-',
        browser: payload.browser || '-',
        activePage: p.activePage || '-',
        status: 'Online',
        uid: p.uid || '-'
      }]);
    }

    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      syncedCount: added + auditAdded + sessionsSynced,
      message: sessionsSynced > 0
        ? ('Berhasil menyinkronkan ' + sessionsSynced + ' sesi login ke database riwayat akses (tab ' + SHEET_SESSIONS + ').')
        : auditAdded > 0
        ? ('Berhasil mencatat ' + auditAdded + ' log aktivitas baru ke database riwayat akses (tab ' + SHEET_AUDIT + ').')
        : ('Berhasil mencatat ' + added + ' desain baru ke ' + SHEET_MASTER + '.')
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: String(err)
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_MASTER);
    if (!sheet || sheet.getLastRow() < 2) {
      return ContentService.createTextOutput(JSON.stringify({ ok: true, count: 0, submissions: [] }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    const vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, 16).getValues();
    const rows = vals.map(function (r) {
      return {
        id: String(r[0] || ''),
        createdAtIso: String(r[1] || ''),
        userName: String(r[2] || ''),
        userEmail: String(r[3] || ''),
        deviceLabel: String(r[4] || ''),
        calcType: String(r[5] || 'OTTV'),
        projectName: String(r[6] || ''),
        city: String(r[7] || ''),
        typologyName: String(r[8] || ''),
        activeFacadesCount: Number(r[9] || 0),
        totalAreaM2: Number(r[10] || 0),
        primaryMetric: Number(r[11] || 0),
        targetMetric: Number(r[12] || 0),
        pass: String(r[13]).indexOf('MEMENUHI') !== -1,
        summary: String(r[14] || ''),
        facadesPayload: String(r[15] || '{}')
      };
    });
    return ContentService.createTextOutput(JSON.stringify({ ok: true, count: rows.length, submissions: rows }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
`;
}

/**
 * Generate the Admin's ready-to-use Master Excel (.xlsx) Database Workbook.
 * Ready to open in Microsoft Excel or upload directly to Google Sheets + Apps Script!
 */
export async function exportAdminMasterExcelXlsx(
  submissions: CalculatorSubmissionRecord[],
  activeSnapshot?: OttvActiveExportSnapshot | null
): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  // Sheet 1: Database_Pengguna_Desain (exact column alignment with Master Code.gs!)
  const masterRows: (string | number)[][] = [
    [
      'ID_Submisi',
      'Tanggal_ISO',
      'Nama_Pengguna',
      'Email_Pengguna',
      'Perangkat',
      'Modul',
      'Nama_Proyek',
      'Kota_Lokasi',
      'Tipologi',
      'Tampak_Aktif',
      'Total_Luas_m2',
      'Hasil_Utama',
      'Target_Standar',
      'Status',
      'Ringkasan_Hasil',
      'Parameter_JSON',
    ],
  ];

  submissions.forEach((s) => {
    masterRows.push([
      s.id,
      s.createdAtIso,
      s.userName,
      s.userEmail,
      s.deviceLabel,
      s.calcType,
      s.projectName,
      s.city,
      s.typologyName,
      s.activeFacadesCount,
      Number(s.totalAreaM2.toFixed(1)),
      Number(s.primaryMetric.toFixed(2)),
      Number(s.targetMetric.toFixed(2)),
      s.pass ? 'MEMENUHI' : 'MELEBIHI',
      s.summary,
      s.facadesPayload,
    ]);
  });

  const wsMaster = XLSX.utils.aoa_to_sheet(masterRows);
  wsMaster['!cols'] = [
    { wch: 24 },
    { wch: 24 },
    { wch: 22 },
    { wch: 28 },
    { wch: 28 },
    { wch: 10 },
    { wch: 28 },
    { wch: 16 },
    { wch: 22 },
    { wch: 13 },
    { wch: 14 },
    { wch: 13 },
    { wch: 14 },
    { wch: 14 },
    { wch: 44 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMaster, 'Database_Pengguna_Desain');

  // Sheet 2: Rincian_Tampak_OTTV (aligned with Code.gs SHEET_FACADES)
  const facRows: (string | number)[][] = [
    [
      'Waktu_Sinkron',
      'Pengguna',
      'Email',
      'Nama_Proyek',
      'Kota',
      'Arah',
      'Luas_m2',
      'WWR_Pct',
      'Alpha',
      'Uw',
      'TDEk',
      'Uf',
      'SCk',
      'SCeff',
      'SC_Total',
      'SF_Wm2',
      'Konduksi_Dinding',
      'Konduksi_Kaca',
      'Radiasi_Kaca',
      'OTTVi_Wm2',
      'Status',
      'Kaca',
      'Peneduh',
    ],
  ];

  if (activeSnapshot) {
    const nowIso = new Date().toISOString();
    activeSnapshot.activeRows
      .filter((r) => r.areaM2 > 0)
      .forEach((f) => {
        facRows.push([
          nowIso,
          'Admin Snapshot',
          'jimmyjuan0305@gmail.com',
          activeSnapshot.projectName,
          activeSnapshot.city,
          `${f.name} (${f.code})`,
          Number(f.areaM2.toFixed(1)),
          Number(f.wwrPct.toFixed(1)),
          Number(f.alphaEff.toFixed(2)),
          Number(f.uw.toFixed(3)),
          Number(f.tdek.toFixed(1)),
          Number(f.ufSys.toFixed(2)),
          Number(f.sck.toFixed(2)),
          Number(f.sceff.toFixed(2)),
          Number(f.scTotal.toFixed(3)),
          Number(f.sf.toFixed(1)),
          Number(f.cw.toFixed(2)),
          Number(f.cg.toFixed(2)),
          Number(f.rg.toFixed(2)),
          Number(f.tot.toFixed(2)),
          f.pass ? 'MEMENUHI' : 'MELEBIHI',
          f.glassName,
          f.shadingLabel,
        ]);
      });
  }

  const wsFac = XLSX.utils.aoa_to_sheet(facRows);
  wsFac['!cols'] = [
    { wch: 22 },
    { wch: 18 },
    { wch: 24 },
    { wch: 24 },
    { wch: 14 },
    { wch: 16 },
    { wch: 10 },
    { wch: 10 },
    { wch: 8 },
    { wch: 10 },
    { wch: 8 },
    { wch: 10 },
    { wch: 8 },
    { wch: 8 },
    { wch: 10 },
    { wch: 10 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 26 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFac, 'Rincian_Tampak_OTTV');

  // Sheet 3: Template_Rumus_SNI (Live Excel Formulas for 4 default primary facades U/T/S/B)
  const sampleFacades = activeSnapshot
    ? activeSnapshot.activeRows.filter((r) => r.areaM2 > 0)
    : [
        { name: 'Utara', areaM2: 120, wwrPct: 30, alphaEff: 0.45, uw: 1.9, tdek: 12, ufSys: 2.2, sck: 0.45, sceff: 0.65, sf: 130 },
        { name: 'Timur', areaM2: 120, wwrPct: 30, alphaEff: 0.45, uw: 1.9, tdek: 12, ufSys: 2.2, sck: 0.45, sceff: 0.65, sf: 112 },
        { name: 'Selatan', areaM2: 120, wwrPct: 30, alphaEff: 0.45, uw: 1.9, tdek: 12, ufSys: 2.2, sck: 0.45, sceff: 0.65, sf: 97 },
        { name: 'Barat', areaM2: 120, wwrPct: 30, alphaEff: 0.45, uw: 1.9, tdek: 12, ufSys: 2.2, sck: 0.45, sceff: 0.65, sf: 243 },
      ];
  const targetVal = activeSnapshot?.ottvTarget || 35;

  const formulaRows: (string | number | { f: string })[][] = [
    ['TEMPLATE RUMUS OTTV SNI 6389:2020 (AKTIF DI EXCEL & GOOGLE SHEETS)'],
    ['Edit kolom B s/d J untuk simulasi ulang mandiri; hanya tampak dengan Luas > 0 yang dihitung.'],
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
      `Status (≤ ${targetVal})`,
    ],
  ];

  const startRow = 5;
  sampleFacades.forEach((f, idx) => {
    const r = startRow + idx;
    formulaRows.push([
      f.name,
      Number(f.areaM2.toFixed(1)),
      Number(f.wwrPct.toFixed(1)),
      Number(f.alphaEff.toFixed(2)),
      Number(f.uw.toFixed(3)),
      Number(f.tdek.toFixed(1)),
      Number(f.ufSys.toFixed(2)),
      Number(f.sck.toFixed(2)),
      Number(f.sceff.toFixed(2)),
      Number(f.sf.toFixed(1)),
      { f: `D${r}*E${r}*(1-C${r}/100)*F${r}` },
      { f: `G${r}*(C${r}/100)*5` },
      { f: `H${r}*I${r}*(C${r}/100)*J${r}` },
      { f: `SUM(K${r}:M${r})` },
      { f: `IF(N${r}<=${targetVal},"MEMENUHI","MELEBIHI")` },
    ]);
  });

  const endRow = startRow + Math.max(0, sampleFacades.length - 1);
  formulaRows.push([]);
  formulaRows.push([
    'OTTV TOTAL BERBOBOT LUAS',
    { f: `SUM(B${startRow}:B${endRow})` },
    { f: `IF(SUM(B${startRow}:B${endRow})>0,SUMPRODUCT(B${startRow}:B${endRow},C${startRow}:C${endRow})/SUM(B${startRow}:B${endRow}),0)` },
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    { f: `IF(SUM(B${startRow}:B${endRow})>0,SUMPRODUCT(B${startRow}:B${endRow},K${startRow}:K${endRow})/SUM(B${startRow}:B${endRow}),0)` },
    { f: `IF(SUM(B${startRow}:B${endRow})>0,SUMPRODUCT(B${startRow}:B${endRow},L${startRow}:L${endRow})/SUM(B${startRow}:B${endRow}),0)` },
    { f: `IF(SUM(B${startRow}:B${endRow})>0,SUMPRODUCT(B${startRow}:B${endRow},M${startRow}:M${endRow})/SUM(B${startRow}:B${endRow}),0)` },
    { f: `IF(SUM(B${startRow}:B${endRow})>0,SUMPRODUCT(B${startRow}:B${endRow},N${startRow}:N${endRow})/SUM(B${startRow}:B${endRow}),0)` },
    { f: `IF(N${endRow + 2}<=${targetVal},"MEMENUHI SNI","MELEBIHI BATAS")` },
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

  // Sheet 4: Kode_Apps_Script_Panduan
  const scriptLines = generateMasterAdminAppsScriptCode().split('\n');
  const guideRows: string[][] = [
    ['PANDUAN & KODE MASTER GOOGLE APPS SCRIPT — JIMMY JUAN GREEN BUILDING LAB'],
    [],
    ['Langkah', 'Instruksi Setup Database Google Sheets'],
    ['1', 'Unggah file .xlsx ini ke Google Drive, buka dengan Google Sheets, lalu klik File -> Simpan sebagai Google Sheets.'],
    ['2', 'Klik menu Ekstensi (Extensions) -> Apps Script.'],
    ['3', 'Salin seluruh kode Code.gs di bawah (mulai baris 11 kolom B) atau klik "Salin Code.gs Master" di Panel Admin.'],
    ['4', 'Klik Terapkan (Deploy) -> Deployment Baru -> Aplikasi Web (Web App) -> Jalankan sebagai: Saya, Akses: Siapa saja.'],
    ['5', 'Tempel URL Web App (/exec) pada Panel Admin -> Tab "Database Desain & Excel" -> Simpan & Aktifkan Sinkron Otomatis.'],
    [],
    ['Baris', 'Kode Master Code.gs (Salin semua baris di kolom ini ke editor Apps Script)'],
    ...scriptLines.map((line, i) => [String(i + 1), line]),
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 10 }, { wch: 120 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Kode_Apps_Script_Panduan');

  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `Master_Database_Kalkulator_GreenBuildingLab_${dateStamp}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

/* ============================================================================
   OTTV DATA EXPORT UTILITY (GOOGLE SHEET CSV TEMPLATE + FIRESTORE SYNC)
   ============================================================================ */
export interface OttvExportSessionMeta {
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  sessionId?: string | null;
  projectName?: string;
}

export type GoogleSheetAuditEventType =
  | 'USER_LOGIN'
  | 'OVERRIDE_KOEFISIEN'
  | 'SAVE_RAB'
  | 'OTTV_SYNC'
  | 'THERMAL_COMFORT_SAVE';

export const APPS_SCRIPT_WEBHOOK_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_APPS_SCRIPT_WEBHOOK_URL
    ? String(import.meta.env.VITE_APPS_SCRIPT_WEBHOOK_URL)
    : '';

/**
 * Non-blocking asynchronous background sync to Google Sheets via Google Apps Script Web App.
 * Reads either explicit webhookUrl, env APPS_SCRIPT_WEBHOOK_URL, or Admin's Firestore /siteSettings/syncConfig.
 */
export async function syncToGoogleSheets(
  eventType: GoogleSheetAuditEventType,
  payloadData: Record<string, unknown>,
  overrideWebhookUrl?: string
): Promise<{ ok: boolean; dispatched: boolean; message: string }> {
  let targetUrl = (overrideWebhookUrl || '').trim();
  if (!targetUrl && isCurrentUserVerifiedAdmin()) {
    try {
      const adminCfg = await loadAdminSyncConfig();
      if (adminCfg.appsScriptUrl && adminCfg.autoMirrorEnabled) {
        targetUrl = adminCfg.appsScriptUrl;
      }
    } catch {
      // Ignore config read error
    }
  }
  if (!targetUrl && isCurrentUserVerifiedAdmin() && APPS_SCRIPT_WEBHOOK_URL) {
    targetUrl = APPS_SCRIPT_WEBHOOK_URL;
  }

  if (!targetUrl) {
    return {
      ok: true,
      dispatched: false,
      message: 'Catatan sesi tersimpan secara lokal.',
    };
  }

  const check = validateAppsScriptUrl(targetUrl);
  if (!check.valid || !check.cleanUrl) {
    return {
      ok: false,
      dispatched: false,
      message: check.reason || 'URL Webhook Apps Script tidak valid.',
    };
  }

  const device = detectClientDevice();
  const body = JSON.stringify({
    action: 'audit_event',
    eventType,
    timestampIso: new Date().toISOString(),
    deviceLabel: device.deviceLabel,
    deviceType: device.deviceType,
    os: device.os,
    browser: device.browser,
    payload: payloadData,
  });

  try {
    await fetch(check.cleanUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body,
    });
    return {
      ok: true,
      dispatched: true,
      message: `Event ${eventType} dikirim ke Google Sheets secara asinkron.`,
    };
  } catch {
    return {
      ok: false,
      dispatched: false,
      message: `Gagal menghubungi webhook Google Sheets untuk event ${eventType}.`,
    };
  }
}

export const ottvDataExport = {
  /**
   * Build a Google Sheets-ready CSV template matching the exact SNI 6389:2020 OTTV structure
   * including session & project metadata and live active-facade rows (areaM2 > 0).
   */
  buildGoogleSheetCsvTemplate(
    activeSnapshot: OttvActiveExportSnapshot,
    sessionMeta?: OttvExportSessionMeta
  ): string {
    const esc = (v: string | number | boolean): string => {
      const str = String(v ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const device = detectClientDevice();
    const nowIso = new Date().toISOString();
    const validRows = activeSnapshot.activeRows.filter((r) => r.areaM2 > 0);
    const rows = validRows.length > 0 ? validRows : activeSnapshot.activeRows;
    const projectTitle = (sessionMeta?.projectName || activeSnapshot.projectName || 'Proyek OTTV').trim();

    const lines: string[] = [
      ['TEMPLATE GOOGLE SHEETS — DATABASE OTTV SNI 6389:2020', 'Green Building Lab · Jimmy Juan, S.Tr.T., IAI'].map(esc).join(','),
      ['Waktu_Sync_ISO', nowIso, 'ID_Sesi', sessionMeta?.sessionId || `sess_${Date.now()}`].map(esc).join(','),
      ['Pengguna', sessionMeta?.userName || 'Pengguna Terautentikasi', 'Email', sessionMeta?.userEmail || '-'].map(esc).join(','),
      ['Perangkat', device.deviceLabel, 'Nama_Proyek', projectTitle].map(esc).join(','),
      ['Kota_SNI', activeSnapshot.city, 'Tipologi', activeSnapshot.typologyName].map(esc).join(','),
      [
        'OTTV_Total_Wm2',
        activeSnapshot.ottvTotal.toFixed(2),
        'Target_SNI_Wm2',
        activeSnapshot.ottvTarget.toFixed(1),
        'Status',
        activeSnapshot.pass ? 'MEMENUHI SNI' : 'MELEBIHI BATAS',
        'Tampak_Aktif',
        rows.length,
        'Total_Luas_m2',
        activeSnapshot.totalAreaM2.toFixed(1),
      ]
        .map(esc)
        .join(','),
      '',
      [
        'Arah_Orientasi',
        'Kode',
        'Luas_Ai_m2',
        'WWR_Pct',
        'Alpha_Dinding',
        'Uw_Wm2K',
        'TDEk_K',
        'Uf_Sistem_Wm2K',
        'SCk_Kaca',
        'SCeff_Peneduh',
        'SC_Total',
        'SF_Wm2',
        'Konduksi_Dinding_Wm2',
        'Konduksi_Kaca_Wm2',
        'Radiasi_Kaca_Wm2',
        'OTTVi_Wm2',
        'Status_Tampak',
        'Spesifikasi_Kaca',
        'Sistem_Peneduh',
      ]
        .map(esc)
        .join(','),
      ...rows.map((r) =>
        [
          r.name,
          r.code,
          r.areaM2.toFixed(1),
          r.wwrPct.toFixed(1),
          r.alphaEff.toFixed(2),
          r.uw.toFixed(3),
          r.tdek.toFixed(1),
          r.ufSys.toFixed(2),
          r.sck.toFixed(2),
          r.sceff.toFixed(2),
          r.scTotal.toFixed(3),
          r.sf.toFixed(1),
          r.cw.toFixed(2),
          r.cg.toFixed(2),
          r.rg.toFixed(2),
          r.tot.toFixed(2),
          r.pass ? 'MEMENUHI' : 'MELEBIHI',
          r.glassName,
          r.shadingLabel,
        ]
          .map(esc)
          .join(',')
      ),
      [
        'TOTAL_BERBOBOT_LUAS',
        `${rows.length}_TAMPAK`,
        activeSnapshot.totalAreaM2.toFixed(1),
        activeSnapshot.avgWwrPct.toFixed(1),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        activeSnapshot.cw.toFixed(2),
        activeSnapshot.cg.toFixed(2),
        activeSnapshot.rg.toFixed(2),
        activeSnapshot.ottvTotal.toFixed(2),
        activeSnapshot.pass ? 'MEMENUHI SNI' : 'MELEBIHI BATAS',
        '',
        '',
      ]
        .map(esc)
        .join(','),
    ];

    return '\uFEFF' + lines.join('\r\n');
  },

  /**
   * Trigger browser download of the Google Sheet-compatible CSV template file.
   */
  downloadGoogleSheetCsv(
    activeSnapshot: OttvActiveExportSnapshot,
    sessionMeta?: OttvExportSessionMeta
  ): string {
    const csvContent = this.buildGoogleSheetCsvTemplate(activeSnapshot, sessionMeta);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const safeSlug = (sessionMeta?.projectName || activeSnapshot.projectName || 'proyek')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 32);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `GoogleSheet_OTTV_Sync_${safeSlug || 'proyek'}_${dateStamp}.csv`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return fileName;
  },

  /**
   * Full 'Sync to Database' action:
   * 1. Logs user session, device, and active OTTV project metadata into Firestore (/users/{uid}/ottvRecords + /calculatorSubmissions).
   * 2. Dispatches non-blocking sync event to Google Sheets webhook if configured.
   * 3. Exports the Google Sheet-ready CSV template file immediately.
   */
  async syncToDatabase(params: {
    userId: string;
    userEmail: string;
    userName: string;
    projectName: string;
    activeSnapshot: OttvActiveExportSnapshot;
    facadesPayload: string;
    isVerifiedUser?: boolean;
  }): Promise<{
    fileName: string;
    recordId: string | null;
    submissionId: string | null;
    firestoreSynced: boolean;
  }> {
    let recordId: string | null = null;
    let submissionId: string | null = null;
    let firestoreSynced = false;

    if (params.userId && params.isVerifiedUser !== false) {
      try {
        const saved = await saveOttvCalculationToFirestore({
          userId: params.userId,
          userEmail: params.userEmail,
          userName: params.userName,
          projectName: params.projectName,
          activeSnapshot: params.activeSnapshot,
          facadesPayload: params.facadesPayload,
        });
        recordId = saved.recordId;
        submissionId = saved.submissionId;
        firestoreSynced = true;
      } catch {
        // Fallback to central audit submission logging even if personal subcollection fails
        submissionId = await logCalculatorSubmissionToAdminDb({
          userId: params.userId,
          userEmail: params.userEmail,
          userName: params.userName,
          calcType: 'OTTV',
          projectName: params.projectName,
          city: params.activeSnapshot.city,
          typologyName: params.activeSnapshot.typologyName,
          primaryMetric: params.activeSnapshot.ottvTotal,
          targetMetric: params.activeSnapshot.ottvTarget,
          pass: params.activeSnapshot.pass,
          activeFacadesCount: params.activeSnapshot.activeRows.filter((r) => r.areaM2 > 0).length,
          totalAreaM2: params.activeSnapshot.totalAreaM2,
          summary: `OTTV ${params.activeSnapshot.ottvTotal.toFixed(2)} W/m² · Sync CSV Google Sheet`,
          facadesPayload: params.facadesPayload,
          activeSnapshot: params.activeSnapshot,
        });
        firestoreSynced = Boolean(submissionId);
      }
    }

    // Background webhook notification
    void syncToGoogleSheets('OTTV_SYNC', {
      userId: params.userId,
      userEmail: params.userEmail,
      userName: params.userName,
      projectName: params.projectName,
      city: params.activeSnapshot.city,
      ottvTotal: params.activeSnapshot.ottvTotal,
      ottvTarget: params.activeSnapshot.ottvTarget,
      pass: params.activeSnapshot.pass,
      activeFacades: params.activeSnapshot.activeRows.filter((r) => r.areaM2 > 0).length,
    });

    const fileName = this.downloadGoogleSheetCsv(params.activeSnapshot, {
      userId: params.userId,
      userEmail: params.userEmail,
      userName: params.userName,
      projectName: params.projectName,
    });

    return { fileName, recordId, submissionId, firestoreSynced };
  },
};

