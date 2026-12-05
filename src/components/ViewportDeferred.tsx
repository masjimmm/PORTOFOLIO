import React, { useEffect, useRef, useState } from 'react';

interface ViewportDeferredProps {
  children: React.ReactNode;
  minHeightClass?: string;
  label?: string;
  rootMargin?: string;
}

/**
 * Defers mounting heavy visual components (WebGL 3D, Leaflet maps, large charts)
 * until the container approaches the viewport, preventing Safari iOS initial VRAM spikes.
 */
export const ViewportDeferred: React.FC<ViewportDeferredProps> = ({
  children,
  minHeightClass = 'min-h-[380px]',
  label = 'Memuat visualisasi interaktif...',
  rootMargin = '280px 0px',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState<boolean>(
    () => typeof window === 'undefined' || !('IntersectionObserver' in window)
  );

  useEffect(() => {
    if (visible) return;
    const el = hostRef.current;
    if (!el || !('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [visible, rootMargin]);

  if (visible) {
    return <>{children}</>;
  }

  return (
    <div
      ref={hostRef}
      className={`ios-glass-card rounded-3xl ${minHeightClass} flex flex-col items-center justify-center gap-2.5 p-6 text-center`}
    >
      <div className="w-7 h-7 rounded-full border-2 border-[#10B981]/30 border-t-[#10B981] animate-spin" />
      <p className="text-xs font-medium text-[#424D46] dark:text-[#A4B0A9]">{label}</p>
    </div>
  );
};
