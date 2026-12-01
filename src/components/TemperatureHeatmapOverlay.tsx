import React, { useEffect, useRef } from 'react';
import { useMap } from '@vis.gl/react-google-maps';
import { Flame, Loader2, Pause, Play } from 'lucide-react';
import {
  MONTH_SHORT_ID,
  type ThermalMonthSelection,
  type ThermalMonthSlice,
} from '../utils/historicalThermalGrid';
import {
  getUnitLabels,
  toDisplayDeltaT,
  toDisplayTemp,
  type UnitSystem,
} from '../utils/units';

interface TemperatureHeatmapOverlayProps {
  slice: ThermalMonthSlice | null;
  opacity: number;
}

// 6-stop calibrated cool-to-hot scientific temperature ramp (vegetation blue-green -> urban heat copper/red)
const COOL_TO_HOT_COLOR_RANGE: [number, number, number][] = [
  [37, 99, 235], // Deep Cool Blue (Highland / Canopy)
  [14, 165, 164], // Cool Teal-Cyan
  [30, 146, 108], // Temperate Architectural Green
  [245, 158, 11], // Warm Amber
  [217, 107, 43], // Warm Copper-Orange
  [194, 59, 43], // Intense Urban Heat Island Red
];

function interpolateCoolToHot(t: number): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (COOL_TO_HOT_COLOR_RANGE.length - 1);
  const i0 = Math.floor(scaled);
  const i1 = Math.min(COOL_TO_HOT_COLOR_RANGE.length - 1, i0 + 1);
  const f = scaled - i0;
  const c0 = COOL_TO_HOT_COLOR_RANGE[i0];
  const c1 = COOL_TO_HOT_COLOR_RANGE[i1];
  return [
    Math.round(c0[0] + (c1[0] - c0[0]) * f),
    Math.round(c0[1] + (c1[1] - c0[1]) * f),
    Math.round(c0[2] + (c1[2] - c0[2]) * f),
  ];
}

/**
 * Soft-feathered Radial Gradient + Gaussian Blur Temperature Heatmap Overlay.
 * Uses an offscreen thermal field composited through Gaussian blur and a soft radial
 * edge-feather vignette so cool vegetation zones transition organically into warm UHI
 * pockets on top of Google Maps without rigid rectangular borders.
 */
const FeatheredRadialThermalOverlay: React.FC<TemperatureHeatmapOverlayProps> = ({
  slice,
  opacity,
}) => {
  const map = useMap();
  const sliceRef = useRef(slice);
  const opacityRef = useRef(opacity);
  sliceRef.current = slice;
  opacityRef.current = opacity;

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.OverlayView) return;

    class FeatheredThermalCanvasOverlay extends google.maps.OverlayView {
      private canvas: HTMLCanvasElement | null = null;
      private offscreen: HTMLCanvasElement | null = null;

      onAdd() {
        const canvas = document.createElement('canvas');
        canvas.style.position = 'absolute';
        canvas.style.pointerEvents = 'none';
        canvas.style.mixBlendMode = 'multiply';
        canvas.style.transition = 'opacity 320ms ease';
        this.canvas = canvas;
        this.offscreen = document.createElement('canvas');
        const panes = this.getPanes();
        panes?.overlayLayer.appendChild(canvas);
      }

      draw() {
        const canvas = this.canvas;
        const offscreen = this.offscreen;
        const activeSlice = sliceRef.current;
        const projection = this.getProjection();
        if (!canvas || !offscreen || !projection || !activeSlice) return;

        const sw = projection.fromLatLngToDivPixel(
          new google.maps.LatLng(activeSlice.bounds.south, activeSlice.bounds.west)
        );
        const ne = projection.fromLatLngToDivPixel(
          new google.maps.LatLng(activeSlice.bounds.north, activeSlice.bounds.east)
        );
        if (!sw || !ne) return;

        const spanX = Math.max(40, Math.abs(ne.x - sw.x));
        const spanY = Math.max(40, Math.abs(sw.y - ne.y));
        const pad = Math.max(72, Math.round(Math.max(spanX, spanY) * 0.28));

        const left = Math.min(sw.x, ne.x) - pad;
        const top = Math.min(sw.y, ne.y) - pad;
        const width = Math.max(32, Math.round(spanX + pad * 2));
        const height = Math.max(32, Math.round(spanY + pad * 2));

        canvas.style.left = `${left}px`;
        canvas.style.top = `${top}px`;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        canvas.style.opacity = String(opacityRef.current);

        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
          offscreen.width = width;
          offscreen.height = height;
        }

        const ctx = canvas.getContext('2d');
        const offCtx = offscreen.getContext('2d');
        if (!ctx || !offCtx) return;

        ctx.clearRect(0, 0, width, height);
        offCtx.clearRect(0, 0, width, height);

        // Step 1: Paint overlapping multi-stop radial gradients on offscreen canvas
        const cellRadius = Math.max(34, Math.min(92, Math.round(Math.max(spanX, spanY) / 4.2)));
        for (const pt of activeSlice.points) {
          const px = projection.fromLatLngToDivPixel(new google.maps.LatLng(pt.lat, pt.lng));
          if (!px) continue;
          const x = px.x - left;
          const y = px.y - top;
          const [r, g, b] = interpolateCoolToHot(pt.weight);
          const peakAlpha = 0.34 + pt.weight * 0.24;

          const grad = offCtx.createRadialGradient(x, y, 0, x, y, cellRadius);
          grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${peakAlpha.toFixed(3)})`);
          grad.addColorStop(0.38, `rgba(${r}, ${g}, ${b}, ${(peakAlpha * 0.68).toFixed(3)})`);
          grad.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, ${(peakAlpha * 0.24).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

          offCtx.fillStyle = grad;
          offCtx.beginPath();
          offCtx.arc(x, y, cellRadius, 0, Math.PI * 2);
          offCtx.fill();
        }

        // Step 2: Apply soft Gaussian blur onto main canvas for organic atmospheric dispersion
        const blurPx = Math.max(12, Math.min(28, Math.round(cellRadius * 0.34)));
        ctx.save();
        ctx.filter = `blur(${blurPx}px)`;
        ctx.drawImage(offscreen, 0, 0);
        ctx.restore();

        // Step 3: Soft radial perimeter feathering mask so edges dissolve seamlessly into the map
        const cx = width / 2;
        const cy = height / 2;
        const maxR = Math.min(width, height) * 0.5;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-in';
        const maskGrad = ctx.createRadialGradient(cx, cy, maxR * 0.32, cx, cy, maxR * 0.98);
        maskGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
        maskGrad.addColorStop(0.68, 'rgba(0, 0, 0, 0.92)');
        maskGrad.addColorStop(0.88, 'rgba(0, 0, 0, 0.38)');
        maskGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = maskGrad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      onRemove() {
        if (this.canvas && this.canvas.parentNode) {
          this.canvas.parentNode.removeChild(this.canvas);
        }
        this.canvas = null;
        this.offscreen = null;
      }
    }

    const overlay = new FeatheredThermalCanvasOverlay();
    overlay.setMap(map);

    return () => {
      overlay.setMap(null);
    };
  }, [map, slice, opacity]);

  return null;
};

export const TemperatureHeatmapOverlay: React.FC<TemperatureHeatmapOverlayProps> = (props) => {
  if (!props.slice) return null;
  return <FeatheredRadialThermalOverlay {...props} />;
};

interface TemperatureHeatmapLegendBarProps {
  slice: ThermalMonthSlice | null;
  loading: boolean;
  error: string | null;
  selectedMonth: ThermalMonthSelection;
  onSelectMonth: (month: ThermalMonthSelection) => void;
  opacity: number;
  onChangeOpacity: (opacity: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  unitSystem: UnitSystem;
  spectrumRange?: { minC: number; maxC: number } | null;
}

export const TemperatureHeatmapLegendBar: React.FC<TemperatureHeatmapLegendBarProps> = ({
  slice,
  loading,
  error,
  selectedMonth,
  onSelectMonth,
  opacity,
  onChangeOpacity,
  isPlaying,
  onTogglePlay,
  unitSystem,
  spectrumRange,
}) => {
  const lbl = getUnitLabels(unitSystem);

  // Calibrated annual temperature scale (e.g. 23.8°C – 28.2°C) so the needle glides smoothly across months
  const scaleMinC = spectrumRange
    ? Math.min(spectrumRange.minC, slice?.minTempC ?? spectrumRange.minC)
    : slice
    ? slice.minTempC
    : 23.8;
  const scaleMaxC = spectrumRange
    ? Math.max(spectrumRange.maxC, slice?.maxTempC ?? spectrumRange.maxC)
    : slice
    ? slice.maxTempC
    : 28.2;
  const safeSpan = Math.max(0.6, scaleMaxC - scaleMinC);
  const midTempC = (scaleMinC + scaleMaxC) / 2;

  const needlePct = slice
    ? Math.max(2, Math.min(98, ((slice.siteTempC - scaleMinC) / safeSpan) * 100))
    : 50;

  return (
    <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-[#F7F5F0] dark:bg-[#0D110F] p-4 sm:p-5 space-y-4">
      {/* Top Row: Title, Month Selector & Playback */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#B85D38]/10 dark:bg-[#B85D38]/20 text-[#B85D38] dark:text-[#F09A79] flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate">
              Lapisan Peta Suhu Historis &amp; Urban Heat Island (UHI)
            </p>
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              {slice
                ? `${slice.monthLabel} · Grid observasi ERA5 ±13 km dengan gradasi radial Gaussian lembut`
                : 'Memuat rata-rata suhu historis bulanan sekitar tapak...'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="flex items-center gap-2 text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
            <span className="whitespace-nowrap">Opasitas</span>
            <input
              type="range"
              min={0.3}
              max={0.9}
              step={0.05}
              value={opacity}
              onChange={(e) => onChangeOpacity(Number(e.target.value))}
              aria-label="Opasitas lapisan heatmap suhu"
              className="w-20 cursor-pointer"
            />
            <span className="font-mono-data w-8 text-right">{Math.round(opacity * 100)}%</span>
          </label>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={loading || !slice}
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
              isPlaying
                ? 'border-[#1E5643] bg-[#1E5643] text-white dark:border-[#34D399] dark:bg-[#34D399] dark:text-[#0B1411]'
                : 'border-[#E4DFD5] dark:border-[#2A352F] bg-white dark:bg-[#141A17] hover:border-[#1E5643] dark:hover:border-[#34D399] text-[#171B18] dark:text-[#EEF1EF]'
            }`}
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isPlaying ? 'Jeda' : 'Putar 12 Bln'}</span>
          </button>
        </div>
      </div>

      {/* Month Strip (Annual + Jan–Dec) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => onSelectMonth('annual')}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            selectedMonth === 'annual'
              ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] shadow-xs'
              : 'bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1E5643]/60 hover:text-[#171B18] dark:hover:text-white'
          }`}
        >
          Tahunan
        </button>
        {MONTH_SHORT_ID.map((mLabel, idx) => (
          <button
            key={mLabel}
            type="button"
            onClick={() => onSelectMonth(idx)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedMonth === idx
                ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] shadow-xs'
                : 'bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#242D28] text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1E5643]/60 hover:text-[#171B18] dark:hover:text-white'
            }`}
          >
            {mLabel}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-[#515C55] dark:text-[#A4B0A9] py-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1E5643] dark:text-[#34D399]" />
          <span>Mengambil suhu rata-rata historis 12 bulan untuk 25 titik sekitar tapak...</span>
        </div>
      )}

      {error && !loading && (
        <p className="text-xs text-[#B85D38] dark:text-[#F09A79]">{error}</p>
      )}

      {/* Calibrated Cool-to-Hot Colorbar with Smooth Sliding Active Indicator Needle + UHI Metrics */}
      {slice && !loading && (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            {/* Cool-to-Hot Spectrum Scale + Sliding Active Month Needle */}
            <div className="lg:col-span-6 space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                <span>Sejuk (Vegetasi / Elevasi)</span>
                <span className="font-mono-data text-[#1E5643] dark:text-[#34D399] font-medium">
                  Aktif: {slice.monthLabel} ({toDisplayTemp(slice.siteTempC, unitSystem).toFixed(1)}{' '}
                  {lbl.temp})
                </span>
                <span>Panas (Kantong UHI)</span>
              </div>

              {/* Sliding Indicator Needle Container */}
              <div className="relative pt-5 pb-1">
                {/* Sliding Active Temperature Callout & Needle Marker */}
                <div
                  className="absolute top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none transition-[left] duration-500 ease-out"
                  style={{ left: `${needlePct.toFixed(2)}%` }}
                  aria-hidden="true"
                >
                  <span className="px-1.5 py-0.5 rounded-md bg-[#171B18] dark:bg-[#EEF1EF] text-white dark:text-[#0D110F] font-mono-data text-[10px] font-semibold leading-none shadow-sm whitespace-nowrap">
                    {toDisplayTemp(slice.siteTempC, unitSystem).toFixed(1)}°
                  </span>
                  <span className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[5px] border-t-[#171B18] dark:border-t-[#EEF1EF]" />
                </div>

                {/* Spectrum Gradient Track */}
                <div className="relative h-3 w-full rounded-full border border-[#E4DFD5] dark:border-[#2A352F] shadow-inner overflow-visible">
                  <div
                    className="h-full w-full rounded-full"
                    style={{
                      background:
                        'linear-gradient(90deg, #2563EB 0%, #0EA5A4 22%, #1E926C 44%, #F59E0B 66%, #D96B2B 84%, #C23B2B 100%)',
                    }}
                  />
                  {/* Vertical Needle Stem Crossing the Bar */}
                  <span
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-5 rounded-full bg-white dark:bg-[#0D110F] border-2 border-[#171B18] dark:border-[#EEF1EF] shadow-sm transition-[left] duration-500 ease-out"
                    style={{ left: `${needlePct.toFixed(2)}%` }}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[10.5px] font-mono-data tabular-nums text-[#39433D] dark:text-[#C5D0C9]">
                <span>
                  {toDisplayTemp(scaleMinC, unitSystem).toFixed(1)} {lbl.temp}
                </span>
                <span>
                  {toDisplayTemp(midTempC, unitSystem).toFixed(1)} {lbl.temp}
                </span>
                <span>
                  {toDisplayTemp(scaleMaxC, unitSystem).toFixed(1)} {lbl.temp}
                </span>
              </div>
            </div>

            {/* 3-Column UHI Quantitative Telemetry */}
            <div className="lg:col-span-6 grid grid-cols-3 gap-3 border-t lg:border-t-0 lg:border-l border-[#E4DFD5] dark:border-[#242D28] pt-3 lg:pt-0 lg:pl-5">
              <div>
                <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                  Suhu Historis Tapak
                </p>
                <p className="font-mono-data tabular-nums text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
                  {toDisplayTemp(slice.siteTempC, unitSystem).toFixed(1)} {lbl.temp}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                  Rentang Sekitar (±13 km)
                </p>
                <p className="font-mono-data tabular-nums text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
                  {toDisplayTemp(slice.minTempC, unitSystem).toFixed(1)}–
                  {toDisplayTemp(slice.maxTempC, unitSystem).toFixed(1)}°
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                  Anomali UHI Tapak
                </p>
                <p
                  className={`font-mono-data tabular-nums text-sm font-semibold mt-0.5 ${
                    slice.severity === 'elevated'
                      ? 'text-[#B85D38] dark:text-[#F09A79]'
                      : slice.severity === 'moderate'
                      ? 'text-[#B45309] dark:text-[#FBBF24]'
                      : 'text-[#1E5643] dark:text-[#34D399]'
                  }`}
                >
                  +{toDisplayDeltaT(slice.uhiDeltaC, unitSystem).toFixed(1)} {lbl.deltaT}
                </p>
              </div>
            </div>
          </div>

          <p className="text-[11.5px] leading-relaxed text-[#424D46] dark:text-[#B4C0B9] pt-2.5 border-t border-[#E4DFD5] dark:border-[#202924]">
            <strong
              className={
                slice.severity === 'elevated'
                  ? 'text-[#B85D38] dark:text-[#F09A79]'
                  : slice.severity === 'moderate'
                  ? 'text-[#B45309] dark:text-[#FCD34D]'
                  : 'text-[#1E5643] dark:text-[#6EE7B7]'
              }
            >
              {slice.severityLabel}:
            </strong>{' '}
            {slice.insight}
          </p>
        </div>
      )}
    </div>
  );
};
