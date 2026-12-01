import React, { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

export interface FormulaComponentItem {
  symbol: string;
  label: string;
  value: string;
  sharePct?: number;
  tone?: 'neutral' | 'good' | 'info' | 'warn' | 'bad';
}

export interface FormulaInsightTooltipProps {
  title: string;
  standardRef: string;
  formula: string;
  summary: string;
  components?: FormulaComponentItem[];
  optimizationTips: string[];
  align?: 'left' | 'center' | 'right';
  triggerLabel?: string;
  ariaLabel?: string;
}

function getToneClass(tone?: FormulaComponentItem['tone']): string {
  switch (tone) {
    case 'good':
      return 'text-[#1F5C46] dark:text-[#34D399]';
    case 'info':
      return 'text-[#0E7490] dark:text-[#38BDF8]';
    case 'warn':
      return 'text-[#B45309] dark:text-[#FBBF24]';
    case 'bad':
      return 'text-[#9E4A2A] dark:text-[#F09A79]';
    default:
      return 'text-[#171B18] dark:text-[#EEF1EF]';
  }
}

export const FormulaInsightTooltip: React.FC<FormulaInsightTooltipProps> = ({
  title,
  standardRef,
  formula,
  summary,
  components = [],
  optimizationTips,
  align = 'left',
  triggerLabel,
  ariaLabel,
}) => {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hoverTimeoutRef = useRef<number | null>(null);
  const tooltipId = useId();

  const isOpen = hovered || pinned;

  useEffect(() => {
    if (!pinned) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPinned(false);
        setHovered(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(false);
        setHovered(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pinned]);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current !== null) {
        window.clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current !== null) {
      window.clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setHovered(true);
  };

  const handleMouseLeave = () => {
    if (pinned) return;
    hoverTimeoutRef.current = window.setTimeout(() => {
      setHovered(false);
    }, 130);
  };

  const alignClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : 'left-0';

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-label={ariaLabel || `Penjelasan rumus dan optimasi: ${title}`}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => !prev);
        }}
        onFocus={handleMouseEnter}
        onBlur={() => {
          if (!pinned) setHovered(false);
        }}
        className={`no-print inline-flex items-center gap-1 rounded-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F5C46] dark:focus-visible:outline-[#34D399] ${
          triggerLabel
            ? 'px-2 py-0.5 text-[11px] font-medium border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1F5C46] dark:hover:border-[#34D399] hover:text-[#1F5C46] dark:hover:text-[#34D399] whitespace-nowrap'
            : `p-0.5 ${
                isOpen
                  ? 'text-[#1F5C46] dark:text-[#34D399]'
                  : 'text-[#87938C] dark:text-[#78867E] hover:text-[#1F5C46] dark:hover:text-[#34D399]'
              }`
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        {triggerLabel && <span>{triggerLabel}</span>}
      </button>

      {isOpen && (
        <div
          id={tooltipId}
          role="tooltip"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          className={`absolute top-full mt-2 ${alignClass} z-50 w-[300px] sm:w-[340px] max-w-[88vw] rounded-xl border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] shadow-lg p-4 text-left space-y-3`}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug">
                {title}
              </p>
              <p className="text-[10.5px] font-mono-data text-[#1F5C46] dark:text-[#34D399]">
                {standardRef}
              </p>
            </div>
            {pinned && (
              <button
                type="button"
                aria-label="Tutup panduan rumus"
                onClick={(e) => {
                  e.stopPropagation();
                  setPinned(false);
                  setHovered(false);
                }}
                className="p-0.5 rounded text-[#647068] hover:text-[#171B18] dark:hover:text-[#EEF1EF] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Formula Expression */}
          <div className="px-2.5 py-2 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] font-mono-data text-[11px] leading-relaxed text-[#171B18] dark:text-[#EEF1EF] break-words">
            {formula}
          </div>

          {/* Explanation Summary */}
          <p className="text-[11.5px] leading-relaxed text-[#515C55] dark:text-[#A4B0A9]">
            {summary}
          </p>

          {/* Live Formula Component Breakdown */}
          {components.length > 0 && (
            <div className="pt-2 border-t border-[#ECEAE3] dark:border-[#222B26] space-y-1.5">
              <p className="text-[10.5px] font-medium text-[#647068] dark:text-[#8E9B93]">
                Rincian komponen saat ini
              </p>
              <div className="space-y-1">
                {components.map((item) => (
                  <div
                    key={`${item.symbol}-${item.label}`}
                    className="flex items-baseline justify-between gap-2 text-[11px]"
                  >
                    <span className="text-[#515C55] dark:text-[#A4B0A9] truncate">
                      <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF] mr-1.5">
                        {item.symbol}
                      </span>
                      {item.label}
                    </span>
                    <span
                      className={`font-mono-data tabular-nums font-medium whitespace-nowrap shrink-0 ${getToneClass(
                        item.tone
                      )}`}
                    >
                      {item.value}
                      {typeof item.sharePct === 'number' && Number.isFinite(item.sharePct)
                        ? ` (${Math.round(item.sharePct)}%)`
                        : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Contextual SNI 6389:2020 / ESDM Optimization Tips */}
          {optimizationTips.length > 0 && (
            <div className="pt-2 border-t border-[#ECEAE3] dark:border-[#222B26] space-y-1.5">
              <p className="text-[10.5px] font-medium text-[#1F5C46] dark:text-[#34D399]">
                Panduan optimasi kontekstual
              </p>
              <ul className="space-y-1.5 text-[11px] leading-relaxed text-[#424D46] dark:text-[#B4C0B9]">
                {optimizationTips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span
                      aria-hidden="true"
                      className="font-mono-data text-[#1F5C46] dark:text-[#34D399] shrink-0"
                    >
                      {idx + 1}.
                    </span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
