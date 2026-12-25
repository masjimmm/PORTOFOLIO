// Durable on-device cache backed by IndexedDB.
//
// Portfolio photos Jimmy uploaded live in Firestore as data URIs. The
// localStorage caches used before silently fail once the JSON grows past
// the ~5 MB browser quota, so when Firestore hits its daily read quota
// (429) the site fell back to the dummy seed photos baked into the code.
// IndexedDB has far more room, so the last successfully loaded cloud
// records (projects, gallery media, custom image slots) survive there and
// keep showing Jimmy's real photos while the cloud is unreadable.

const DB_NAME = 'gbl-cache-v1';
const STORE_NAME = 'kv';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbCacheGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbCacheSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Runs a Firestore onSnapshot subscription that survives quota errors:
 * when the listener dies (e.g. 429 daily read quota), it resubscribes
 * with backoff and immediately when the page becomes visible/online
 * again, instead of leaving the UI on seed/dummy data until a manual
 * refresh after the quota resets.
 */
export function subscribeWithRetry(
  start: (onError: (err: unknown) => void) => () => void,
  label: string,
  onSettled?: () => void
): () => void {
  let disposed = false;
  let unsub: (() => void) | null = null;
  let timer: number | null = null;
  let delayMs = 15_000;

  // Settle pengaman: UI tidak boleh loading selamanya hanya karena
  // snapshot server tidak pernah tiba (kuota/error/offline, atau data
  // server sama persis dengan cache sehingga Firestore tidak mengirim
  // callback metadata). Listener tetap hidup dan retry berjalan; bila
  // data cloud datang belakangan, onChange tetap memperbarui UI, jadi
  // kartu yang sempat tampil sebagai teks berubah menampilkan foto.
  let settleFired = false;
  const fireSettled = () => {
    if (disposed || settleFired) return;
    settleFired = true;
    onSettled?.();
  };
  const settleTimer =
    typeof window !== 'undefined'
      ? window.setTimeout(fireSettled, 8_000)
      : null;

  const scheduleRetry = () => {
    if (disposed || timer !== null) return;
    timer = window.setTimeout(() => {
      timer = null;
      begin();
    }, delayMs);
    delayMs = Math.min(delayMs * 2, 300_000);
  };

  const begin = () => {
    if (disposed) return;
    try {
      unsub = start((err) => {
        console.warn(`${label} subscription error, will retry:`, err);
        // Error (mis. kuota 429) mengakhiri fase loading; retry di
        // belakang layar tetap jalan dan data yang pulih akan tampil.
        fireSettled();
        try {
          unsub?.();
        } catch {
          // ignore
        }
        unsub = null;
        scheduleRetry();
      });
      // A listener that starts cleanly resets the backoff for next time.
      delayMs = 15_000;
    } catch (err) {
      console.warn(`${label} subscription failed to start, will retry:`, err);
      scheduleRetry();
    }
  };

  const retryNow = () => {
    if (disposed || unsub) return;
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    delayMs = 15_000;
    begin();
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') retryNow();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', retryNow);
    window.addEventListener('focus', retryNow);
    document.addEventListener('visibilitychange', onVisible);
  }

  begin();

  return () => {
    disposed = true;
    if (timer !== null) window.clearTimeout(timer);
    if (settleTimer !== null) window.clearTimeout(settleTimer);
    try {
      unsub?.();
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', retryNow);
      window.removeEventListener('focus', retryNow);
      document.removeEventListener('visibilitychange', onVisible);
    }
  };
}
