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
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';

export type DeviceCategory = 'Mobile' | 'Tablet' | 'Desktop';

export interface DetectedDevice {
  deviceType: DeviceCategory;
  os: string;
  browser: string;
  deviceLabel: string;
}

export interface ActiveSessionRecord {
  sessionId: string;
  uid: string;
  email: string;
  displayName: string;
  deviceType: DeviceCategory;
  os: string;
  browser: string;
  deviceLabel: string;
  activePage: string;
  online: boolean;
  forceLogout: boolean;
  createdAtMs: number;
  lastSeenAtMs: number;
  /** True only for the signed-in admin's own session on this device. */
  isOwnSession?: boolean;
}

export interface BlockedUserRecord {
  uid: string;
  email: string;
  displayName: string;
  reason: string;
  blockedBy: string;
  blockedAtMs: number;
}

export interface VisitorLogRecord {
  visitorId: string;
  deviceType: DeviceCategory;
  os: string;
  browser: string;
  deviceLabel: string;
  firstSeenAtMs: number;
  lastSeenAtMs: number;
}

export interface VisitorAnalyticsSummary {
  totalVisitors: number;
  activeVisitorsNow: number;
  byDevice: Record<DeviceCategory, number>;
  recentVisitors: VisitorLogRecord[];
}

const VISITOR_ID_KEY = 'jj_gbl_visitor_id_v1';
const VISITOR_CREATED_KEY = 'jj_gbl_visitor_created_v1';
const SESSION_ID_KEY = 'jj_gbl_session_id_v1';
const ACTIVE_WINDOW_MS = 2 * 60 * 1000; // 2 minutes heartbeat liveness window

function randomHex(len: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, len);
  }
  return Math.random().toString(36).slice(2, 2 + len).padEnd(len, 'x');
}

export function detectClientDevice(): DetectedDevice {
  if (typeof navigator === 'undefined') {
    return {
      deviceType: 'Desktop',
      os: 'Web',
      browser: 'Browser',
      deviceLabel: 'Desktop · Web · Browser',
    };
  }

  const ua = navigator.userAgent || '';
  const touchPoints = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;

  let os = 'Linux';
  let hardware = 'Desktop';
  let deviceType: DeviceCategory = 'Desktop';

  if (/iPhone/i.test(ua)) {
    os = 'iOS';
    hardware = 'iPhone';
    deviceType = 'Mobile';
  } else if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) {
    os = 'iPadOS';
    hardware = 'iPad';
    deviceType = 'Tablet';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
    if (/Mobile/i.test(ua)) {
      hardware = 'Android Phone';
      deviceType = 'Mobile';
    } else {
      hardware = 'Android Tablet';
      deviceType = 'Tablet';
    }
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
    hardware = 'Windows PC';
    deviceType = 'Desktop';
  } else if (/CrOS/i.test(ua)) {
    os = 'ChromeOS';
    hardware = 'Chromebook';
    deviceType = 'Desktop';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    os = 'macOS';
    hardware = 'Mac';
    deviceType = 'Desktop';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
    hardware = 'Linux PC';
    deviceType = 'Desktop';
  }

  let browser = 'Browser';
  if (/Edg\//i.test(ua) || /EdgA|EdgiOS/i.test(ua)) {
    browser = 'Edge';
  } else if (/SamsungBrowser/i.test(ua)) {
    browser = 'Samsung';
  } else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/Firefox|FxiOS/i.test(ua)) {
    browser = 'Firefox';
  } else if (/Chrome|CriOS/i.test(ua)) {
    browser = 'Chrome';
  } else if (/Safari/i.test(ua)) {
    browser = 'Safari';
  }

  const deviceLabel = `${hardware} · ${os} · ${browser}`.slice(0, 120);
  return {
    deviceType,
    os: os.slice(0, 40),
    browser: browser.slice(0, 40),
    deviceLabel,
  };
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && /^vis_[a-zA-Z0-9_-]{8,48}$/.test(existing)) {
      return existing;
    }
    const created = `vis_${randomHex(16)}`;
    localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return `vis_${randomHex(16)}`;
  }
}

export function getOrCreateSessionId(uid: string): string {
  const key = `${SESSION_ID_KEY}_${uid.slice(0, 12)}`;
  try {
    const existing = sessionStorage.getItem(key);
    if (existing && /^ses_[a-zA-Z0-9_-]{8,48}$/.test(existing)) {
      return existing;
    }
    const created = `ses_${randomHex(18)}`;
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `ses_${randomHex(18)}`;
  }
}

function toMs(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export function isSessionCurrentlyOnline(session: ActiveSessionRecord, nowMs = Date.now()): boolean {
  return session.online && !session.forceLogout && nowMs - session.lastSeenAtMs <= ACTIVE_WINDOW_MS;
}

export function isVisitorCurrentlyActive(visitor: VisitorLogRecord, nowMs = Date.now()): boolean {
  return nowMs - visitor.lastSeenAtMs <= ACTIVE_WINDOW_MS;
}

/**
 * Records a unique visitor entry / heartbeat in /visitorLogs/{visitorId}.
 * Fails silently if offline or blocked by network conditions.
 */
export async function recordVisitorHeartbeat(): Promise<void> {
  const visitorId = getOrCreateVisitorId();
  const device = detectClientDevice();
  const ref = doc(db, 'visitorLogs', visitorId);

  let alreadyRegistered = false;
  try {
    alreadyRegistered = localStorage.getItem(VISITOR_CREATED_KEY) === visitorId;
  } catch {
    alreadyRegistered = false;
  }

  if (alreadyRegistered) {
    try {
      await updateDoc(ref, {
        deviceType: device.deviceType,
        os: device.os,
        browser: device.browser,
        deviceLabel: device.deviceLabel,
        lastSeenAt: serverTimestamp(),
      });
      return;
    } catch {
      // Fall through to create in case doc was pruned by admin
    }
  }

  try {
    await setDoc(ref, {
      visitorId,
      deviceType: device.deviceType,
      os: device.os,
      browser: device.browser,
      deviceLabel: device.deviceLabel,
      firstSeenAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
    try {
      localStorage.setItem(VISITOR_CREATED_KEY, visitorId);
    } catch {
      // ignore storage errors
    }
  } catch {
    // Ignore transient network/rule failures so public visitor UX is never disrupted
  }
}

/**
 * Creates or updates the signed-in user's real-time presence session.
 */
export async function createOrHeartbeatUserSession(
  user: User,
  sessionId: string,
  activePage: string,
  isFirstWrite: boolean
): Promise<boolean> {
  const device = detectClientDevice();
  const ref = doc(db, 'activeSessions', sessionId);
  const safeName = (user.displayName || user.email?.split('@')[0] || 'Pengguna').slice(0, 120);
  const safeEmail = (user.email || 'user@greenbuildinglab.id').slice(0, 160);
  const safePage = activePage.slice(0, 40) || 'home';

  if (!isFirstWrite) {
    try {
      await updateDoc(ref, {
        displayName: safeName,
        deviceType: device.deviceType,
        os: device.os,
        browser: device.browser,
        deviceLabel: device.deviceLabel,
        activePage: safePage,
        online: true,
        lastSeenAt: serverTimestamp(),
      });
      return true;
    } catch {
      // If session doc does not exist yet, attempt create below
    }
  }

  try {
    await setDoc(ref, {
      sessionId,
      uid: user.uid,
      email: safeEmail,
      displayName: safeName,
      deviceType: device.deviceType,
      os: device.os,
      browser: device.browser,
      deviceLabel: device.deviceLabel,
      activePage: safePage,
      online: true,
      forceLogout: false,
      createdAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function closeUserSession(sessionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'activeSessions', sessionId));
  } catch {
    // ignore if already removed
  }
}

export function subscribeMySessionKick(
  sessionId: string,
  onKicked: () => void
): () => void {
  return onSnapshot(
    doc(db, 'activeSessions', sessionId),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data?.forceLogout === true) {
          onKicked();
        }
      }
    },
    () => {
      // Ignore permission errors during sign-out transition
    }
  );
}

export function subscribeMyBlockStatus(
  uid: string,
  onBlocked: (reason: string) => void
): () => void {
  return onSnapshot(
    doc(db, 'blockedUsers', uid),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const reason =
          typeof data?.reason === 'string' && data.reason.trim()
            ? data.reason.trim()
            : 'Akses akun Anda telah dinonaktifkan oleh administrator.';
        onBlocked(reason);
      }
    },
    () => {
      // Ignore permission errors during sign-out transition
    }
  );
}

// =========================================================================
// ADMIN-ONLY REAL-TIME SUBSCRIPTIONS & MODERATION CONTROLS
// =========================================================================


const ADMIN_SESSIONS_CACHE_KEY = 'gbl_admin_active_sessions_cache_v1';
const ADMIN_VISITORS_CACHE_KEY = 'gbl_admin_visitor_logs_cache_v1';

function readDeviceCache<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeDeviceCache(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

/**
 * Firestore listener with automatic resubscribe (backoff) so a quota/offline
 * error does not permanently empty the admin panel; the last good data stays
 * on screen from the device cache until a fresh snapshot arrives.
 */
function subscribeWithRetry<T>(
  subscribe: (onData: (rows: T) => void, onError: () => void) => () => void,
  onData: (rows: T) => void
): () => void {
  let cancelled = false;
  let unsub: (() => void) | null = null;
  let retryTimer: number | undefined;
  let delayMs = 15_000;
  const start = () => {
    if (cancelled) return;
    unsub = subscribe(
      (rows) => {
        delayMs = 15_000;
        onData(rows);
      },
      () => {
        if (cancelled) return;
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

export function subscribeAdminActiveSessions(
  onSessions: (sessions: ActiveSessionRecord[]) => void
): () => void {
  const cached = readDeviceCache<ActiveSessionRecord[]>(ADMIN_SESSIONS_CACHE_KEY);
  if (Array.isArray(cached) && cached.length > 0) onSessions(cached);
  return subscribeWithRetry<ActiveSessionRecord[]>(
    (emit, onError) => {
      const q = query(collection(db, 'activeSessions'), orderBy('lastSeenAt', 'desc'), limit(100));
      return onSnapshot(
        q,
        (snap) => {
          const rows: ActiveSessionRecord[] = snap.docs.map((d) => {
            const data = d.data();
            const dt = data.deviceType;
            const deviceType: DeviceCategory =
              dt === 'Mobile' || dt === 'Tablet' || dt === 'Desktop' ? dt : 'Desktop';
            return {
              sessionId: String(data.sessionId || d.id),
              uid: String(data.uid || ''),
              email: String(data.email || ''),
              displayName: String(data.displayName || 'Pengguna'),
              deviceType,
              os: String(data.os || 'Unknown'),
              browser: String(data.browser || 'Browser'),
              deviceLabel: String(data.deviceLabel || `${deviceType}`),
              activePage: String(data.activePage || 'home'),
              online: Boolean(data.online),
              forceLogout: Boolean(data.forceLogout),
              createdAtMs: toMs(data.createdAt),
              lastSeenAtMs: toMs(data.lastSeenAt),
            };
          });
          const prev = readDeviceCache<ActiveSessionRecord[]>(ADMIN_SESSIONS_CACHE_KEY) || [];
          const merged = [...rows, ...prev.filter((p) => !rows.some((r) => r.sessionId === p.sessionId))]
            .sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs).slice(0, 100);
          writeDeviceCache(ADMIN_SESSIONS_CACHE_KEY, merged);
          emit(merged);
        },
        () => onError()
      );
    },
    onSessions
  );
}

export function subscribeAdminBlockedUsers(
  onBlockedUsers: (users: BlockedUserRecord[]) => void
): () => void {
  const q = query(collection(db, 'blockedUsers'), orderBy('blockedAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows: BlockedUserRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          email: String(data.email || ''),
          displayName: String(data.displayName || 'Pengguna'),
          reason: String(data.reason || 'Diblokir oleh administrator.'),
          blockedBy: String(data.blockedBy || ''),
          blockedAtMs: toMs(data.blockedAt),
        };
      });
      onBlockedUsers(rows);
    },
    () => {
      onBlockedUsers([]);
    }
  );
}

function summarizeVisitors(visitors: VisitorLogRecord[]): VisitorAnalyticsSummary {
  const now = Date.now();
  const byDevice: Record<DeviceCategory, number> = { Mobile: 0, Tablet: 0, Desktop: 0 };
  let activeVisitorsNow = 0;
  visitors.forEach((rec) => {
    byDevice[rec.deviceType] += 1;
    if (isVisitorCurrentlyActive(rec, now)) activeVisitorsNow += 1;
  });
  return {
    totalVisitors: visitors.length,
    activeVisitorsNow,
    byDevice,
    recentVisitors: visitors.slice(0, 12),
  };
}

export function subscribeAdminVisitorAnalytics(
  onAnalytics: (summary: VisitorAnalyticsSummary) => void
): () => void {
  const cached = readDeviceCache<VisitorLogRecord[]>(ADMIN_VISITORS_CACHE_KEY);
  if (Array.isArray(cached) && cached.length > 0) onAnalytics(summarizeVisitors(cached));
  return subscribeWithRetry<VisitorAnalyticsSummary>(
    (emit, onError) => {
      const q = query(collection(db, 'visitorLogs'), orderBy('lastSeenAt', 'desc'), limit(200));
      return onSnapshot(
        q,
        (snap) => {
          const visitors: VisitorLogRecord[] = snap.docs.map((d) => {
            const data = d.data();
            const dt = data.deviceType;
            const deviceType: DeviceCategory =
              dt === 'Mobile' || dt === 'Tablet' || dt === 'Desktop' ? dt : 'Desktop';
            return {
              visitorId: String(data.visitorId || d.id),
              deviceType,
              os: String(data.os || 'Unknown'),
              browser: String(data.browser || 'Browser'),
              deviceLabel: String(data.deviceLabel || deviceType),
              firstSeenAtMs: toMs(data.firstSeenAt),
              lastSeenAtMs: toMs(data.lastSeenAt),
            };
          });
          const prevV = readDeviceCache<VisitorLogRecord[]>(ADMIN_VISITORS_CACHE_KEY) || [];
          const mergedV = [...visitors, ...prevV.filter((p) => !visitors.some((v) => v.visitorId === p.visitorId))]
            .sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs).slice(0, 200);
          writeDeviceCache(ADMIN_VISITORS_CACHE_KEY, mergedV);
          emit(summarizeVisitors(mergedV));
        },
        () => onError()
      );
    },
    onAnalytics
  );
}

export async function adminKickSession(sessionId: string): Promise<void> {
  await updateDoc(doc(db, 'activeSessions', sessionId), {
    forceLogout: true,
    online: false,
    lastSeenAt: serverTimestamp(),
  });
}

export async function adminRemoveStaleSession(sessionId: string): Promise<void> {
  await deleteDoc(doc(db, 'activeSessions', sessionId));
}

export async function adminBlockUser(
  target: { uid: string; email: string; displayName: string },
  adminEmail: string,
  reason: string,
  activeSessionsForUser: ActiveSessionRecord[]
): Promise<void> {
  await setDoc(doc(db, 'blockedUsers', target.uid), {
    uid: target.uid,
    email: (target.email || 'user@greenbuildinglab.id').slice(0, 160),
    displayName: (target.displayName || 'Pengguna').slice(0, 120),
    reason: (reason.trim() || 'Diblokir oleh administrator.').slice(0, 240),
    blockedBy: adminEmail.slice(0, 160),
    blockedAt: serverTimestamp(),
  });

  // Immediately kick all active sessions owned by this user
  await Promise.all(
    activeSessionsForUser
      .filter((s) => s.uid === target.uid)
      .map((s) =>
        updateDoc(doc(db, 'activeSessions', s.sessionId), {
          forceLogout: true,
          online: false,
          lastSeenAt: serverTimestamp(),
        }).catch(() => undefined)
      )
  );
}

export async function adminUnblockUser(uid: string): Promise<void> {
  await deleteDoc(doc(db, 'blockedUsers', uid));
}
