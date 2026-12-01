import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownToLine, Layers, ShieldCheck, Sun, Thermometer } from 'lucide-react';
import type { MaterialDbItem } from '../data/materialDatabase';
import {
  getUnitLabels,
  toDisplayK,
  toDisplayMass,
  toDisplayR,
  toDisplayThickness,
  toDisplayU,
  type UnitSystem,
} from '../utils/units';

interface MaterialHoverPreviewCardProps {
  item: MaterialDbItem | null;
  anchorRect: DOMRect | null;
  unitSystem: UnitSystem;
  activeFacadeName: string;
}

function getToneBarColor(tone: 'good' | 'mid' | 'warn'): string {
  if (tone === 'good') return 'bg-[#1F5C46] dark:bg-[#34D399]';
  if (tone === 'mid') return 'bg-[#C98A2C] dark:bg-[#FBBF24]';
  return 'bg-[#9E4A2A] dark:bg-[#F09A79]';
}

function getToneTextColor(tone: 'good' | 'mid' | 'warn'): string {
  if (tone === 'good') return 'text-[#1F5C46] dark:text-[#6EE7B7]';
  if (tone === 'mid') return 'text-[#92610E] dark:text-[#FBBF24]';
  return 'text-[#9E4A2A] dark:text-[#F09A79]';
}

const PropertyMeter: React.FC<{
  label: string;
  value: string;
  pct: number;
  tone: 'good' | 'mid' | 'warn';
  hint?: string;
}> = ({ label, value, pct, tone, hint }) => (
  <div className="space-y-1">
    <div className="flex items-baseline justify-between gap-2 text-[11px]">
      <span className="text-[#515C55] dark:text-[#96A39B]">{label}</span>
      <span className={`font-mono-data font-semibold tabular-nums ${getToneTextColor(tone)}`}>
        {value}
      </span>
    </div>
    <div className="w-full h-1.5 rounded-full bg-[#ECEAE3] dark:bg-[#222B26] overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-150 ${getToneBarColor(tone)}`}
        style={{ width: `${Math.min(100, Math.max(8, pct))}%` }}
      />
    </div>
    {hint && <p className="text-[10px] text-[#647068] dark:text-[#8E9B93]">{hint}</p>}
  </div>
);

export const MaterialHoverPreviewCard: React.FC<MaterialHoverPreviewCardProps> = ({
  item,
  anchorRect,
  unitSystem,
  activeFacadeName,
}) => {
  if (!item || !anchorRect || typeof document === 'undefined') return null;

  const lbl = getUnitLabels(unitSystem);

  // Viewport-safe fixed placement: prefer above card, flip below if tight near top
  const cardWidth = 316;
  const estHeight = 252;
  const margin = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const centerX = anchorRect.left + anchorRect.width / 2;
  const left = Math.min(Math.max(margin, centerX - cardWidth / 2), vw - cardWidth - margin);

  const placeAbove = anchorRect.top > estHeight + 16;
  const top = placeAbove
    ? Math.max(margin, anchorRect.top - 10)
    : Math.min(vh - margin, anchorRect.bottom + 10);

  let categoryText = 'Material Termal';
  let ratingLabel = 'Standar SNI';
  let ratingTone: 'good' | 'mid' | 'warn' = 'mid';
  let dropTargetHint = 'Seret ke panel kalkulator aktif';

  if (item.category === 'glass') {
    categoryText = 'Kaca Fasad & Skylight';
    dropTargetHint = `Seret ke Kaca Fasad (${activeFacadeName}) atau panel Skylight RTTV`;
    if (item.sc <= 0.36 && item.uValue <= 2.4) {
      ratingLabel = 'Kontrol Surya & Insulasi Unggul';
      ratingTone = 'good';
    } else if (item.sc <= 0.55) {
      ratingLabel = 'Kontrol Surya Moderat';
      ratingTone = 'mid';
    } else {
      ratingLabel = 'Radiasi Tinggi · Perlu Peneduh';
      ratingTone = 'warn';
    }
  } else if (item.category === 'wall') {
    categoryText = 'Lapisan Dinding & Insulasi';
    dropTargetHint = `Seret ke Susunan Lapisan Dinding (${activeFacadeName})`;
    if (item.kValue <= 0.08) {
      ratingLabel = 'Insulasi Termal Sangat Baik';
      ratingTone = 'good';
    } else if (item.kValue <= 0.35) {
      ratingLabel = 'Insulasi / Massa Sedang';
      ratingTone = 'mid';
    } else {
      ratingLabel = 'Massa Termal Struktural';
      ratingTone = 'warn';
    }
  } else if (item.category === 'roof' && item.roofRole === 'opaque') {
    categoryText = 'Rakitan Atap Masif';
    dropTargetHint = 'Seret ke Panel Parameter RTTV (Atap Masif)';
    if (item.uValue <= 0.6 && (item.alpha ?? 0.5) <= 0.45) {
      ratingLabel = 'Atap Sejuk & Terinsulasi Baik';
      ratingTone = 'good';
    } else if (item.uValue <= 1.1) {
      ratingLabel = 'Kinerja Atap Menengah';
      ratingTone = 'mid';
    } else {
      ratingLabel = 'Beban Panas Atap Tinggi';
      ratingTone = 'warn';
    }
  } else if (item.category === 'roof' && item.roofRole === 'skylight') {
    categoryText = 'Kaca Skylight Atap';
    dropTargetHint = 'Seret ke Panel Parameter RTTV (Skylight)';
    if ((item.sc ?? 0.5) <= 0.35 && item.uValue <= 2.4) {
      ratingLabel = 'Skylight Kontrol Surya Optimal';
      ratingTone = 'good';
    } else if ((item.sc ?? 0.5) <= 0.55) {
      ratingLabel = 'Skylight Kinerja Moderat';
      ratingTone = 'mid';
    } else {
      ratingLabel = 'Skylight Radiasi Tinggi';
      ratingTone = 'warn';
    }
  }

  return createPortal(
    <div
      role="tooltip"
      style={{
        position: 'fixed',
        left: `${Math.round(left)}px`,
        top: `${Math.round(top)}px`,
        width: `${cardWidth}px`,
        transform: placeAbove ? 'translateY(-100%)' : 'translateY(0)',
        zIndex: 60,
      }}
      className="pointer-events-none rounded-xl border border-[#1F5C46]/35 dark:border-[#34D399]/35 bg-white dark:bg-[#121815] shadow-xl p-4 space-y-3 text-[#171B18] dark:text-[#EEF1EF]"
    >
      {/* Card Header */}
      <div className="space-y-1 border-b border-[#ECEAE3] dark:border-[#222B26] pb-2.5">
        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className="font-medium text-[#1F5C46] dark:text-[#6EE7B7] inline-flex items-center gap-1">
            <Layers className="w-3 h-3 shrink-0" />
            <span>{categoryText}</span>
          </span>
          <span className={`font-medium ${getToneTextColor(ratingTone)}`}>{ratingLabel}</span>
        </div>
        <p className="text-xs font-semibold leading-snug">{item.name}</p>
        <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] leading-snug">
          {item.subtitle}
          {item.author ? ` · ${item.author}` : ''}
        </p>
      </div>

      {/* Category-Specific Thermal Properties & Visual Gauges */}
      {item.category === 'glass' && (
        <div className="space-y-2.5">
          <PropertyMeter
            label="U-Value (Konduksi Kaca)"
            value={`${toDisplayU(item.uValue, unitSystem).toFixed(2)} ${lbl.uVal}`}
            pct={Math.max(10, 100 - (item.uValue / 6.2) * 100)}
            tone={item.uValue <= 2.2 ? 'good' : item.uValue <= 3.8 ? 'mid' : 'warn'}
            hint={item.uValue <= 2.2 ? 'Isolasi termal kaca ganda / Low-E' : 'Konduksi standar kaca tunggal'}
          />
          <PropertyMeter
            label="Shading Coefficient (SC)"
            value={item.sc.toFixed(2)}
            pct={Math.max(10, (1 - item.sc) * 100)}
            tone={item.sc <= 0.38 ? 'good' : item.sc <= 0.58 ? 'mid' : 'warn'}
            hint={`Penolakan panas radiasi ~${Math.round(Math.max(0, 1 - item.sc * 0.87) * 100)}%`}
          />
          <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[#ECEAE3] dark:border-[#202924] text-[11px]">
            <div className="flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-[#C98A2C] shrink-0" />
              <div>
                <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">Transmisi VLT</span>
                <span className="font-mono-data font-semibold">{item.vlt}%</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399] shrink-0" />
              <div>
                <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">Rasio LSG</span>
                <span className="font-mono-data font-semibold">
                  {(item.vlt / Math.max(1, item.sc * 87)).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {item.category === 'wall' && (() => {
        const rLayerSi = (item.defaultThickMm / 1000) / Math.max(0.01, item.kValue);
        const surfMassSi = (item.defaultThickMm / 1000) * item.density;
        return (
          <div className="space-y-2.5">
            <PropertyMeter
              label="U-Value Lapisan (U ≈ k/d)"
              value={`${toDisplayU(item.layerU, unitSystem).toFixed(2)} ${lbl.uVal}`}
              pct={Math.max(10, 100 - Math.min(100, (item.layerU / 8) * 100))}
              tone={item.layerU <= 1.2 ? 'good' : item.layerU <= 3.5 ? 'mid' : 'warn'}
              hint={`Resistansi termal R = ${toDisplayR(rLayerSi, unitSystem).toFixed(2)} ${lbl.rVal}`}
            />
            <PropertyMeter
              label="Konduktivitas Termal (k)"
              value={`${toDisplayK(item.kValue, unitSystem).toFixed(3)} ${lbl.kVal}`}
              pct={Math.max(10, 100 - Math.min(100, (item.kValue / 1.6) * 100))}
              tone={item.kValue <= 0.08 ? 'good' : item.kValue <= 0.35 ? 'mid' : 'warn'}
            />
            <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[#ECEAE3] dark:border-[#202924] text-[11px]">
              <div className="flex items-center gap-1.5">
                <Thermometer className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399] shrink-0" />
                <div>
                  <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">Tebal Default</span>
                  <span className="font-mono-data font-semibold">
                    {toDisplayThickness(item.defaultThickMm, unitSystem)} {lbl.thickness}
                  </span>
                </div>
              </div>
              <div>
                <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">Massa / Densitas</span>
                <span className="font-mono-data font-semibold">
                  {Math.round(toDisplayMass(surfMassSi, unitSystem))} {lbl.mass}
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      {item.category === 'roof' && item.roofRole === 'opaque' && (() => {
        const alphaVal = item.alpha ?? 0.5;
        const wrSi = item.weightKgM2 ?? 200;
        const tdeqK = wrSi < 50 ? 24 : wrSi <= 230 ? 20 : 16;
        return (
          <div className="space-y-2.5">
            <PropertyMeter
              label="U-Value Atap (Ur)"
              value={`${toDisplayU(item.uValue, unitSystem).toFixed(2)} ${lbl.uVal}`}
              pct={Math.max(10, 100 - Math.min(100, (item.uValue / 2.8) * 100))}
              tone={item.uValue <= 0.6 ? 'good' : item.uValue <= 1.2 ? 'mid' : 'warn'}
            />
            <PropertyMeter
              label="Absorptansi Surya (α)"
              value={alphaVal.toFixed(2)}
              pct={Math.max(10, (1 - alphaVal) * 100)}
              tone={alphaVal <= 0.4 ? 'good' : alphaVal <= 0.65 ? 'mid' : 'warn'}
              hint={`Reflektivitas permukaan ~${Math.round((1 - alphaVal) * 100)}%`}
            />
            <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[#ECEAE3] dark:border-[#202924] text-[11px]">
              <div>
                <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">Bobot Atap (Wr)</span>
                <span className="font-mono-data font-semibold">
                  {Math.round(toDisplayMass(wrSi, unitSystem))} {lbl.mass}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">Kelas TDEq SNI</span>
                <span className="font-mono-data font-semibold">{tdeqK} K</span>
              </div>
            </div>
          </div>
        );
      })()}

      {item.category === 'roof' && item.roofRole === 'skylight' && (() => {
        const scVal = item.sc ?? 0.45;
        return (
          <div className="space-y-2.5">
            <PropertyMeter
              label="U-Value Skylight (Us)"
              value={`${toDisplayU(item.uValue, unitSystem).toFixed(2)} ${lbl.uVal}`}
              pct={Math.max(10, 100 - Math.min(100, (item.uValue / 6.0) * 100))}
              tone={item.uValue <= 2.2 ? 'good' : item.uValue <= 3.6 ? 'mid' : 'warn'}
            />
            <PropertyMeter
              label="Shading Coefficient (SC)"
              value={scVal.toFixed(2)}
              pct={Math.max(10, (1 - scVal) * 100)}
              tone={scVal <= 0.36 ? 'good' : scVal <= 0.55 ? 'mid' : 'warn'}
              hint={`Menahan ~${Math.round(Math.max(0, 1 - scVal * 0.87) * 100)}% radiasi langsung atap`}
            />
          </div>
        );
      })()}

      {/* Drag & Drop Target Hint Footer */}
      <div className="pt-2 border-t border-[#ECEAE3] dark:border-[#222B26] flex items-center gap-1.5 text-[10.5px] text-[#1F5C46] dark:text-[#6EE7B7]">
        <ArrowDownToLine className="w-3 h-3 shrink-0" />
        <span className="leading-snug">{dropTargetHint}</span>
      </div>
    </div>,
    document.body
  );
};
