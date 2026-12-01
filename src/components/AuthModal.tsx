import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

export type AuthTab = 'login' | 'register' | 'forgot';

interface AuthModalProps {
  open: boolean;
  initialTab?: AuthTab;
  lang: 'id' | 'en';
  onClose: () => void;
  onSuccess: (title: string, message: string, pendingProfession?: string) => void;
}

function mapFirebaseAuthError(code: string, lang: 'id' | 'en'): string {
  const isEn = lang === 'en';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return isEn
        ? 'Google sign-in popup was closed before completing.'
        : 'Jendela masuk Google ditutup sebelum selesai.';
    case 'auth/popup-blocked':
      return isEn
        ? 'Popup was blocked by your browser. Please allow popups and try again.'
        : 'Popup diblokir oleh browser Anda. Izinkan popup lalu coba kembali.';
    case 'auth/too-many-requests':
      return isEn
        ? 'Too many attempts. Please wait a moment and try again.'
        : 'Terlalu banyak percobaan. Silakan tunggu sebentar lalu coba lagi.';
    default:
      return isEn
        ? 'Google authentication could not be completed. Please try again.'
        : 'Proses masuk akun Google belum dapat diselesaikan. Silakan coba kembali.';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  lang,
  onClose,
  onSuccess,
}) => {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  React.useEffect(() => {
    if (open) {
      setErrorMsg('');
    }
  }, [open]);

  if (!open) return null;

  const isEn = lang === 'en';

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const name = cred.user.displayName || cred.user.email || 'Pengguna';
      onSuccess(
        isEn ? 'Signed In with Google' : 'Berhasil Masuk dengan Google',
        isEn
          ? `Welcome, ${name}. One sign-in unlocks all Green Building Lab, RAB & export features.`
          : `Selamat datang, ${name}. Satu kali masuk Google aktif di seluruh Portofolio, Green Building Lab & RAB.`
      );
      onClose();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      setErrorMsg(mapFirebaseAuthError(code, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-md p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={() => !busy && onClose()}
    >
      <div
        className="ios-glass-modal w-[95vw] sm:w-full max-w-md rounded-t-3xl sm:rounded-3xl overflow-hidden text-[#171B18] dark:text-[#EEF1EF]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4 border-b border-[#E4DFD5]/80 dark:border-white/10">
          <div>
            <p className="text-xs font-mono-data text-[#1E5643] dark:text-[#34D399]">
              Green Building Lab · Akun Tunggal Google
            </p>
            <h2
              id="auth-modal-title"
              className="font-serif-display text-3xl font-semibold mt-0.5 leading-tight"
            >
              {isEn ? 'Sign in with Google' : 'Masuk 1× dengan Google'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-9 h-9 rounded-xl border border-[#DFDDD6] dark:border-white/15 flex items-center justify-center text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="p-4 rounded-2xl bg-[#F7F5F0]/80 dark:bg-[#0D110F]/75 border border-[#E4DFD5] dark:border-white/10 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1E5643] dark:text-[#34D399]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {isEn ? 'Single Sign-On across all modules' : 'Satu Akses untuk Seluruh Modul'}
              </span>
            </div>
            <p className="text-xs text-[#424D46] dark:text-[#B9C4BD] leading-relaxed">
              {isEn
                ? 'Sign in once with your Google account to save OTTV/RTTV/IKE/Thermal Comfort/RAB calculations to cloud history and export PDF or Excel workbooks.'
                : 'Cukup masuk sekali menggunakan akun Google Anda untuk menyimpan riwayat OTTV, RTTV, IKE, Thermal Comfort, & RAB ke cloud serta mengekspor laporan PDF/Excel.'}
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FDF2EE] dark:bg-[#2C1B16] border border-[#E7C2B4] dark:border-[#5D3326] text-xs text-[#9E4A2A] dark:text-[#F09A79] leading-relaxed">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="w-full py-3 px-4 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-sm font-semibold transition-all shadow-sm flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 active:scale-[0.99]"
          >
            <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
              <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            </span>
            <span>
              {busy
                ? isEn
                  ? 'Connecting to Google...'
                  : 'Menghubungkan ke Google...'
                : isEn
                ? 'Continue with Google Account'
                : 'Lanjutkan dengan Akun Google'}
            </span>
          </button>

          <p className="text-center text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {isEn
              ? 'All calculators remain free to explore. Google sign-in is only required for cloud sync and file exports.'
              : 'Seluruh kalkulator bebas digunakan. Akun Google digunakan untuk keamanan ekspor, riwayat cloud, dan akses admin.'}
          </p>
        </div>
      </div>
    </div>
  );
};
