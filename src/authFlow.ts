export interface AuthIntent {
  page?: string;
  action?: 'cv-view' | 'cv-download' | 'auth';
  ts: number;
}

const INTENT_KEY = 'jj-auth-intent';
const REDIRECT_ERROR_KEY = 'jj-auth-redirect-error';

export function saveAuthIntent(intent: Omit<AuthIntent, 'ts'>): void {
  try {
    const prev = loadAuthIntent();
    const merged: AuthIntent = {
      page: intent.page ?? prev?.page,
      action: intent.action ?? prev?.action ?? 'auth',
      ts: Date.now(),
    };
    sessionStorage.setItem(INTENT_KEY, JSON.stringify(merged));
  } catch { /* storage unavailable */ }
}

export function loadAuthIntent(): AuthIntent | null {
  try {
    const raw = sessionStorage.getItem(INTENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthIntent;
    if (!parsed || Date.now() - parsed.ts > 30 * 60 * 1000) return null;
    return parsed;
  } catch { return null; }
}

export function clearAuthIntent(): void {
  try { sessionStorage.removeItem(INTENT_KEY); } catch { /* noop */ }
}

export function saveAuthRedirectError(code: string): void {
  try { sessionStorage.setItem(REDIRECT_ERROR_KEY, code); } catch { /* noop */ }
}

export function consumeAuthRedirectError(): string {
  try {
    const code = sessionStorage.getItem(REDIRECT_ERROR_KEY) || '';
    sessionStorage.removeItem(REDIRECT_ERROR_KEY);
    return code;
  } catch { return ''; }
}

export function detectInAppBrowser(ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''): string | null {
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/WhatsApp/i.test(ua)) return 'WhatsApp';
  if (/Line\//i.test(ua)) return 'LINE';
  if (/TikTok|musical_ly/i.test(ua)) return 'TikTok';
  if (/Twitter/i.test(ua)) return 'X/Twitter';
  if (/; wv\)/i.test(ua)) return 'aplikasi';
  return null;
}

export const REDIRECT_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/cancelled-popup-request',
  'auth/operation-not-supported-in-this-environment',
  'auth/web-storage-unsupported',
]);

export function mapFirebaseAuthError(code: string, lang: 'id' | 'en'): string {
  const isEn = lang === 'en';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return isEn
        ? `Google sign-in is not authorized for ${host} yet. Please tell the site owner to add this domain in Firebase Authentication settings.`
        : `Login Google belum diizinkan untuk domain ${host}. Domain ini perlu ditambahkan di pengaturan Firebase Authentication oleh pemilik situs.`;
    case 'auth/popup-closed-by-user':
      return isEn
        ? 'The Google sign-in window was closed before finishing. Tap the Google button again to continue via redirect instead.'
        : 'Jendela masuk Google ditutup sebelum selesai. Ketuk tombol Google sekali lagi untuk lanjut lewat pengalihan halaman.';
    case 'auth/popup-blocked':
      return isEn
        ? 'Your browser blocked the Google popup. Continuing via redirect…'
        : 'Browser memblokir popup Google. Melanjutkan lewat pengalihan halaman…';
    case 'auth/cancelled-popup-request':
      return isEn
        ? 'The previous Google sign-in attempt was cancelled. Continuing via redirect…'
        : 'Percobaan masuk Google sebelumnya dibatalkan. Melanjutkan lewat pengalihan halaman…';
    case 'auth/network-request-failed':
      return isEn
        ? 'Network problem while contacting Google/Firebase. Check your connection, then try again.'
        : 'Koneksi bermasalah saat menghubungi Google/Firebase. Periksa internetmu, lalu coba lagi.';
    case 'auth/operation-not-allowed':
      return isEn
        ? 'This sign-in method is not enabled yet. Please use another sign-in option or tell the site owner.'
        : 'Metode masuk ini belum diaktifkan. Gunakan pilihan masuk lain atau beri tahu pemilik situs.';
    case 'auth/account-exists-with-different-credential':
      return isEn
        ? 'This email is already registered with a different sign-in method. Sign in with that method first (for example email/password), then try Google again.'
        : 'Email ini sudah terdaftar dengan metode masuk lain. Masuk dulu memakai metode itu (misalnya email/kata sandi), lalu coba Google lagi.';
    case 'auth/credential-already-in-use':
      return isEn
        ? 'This Google account is already linked to another account. Sign in with that account instead.'
        : 'Akun Google ini sudah terhubung ke akun lain. Masuk memakai akun tersebut.';
    case 'auth/user-disabled':
      return isEn ? 'This account has been disabled. Contact the site owner.' : 'Akun ini dinonaktifkan. Hubungi pemilik situs.';
    case 'auth/requires-recent-login':
      return isEn ? 'For security, please sign in again to continue.' : 'Demi keamanan, silakan masuk ulang untuk melanjutkan.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return isEn
        ? 'Invalid email or password. Please verify your credentials or continue with Google.'
        : 'Email atau kata sandi tidak cocok. Periksa kembali atau lanjutkan dengan Akun Google.';
    case 'auth/invalid-email':
      return isEn ? 'Please enter a valid email address.' : 'Format alamat email tidak valid.';
    case 'auth/email-already-in-use':
      return isEn
        ? 'This email is already registered. Please switch to Sign In.'
        : 'Email ini sudah terdaftar. Silakan beralih ke tab Masuk.';
    case 'auth/weak-password':
      return isEn ? 'Password must be at least 6 characters long.' : 'Kata sandi minimal terdiri dari 6 karakter.';
    case 'auth/too-many-requests':
      return isEn
        ? 'Too many attempts. Please wait a moment and try again.'
        : 'Terlalu banyak percobaan. Silakan tunggu sebentar lalu coba lagi.';
    case 'auth/web-storage-unsupported':
    case 'auth/operation-not-supported-in-this-environment':
      return isEn
        ? 'This browser restricts sign-in storage/popups. Continuing via redirect; if it still fails, open jimmyjuan.com in Safari or Chrome.'
        : 'Browser ini membatasi penyimpanan/popup untuk login. Melanjutkan lewat pengalihan; bila masih gagal, buka jimmyjuan.com di Safari atau Chrome.';
    default:
      return isEn
        ? `Sign-in could not be completed${code ? ` (${code})` : ''}. Please try again, or open jimmyjuan.com in Safari/Chrome.`
        : `Masuk belum dapat diselesaikan${code ? ` (${code})` : ''}. Coba lagi, atau buka jimmyjuan.com di Safari/Chrome.`;
  }
}
