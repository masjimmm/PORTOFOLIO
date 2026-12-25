// xlsx diimpor dinamis di fungsi ekspor agar tidak membebani bundle awal/reload.
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { detectClientDevice, getOrCreateVisitorId, type DeviceCategory } from './sessionPresence';
import { validateAppsScriptUrl } from './ottvDatabase';

const ADMIN_EMAIL = 'jimmyjuan0305@gmail.com';

export type AuditActionType =
  | 'CALC_UPDATE'
  | 'COMPARE_AB'
  | 'EXPORT_PDF'
  | 'EXPORT_EXCEL'
  | 'EXPORT_CSV'
  | 'SAVE_PROJECT';

export type AuditCalcType =
  | 'OTTV'
  | 'RTTV'
  | 'IKE'
  | 'COMFORT'
  | 'SOLAR'
  | 'CARBON'
  | 'DAYLIGHT'
  | 'RAB';

export type AuditSessionStatus = 'guest' | 'authenticated' | 'admin';

export interface ActivityAuditLogRecord {
  logId: string;
  visitorId: string;
  sessionStatus: AuditSessionStatus;
  userId: string;
  userName: string;
  userEmail: string;
  actionType: AuditActionType;
  calcType: AuditCalcType;
  city: string;
  typologyName: string;
  areaM2: number;
  primaryMetric: number;
  metricLabel: string;
  pass: boolean;
  summary: string;
  parametersPayload: string;
  deviceType: DeviceCategory;
  os: string;
  browser: string;
  deviceLabel: string;
  createdAtIso: string;
}

export interface SilentAuditInput {
  actionType: AuditActionType;
  calcType: AuditCalcType;
  city?: string;
  typologyName?: string;
  areaM2?: number;
  primaryMetric?: number;
  metricLabel?: string;
  pass?: boolean;
  summary?: string;
  parameters?: Record<string, unknown> | string;
}

const lastWriteByKey = new Map<string, { ts: number; signature: string }>();

function clampNumber(v: unknown, min: number, max: number, decimals = 2): number {
  const num = typeof v === 'number' && Number.isFinite(v) ? v : min;
  const clamped = Math.min(max, Math.max(min, num));
  return Number(clamped.toFixed(decimals));
}

function makeAuditLogId(calcType: AuditCalcType): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `aud_${calcType.toLowerCase()}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function safeSerializeParameters(params?: Record<string, unknown> | string): string {
  try {
    if (typeof params === 'string') {
      const trimmed = params.trim();
      if (trimmed.length >= 2 && trimmed.length <= 11800) {
        return trimmed;
      }
      if (trimmed.length > 11800) {
        return JSON.stringify({ truncated: true, preview: trimmed.slice(0, 11400) });
      }
      return '{}';
    }
    if (params && typeof params === 'object') {
      const json = JSON.stringify(params);
      if (json.length >= 2 && json.length <= 11800) {
        return json;
      }
      // Trim large nested arrays/strings cleanly while keeping top-level metadata
      const compact: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(params)) {
        const piece = JSON.stringify(v);
        if (piece && piece.length <= 3500) {
          compact[k] = v;
        }
      }
      const compactJson = JSON.stringify(compact);
      if (compactJson.length >= 2 && compactJson.length <= 11800) {
        return compactJson;
      }
      return JSON.stringify({ truncated: true, keys: Object.keys(params).slice(0, 20) });
    }
    return '{}';
  } catch {
    return '{}';
  }
}

/**
 * 100% silent background activity audit logger.
 * Never throws, never displays UI toasts/banners, and respects Firestore quota via
 * deduplication and per-module cooldown windows.
 */
export async function recordSilentActivityAudit(input: SilentAuditInput): Promise<void> {
  try {
    const now = Date.now();
    const key = `${input.calcType}:${input.actionType}`;
    const city = (input.city || 'Indonesia').trim().slice(0, 80) || 'Indonesia';
    const typologyName = (input.typologyName || 'Bangunan Gedung').trim().slice(0, 120) || 'Bangunan Gedung';
    const areaM2 = clampNumber(input.areaM2 ?? 0, 0, 10_000_000, 1);
    const primaryMetric = clampNumber(input.primaryMetric ?? 0, -1000, 10_000_000_000_000, 2);
    const metricLabel = (input.metricLabel || `${input.calcType}: ${primaryMetric}`).trim().slice(0, 80) || input.calcType;
    const pass = Boolean(input.pass ?? true);
    const summary = (input.summary || `${input.calcType} · ${metricLabel}`).trim().slice(0, 260) || input.calcType;
    const parametersPayload = safeSerializeParameters(input.parameters);

    const signature = `${city}|${typologyName}|${areaM2}|${primaryMetric}|${pass}|${parametersPayload.length}`;
    const prev = lastWriteByKey.get(key);
    const cooldownMs = input.actionType === 'CALC_UPDATE' ? 5000 : 1200;

    if (prev) {
      if (now - prev.ts < cooldownMs) return;
      if (input.actionType === 'CALC_UPDATE' && prev.signature === signature && now - prev.ts < 60_000) {
        return;
      }
    }
    lastWriteByKey.set(key, { ts: now, signature });

    const currentUser = auth.currentUser;
    let sessionStatus: AuditSessionStatus = 'guest';
    let userId = '';
    let userName = 'Pengunjung Publik';
    let userEmail = '';

    if (currentUser) {
      const emailLower = (currentUser.email || '').toLowerCase();
      if (currentUser.emailVerified && emailLower === ADMIN_EMAIL) {
        sessionStatus = 'admin';
      } else {
        sessionStatus = 'authenticated';
      }
      userId = currentUser.uid.slice(0, 128);
      userName = (currentUser.displayName || currentUser.email?.split('@')[0] || 'Pengguna Terdaftar')
        .trim()
        .slice(0, 120) || 'Pengguna Terdaftar';
      userEmail = (currentUser.email || '').trim().slice(0, 160);
    }

    const visitorId = getOrCreateVisitorId();
    const device = detectClientDevice();
    const logId = makeAuditLogId(input.calcType);
    const createdAtIso = new Date().toISOString().slice(0, 40);

    await setDoc(doc(db, 'activityAuditLogs', logId), {
      logId,
      visitorId,
      sessionStatus,
      userId,
      userName,
      userEmail,
      actionType: input.actionType,
      calcType: input.calcType,
      city,
      typologyName,
      areaM2,
      primaryMetric,
      metricLabel,
      pass,
      summary,
      parametersPayload,
      deviceType: device.deviceType,
      os: device.os.slice(0, 40) || 'Web',
      browser: device.browser.slice(0, 40) || 'Browser',
      deviceLabel: device.deviceLabel.slice(0, 120) || 'Desktop · Web',
      createdAtIso,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Strictly silent: never interrupt public or authenticated visitor workflow
  }
}

/**
 * Admin-only real-time subscription to visitor & user activity audit logs (bounded to latest 150 records).
 */
const ADMIN_AUDIT_CACHE_KEY = 'gbl_admin_audit_logs_cache_v1';

function readCachedAuditLogs(): ActivityAuditLogRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(ADMIN_AUDIT_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as ActivityAuditLogRecord[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedAuditLogs(rows: ActivityAuditLogRecord[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    // Parameter payloads are bulky; the history list only needs the summary.
    const slim = rows.slice(0, 300).map((r) => ({ ...r, parametersPayload: '{}' }));
    window.localStorage.setItem(ADMIN_AUDIT_CACHE_KEY, JSON.stringify(slim));
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

export function subscribeAdminActivityAuditLogs(
  onData: (rows: ActivityAuditLogRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const cached = readCachedAuditLogs();
  if (cached.length > 0) onData(cached);
  let cancelled = false;
  let unsub: (() => void) | null = null;
  let retryTimer: number | undefined;
  let delayMs = 15_000;
  const start = () => {
    if (cancelled) return;
    const q = query(
      collection(db, 'activityAuditLogs'),
      orderBy('createdAt', 'desc'),
      limit(300)
    );
    unsub = onSnapshot(
      q,
      (snap) => {
        delayMs = 15_000;
        const rows: ActivityAuditLogRecord[] = snap.docs.map((d) => {
          const data = d.data();
          const dt = data.deviceType;
          const deviceType: DeviceCategory =
            dt === 'Mobile' || dt === 'Tablet' || dt === 'Desktop' ? dt : 'Desktop';
          const st = data.sessionStatus;
          const sessionStatus: AuditSessionStatus =
            st === 'admin' || st === 'authenticated' || st === 'guest' ? st : 'guest';
          return {
            logId: String(data.logId || d.id),
            visitorId: String(data.visitorId || ''),
            sessionStatus,
            userId: String(data.userId || ''),
            userName: String(data.userName || 'Pengunjung Publik'),
            userEmail: String(data.userEmail || ''),
            actionType: (data.actionType as AuditActionType) || 'CALC_UPDATE',
            calcType: (data.calcType as AuditCalcType) || 'OTTV',
            city: String(data.city || 'Indonesia'),
            typologyName: String(data.typologyName || 'Bangunan Gedung'),
            areaM2: Number(data.areaM2 || 0),
            primaryMetric: Number(data.primaryMetric || 0),
            metricLabel: String(data.metricLabel || '-'),
            pass: Boolean(data.pass),
            summary: String(data.summary || ''),
            parametersPayload: String(data.parametersPayload || '{}'),
            deviceType,
            os: String(data.os || 'Web'),
            browser: String(data.browser || 'Browser'),
            deviceLabel: String(data.deviceLabel || deviceType),
            createdAtIso: String(data.createdAtIso || new Date().toISOString()),
          };
        });
        const prevLogs = readCachedAuditLogs();
        const mergedLogs = [...rows, ...prevLogs.filter((p) => !rows.some((r) => r.logId === p.logId))]
          .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)).slice(0, 300);
        writeCachedAuditLogs(mergedLogs);
        onData(mergedLogs);
      },
      (err) => {
        if (onError) onError(err);
        if (cancelled) return;
        // Quota/offline: keep showing the device cache and resubscribe later
        // instead of emptying the access history.
        retryTimer = window.setTimeout(start, delayMs);
        delayMs = Math.min(delayMs * 2, 300_000);
      }
    );
  };
  start();
  const retryNow = () => {
    if (cancelled || document.visibilityState !== 'visible') return;
    if (retryTimer) {
      window.clearTimeout(retryTimer);
      retryTimer = undefined;
      start();
    }
  };
  document.addEventListener('visibilitychange', retryNow);
  window.addEventListener('online', retryNow);
  window.addEventListener('focus', retryNow);
  return () => {
    cancelled = true;
    if (retryTimer) window.clearTimeout(retryTimer);
    document.removeEventListener('visibilitychange', retryNow);
    window.removeEventListener('online', retryNow);
    window.removeEventListener('focus', retryNow);
    if (unsub) unsub();
  };
}

/**
 * Admin-only: Delete a single activity audit log record.
 */
export async function deleteAdminActivityAuditLog(logId: string): Promise<void> {
  await deleteDoc(doc(db, 'activityAuditLogs', logId));
}

/**
 * Admin-only: Export activity audit logs to UTF-8 BOM CSV.
 */
export function exportActivityAuditLogsToCsv(logs: ActivityAuditLogRecord[]): string {
  const esc = (v: string | number | boolean): string => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Log_ID',
    'Waktu_ISO',
    'Status_Sesi',
    'Nama',
    'Email',
    'Visitor_ID',
    'Aksi',
    'Kalkulator',
    'Kota',
    'Tipologi',
    'Luas_m2',
    'Metrik_Utama',
    'Label_Metrik',
    'Kepatuhan',
    'Perangkat',
    'Ringkasan',
    'Parameter_JSON',
  ];
  const lines = [
    headers.map(esc).join(','),
    ...logs.map((item) =>
      [
        item.logId,
        item.createdAtIso,
        item.sessionStatus,
        item.userName,
        item.userEmail || '-',
        item.visitorId,
        item.actionType,
        item.calcType,
        item.city,
        item.typologyName,
        item.areaM2.toFixed(1),
        item.primaryMetric.toFixed(2),
        item.metricLabel,
        item.pass ? 'MEMENUHI' : 'PERLU_OPTIMASI',
        item.deviceLabel,
        item.summary,
        item.parametersPayload,
      ]
        .map(esc)
        .join(',')
    ),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `Audit_Aktivitas_Pengunjung_GreenBuildingLab_${dateStamp}.csv`;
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
 * Admin-only: Export activity audit logs to Excel (.xlsx).
 */
export async function exportActivityAuditLogsToExcelXlsx(logs: ActivityAuditLogRecord[]): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    [
      'Log_ID',
      'Waktu_ISO',
      'Status_Sesi',
      'Nama',
      'Email',
      'Visitor_ID',
      'Aksi',
      'Kalkulator',
      'Kota',
      'Tipologi',
      'Luas_m2',
      'Metrik_Utama',
      'Label_Metrik',
      'Status',
      'Perangkat',
      'Ringkasan',
      'Parameter_JSON',
    ],
    ...logs.map((item) => [
      item.logId,
      item.createdAtIso,
      item.sessionStatus,
      item.userName,
      item.userEmail || '-',
      item.visitorId,
      item.actionType,
      item.calcType,
      item.city,
      item.typologyName,
      Number(item.areaM2.toFixed(1)),
      Number(item.primaryMetric.toFixed(2)),
      item.metricLabel,
      item.pass ? 'MEMENUHI' : 'PERLU_OPTIMASI',
      item.deviceLabel,
      item.summary,
      item.parametersPayload,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 24 },
    { wch: 24 },
    { wch: 14 },
    { wch: 22 },
    { wch: 26 },
    { wch: 22 },
    { wch: 15 },
    { wch: 12 },
    { wch: 16 },
    { wch: 22 },
    { wch: 12 },
    { wch: 14 },
    { wch: 24 },
    { wch: 15 },
    { wch: 28 },
    { wch: 44 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Log_Aktivitas_Pengunjung');
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `Audit_Aktivitas_Pengunjung_GreenBuildingLab_${dateStamp}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

/**
 * Admin-only: Push visitor activity audit logs to the Admin's Google Apps Script Web App.
 * Runs exclusively from the Admin session so the Apps Script URL is never exposed to public users.
 */
export async function pushAuditLogsToAdminSheet(
  webAppUrl: string,
  logs: ActivityAuditLogRecord[]
): Promise<{ ok: boolean; syncedCount: number; message: string }> {
  const check = validateAppsScriptUrl(webAppUrl);
  if (!check.valid || !check.cleanUrl) {
    throw new Error(check.reason || 'URL Google Apps Script tidak valid.');
  }

  const bodyPayload = JSON.stringify({
    action: 'sync_activity_audit_logs',
    syncedAt: new Date().toISOString(),
    auditLogs: logs,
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
        syncedCount: json?.syncedCount ?? logs.length,
        message:
          json?.message ||
          `Berhasil mengirim ${logs.length} log aktivitas pengunjung ke Google Sheets Master.`,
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
        syncedCount: logs.length,
        message:
          'Log aktivitas telah dikirim ke Google Apps Script Master. Periksa tab Log_Aktivitas_Pengunjung di Google Sheets Anda.',
      };
    }
    throw err;
  }
}
