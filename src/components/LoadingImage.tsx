import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2 } from 'lucide-react';

/**
 * Animasi loading bersama untuk SEMUA area gambar.
 *
 * Aturan Jimmy (25 Des 2026): kalau gambarnya belum tampil — reload web,
 * data cloud belum tiba, gambar sedang diunduh/didekode, atau fetch gagal
 * sementara — tampilkan animasi sedang loading saja. Bukan area kosong,
 * bukan "belum diunggah", bukan pesan error. Komponen ini yang menjamin
 * aturan itu di semua permukaan: skeleton shimmer + spinner halus tampil
 * sampai piksel gambar benar-benar ter-decode, dan kegagalan muat dicoba
 * ulang otomatis dengan backoff di balik animasi yang sama.
 */

export const ImageLoadingSkeleton: React.FC<{
  label?: string;
  showLabel?: boolean;
  className?: string;
  /**
   * 'dark' untuk area gambar di atas latar gelap (banner hero, potret):
   * skeleton terang di sana menutupi latar gelapnya dan membuat teks
   * putih di atasnya tidak terbaca selama gambar belum settle.
   */
  tone?: 'light' | 'dark';
}> = ({ label = 'Memuat gambar...', showLabel = false, className = '', tone = 'light' }) => (
  <span
    role="status"
    aria-label={label}
    data-image-loading="true"
    className={`image-loading-skeleton absolute inset-0 z-[1] flex flex-col items-center justify-center gap-2 overflow-hidden ${
      tone === 'dark'
        ? 'image-loading-skeleton-dark bg-[linear-gradient(120deg,#081510_0%,#0D2B1E_52%,#123B2A_100%)] text-[#6EE7B7]'
        : 'bg-[#E7EFEA] text-[#1E5643] dark:bg-[#13231B] dark:text-[#6EE7B7]'
    } ${className}`}
  >
    <span className="image-loading-shimmer" aria-hidden="true" />
    <span className="relative flex items-center justify-center" aria-hidden="true">
      <Loader2 className="image-loading-spinner h-6 w-6 animate-spin" />
      <ImageIcon className="absolute h-3 w-3 opacity-70" />
    </span>
    {showLabel && (
      <span className="relative px-3 text-center text-xs font-semibold">{label}</span>
    )}
  </span>
);

function retryUrl(src: string, attempt: number): string {
  if (attempt === 0 || !/^https?:\/\//i.test(src)) return src;
  try {
    const url = new URL(src);
    url.searchParams.set('__jj_retry', String(attempt));
    return url.toString();
  } catch {
    return src;
  }
}

/** Kelas wadah mengikuti kelas gambar agar layout tidak bergeser. */
function wrapperClassFor(className: string, wrapperClassName?: string): string {
  if (wrapperClassName) return wrapperClassName;
  const tokens = className.split(/\s+/).filter(Boolean);
  if (tokens.includes('absolute')) {
    return 'absolute inset-0 block overflow-hidden';
  }
  if (tokens.includes('w-full') || tokens.includes('h-full')) {
    return 'relative block h-full w-full overflow-hidden';
  }
  // Ukuran tetap (w-11 h-11, w-7 h-5, ...) ikut dipasang ke wadah supaya
  // skeleton menempati kotak yang sama sebelum gambar ter-decode.
  const sizeTokens = tokens.filter((t) =>
    /^(w|h|min-w|min-h|max-w|max-h)-/.test(t)
  );
  return `relative inline-block max-w-full max-h-full overflow-hidden align-middle ${sizeTokens.join(' ')}`;
}

export interface LoadingImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  /** Data gambar masih dalam perjalanan (cloud belum settle). */
  pending?: boolean;
  /** Teks status untuk pembaca layar / label besar. */
  loadingLabel?: string;
  showLoadingLabel?: boolean;
  wrapperClassName?: string;
  /** Gambar cadangan bila src utama gagal (tetap di balik animasi). */
  fallbackSrc?: string;
  /** Nada skeleton: 'dark' bila area gambar berada di atas latar gelap. */
  skeletonTone?: 'light' | 'dark';
}

export const LoadingImage: React.FC<LoadingImageProps> = ({
  src,
  pending = false,
  loadingLabel = 'Memuat gambar...',
  showLoadingLabel = false,
  wrapperClassName,
  fallbackSrc,
  skeletonTone = 'light',
  className = '',
  alt = '',
  loading = 'lazy',
  decoding = 'async',
  onLoad,
  onError,
  ...rest
}) => {
  const [attempt, setAttempt] = useState(0);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);
  const retryTimerRef = useRef<number | null>(null);

  const primarySrc = (src || '').trim();
  const activeSrc = usingFallback && fallbackSrc ? fallbackSrc : primarySrc;

  useEffect(() => {
    setAttempt(0);
    setUsingFallback(false);
    setLoadedSrc((prev) => (prev === primarySrc ? prev : null));
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, [primarySrc]);

  useEffect(
    () => () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    },
    []
  );

  const effectiveSrc = useMemo(
    () => retryUrl(activeSrc, attempt),
    [activeSrc, attempt]
  );
  const isLoaded = Boolean(activeSrc) && loadedSrc === activeSrc;
  const showSkeleton = pending || !isLoaded;

  if (!primarySrc && !pending) return null;

  const scheduleRetry = () => {
    if (retryTimerRef.current !== null) return;
    // Backoff wajar: 0,8 dtk → 1,6 → 3,2 → ... maks 15 dtk, terus dicoba
    // ulang selama gambarnya belum tampil. Animasi loading tetap tampil;
    // tidak ada pesan error yang berhenti di layar.
    const delay = Math.min(800 * 2 ** attempt, 15_000);
    retryTimerRef.current = window.setTimeout(() => {
      retryTimerRef.current = null;
      setAttempt((a) => a + 1);
    }, delay);
  };

  return (
    <span className={wrapperClassFor(className, wrapperClassName)}>
      {showSkeleton && (
        <ImageLoadingSkeleton label={loadingLabel} showLabel={showLoadingLabel} tone={skeletonTone} />
      )}
      {activeSrc && (
        <img
          {...rest}
          key={`${activeSrc}#${attempt}`}
          src={effectiveSrc}
          alt={alt}
          loading={loading}
          decoding={decoding}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth > 0) {
              setLoadedSrc(activeSrc);
            }
            onLoad?.(e);
          }}
          onError={(e) => {
            onError?.(e);
            if (!usingFallback && fallbackSrc && fallbackSrc !== primarySrc) {
              setUsingFallback(true);
              setAttempt(0);
              return;
            }
            scheduleRetry();
          }}
          style={{ opacity: isLoaded ? 1 : 0 }}
          className={className}
        />
      )}
    </span>
  );
};
