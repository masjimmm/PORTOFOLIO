import React, { useMemo, useState } from 'react';
import { DoorOpen, Layers, SlidersHorizontal, Wind } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export type OpeningConfigId = 'louver-135' | 'vented-door' | 'sliding-louver';

interface OpeningOptionSpec {
  id: OpeningConfigId;
  shortTitle: string;
  title: string;
  specBadge: string;
  summary: string;
  humanBenefit: string;
  // Percentage of ambient wind speed achieved inside across heights (mm)
  airspeedProfile: { heightMm: string; heightVal: number; basicPct: number; perfPct: number }[];
  // Thermal comfort hours percentage across time of day
  comfortProfile: { period: string; basicPct: number; perfPct: number }[];
  comfortGainPct: number;
  humanZoneAirspeedPct: number;
}

const OPENING_CONFIGS: OpeningOptionSpec[] = [
  {
    id: 'louver-135',
    shortTitle: 'Louver Rotasi 135°',
    title: 'Jendela / Pintu Louver dengan Rotasi Bukaan hingga 135°',
    specBadge: 'Bukaaan Efektif 92% · Arah Angin Terkendali',
    summary:
      'Kisi louver yang dapat diputar hingga 135° membelokkan aliran udara panas bagian atas menuju zona duduk & berdiri penghuni (600–1.800 mm), sekaligus menangkis tampias hujan tropis.',
    humanBenefit:
      'Mengarahkan angin ke level ketinggian manusia beraktivitas untuk meningkatkan kenyamanan termal.',
    airspeedProfile: [
      { heightMm: '300 mm', heightVal: 300, basicPct: 14, perfPct: 26 },
      { heightMm: '900 mm', heightVal: 900, basicPct: 24, perfPct: 68 },
      { heightMm: '1.200 mm', heightVal: 1200, basicPct: 28, perfPct: 76 },
      { heightMm: '1.800 mm', heightVal: 1800, basicPct: 36, perfPct: 72 },
      { heightMm: '2.400 mm', heightVal: 2400, basicPct: 48, perfPct: 44 },
      { heightMm: '3.000 mm', heightVal: 3000, basicPct: 52, perfPct: 34 },
    ],
    comfortProfile: [
      { period: 'Pagi (07–10)', basicPct: 68, perfPct: 92 },
      { period: 'Siang (10–14)', basicPct: 34, perfPct: 71 },
      { period: 'Sore (14–18)', basicPct: 42, perfPct: 79 },
      { period: 'Malam (18–22)', basicPct: 61, perfPct: 89 },
    ],
    comfortGainPct: 31,
    humanZoneAirspeedPct: 72,
  },
  {
    id: 'vented-door',
    shortTitle: 'Pintu Panel Ventilasi',
    title: 'Pintu Interior dengan Panel Ventilasi Atas & Bawah',
    specBadge: 'Kontinuitas Cross-Ventilation Saat Pintu Tertutup',
    summary:
      'Saat pintu ruangan ditutup untuk privasi akustik, panel ventilasi bawah menarik udara segar sementara panel atas melepas udara hangat melalui efek cerobong (stack effect) ke koridor.',
    humanBenefit:
      'Mengarahkan angin ke level ketinggian manusia beraktivitas untuk meningkatkan kenyamanan termal.',
    airspeedProfile: [
      { heightMm: '300 mm', heightVal: 300, basicPct: 6, perfPct: 38 },
      { heightMm: '900 mm', heightVal: 900, basicPct: 9, perfPct: 56 },
      { heightMm: '1.200 mm', heightVal: 1200, basicPct: 11, perfPct: 61 },
      { heightMm: '1.800 mm', heightVal: 1800, basicPct: 12, perfPct: 54 },
      { heightMm: '2.400 mm', heightVal: 2400, basicPct: 15, perfPct: 49 },
      { heightMm: '3.000 mm', heightVal: 3000, basicPct: 18, perfPct: 42 },
    ],
    comfortProfile: [
      { period: 'Pagi (07–10)', basicPct: 54, perfPct: 84 },
      { period: 'Siang (10–14)', basicPct: 24, perfPct: 59 },
      { period: 'Sore (14–18)', basicPct: 31, perfPct: 67 },
      { period: 'Malam (18–22)', basicPct: 46, perfPct: 81 },
    ],
    comfortGainPct: 34,
    humanZoneAirspeedPct: 57,
  },
  {
    id: 'sliding-louver',
    shortTitle: 'Pintu Geser Berkisi',
    title: 'Pintu Geser dengan Kisi Ventilasi Terintegrasi',
    specBadge: 'Hemat Ruang Ayun · Ventilasi Terproteksi',
    summary:
      'Daun pintu geser dilengkapi kisi vertikal/horizontal akustik yang menjaga bukaan bebas hambatan tanpa memakan ruang sirkulasi, ideal untuk ruang kelas kampus, kantor, dan koridor sempit.',
    humanBenefit:
      'Mengarahkan angin ke level ketinggian manusia beraktivitas untuk meningkatkan kenyamanan termal.',
    airspeedProfile: [
      { heightMm: '300 mm', heightVal: 300, basicPct: 12, perfPct: 30 },
      { heightMm: '900 mm', heightVal: 900, basicPct: 21, perfPct: 62 },
      { heightMm: '1.200 mm', heightVal: 1200, basicPct: 25, perfPct: 69 },
      { heightMm: '1.800 mm', heightVal: 1800, basicPct: 29, perfPct: 64 },
      { heightMm: '2.400 mm', heightVal: 2400, basicPct: 38, perfPct: 47 },
      { heightMm: '3.000 mm', heightVal: 3000, basicPct: 41, perfPct: 36 },
    ],
    comfortProfile: [
      { period: 'Pagi (07–10)', basicPct: 62, perfPct: 88 },
      { period: 'Siang (10–14)', basicPct: 31, perfPct: 66 },
      { period: 'Sore (14–18)', basicPct: 38, perfPct: 74 },
      { period: 'Malam (18–22)', basicPct: 55, perfPct: 85 },
    ],
    comfortGainPct: 29,
    humanZoneAirspeedPct: 65,
  },
];

export const OpeningVentilationSimulator: React.FC = () => {
  const [selectedId, setSelectedId] = useState<OpeningConfigId>('louver-135');
  const [louverAngleDeg, setLouverAngleDeg] = useState<number>(115);

  const activeSpec = useMemo(
    () => OPENING_CONFIGS.find((c) => c.id === selectedId) || OPENING_CONFIGS[0],
    [selectedId]
  );

  // Dynamically modulate louver-135 performance curve when user slides angle (30° - 135°)
  const dynamicAirspeed = useMemo(() => {
    if (selectedId !== 'louver-135') return activeSpec.airspeedProfile;
    const angleFactor = 0.55 + (Math.min(135, Math.max(30, louverAngleDeg)) / 135) * 0.45;
    return activeSpec.airspeedProfile.map((pt) => ({
      ...pt,
      perfPct: Math.min(92, Math.round(pt.perfPct * angleFactor)),
    }));
  }, [activeSpec, selectedId, louverAngleDeg]);

  const dynamicComfort = useMemo(() => {
    if (selectedId !== 'louver-135') return activeSpec.comfortProfile;
    const angleFactor = 0.72 + (Math.min(135, Math.max(30, louverAngleDeg)) / 135) * 0.28;
    return activeSpec.comfortProfile.map((pt) => ({
      ...pt,
      perfPct: Math.min(96, Math.round(pt.perfPct * angleFactor)),
    }));
  }, [activeSpec, selectedId, louverAngleDeg]);

  const avgBasicComfort = Math.round(
    dynamicComfort.reduce((s, x) => s + x.basicPct, 0) / dynamicComfort.length
  );
  const avgPerfComfort = Math.round(
    dynamicComfort.reduce((s, x) => s + x.perfPct, 0) / dynamicComfort.length
  );

  return (
    <div className="rounded-2xl ios-glass-card p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E4DFD5] dark:border-[#24302A]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono-data uppercase tracking-[0.14em] text-[#1E5643] dark:text-[#34D399]">
            <Wind className="w-3.5 h-3.5" />
            <span>Simulasi Bukaan Berbasis Kinerja · Ventilasi &amp; Kenyamanan Termal</span>
          </div>
          <h3 className="text-lg sm:text-xl font-serif-editorial font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Perbandingan Konfigurasi Bukaan: Basic vs Performance Design
          </h3>
          <p className="text-xs text-[#647068] dark:text-[#96A39B] max-w-3xl leading-relaxed">
            <strong>{activeSpec.humanBenefit}</strong> Bandingkan kecepatan angin dalam ruang pada ketinggian 0–3.000 mm serta durasi kenyamanan termal harian.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono-data tabular-nums">
          <div className="px-3 py-2 rounded-xl bg-[#EDF6F2] dark:bg-[#152821] border border-[#C6E1D5] dark:border-[#244739]">
            <span className="block text-[10px] text-[#515C55] dark:text-[#96A39B]">
              Zona Aktivitas (600–1.800 mm)
            </span>
            <span className="text-sm font-bold text-[#1E5643] dark:text-[#34D399]">
              {dynamicAirspeed[2].perfPct}% Airspeed
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#24302A]">
            <span className="block text-[10px] text-[#515C55] dark:text-[#96A39B]">
              Kenyamanan Termal
            </span>
            <span className="text-sm font-bold text-[#0E7490] dark:text-[#38BDF8]">
              {avgBasicComfort}% → {avgPerfComfort}%
            </span>
          </div>
        </div>
      </div>

      {/* 3 Performance-Based Opening Configuration Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {OPENING_CONFIGS.map((cfg, idx) => {
          const isSelected = cfg.id === selectedId;
          const Icon = idx === 0 ? SlidersHorizontal : idx === 1 ? DoorOpen : Layers;
          return (
            <button
              key={cfg.id}
              type="button"
              onClick={() => setSelectedId(cfg.id)}
              className={`text-left rounded-xl border p-4 space-y-2 transition-all cursor-pointer ${
                isSelected
                  ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF6F2]/85 dark:bg-[#152821]/85 shadow-sm'
                  : 'border-[#E4DFD5] dark:border-[#24302A] bg-white/75 dark:bg-[#141A17]/75 hover:border-[#1E5643]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  <Icon className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                  <span>{cfg.shortTitle}</span>
                </span>
                <span className="font-mono-data text-[10px] font-semibold text-[#1E5643] dark:text-[#6EE7B7]">
                  +{cfg.comfortGainPct}%
                </span>
              </div>
              <p className="text-[11px] font-mono-data text-[#0E7490] dark:text-[#38BDF8]">
                {cfg.specBadge}
              </p>
              <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9] leading-relaxed">
                {cfg.summary}
              </p>
            </button>
          );
        })}
      </div>

      {/* Interactive Louver Rotation Slider when Louver 135° is Active */}
      {selectedId === 'louver-135' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#24302A]">
          <div className="space-y-0.5">
            <label
              htmlFor="louver-rotation-slider"
              className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]"
            >
              Sudut Rotasi Bukaan Louver (30° – 135°)
            </label>
            <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Geser rotasi kisi untuk mengamati perubahan kecepatan angin pada zona aktivitas manusia (600–1.800 mm).
            </p>
          </div>
          <div className="flex items-center gap-3 min-w-[220px]">
            <input
              id="louver-rotation-slider"
              type="range"
              min={30}
              max={135}
              step={5}
              value={louverAngleDeg}
              onChange={(e) => setLouverAngleDeg(Number(e.target.value))}
              className="flex-1 cursor-pointer"
            />
            <span className="font-mono-data text-xs font-bold text-[#1E5643] dark:text-[#34D399] w-10 text-right">
              {louverAngleDeg}°
            </span>
          </div>
        </div>
      )}

      {/* Dual Comparative Recharts Bar Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Percentage Indoor Airspeed by Height (0 - 3.000 mm) */}
        <div className="rounded-xl border border-[#E4DFD5] dark:border-[#24302A] bg-white/85 dark:bg-[#141A17]/85 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              1. Percentage Indoor Airspeed (0 – 3.000 mm)
            </span>
            <span className="font-mono-data text-[10px] text-[#1E5643] dark:text-[#34D399]">
              Zona Manusia: 900–1.800 mm
            </span>
          </div>
          <div className="w-full h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dynamicAirspeed} margin={{ top: 10, right: 12, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DFD5" vertical={false} />
                <ReferenceArea
                  x1="900 mm"
                  x2="1.800 mm"
                  fill="#1E5643"
                  fillOpacity={0.07}
                />
                <XAxis
                  dataKey="heightMm"
                  tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                  axisLine={{ stroke: '#DFDDD6' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value, name) => [`${value ?? 0}%`, String(name ?? '')]}
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#D8D5CD',
                    fontSize: '11px',
                    fontFamily: 'JetBrains Mono',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="basicPct"
                  name="Basic (Konvensional)"
                  fill="#B85D38"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="perfPct"
                  name="Performance Design"
                  fill="#1E5643"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Thermal Comfort Period (%) */}
        <div className="rounded-xl border border-[#E4DFD5] dark:border-[#24302A] bg-white/85 dark:bg-[#141A17]/85 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              2. Thermal Comfort Period (%) Sepanjang Hari
            </span>
            <span className="font-mono-data text-[10px] text-[#0E7490] dark:text-[#38BDF8]">
              Rata-rata +{avgPerfComfort - avgBasicComfort}% jam nyaman
            </span>
          </div>
          <div className="w-full h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dynamicComfort} margin={{ top: 10, right: 12, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DFD5" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                  axisLine={{ stroke: '#DFDDD6' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value, name) => [`${value ?? 0}%`, String(name ?? '')]}
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#D8D5CD',
                    fontSize: '11px',
                    fontFamily: 'JetBrains Mono',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="basicPct"
                  name="Basic (Konvensional)"
                  fill="#B85D38"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="perfPct"
                  name="Performance Design"
                  fill="#0E7490"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
