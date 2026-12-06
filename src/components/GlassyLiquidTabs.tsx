import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  detectCurtainDirectionFromEvent,
  handleGlassSpecularMove,
  type CurtainDirection,
} from '../utils/curtainReveal';

export interface GlassyTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  count?: number;
  dividerBefore?: boolean;
}

interface GlassyLiquidTabsProps<T extends string = string> {
  items: GlassyTabItem<T>[];
  activeId: T;
  layoutGroupId: string;
  ariaLabel: string;
  onSelect: (id: T, direction: CurtainDirection) => void;
  size?: 'sm' | 'md';
  wrap?: boolean;
  className?: string;
}

/**
 * Glassy Pill Navigation Tabs with Liquid Notch & Emerald Spotlight Glow.
 * - Full-rounded frosted glass capsule (`rounded-full backdrop-blur-xl`)
 * - Spring-gliding organic SVG liquid curved notch (`stiffness: 380, damping: 30`)
 * - Soft radial emerald-sage spotlight glow rising toward active icon & label
 * - Smooth horizontal scroll with auto-centering to active tab on mobile/narrow viewports
 */
export function GlassyLiquidTabs<T extends string = string>({
  items,
  activeId,
  layoutGroupId,
  ariaLabel,
  onSelect,
  size = 'md',
  wrap = false,
  className = '',
}: GlassyLiquidTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prefersReducedMotion = useReducedMotion();

  // Auto-center active tab smoothly inside horizontally scrollable capsule
  useEffect(() => {
    if (wrap) return;
    const activeEl = tabRefs.current[activeId];
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeId, prefersReducedMotion, wrap]);

  const paddingClass =
    size === 'sm' ? 'px-3 py-1.5 text-[11.5px] gap-1.5' : 'px-3.5 py-2 text-xs sm:text-[13px] gap-1.5';

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`glassy-pill-capsule relative w-full max-w-full ${
        wrap
          ? 'flex flex-wrap items-center gap-2 p-2 rounded-2xl'
          : 'flex items-center gap-0.5 sm:gap-1 p-1 rounded-full overflow-x-auto no-scrollbar scroll-smooth'
      } ${className}`}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        const Icon = item.icon;
        return (
          <React.Fragment key={item.id}>
            {item.dividerBefore && (
              <span
                aria-hidden="true"
                className="h-4 w-px bg-[#064E3B]/15 dark:bg-[#34D399]/20 mx-0.5 shrink-0"
              />
            )}
            <button
              ref={(el) => {
                tabRefs.current[item.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              onMouseMove={handleGlassSpecularMove}
              onClick={(e) => {
                const dir = detectCurtainDirectionFromEvent(e);
                onSelect(item.id, dir);
              }}
              className={`no-tactile glass-specular-sweep relative rounded-full inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer select-none transition-colors duration-200 active:scale-[0.97] ${paddingClass} ${
                active
                  ? 'text-[#064E3B] dark:text-[#ECFDF5] font-semibold'
                  : 'text-[#3A4F45] dark:text-[#98B4A7] hover:text-[#064E3B] dark:hover:text-[#D1FAE5] font-medium'
              }`}
            >
              {/* Gliding Liquid Notch + Radial Spotlight Glow */}
              {active && (
                <motion.span
                  layoutId={layoutGroupId}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : { type: 'spring', stiffness: 380, damping: 30, mass: 0.8 }
                  }
                  className="absolute inset-0 rounded-full pointer-events-none overflow-hidden"
                  style={{
                    background:
                      'radial-gradient(ellipse 88% 92% at 50% 108%, rgba(16, 185, 129, 0.34) 0%, rgba(52, 211, 153, 0.16) 46%, rgba(255, 255, 255, 0.08) 100%)',
                    boxShadow:
                      'inset 0 1px 0 0 rgba(255, 255, 255, 0.55), inset 0 0 0 1px rgba(16, 185, 129, 0.38), 0 4px 16px -4px rgba(16, 185, 129, 0.38)',
                  }}
                  aria-hidden="true"
                >
                  {/* Luminous Soft Spotlight Cone rising from Liquid Notch (GPU-free radial gradient) */}
                  <span
                    className="absolute inset-x-0 -bottom-1 h-7 rounded-full opacity-90"
                    style={{
                      background:
                        'radial-gradient(ellipse 68% 100% at 50% 100%, rgba(52, 211, 153, 0.45) 0%, rgba(16, 185, 129, 0.16) 55%, transparent 82%)',
                    }}
                  />
                  {/* Organic SVG Liquid Curved Notch fused to capsule lower rim */}
                  <svg
                    viewBox="0 0 64 12"
                    preserveAspectRatio="none"
                    className="absolute bottom-0 left-1/2 -translate-x-1/2 w-11 h-2.5"
                  >
                    <defs>
                      <linearGradient id={`notch-${layoutGroupId}`} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#10B981" />
                        <stop offset="50%" stopColor="#34D399" />
                        <stop offset="100%" stopColor="#10B981" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0,12 C12,12 18,2.5 32,2.5 C46,2.5 52,12 64,12 Z"
                      fill={`url(#notch-${layoutGroupId})`}
                    />
                  </svg>
                </motion.span>
              )}

              {/* Foreground Icon, Label & Optional Count */}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                {Icon && (
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                      active
                        ? 'text-[#059669] dark:text-[#34D399] scale-105'
                        : 'text-[#4B6358] dark:text-[#86A697]'
                    }`}
                    strokeWidth={active ? 2.1 : 1.75}
                  />
                )}
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`font-mono-data tabular-nums text-[10px] px-1.5 py-0.5 rounded-full ${
                      active
                        ? 'bg-[#064E3B]/15 dark:bg-[#34D399]/20 text-[#064E3B] dark:text-[#A7F3D0]'
                        : 'bg-[#064E3B]/8 dark:bg-white/10 text-[#4B6358] dark:text-[#8CA89B]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </span>
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
