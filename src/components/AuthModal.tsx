import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';

export type AuthTab = 'login' | 'register' | 'forgot';

interface AuthModalProps {
  open: boolean;
  initialTab?: AuthTab;
  lang: 'id' | 'en';
  onClose: () => void;
  onSuccess: (title: string, message: string, pendingProfession?: string) => void;
}

const PULL_TRIGGER_PX = 28;
const PULL_MAX_PX = 56;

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
      return isEn
        ? 'Password must be at least 6 characters long.'
        : 'Kata sandi minimal terdiri dari 6 karakter.';
    case 'auth/operation-not-allowed':
      return isEn
        ? 'Email/Password sign-in is not enabled on this project yet. Please use the Google button below.'
        : 'Login Email/Kata Sandi belum diaktifkan di konsol Firebase. Silakan gunakan tombol Akun Google di bawah.';
    case 'auth/too-many-requests':
      return isEn
        ? 'Too many attempts. Please wait a moment and try again.'
        : 'Terlalu banyak percobaan. Silakan tunggu sebentar lalu coba lagi.';
    default:
      return isEn
        ? 'Authentication could not be completed. Please try again.'
        : 'Proses autentikasi belum dapat diselesaikan. Silakan coba kembali.';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialTab = 'login',
  lang,
  onClose,
  onSuccess,
}) => {
  const [lampOn, setLampOn] = useState(false);
  const [mode, setMode] = useState<AuthTab>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [isDraggingCord, setIsDraggingCord] = useState(false);

  const prefersReducedMotion = useReducedMotion();

  // Pull-chain physics motion values
  const pullY = useMotionValue(0);
  const cordLineEndY = useTransform(pullY, (v) => 176 + v);
  const fobY = useTransform(pullY, (v) => 176 + v);
  const pullProgress = useTransform(pullY, [0, PULL_TRIGGER_PX], [0, 1]);

  const dragStartYRef = useRef<number | null>(null);
  const maxPullReachedRef = useRef<number>(0);
  const triggeredDuringDragRef = useRef<boolean>(false);

  useEffect(() => {
    if (open) {
      setMode(initialTab);
      setErrorMsg('');
      setStatusMsg('');
      setLampOn(false);
      pullY.set(0);
    }
  }, [open, initialTab, pullY]);

  // Escape key closes modal safely
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const isEn = lang === 'en';

  const snapCordBack = () => {
    if (prefersReducedMotion) {
      pullY.set(0);
      return;
    }
    animate(pullY, 0, {
      type: 'spring',
      stiffness: 420,
      damping: 18,
      mass: 0.75,
    });
  };

  const triggerPullToggle = () => {
    setLampOn((prev) => !prev);
  };

  const handleCordPointerDown = (e: React.PointerEvent<SVGGElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartYRef.current = e.clientY;
    maxPullReachedRef.current = 0;
    triggeredDuringDragRef.current = false;
    setIsDraggingCord(true);
  };

  const handleCordPointerMove = (e: React.PointerEvent<SVGGElement>) => {
    if (dragStartYRef.current === null) return;
    const rawDelta = Math.max(0, e.clientY - dragStartYRef.current);
    // Smooth rubber resistance between 0 and PULL_MAX_PX (56px)
    const damped =
      rawDelta <= 40
        ? rawDelta
        : 40 + (PULL_MAX_PX - 40) * (1 - Math.exp(-(rawDelta - 40) / 28));
    const clamped = Math.min(PULL_MAX_PX, damped);
    pullY.set(clamped);
    if (clamped > maxPullReachedRef.current) {
      maxPullReachedRef.current = clamped;
    }
    if (!triggeredDuringDragRef.current && clamped >= PULL_TRIGGER_PX) {
      triggeredDuringDragRef.current = true;
      triggerPullToggle();
    }
  };

  const handleCordPointerUp = (e: React.PointerEvent<SVGGElement>) => {
    if (dragStartYRef.current === null) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
    const wasTapClick = maxPullReachedRef.current < 6 && !triggeredDuringDragRef.current;
    dragStartYRef.current = null;
    setIsDraggingCord(false);

    if (wasTapClick) {
      // Quick elastic tug animation on direct click
      if (!prefersReducedMotion) {
        animate(pullY, 34, { duration: 0.12, ease: 'easeOut' }).then(() => {
          triggerPullToggle();
          snapCordBack();
        });
      } else {
        triggerPullToggle();
      }
      return;
    }

    snapCordBack();
  };

  const handleGoogleSignIn = async () => {
    if (!lampOn || busy) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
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

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lampOn || busy) return;
    setErrorMsg('');
    setStatusMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg(isEn ? 'Please enter your email address.' : 'Masukkan alamat email Anda.');
      return;
    }

    if (mode === 'forgot') {
      setBusy(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        setStatusMsg(
          isEn
            ? `Password reset link sent to ${cleanEmail}. Check your inbox.`
            : `Tautan atur ulang kata sandi telah dikirim ke ${cleanEmail}.`
        );
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        setErrorMsg(mapFirebaseAuthError(code, lang));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg(
        isEn
          ? 'Password must be at least 6 characters.'
          : 'Kata sandi minimal 6 karakter.'
      );
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        onSuccess(
          isEn ? 'Account Created' : 'Akun Berhasil Dibuat',
          isEn
            ? `Welcome, ${fullName.trim() || cleanEmail}. Your workspace is ready.`
            : `Selamat datang, ${fullName.trim() || cleanEmail}. Ruang kerja Anda telah siap.`
        );
        onClose();
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        const name = cred.user.displayName || cred.user.email || 'Pengguna';
        onSuccess(
          isEn ? 'Signed In' : 'Berhasil Masuk',
          isEn
            ? `Welcome back, ${name}.`
            : `Selamat datang kembali, ${name}.`
        );
        onClose();
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      setErrorMsg(mapFirebaseAuthError(code, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030A07]/75 backdrop-blur-md p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={() => !busy && onClose()}
    >
      {/* Tropical Dark-Glass 2-Column Interactive Pull-Chain Lamp Stage */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-[96vw] max-w-[880px] rounded-3xl overflow-hidden text-[#EEF5F1] border shadow-[0_30px_80px_-16px_rgba(0,0,0,0.8)] my-auto"
        style={{
          background: '#08120E',
          borderColor: lampOn ? 'rgba(52, 211, 153, 0.36)' : 'rgba(52, 211, 153, 0.14)',
          boxShadow: lampOn
            ? 'inset 0 1px 0 0 rgba(255,255,255,0.16), 0 32px 84px -16px rgba(0,0,0,0.82), 0 0 60px -18px rgba(16,185,129,0.28)'
            : 'inset 0 1px 0 0 rgba(255,255,255,0.08), 0 28px 72px -16px rgba(0,0,0,0.88)',
          transition: 'border-color 350ms ease, box-shadow 400ms ease',
        }}
      >
        {/* Dynamic Warm-Amber to Botanical-Emerald Light Wash across the entire modal when Lamp is ON */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out"
          style={{
            opacity: lampOn ? 1 : 0,
            background:
              'radial-gradient(ellipse 68% 72% at 25% 36%, rgba(253, 230, 138, 0.24) 0%, rgba(16, 185, 129, 0.2) 38%, rgba(6, 78, 59, 0.14) 68%, transparent 100%)',
          }}
        />

        {/* Angled Volumetric Light Cone pouring rightward from lampshade onto the Glass Form */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out hidden md:block"
          style={{
            opacity: lampOn ? 0.9 : 0,
            background:
              'conic-gradient(from 126deg at 22% 34%, rgba(253, 230, 138, 0.28) 0deg, rgba(52, 211, 153, 0.16) 24deg, rgba(16, 185, 129, 0.08) 46deg, transparent 68deg, transparent 340deg, rgba(253, 230, 138, 0.12) 360deg)',
          }}
        />

        {/* Top-Right Close Button (always accessible whether lamp is ON or OFF) */}
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label={isEn ? 'Close dialog' : 'Tutup dialog'}
          className="no-tactile absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 border border-emerald-300/20 flex items-center justify-center text-emerald-100/75 hover:text-white transition-all cursor-pointer active:scale-95"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 min-h-[500px]">
          {/* ===============================================================
              LEFT COLUMN: ARCHITECTURAL FLOOR LAMP WITH PHYSICS PULL-CHAIN
             =============================================================== */}
          <div className="md:col-span-5 relative flex flex-col items-center justify-between px-6 pt-7 pb-6 border-b md:border-b-0 md:border-r border-emerald-400/12">
            {/* Subtle Studio Title */}
            <div className="w-full text-left space-y-0.5">
              <p className="text-[11px] font-mono-data uppercase tracking-[0.16em] text-emerald-400/80">
                Green Building Lab
              </p>
              <p className="text-xs text-emerald-100/55">
                {lampOn
                  ? isEn
                    ? 'Studio lamp active · Pull cord to dim'
                    : 'Lampu studio menyala · Tarik lagi untuk mematikan'
                  : isEn
                  ? 'Studio standby'
                  : 'Mode siaga gelap'}
              </p>
            </div>

            {/* Interactive Architectural Floor Lamp SVG */}
            <div className="relative w-full max-w-[240px] flex items-center justify-center my-2 select-none">
              {/* Soft Bulb Glow Halo behind lamp when ON */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[22%] left-1/2 -translate-x-1/2 w-56 h-56 rounded-full blur-2xl transition-opacity duration-500"
                style={{
                  opacity: lampOn ? 1 : 0,
                  background:
                    'radial-gradient(circle, rgba(253, 230, 138, 0.48) 0%, rgba(16, 185, 129, 0.24) 48%, transparent 74%)',
                }}
              />

              <svg
                viewBox="0 0 240 330"
                className="w-full h-auto max-h-[265px] md:max-h-[325px] overflow-visible"
                role="img"
                aria-label={
                  isEn
                    ? 'Interactive architectural floor lamp with pull chain'
                    : 'Lampu lantai arsitektural interaktif dengan tali penarik'
                }
              >
                <defs>
                  {/* Lampshade Matte Charcoal-Forest Gradient */}
                  <linearGradient id="lampShadeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={lampOn ? '#1C362C' : '#12211B'} />
                    <stop offset="55%" stopColor={lampOn ? '#11251D' : '#0B1511'} />
                    <stop offset="100%" stopColor="#07100C" />
                  </linearGradient>

                  {/* Warm Brass / Sage Metallic Trim */}
                  <linearGradient id="brassRimGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#9E824B" />
                    <stop offset="45%" stopColor="#E6CA87" />
                    <stop offset="75%" stopColor="#6EE7B7" />
                    <stop offset="100%" stopColor="#8F7340" />
                  </linearGradient>

                  {/* Downward Light Cone Gradient */}
                  <linearGradient id="lampConeGrad" x1="50%" y1="0%" x2="50%" y2="100%">
                    <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.62" />
                    <stop offset="38%" stopColor="#34D399" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                  </linearGradient>

                  {/* Bulb Core Radial Glow */}
                  <radialGradient id="bulbGlowGrad" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FFFBEB" />
                    <stop offset="45%" stopColor="#FDE68A" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                  </radialGradient>

                  {/* Floor Reflection Pool */}
                  <radialGradient id="floorPoolGrad" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.32" />
                    <stop offset="52%" stopColor="#10B981" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Floor Light Pool when ON */}
                <ellipse
                  cx="112"
                  cy="306"
                  rx="92"
                  ry="16"
                  fill="url(#floorPoolGrad)"
                  style={{
                    opacity: lampOn ? 1 : 0,
                    transition: 'opacity 420ms ease',
                  }}
                />

                {/* Volumetric Downward Light Cone from Lampshade */}
                <polygon
                  points="62,126 162,126 226,306 4,306"
                  fill="url(#lampConeGrad)"
                  style={{
                    opacity: lampOn ? 1 : 0,
                    transition: 'opacity 420ms ease',
                  }}
                />

                {/* Slender Matte Floor Lamp Stand Pole */}
                <rect
                  x="109.5"
                  y="118"
                  width="5"
                  height="182"
                  rx="2.5"
                  fill={lampOn ? '#243C32' : '#14231D'}
                />
                {/* Subtle Brass Collar Joint on Stand */}
                <rect x="108" y="130" width="8" height="7" rx="2" fill="url(#brassRimGrad)" />
                <rect x="108.5" y="286" width="7" height="5" rx="1.5" fill="url(#brassRimGrad)" />

                {/* Weighted Circular Architectural Base */}
                <ellipse
                  cx="112"
                  cy="302"
                  rx="42"
                  ry="8.5"
                  fill="#060E0B"
                  stroke={lampOn ? 'rgba(110, 231, 183, 0.32)' : 'rgba(52, 211, 153, 0.14)'}
                  strokeWidth="1.2"
                />
                <ellipse
                  cx="112"
                  cy="299"
                  rx="36"
                  ry="6"
                  fill={lampOn ? '#172E25' : '#0E1B16'}
                />

                {/* Inner Shade Opening & Glowing Warm Bulb */}
                <ellipse
                  cx="112"
                  cy="126"
                  rx="50"
                  ry="10"
                  fill={lampOn ? '#2B3E2B' : '#070E0B'}
                />
                <circle
                  cx="112"
                  cy="123"
                  r={lampOn ? '16' : '9'}
                  fill={lampOn ? 'url(#bulbGlowGrad)' : '#1A2722'}
                  style={{ transition: 'all 320ms ease' }}
                />
                {lampOn && <circle cx="112" cy="122" r="6.5" fill="#FFFDF2" />}

                {/* Minimalist Architectural Lampshade Body */}
                <path
                  d="M78,42 L146,42 L162,126 C140,133 84,133 62,126 Z"
                  fill="url(#lampShadeGrad)"
                  stroke={lampOn ? 'rgba(230, 202, 135, 0.45)' : 'rgba(52, 211, 153, 0.2)'}
                  strokeWidth="1.2"
                />
                {/* Top Finial Cap & Rim Highlights */}
                <ellipse cx="112" cy="42" rx="34" ry="5.5" fill="#0B1612" stroke="url(#brassRimGrad)" strokeWidth="1" />
                <path
                  d="M62,126 C84,133 140,133 162,126"
                  fill="none"
                  stroke="url(#brassRimGrad)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />

                {/* =========================================================
                    INTERACTIVE PHYSICS PULL-CHAIN CORD & BRASS/SAGE FOB
                   ========================================================= */}
                <g
                  role="button"
                  tabIndex={0}
                  aria-pressed={lampOn}
                  aria-label={
                    lampOn
                      ? isEn
                        ? 'Pull cord to turn off studio lamp'
                        : 'Tarik tali untuk mematikan lampu'
                      : isEn
                      ? 'Pull cord to turn on studio lamp and unlock login'
                      : 'Tarik tali lampu untuk menyalakan lampu dan membuka menu masuk'
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      triggerPullToggle();
                    }
                  }}
                  onPointerDown={handleCordPointerDown}
                  onPointerMove={handleCordPointerMove}
                  onPointerUp={handleCordPointerUp}
                  onPointerCancel={handleCordPointerUp}
                  className={`${
                    isDraggingCord ? 'cursor-grabbing' : 'cursor-grab'
                  } touch-none focus:outline-none`}
                >
                  {/* Generous Invisible Touch Hit Target (48px+ wide) */}
                  <rect x="128" y="122" width="52" height="128" fill="transparent" />

                  {/* Anchor Grommet under Right Rim of Lampshade */}
                  <circle cx="152" cy="126" r="3" fill="url(#brassRimGrad)" />

                  {/* Dynamic Stretching Pull-Chain Cord */}
                  <motion.line
                    x1={152}
                    y1={126}
                    x2={152}
                    y2={cordLineEndY}
                    stroke={lampOn ? '#E6CA87' : '#A7F3D0'}
                    strokeWidth="2"
                    strokeDasharray="2.5 2.5"
                    strokeLinecap="round"
                  />

                  {/* Moving Pull Fob + Shimmer Ring */}
                  <motion.g style={{ y: pullY }}>
                    {/* Subtle Ambient Shimmer around pull fob when Lamp is OFF to invite interaction */}
                    {!lampOn && (
                      <motion.circle
                        cx="152"
                        cy="185"
                        r="16"
                        fill="rgba(52, 211, 153, 0.16)"
                        animate={
                          prefersReducedMotion
                            ? undefined
                            : { scale: [0.92, 1.22, 0.92], opacity: [0.35, 0.8, 0.35] }
                        }
                        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                      />
                    )}

                    {/* Threshold feedback glow as user pulls past 28px */}
                    <motion.circle
                      cx="152"
                      cy="185"
                      r="13"
                      fill="rgba(253, 230, 138, 0.34)"
                      style={{ opacity: pullProgress }}
                    />

                    {/* Brass & Emerald Sculpted Teardrop Pull Fob */}
                    <rect
                      x="146.5"
                      y="175"
                      width="11"
                      height="19"
                      rx="5.5"
                      fill="url(#brassRimGrad)"
                      stroke="#FFFBEB"
                      strokeOpacity={lampOn ? 0.65 : 0.42}
                      strokeWidth="1"
                    />
                    <circle cx="152" cy="187" r="2.2" fill="#064E3B" />
                  </motion.g>

                  {/* Tiny Downward Direction Indicator on Cord when OFF */}
                  <motion.path
                    d="M148 205 L152 210 L156 205"
                    fill="none"
                    stroke="#6EE7B7"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ y: fobY, translateY: -176 }}
                    animate={
                      !lampOn && !prefersReducedMotion
                        ? { opacity: [0.25, 0.9, 0.25] }
                        : { opacity: 0 }
                    }
                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                  />
                </g>
              </svg>
            </div>

            {/* Bottom Interactive Hint & Quick Accessible Cord Trigger */}
            <div className="w-full text-center space-y-1.5">
              <button
                type="button"
                onClick={triggerPullToggle}
                className={`no-tactile inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11.5px] font-medium border transition-all cursor-pointer active:scale-95 ${
                  lampOn
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25'
                    : 'bg-white/6 border-emerald-300/25 text-emerald-200/90 hover:bg-emerald-500/15 hover:border-emerald-300/45 shadow-[0_0_20px_-4px_rgba(52,211,153,0.4)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                <span>
                  {lampOn
                    ? isEn
                      ? 'Pull cord again to turn off'
                      : 'Tarik tali lagi untuk mematikan'
                    : isEn
                    ? 'Pull lamp cord to sign in'
                    : 'Tarik tali lampu untuk masuk'}
                </span>
              </button>
              <p className="text-[10.5px] text-emerald-100/40">
                {isEn
                  ? 'Drag cord downward or click directly'
                  : 'Seret tali ke bawah atau klik langsung'}
              </p>
            </div>
          </div>

          {/* ===============================================================
              RIGHT COLUMN: FROSTED GLASS LOGIN FORM (ILLUMINATED BY LAMP)
             =============================================================== */}
          <div className="md:col-span-7 relative p-5 sm:p-8 flex items-center justify-center">
            {/* Dark Overlay Silhouette Hint when Lamp is OFF */}
            <AnimatePresence>
              {!lampOn && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center pointer-events-none"
                >
                  <p className="font-serif-display text-2xl sm:text-3xl font-semibold text-emerald-100/40 tracking-tight">
                    {isEn ? 'Room Unlit' : 'Ruang Studio Gelap'}
                  </p>
                  <p className="text-xs text-emerald-200/35 mt-2 max-w-xs leading-relaxed">
                    {isEn
                      ? 'Pull the hanging brass cord on the architectural lamp to illuminate the frosted glass sign-in panel.'
                      : 'Tarik tali rantai pada lampu arsitektural di sisi kiri untuk menyalakan cahaya dan membuka panel masuk kaca.'}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Frosted Glass Form Card — Opacity 0.08 & Non-Clickable when Lamp OFF; Smooth 350ms Open when ON */}
            <div
              aria-hidden={!lampOn}
              className="w-full max-w-md rounded-2xl p-5 sm:p-6 transition-all duration-350"
              style={{
                opacity: lampOn ? 1 : 0.08,
                transform: lampOn ? 'translateX(0px)' : 'translateX(-12px)',
                pointerEvents: lampOn ? 'auto' : 'none',
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                background: lampOn
                  ? 'linear-gradient(135deg, rgba(253, 230, 138, 0.08) 0%, rgba(15, 32, 25, 0.64) 38%, rgba(12, 26, 20, 0.72) 100%)'
                  : 'rgba(15, 28, 22, 0.4)',
                backdropFilter: 'blur(22px) saturate(165%)',
                WebkitBackdropFilter: 'blur(22px) saturate(165%)',
                border: lampOn
                  ? '1px solid rgba(52, 211, 153, 0.36)'
                  : '1px solid rgba(52, 211, 153, 0.1)',
                boxShadow: lampOn
                  ? 'inset 0 1px 0 0 rgba(255, 255, 255, 0.18), inset 1px 0 18px -6px rgba(253, 230, 138, 0.2), 0 18px 40px -12px rgba(0, 0, 0, 0.55)'
                  : 'none',
              }}
            >
              {/* Header + Mode Toggle Pill (Masuk / Daftar) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-emerald-300/15">
                <div>
                  <h2
                    id="auth-modal-title"
                    className="font-serif-display text-2xl sm:text-3xl font-semibold text-white leading-tight"
                  >
                    {mode === 'register'
                      ? isEn
                        ? 'Create Account'
                        : 'Daftar Akun'
                      : mode === 'forgot'
                      ? isEn
                        ? 'Reset Password'
                        : 'Atur Ulang Sandi'
                      : isEn
                      ? 'Welcome Back'
                      : 'Masuk Studio'}
                  </h2>
                </div>

                {/* Mini Frosted Toggle Pill */}
                <div className="inline-flex items-center p-0.5 rounded-full bg-black/35 border border-emerald-400/20 text-[11px]">
                  <button
                    type="button"
                    tabIndex={lampOn ? 0 : -1}
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setStatusMsg('');
                    }}
                    className={`no-tactile px-3 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                      mode === 'login'
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 shadow-[0_0_12px_rgba(16,185,129,0.35)]'
                        : 'text-emerald-100/60 hover:text-white border border-transparent'
                    }`}
                  >
                    {isEn ? 'Sign In' : 'Masuk'}
                  </button>
                  <button
                    type="button"
                    tabIndex={lampOn ? 0 : -1}
                    onClick={() => {
                      setMode('register');
                      setErrorMsg('');
                      setStatusMsg('');
                    }}
                    className={`no-tactile px-3 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                      mode === 'register'
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 shadow-[0_0_12px_rgba(16,185,129,0.35)]'
                        : 'text-emerald-100/60 hover:text-white border border-transparent'
                    }`}
                  >
                    {isEn ? 'Register' : 'Daftar'}
                  </button>
                </div>
              </div>

              {/* Alerts */}
              {errorMsg && (
                <div className="mt-4 p-3 rounded-xl bg-rose-950/55 border border-rose-400/35 text-xs text-rose-200 leading-relaxed">
                  {errorMsg}
                </div>
              )}
              {statusMsg && (
                <div className="mt-4 p-3 rounded-xl bg-emerald-950/60 border border-emerald-400/40 text-xs text-emerald-200 leading-relaxed flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {/* Primary 1-Click Google Auth Button (Connected directly to Firebase GoogleAuthProvider) */}
              <div className="mt-4 space-y-3">
                <button
                  type="button"
                  tabIndex={lampOn ? 0 : -1}
                  disabled={busy || !lampOn}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#10B981] to-[#34D399] hover:from-[#059669] hover:to-[#10B981] text-[#052016] text-xs sm:text-sm font-semibold transition-all shadow-[0_8px_24px_-6px_rgba(16,185,129,0.55)] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 active:scale-[0.97]"
                >
                  <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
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

                <div className="flex items-center gap-3 text-[10.5px] text-emerald-100/45">
                  <span className="h-px flex-1 bg-emerald-300/15" />
                  <span>{isEn ? 'or with email' : 'atau gunakan email'}</span>
                  <span className="h-px flex-1 bg-emerald-300/15" />
                </div>
              </div>

              {/* Email & Password Frosted Glass Form */}
              <form onSubmit={handleEmailPasswordSubmit} className="mt-3.5 space-y-3">
                {mode === 'register' && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-emerald-100/75 font-medium">
                      {isEn ? 'Full Name' : 'Nama Lengkap'}
                    </span>
                    <div className="relative">
                      <UserRound className="w-3.5 h-3.5 text-emerald-300/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        tabIndex={lampOn ? 0 : -1}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={isEn ? 'Ar. Nama Lengkap' : 'Nama Lengkap Anda'}
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white/8 border border-emerald-300/20 focus:border-emerald-400/70 text-xs text-white placeholder:text-emerald-100/35 backdrop-blur-md transition-colors"
                      />
                    </div>
                  </label>
                )}

                <label className="block space-y-1 text-xs">
                  <span className="text-emerald-100/75 font-medium">Email</span>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-emerald-300/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      tabIndex={lampOn ? 0 : -1}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@domain.com"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white/8 border border-emerald-300/20 focus:border-emerald-400/70 text-xs text-white placeholder:text-emerald-100/35 backdrop-blur-md transition-colors"
                    />
                  </div>
                </label>

                {mode !== 'forgot' && (
                  <label className="block space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-emerald-100/75 font-medium">
                        {isEn ? 'Password' : 'Kata Sandi'}
                      </span>
                      {mode === 'login' && (
                        <button
                          type="button"
                          tabIndex={lampOn ? 0 : -1}
                          onClick={() => {
                            setMode('forgot');
                            setErrorMsg('');
                            setStatusMsg('');
                          }}
                          className="no-tactile text-[11px] text-emerald-300/80 hover:text-emerald-200 cursor-pointer"
                        >
                          {isEn ? 'Forgot password?' : 'Lupa sandi?'}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-emerald-300/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        tabIndex={lampOn ? 0 : -1}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-white/8 border border-emerald-300/20 focus:border-emerald-400/70 text-xs text-white placeholder:text-emerald-100/35 backdrop-blur-md transition-colors"
                      />
                      <button
                        type="button"
                        tabIndex={lampOn ? 0 : -1}
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                        className="no-tactile absolute right-3 top-1/2 -translate-y-1/2 text-emerald-200/60 hover:text-emerald-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </label>
                )}

                <button
                  type="submit"
                  tabIndex={lampOn ? 0 : -1}
                  disabled={busy || !lampOn}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-100 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 active:scale-[0.97] shadow-[0_0_24px_-8px_rgba(52,211,153,0.5)]"
                >
                  <span>
                    {busy
                      ? isEn
                        ? 'Processing...'
                        : 'Memproses...'
                      : mode === 'register'
                      ? isEn
                        ? 'Create Account'
                        : 'Daftar Sekarang'
                      : mode === 'forgot'
                      ? isEn
                        ? 'Send Reset Link'
                        : 'Kirim Tautan Reset'
                      : isEn
                      ? 'Sign In with Email'
                      : 'Masuk dengan Email'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>

              <p className="mt-4 text-center text-[10.5px] text-emerald-100/50 leading-relaxed">
                {isEn
                  ? 'All calculators remain free to explore. Sign-in unlocks cloud sync, PDF/Excel exports & admin portfolio controls.'
                  : 'Seluruh kalkulator bebas digunakan. Masuk akun mengaktifkan sinkronisasi cloud, ekspor PDF/Excel & mode admin.'}
              </p>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
