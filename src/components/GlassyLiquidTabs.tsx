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
    const container = containerRef.current;
    const activeEl = tabRefs.current[activeId];
    if (container && activeEl) {
      // Geser hanya kapsul tab-nya; scrollIntoView ikut menggeser
      // halaman/modal di HP.
      const containerRect = container.getBoundingClientRect();
      const elRect = activeEl.getBoundingClientRect();
      const target =
        container.scrollLeft +
        (elRect.left - containerRect.left) -
        (container.clientWidth - elRect.width) / 2;
      container.scrollTo({
        left: Math.max(0, target),
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }
  }, [activeId, prefersReducedMotion, wrap]);

  const paddingClass =
    size === 'sm' ? 'px-2 sm:px-3 py-1.5 text-[11px] sm:text-[11.5px] gap-1 sm:gap-1.5' : 'px-3.5 py-2 text-xs sm:text-[13px] gap-1.5';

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
              className={`no-tactile relative rounded-full inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer select-none transition-colors duration-200 active:scale-[0.97] ${paddingClass} ${
                active
                  ? 'text-white dark:text-[#041A12] font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-emerald-900 dark:hover:text-emerald-200 font-medium'
              }`}
            >
              {/* Unified Flowing Emerald Pill Indicator (Framer Motion layoutId) */}
              {active && (
                <motion.span
                  layoutId={layoutGroupId}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : { type: 'spring', stiffness: 400, damping: 32, mass: 0.75 }
                  }
                  className="absolute inset-0 rounded-full bg-emerald-800 dark:bg-emerald-400 shadow-sm pointer-events-none"
                  aria-hidden="true"
                />
              )}

              {/* Foreground Icon, Label & Optional Count */}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                {Icon && (
                  <Icon
                    className={`hidden sm:block w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                      active
                        ? 'text-white dark:text-[#041A12]'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    strokeWidth={active ? 2 : 1.75}
                  />
                )}
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`font-mono-data tabular-nums text-[10px] px-1.5 py-0.5 rounded-full ${
                      active
                        ? 'bg-white/20 dark:bg-[#041A12]/15 text-white dark:text-[#041A12]'
                        : 'bg-slate-200/75 dark:bg-white/10 text-slate-600 dark:text-slate-300'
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
