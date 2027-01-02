import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Map as MapIcon,
  Moon,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import type { PortfolioProject } from '../data/sniData';
import { ImageLoadingSkeleton, LoadingImage } from './LoadingImage';

/**
 * Peta Karya isometrik — pintu masuk visual ke proyek arsitektur Jimmy.
 *
 * Konsepnya masterplan ilustratif: setiap proyek tampil sebagai bangunan
 * isometrik berlabel singkat yang bisa diklik. Klik memfokuskan peta ke
 * bangunan itu dan membuka panel berisi foto asli proyek (input Jimmy
 * sendiri), metadata, dan tombol ke detail/board yang sudah ada.
 *
 * Kejujuran aset: bangunan di peta dan model Whole/Exploded/Plan/Section
 * adalah ilustrasi konsep generik, BUKAN render, denah, atau potongan
 * proyek tertentu — labelnya dinyatakan jelas di panel. Foto di panel
 * selalu foto asli proyek; proyek 0 foto tampil teks saja tanpa dummy.
 */

type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';
type ModelMode = 'whole' | 'exploded' | 'plan' | 'section';

interface PortfolioIsoMapProps {
  projects: PortfolioProject[];
  lang: 'id' | 'en';
  imagesPending: boolean;
  /** URL foto asli ter-resolve untuk satu slide galeri ('' bila tidak ada). */
  resolvePhoto: (project: PortfolioProject, slideId: string, url: string) => string;
  onOpenDetail: (projectId: number) => void;
}

const TIME_OPTIONS: { id: TimeOfDay; idLabel: string; enLabel: string; Icon: typeof Sun }[] = [
  { id: 'morning', idLabel: 'Pagi', enLabel: 'Morning', Icon: Sunrise },
  { id: 'day', idLabel: 'Siang', enLabel: 'Day', Icon: Sun },
  { id: 'evening', idLabel: 'Sore', enLabel: 'Evening', Icon: Sunset },
  { id: 'night', idLabel: 'Malam', enLabel: 'Night', Icon: Moon },
];

const MODEL_OPTIONS: { id: ModelMode; label: string }[] = [
  { id: 'whole', label: 'Whole' },
  { id: 'exploded', label: 'Exploded' },
  { id: 'plan', label: 'Plan' },
  { id: 'section', label: 'Section' },
];

/** Palet suasana peta: langit, tanah, jalan, air, cahaya jendela. */
const TIME_PALETTES: Record<
  TimeOfDay,
  { sky: [string, string]; ground: string; groundEdge: string; road: string; water: string; park: string; lit: boolean; dim: number }
> = {
  morning: {
    sky: ['#F7E3C3', '#FDF6E9'],
    ground: '#EFE6D2',
    groundEdge: '#D8C9A8',
    road: '#D9CFBB',
    water: '#A8CBD8',
    park: '#B9D3B0',
    lit: false,
    dim: 0,
  },
  day: {
    sky: ['#DCEEF5', '#FDF6E9'],
    ground: '#F3EBD8',
    groundEdge: '#DCCCA9',
    road: '#DED2BC',
    water: '#9CC8DC',
    park: '#A9CCA0',
    lit: false,
    dim: 0,
  },
  evening: {
    sky: ['#F2B183', '#FBE3C8'],
    ground: '#EBDCC0',
    groundEdge: '#CDB28C',
    road: '#D5BE9C',
    water: '#8FB4C9',
    park: '#9DBB92',
    lit: true,
    dim: 0.08,
  },
  night: {
    sky: ['#0E1E33', '#1B3350'],
    ground: '#22364F',
    groundEdge: '#16263C',
    road: '#2C435F',
    water: '#1D3A57',
    park: '#274435',
    lit: true,
    dim: 0.28,
  },
};

/** Warna bangunan pastel per kategori (ilustratif, bukan warna proyek). */
const CATEGORY_COLORS: Record<string, { top: string; left: string; right: string; roof: string }> = {
  Pendidikan: { top: '#F6E7C8', left: '#E8CF9E', right: '#D9B878', roof: '#B85D38' },
  Publik: { top: '#DCE9E2', left: '#B9D2C4', right: '#93B7A4', roof: '#1E5643' },
  Komersial: { top: '#F9DFD2', left: '#F0C3AC', right: '#E2A182', roof: '#8C4A2F' },
  Hunian: { top: '#FBEED3', left: '#F3D9A7', right: '#E6BE7C', roof: '#A66A35' },
  Interior: { top: '#E7DEF2', left: '#CDBEE4', right: '#AE97CF', roof: '#5B4A7A' },
  Masterplan: { top: '#D8EAD8', left: '#AFD3AF', right: '#86B586', roof: '#2F6B4F' },
  Peribadatan: { top: '#E3EDF5', left: '#BFD4E6', right: '#97B8D4', roof: '#33526E' },
  Industri: { top: '#E8E2D6', left: '#CFC4AE', right: '#B3A284', roof: '#5C5342' },
};
const FALLBACK_COLORS = { top: '#F3EBD8', left: '#E0D2B4', right: '#C6AF85', roof: '#7A6238' };

function colorsFor(category: string) {
  return CATEGORY_COLORS[category.trim()] || FALLBACK_COLORS;
}

/** Tinggi ilustratif dari kategori + variasi deterministik per id. */
function heightFor(project: PortfolioProject): number {
  const base: Record<string, number> = {
    Pendidikan: 64,
    Publik: 52,
    Komersial: 72,
    Hunian: 44,
    Interior: 34,
    Masterplan: 40,
    Peribadatan: 58,
    Industri: 48,
  };
  const b = base[project.category.trim()] ?? 50;
  return b + ((project.id * 13) % 22);
}

function shortLabel(title: string): string {
  const clean = title.replace(/\s+/g, ' ').trim();
  return clean.length > 18 ? `${clean.slice(0, 17).trimEnd()}…` : clean;
}

interface Slot {
  x: number;
  y: number;
}

/**
 * Tata letak masterplan: kisi isometrik 6 kolom. Urutan mengikuti urutan
 * proyek yang tampil (filter/pencarian ikut mengubah isi peta).
 */
function slotFor(index: number): Slot {
  const cols = 6;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: 560 + (col - row - 1) * 94,
    y: 175 + (col + row) * 47,
  };
}

const IsoBuilding: React.FC<{
  project: PortfolioProject;
  slot: Slot;
  selected: boolean;
  dimmed: boolean;
  lit: boolean;
  onSelect: () => void;
}> = ({ project, slot, selected, dimmed, lit, onSelect }) => {
  const c = colorsFor(project.category);
  const h = heightFor(project);
  const w = 46; // setengah lebar tapak isometrik
  const d = 23; // setengah kedalaman tapak
  const { x, y } = slot;
  const topY = y - h;
  const label = shortLabel(project.title);
  const labelW = Math.max(56, label.length * 6.4 + 16);

  // Jendela kecil deterministik di dua sisi fasad.
  const windows: { wx: number; wy: number; side: 'l' | 'r' }[] = [];
  const rows = Math.max(2, Math.floor(h / 22));
  for (let r = 0; r < rows; r += 1) {
    for (let s = 0; s < 3; s += 1) {
      if ((project.id + r * 3 + s) % 4 === 0) continue;
      windows.push({ wx: s, wy: r, side: 'l' });
      if ((project.id + r + s * 2) % 3 !== 0) windows.push({ wx: s, wy: r, side: 'r' });
    }
  }

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${project.title}, ${project.location}`}
      aria-pressed={selected}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      style={{
        cursor: 'pointer',
        opacity: dimmed ? 0.22 : 1,
        transition: 'opacity 500ms ease',
        outline: 'none',
      }}
      className="iso-building"
    >
      {/* bayangan tapak */}
      <polygon
        points={`${x - w - 8},${y + 4} ${x},${y + d + 8} ${x + w + 8},${y + 4} ${x},${y - d + 4}`}
        fill="rgba(20,35,55,0.16)"
      />
      {/* sisi kiri & kanan */}
      <polygon points={`${x - w},${topY} ${x},${topY + d} ${x},${y + d} ${x - w},${y}`} fill={c.left} />
      <polygon points={`${x + w},${topY} ${x},${topY + d} ${x},${y + d} ${x + w},${y}`} fill={c.right} />
      {/* atap */}
      <polygon
        points={`${x - w},${topY} ${x},${topY - d} ${x + w},${topY} ${x},${topY + d}`}
        fill={c.top}
        stroke={selected ? '#C9A24B' : 'rgba(20,35,55,0.18)'}
        strokeWidth={selected ? 2.5 : 1}
      />
      <polygon
        points={`${x - w * 0.55},${topY} ${x},${topY - d * 0.55} ${x + w * 0.55},${topY} ${x},${topY + d * 0.55}`}
        fill={c.roof}
        opacity={0.85}
      />
      {/* jendela */}
      {windows.map((win, i) => {
        const t = (win.wx + 0.5) / 3;
        const wy = topY + d + 10 + win.wy * 20;
        const wx = win.side === 'l' ? x - w + t * w : x + t * w;
        const skewY = win.side === 'l' ? t * d : d - t * d;
        return (
          <rect
            key={i}
            x={wx - 3}
            y={wy - d + skewY - 4}
            width={6}
            height={8}
            rx={1}
            fill={lit ? '#FFD98A' : 'rgba(23,45,70,0.45)'}
          />
        );
      })}
      {/* pin emas saat terpilih */}
      {selected && (
        <g>
          <line x1={x} y1={topY - d - 4} x2={x} y2={topY - d - 26} stroke="#C9A24B" strokeWidth={2} />
          <circle cx={x} cy={topY - d - 30} r={5} fill="#C9A24B" stroke="#FFF7E0" strokeWidth={1.5} />
        </g>
      )}
      {/* label singkat */}
      <g transform={`translate(${x - labelW / 2}, ${y + d + 8})`}>
        <rect
          width={labelW}
          height={19}
          rx={9.5}
          fill={selected ? '#12263F' : 'rgba(255,251,240,0.92)'}
          stroke={selected ? '#C9A24B' : 'rgba(20,35,55,0.16)'}
        />
        <text
          x={labelW / 2}
          y={13}
          textAnchor="middle"
          fontSize={10.5}
          fontWeight={selected ? 700 : 600}
          fill={selected ? '#F7EBC8' : '#22364F'}
        >
          {label}
        </text>
      </g>
    </g>
  );
};

/** Model konsep generik untuk Whole/Exploded/Plan/Section (berlabel ilustratif). */
const ConceptModel: React.FC<{ mode: ModelMode; spacing: number; category: string }> = ({
  mode,
  spacing,
  category,
}) => {
  const c = colorsFor(category);
  if (mode === 'plan') {
    // Denah konsep generik: grid ruang berlabel umum, bukan denah proyek.
    const rooms = [
      { x: 30, y: 30, w: 110, h: 70, label: 'Ruang utama' },
      { x: 140, y: 30, w: 80, h: 70, label: 'Sirkulasi' },
      { x: 220, y: 30, w: 90, h: 70, label: 'Servis' },
      { x: 30, y: 100, w: 80, h: 60, label: 'Teras' },
      { x: 110, y: 100, w: 110, h: 60, label: 'Ruang bersama' },
      { x: 220, y: 100, w: 90, h: 60, label: 'Utilitas' },
    ];
    return (
      <svg viewBox="0 0 340 190" className="h-full w-full" role="img" aria-label="Ilustrasi konsep denah">
        <rect x={18} y={18} width={304} height={154} fill="#FFFDF6" stroke="#22364F" strokeWidth={2} />
        {rooms.map((r) => (
          <g key={r.label}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={c.top} stroke="#22364F" strokeWidth={1} />
            <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 4} textAnchor="middle" fontSize={10} fill="#22364F">
              {r.label}
            </text>
          </g>
        ))}
        <line x1={18} y1={182} x2={322} y2={182} stroke="#C9A24B" strokeWidth={1.5} />
        <text x={170} y={176} textAnchor="middle" fontSize={9} fill="#7A6238">
          grid konsep
        </text>
      </svg>
    );
  }
  if (mode === 'section') {
    // Potongan konsep generik: lapisan lantai + atap + tanah.
    const floors = [0, 1, 2];
    return (
      <svg viewBox="0 0 340 190" className="h-full w-full" role="img" aria-label="Ilustrasi konsep potongan">
        <rect x={20} y={158} width={300} height={10} fill="#8A7A5C" />
        {floors.map((f) => (
          <g key={f}>
            <rect x={70} y={118 - f * 38} width={200} height={34} fill={f % 2 ? c.left : c.top} stroke="#22364F" />
            <rect x={92} y={126 - f * 38} width={26} height={18} fill="rgba(23,45,70,0.4)" />
            <rect x={150} y={126 - f * 38} width={26} height={18} fill="rgba(23,45,70,0.4)" />
            <rect x={208} y={126 - f * 38} width={26} height={18} fill="rgba(23,45,70,0.4)" />
            <text x={282} y={138 - f * 38} fontSize={9} fill="#22364F">
              L{f + 1}
            </text>
          </g>
        ))}
        <polygon points="58,42 170,14 282,42" fill={c.roof} stroke="#22364F" />
        <circle cx={300} cy={30} r={12} fill="#F2C14E" opacity={0.9} />
        <line x1={40} y1={158} x2={40} y2={42} stroke="#C9A24B" strokeDasharray="4 3" />
      </svg>
    );
  }
  // Whole / Exploded: tumpukan lapisan isometrik; exploded mengangkat lapisan.
  const lift = mode === 'exploded' ? spacing : 0;
  const layers = [
    { label: 'Podium', dy: 0, fill: c.right, w: 92 },
    { label: 'Lantai', dy: -lift, fill: c.left, w: 80 },
    { label: 'Lantai', dy: -lift * 2, fill: c.top, w: 80 },
    { label: 'Atap', dy: -lift * 3, fill: c.roof, w: 86 },
  ];
  const cx = 150;
  const baseY = 168;
  const lh = 26;
  return (
    <svg viewBox="0 0 340 190" className="h-full w-full" role="img" aria-label="Ilustrasi konsep model bangunan">
      {layers.map((layer, i) => {
        const y = baseY - i * lh + layer.dy;
        const w = layer.w;
        const d = w / 2;
        return (
          <g key={i} style={{ transition: 'transform 450ms ease' }}>
            <polygon
              points={`${cx - w},${y - lh} ${cx},${y - lh + d / 2} ${cx},${y + d / 2} ${cx - w},${y}`}
              fill={layer.fill}
              stroke="rgba(20,35,55,0.25)"
            />
            <polygon
              points={`${cx + w},${y - lh} ${cx},${y - lh + d / 2} ${cx},${y + d / 2} ${cx + w},${y}`}
              fill={layer.fill}
              opacity={0.78}
              stroke="rgba(20,35,55,0.25)"
            />
            <polygon
              points={`${cx - w},${y - lh} ${cx},${y - lh - d / 2} ${cx + w},${y - lh} ${cx},${y - lh + d / 2}`}
              fill={layer.fill}
              stroke="rgba(20,35,55,0.3)"
            />
            {mode === 'exploded' && (
              <text x={cx + w + 14} y={y - lh / 2 + 3} fontSize={10} fill="#22364F">
                {layer.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export const PortfolioIsoMap: React.FC<PortfolioIsoMapProps> = ({
  projects,
  lang,
  imagesPending,
  resolvePhoto,
  onOpenDetail,
}) => {
  const isEn = lang === 'en';
  const [time, setTime] = useState<TimeOfDay>('day');
  const [mode, setMode] = useState<ModelMode>('whole');
  const [spacing, setSpacing] = useState(16);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const palette = TIME_PALETTES[time];
  const selected = useMemo(
    () => projects.find((p) => p.id === selectedId) || null,
    [projects, selectedId]
  );
  const selectedIndex = selected ? projects.indexOf(selected) : -1;

  // Filter/pencarian berubah: pilihan yang tidak lagi tampil dilepas.
  useEffect(() => {
    if (selectedId !== null && !projects.some((p) => p.id === selectedId)) {
      setSelectedId(null);
    }
  }, [projects, selectedId]);

  useEffect(() => {
    setPhotoIdx(0);
  }, [selectedId]);

  const photos = useMemo(() => {
    if (!selected) return [];
    const urls = (selected.gallery || [])
      .map((g) => resolvePhoto(selected, g.id, g.url))
      .filter(Boolean);
    if (urls.length === 0 && selected.image) {
      const cover = resolvePhoto(selected, `cover-${selected.id}`, selected.image);
      if (cover) urls.push(cover);
    }
    return urls;
  }, [selected, resolvePhoto]);

  const selectProject = (id: number) => {
    setSelectedId(id);
    // Di HP panel ada di bawah peta: gulir halus agar langsung terlihat.
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.setTimeout(() => {
        panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 80);
    }
  };

  // Zoom fokus: skala + geser agar bangunan terpilih ke tengah kiri peta.
  const focusTransform = useMemo(() => {
    if (!selected || selectedIndex < 0) return 'translate(0px, 0px) scale(1)';
    const slot = slotFor(selectedIndex);
    const scale = 1.55;
    const tx = 430 - slot.x * scale;
    const ty = 330 - (slot.y - heightFor(selected) / 2) * scale;
    return `translate(${tx}px, ${ty}px) scale(${scale})`;
  }, [selected, selectedIndex]);

  const scrollToGrid = () => {
    document
      .getElementById('portfolio-grid-anchor')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-[#22364F]/15 bg-[#12263F] shadow-sm">
      {/* Navigasi pill melayang di area peta */}
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3 sm:px-4">
        <div className="inline-flex items-center gap-1 rounded-full bg-white/10 p-1 text-xs font-semibold text-[#F7EBC8]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9A24B] px-3 py-1.5 text-[#12263F]">
            <MapIcon className="h-3.5 w-3.5" />
            {isEn ? 'Project Map' : 'Peta Karya'}
          </span>
          <button
            type="button"
            onClick={scrollToGrid}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors hover:bg-white/10"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            {isEn ? 'List' : 'Daftar'}
          </button>
          <span className="px-2 font-mono-data text-[11px] text-[#F7EBC8]/80">
            {projects.length} {isEn ? 'projects' : 'proyek'}
          </span>
        </div>

        {/* Pemilih suasana */}
        <div
          className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/10 p-1"
          role="group"
          aria-label={isEn ? 'Map mood' : 'Suasana peta'}
        >
          {TIME_OPTIONS.map(({ id, idLabel, enLabel, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTime(id)}
              aria-pressed={time === id}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                time === id ? 'bg-[#F7EBC8] text-[#12263F]' : 'text-[#F7EBC8]/85 hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isEn ? enLabel : idLabel}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Kanvas peta */}
        <div className="relative min-w-0">
          <svg
            viewBox="0 0 1200 720"
            className="block h-auto w-full"
            role="group"
            aria-label={isEn ? 'Isometric map of projects' : 'Peta isometrik proyek'}
            onClick={() => setSelectedId(null)}
          >
            <defs>
              <linearGradient id="iso-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.sky[0]} />
                <stop offset="100%" stopColor={palette.sky[1]} />
              </linearGradient>
            </defs>
            <rect x={0} y={0} width={1200} height={720} fill="url(#iso-sky)" />
            {time === 'night' ? (
              <g fill="#F7EBC8">
                <circle cx={1080} cy={70} r={22} opacity={0.95} />
                <circle cx={1070} cy={62} r={18} fill={palette.sky[0]} />
                {[
                  [120, 60], [300, 40], [520, 70], [760, 45], [940, 90], [180, 120], [660, 110],
                ].map(([sx, sy], i) => (
                  <circle key={i} cx={sx} cy={sy} r={2} opacity={0.8} />
                ))}
              </g>
            ) : (
              <circle
                cx={time === 'morning' ? 150 : time === 'evening' ? 1050 : 1080}
                cy={time === 'day' ? 70 : 120}
                r={30}
                fill={time === 'day' ? '#F6D365' : '#F2A65A'}
                opacity={0.9}
              />
            )}

            <g
              style={{
                transform: focusTransform,
                transformOrigin: '0 0',
                transition: 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* tanah masterplan */}
              <polygon
                points="560,30 1120,310 560,680 0,310"
                fill={palette.ground}
                stroke={palette.groundEdge}
                strokeWidth={3}
              />
              {/* sungai pesisir */}
              <path
                d="M 50 430 Q 300 520 520 600 T 1150 470 L 1150 560 Q 850 680 600 690 Q 300 640 50 520 Z"
                fill={palette.water}
                opacity={0.75}
              />
              {/* jalan grid */}
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <line
                  key={`r${i}`}
                  x1={560 + (i - 2.5) * 94 - 240}
                  y1={175 + (i - 2.5) * 47 + 300}
                  x2={560 + (i - 2.5) * 94 + 240}
                  y2={175 + (i - 2.5) * 47 - 60}
                  stroke={palette.road}
                  strokeWidth={14}
                  opacity={0.8}
                />
              ))}
              {[0, 1, 2, 3].map((i) => (
                <line
                  key={`c${i}`}
                  x1={560 - (i - 1.5) * 94 - 320}
                  y1={175 + (i - 1.5) * 47 + 160}
                  x2={560 - (i - 1.5) * 94 + 320}
                  y2={175 + (i - 1.5) * 47 + 480}
                  stroke={palette.road}
                  strokeWidth={14}
                  opacity={0.8}
                />
              ))}
              {/* taman */}
              {[
                [250, 300], [950, 260], [820, 520], [330, 520], [600, 120],
              ].map(([px, py], i) => (
                <g key={i}>
                  <polygon
                    points={`${px - 52},${py} ${px},${py - 26} ${px + 52},${py} ${px},${py + 26}`}
                    fill={palette.park}
                    opacity={0.85}
                  />
                  <circle cx={px - 16} cy={py - 12} r={11} fill={palette.park} />
                  <circle cx={px + 14} cy={py - 16} r={13} fill={palette.park} />
                </g>
              ))}

              {projects.map((project, idx) => (
                <IsoBuilding
                  key={project.id}
                  project={project}
                  slot={slotFor(idx)}
                  selected={selectedId === project.id}
                  dimmed={selectedId !== null && selectedId !== project.id}
                  lit={palette.lit}
                  onSelect={() => selectProject(project.id)}
                />
              ))}
              {/* Label di lapisan teratas agar tidak tertutup bangunan depan */}
              {projects.map((project, idx) => {
                const slot = slotFor(idx);
                const label = shortLabel(project.title);
                const labelW = Math.max(56, label.length * 6.4 + 16);
                const isSel = selectedId === project.id;
                return (
                  <g
                    key={`label-${project.id}`}
                    transform={`translate(${slot.x - labelW / 2}, ${slot.y + 31})`}
                    pointerEvents="none"
                    style={{
                      opacity: selectedId !== null && !isSel ? 0.25 : 1,
                      transition: 'opacity 500ms ease',
                    }}
                  >
                    <rect
                      width={labelW}
                      height={19}
                      rx={9.5}
                      fill={isSel ? '#12263F' : 'rgba(255,251,240,0.94)'}
                      stroke={isSel ? '#C9A24B' : 'rgba(20,35,55,0.16)'}
                    />
                    <text
                      x={labelW / 2}
                      y={13}
                      textAnchor="middle"
                      fontSize={10.5}
                      fontWeight={isSel ? 700 : 600}
                      fill={isSel ? '#F7EBC8' : '#22364F'}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </g>

            {palette.dim > 0 && (
              <rect x={0} y={0} width={1200} height={720} fill="#0B1B30" opacity={palette.dim} pointerEvents="none" />
            )}
          </svg>

          {!selected && (
            <p className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[92%] -translate-x-1/2 rounded-full bg-[#12263F]/85 px-4 py-2 text-center text-[11px] font-medium text-[#F7EBC8]">
              {isEn
                ? 'Tap a building to open its project'
                : 'Ketuk bangunan untuk membuka proyeknya'}
            </p>
          )}
        </div>

        {/* Panel detail / panduan */}
        <div
          ref={panelRef}
          className="min-w-0 border-t border-white/10 bg-[#FFF9EC] p-4 text-[#22364F] sm:p-5 lg:border-l lg:border-t-0"
        >
          {selected ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#22364F]/20 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-[#22364F] hover:text-[#F7EBC8]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {isEn ? 'Back to map' : 'Kembali ke peta'}
              </button>

              {/* Foto asli proyek */}
              {photos.length > 0 ? (
                <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-[#E9DFC8]">
                  <LoadingImage
                    key={photos[photoIdx]}
                    src={photos[photoIdx]}
                    alt={selected.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  {photos.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label={isEn ? 'Previous photo' : 'Foto sebelumnya'}
                        onClick={() => setPhotoIdx((v) => (v - 1 + photos.length) % photos.length)}
                        className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#12263F]/75 text-white"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={isEn ? 'Next photo' : 'Foto berikutnya'}
                        onClick={() => setPhotoIdx((v) => (v + 1) % photos.length)}
                        className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#12263F]/75 text-white"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <span className="absolute bottom-2 right-2 rounded-full bg-[#12263F]/75 px-2 py-0.5 font-mono-data text-[10px] text-white">
                        {photoIdx + 1}/{photos.length}
                      </span>
                    </>
                  )}
                </div>
              ) : imagesPending ? (
                <div className="relative aspect-[16/10] overflow-hidden rounded-2xl">
                  <ImageLoadingSkeleton />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <h2 className="font-serif-display text-2xl font-semibold leading-tight">
                  {selected.title}
                </h2>
                <p className="text-xs font-medium text-[#5C6B7A]">
                  {selected.location} · {selected.year}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[selected.category, selected.status].filter(Boolean).map((chip) => (
                    <span
                      key={chip}
                      className="rounded-full bg-[#12263F] px-2.5 py-1 text-[10.5px] font-semibold text-[#F7EBC8]"
                    >
                      {chip}
                    </span>
                  ))}
                  {selected.tools && (
                    <span className="rounded-full border border-[#C9A24B] px-2.5 py-1 text-[10.5px] font-semibold text-[#7A6238]">
                      {selected.tools}
                    </span>
                  )}
                </div>
              </div>

              {selected.desc && (
                <p className="text-justify text-sm leading-relaxed text-[#3D4E63]">
                  {selected.desc}
                </p>
              )}

              {/* Kontrol model konsep */}
              <div className="space-y-2.5 rounded-2xl border border-[#22364F]/12 bg-white/70 p-3">
                <div
                  className="flex flex-wrap gap-1"
                  role="group"
                  aria-label={isEn ? 'Concept model view' : 'Tampilan model konsep'}
                >
                  {MODEL_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMode(opt.id)}
                      aria-pressed={mode === opt.id}
                      className={`cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                        mode === opt.id
                          ? 'bg-[#12263F] text-[#F7EBC8]'
                          : 'bg-[#EFE6D2] text-[#22364F] hover:bg-[#E4D6B8]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="aspect-[340/190] w-full">
                  <ConceptModel mode={mode} spacing={spacing} category={selected.category} />
                </div>
                {mode === 'exploded' && (
                  <label className="flex items-center gap-3 text-[11px] font-semibold">
                    <span className="shrink-0">Layer spacing</span>
                    <input
                      type="range"
                      min={4}
                      max={30}
                      step={1}
                      value={spacing}
                      onChange={(e) => setSpacing(Number(e.target.value))}
                      aria-label="Layer spacing"
                      className="w-full accent-[#C9A24B]"
                    />
                  </label>
                )}
                <p className="text-[10.5px] leading-snug text-[#7A8694]">
                  {isEn
                    ? 'Illustrative concept model — not this project’s plan or section.'
                    : 'Model konsep ilustratif — bukan denah/potongan proyek ini.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onOpenDetail(selected.id)}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#C9A24B] px-4 py-3 text-sm font-bold text-[#12263F] transition-colors hover:bg-[#B8913C]"
              >
                {isEn ? 'Open board' : 'Buka detail'}
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-center space-y-3 py-2">
              <h2 className="font-serif-display text-2xl font-semibold leading-tight">
                {isEn ? 'Architecture, on one map' : 'Arsitektur dalam satu peta'}
              </h2>
              <p className="text-sm leading-relaxed text-[#3D4E63]">
                {isEn
                  ? `${projects.length} building works as an illustrated masterplan. Tap a labelled building to zoom in, see its real photos, and open the full board.`
                  : `${projects.length} karya bangunan dalam masterplan ilustratif. Ketuk bangunan berlabel untuk zoom, melihat foto aslinya, dan membuka detail lengkap.`}
              </p>
              <button
                type="button"
                onClick={scrollToGrid}
                className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-full border border-[#22364F]/25 px-4 py-2 text-xs font-semibold transition-colors hover:bg-[#12263F] hover:text-[#F7EBC8]"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                {isEn ? 'Browse the list' : 'Lihat daftar proyek'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
