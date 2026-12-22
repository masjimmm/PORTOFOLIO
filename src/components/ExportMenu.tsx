import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileDown, Lock } from 'lucide-react';

export interface ExportMenuOption {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  disabled?: boolean;
}

interface ExportMenuProps {
  options: ExportMenuOption[];
  locked?: boolean;
  label?: string;
  className?: string;
}

/**
 * Satu tombol "Ekspor"; klik baru memilih format yang diekspor
 * (Cetak / CSV / Excel / PDF), supaya toolbar tidak penuh tombol.
 */
export default function ExportMenu({
  options,
  locked = false,
  label = 'Ekspor',
  className = '',
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (options.length === 0) return null;

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`px-5 py-2 rounded-full bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#041A12] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer shadow-sm ${className}`}
      >
        <FileDown className="w-3.5 h-3.5" />
        <span>{label}</span>
        {locked && <Lock className="w-3 h-3 opacity-80" aria-hidden="true" />}
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Pilih format ekspor"
          className="absolute right-0 top-full z-50 mt-2 min-w-44 overflow-hidden rounded-2xl border border-[#D8D5CD] dark:border-white/15 bg-white dark:bg-[#141A17] shadow-xl py-1.5"
        >
          {options.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.label}
                type="button"
                role="menuitem"
                disabled={option.disabled}
                onClick={() => {
                  setOpen(false);
                  option.onClick();
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-2 hover:bg-[#EDF5F1] dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {Icon && <Icon className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-300" />}
                <span>{option.label}</span>
                {locked && <Lock className="w-3 h-3 opacity-60 ml-auto" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
