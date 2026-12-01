import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';

export interface DaylightGridCell {
  col: number;
  row: number;
  xMeters: number;
  yMeters: number;
  lux: number;
  sdaHoursPct: number;
  directSunHours: number;
  passesSda: boolean;
  exceedsAse: boolean;
}

export type HeatmapMetricMode = 'lux' | 'sda' | 'ase';

interface DaylightHeatmapD3Props {
  cells: DaylightGridCell[];
  cols: number;
  rows: number;
  roomDepthM: number;
  roomWidthM: number;
  wwrPct: number;
  targetLux: number;
  orientationLabel: string;
  sdaPct: number;
  asePct: number;
}

export const DaylightHeatmapD3: React.FC<DaylightHeatmapD3Props> = ({
  cells,
  cols,
  rows,
  roomDepthM,
  roomWidthM,
  wwrPct,
  targetLux,
  orientationLabel,
  sdaPct,
  asePct,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [mode, setMode] = useState<HeatmapMetricMode>('lux');
  const [hoveredCell, setHoveredCell] = useState<DaylightGridCell | null>(null);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const width = 580;
    const height = 278;
    const margin = { top: 28, right: 24, bottom: 52, left: 58 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const xBand = d3
      .scaleBand<number>()
      .domain(d3.range(cols))
      .range([0, innerW])
      .padding(0.05);

    const yBand = d3
      .scaleBand<number>()
      .domain(d3.range(rows))
      .range([0, innerH])
      .padding(0.05);

    // Editorial Tropical Minimalism color interpolators via D3
    const luxColorScale = d3
      .scaleLinear<string>()
      .domain([0, targetLux * 0.5, targetLux, 650, 1000, 1600])
      .range(['#1B2A24', '#2A5B49', '#6AA47A', '#E2C067', '#D98245', '#B85D38'])
      .clamp(true);

    const sdaColorScale = d3
      .scaleLinear<string>()
      .domain([0, 30, 50, 75, 100])
      .range(['#202B27', '#4B6359', '#67A37C', '#2E7A5D', '#1E5643'])
      .clamp(true);

    const aseColorScale = d3
      .scaleLinear<string>()
      .domain([0, 120, 250, 450, 750])
      .range(['#F2F0EA', '#E9DFC4', '#E5B263', '#CF7645', '#A94426'])
      .clamp(true);

    const getFill = (d: DaylightGridCell): string => {
      if (mode === 'lux') return luxColorScale(d.lux);
      if (mode === 'sda') return sdaColorScale(d.sdaHoursPct);
      return aseColorScale(d.directSunHours);
    };

    // Room frame background
    g.append('rect')
      .attr('x', -2)
      .attr('y', -2)
      .attr('width', innerW + 4)
      .attr('height', innerH + 4)
      .attr('rx', 6)
      .attr('fill', 'none')
      .attr('stroke', '#9CA7A0')
      .attr('stroke-width', 1.25);

    // Sensor grid cells generated with D3 data join
    g.selectAll<SVGRectElement, DaylightGridCell>('rect.daylight-cell')
      .data(cells)
      .join('rect')
      .attr('class', 'daylight-cell')
      .attr('x', (d) => xBand(d.col) ?? 0)
      .attr('y', (d) => yBand(d.row) ?? 0)
      .attr('width', xBand.bandwidth())
      .attr('height', yBand.bandwidth())
      .attr('rx', 3)
      .attr('fill', (d) => getFill(d))
      .attr('stroke', (d) => {
        if (mode === 'ase' && d.exceedsAse) return '#7F2E17';
        if (mode === 'sda' && d.passesSda) return 'rgba(255,255,255,0.28)';
        return 'rgba(255,255,255,0.12)';
      })
      .attr('stroke-width', (d) => (mode === 'ase' && d.exceedsAse ? 1.15 : 0.6))
      .style('cursor', 'crosshair')
      .on('mouseenter', function (_event, d) {
        d3.select(this)
          .attr('stroke', '#171B18')
          .attr('stroke-width', 2);
        setHoveredCell(d);
      })
      .on('mouseleave', function (_event, d) {
        d3.select(this)
          .attr('stroke', mode === 'ase' && d.exceedsAse ? '#7F2E17' : 'rgba(255,255,255,0.16)')
          .attr('stroke-width', mode === 'ase' && d.exceedsAse ? 1.15 : 0.6);
        setHoveredCell(null);
      });

    // Optional compact numeric readout inside alternating cells for clarity
    g.selectAll<SVGTextElement, DaylightGridCell>('text.cell-val')
      .data(cells.filter((c) => c.col % 2 === 0 && c.row % 2 === 0))
      .join('text')
      .attr('class', 'cell-val')
      .attr('x', (d) => (xBand(d.col) ?? 0) + xBand.bandwidth() / 2)
      .attr('y', (d) => (yBand(d.row) ?? 0) + yBand.bandwidth() / 2 + 3)
      .attr('text-anchor', 'middle')
      .attr('font-size', 8.5)
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('pointer-events', 'none')
      .attr('fill', (d) => {
        if (mode === 'lux') return d.lux < 280 ? '#E8EFEA' : '#171B18';
        if (mode === 'sda') return d.sdaHoursPct >= 50 ? '#FFFFFF' : '#DDE5DF';
        return d.directSunHours >= 250 ? '#FFFFFF' : '#424D46';
      })
      .text((d) => {
        if (mode === 'lux') return `${Math.round(d.lux)}`;
        if (mode === 'sda') return `${Math.round(d.sdaHoursPct)}%`;
        return `${Math.round(d.directSunHours)}j`;
      });

    // Window glazing indicator on left facade wall (scaled by WWR)
    const winSpanH = Math.max(24, Math.min(innerH - 8, (wwrPct / 100) * innerH * 1.12));
    const winStartY = (innerH - winSpanH) / 2;

    g.append('rect')
      .attr('x', -9)
      .attr('y', winStartY)
      .attr('width', 6)
      .attr('height', winSpanH)
      .attr('rx', 2)
      .attr('fill', '#38BDF8')
      .attr('stroke', '#0E7490')
      .attr('stroke-width', 1.2);

    // Facade / Window vertical label
    g.append('text')
      .attr('transform', `translate(-34, ${innerH / 2}) rotate(-90)`)
      .attr('text-anchor', 'middle')
      .attr('font-size', 9.5)
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('fill', '#0E7490')
      .attr('font-weight', 600)
      .text(`Fasad ${orientationLabel} · WWR ${wwrPct}%`);

    // X-axis depth scale (meters from window)
    const xDepthScale = d3.scaleLinear().domain([0, roomDepthM]).range([0, innerW]);
    const xAxis = d3
      .axisBottom(xDepthScale)
      .ticks(6)
      .tickFormat((v) => `${Number(v).toFixed(1)}m`);

    const xAxisG = g
      .append('g')
      .attr('transform', `translate(0, ${innerH + 4})`)
      .call(xAxis);

    xAxisG.selectAll('path, line').attr('stroke', '#B8B3A7');
    xAxisG
      .selectAll('text')
      .attr('font-size', 9.5)
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('fill', '#647068');

    g.append('text')
      .attr('x', innerW / 2)
      .attr('y', innerH + 34)
      .attr('text-anchor', 'middle')
      .attr('font-size', 9.5)
      .attr('font-family', 'Inter, sans-serif')
      .attr('fill', '#647068')
      .text(`Kedalaman Ruang dari Bidang Jendela (0 m → ${roomDepthM.toFixed(1)} m) · Lebar Bay ${roomWidthM.toFixed(0)} m`);

    // Top scale header
    g.append('text')
      .attr('x', 0)
      .attr('y', -10)
      .attr('font-size', 9.5)
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('fill', '#1E5643')
      .attr('font-weight', 600)
      .text('← Zona Jendela');

    g.append('text')
      .attr('x', innerW)
      .attr('y', -10)
      .attr('text-anchor', 'end')
      .attr('font-size', 9.5)
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('fill', '#647068')
      .text('Dinding Dalam (Core) →');
  }, [cells, cols, rows, roomDepthM, roomWidthM, wwrPct, targetLux, orientationLabel, mode]);

  const legendStops =
    mode === 'lux'
      ? [
          { label: '<150 lx', color: '#1B2A24' },
          { label: `${targetLux} lx (Target)`, color: '#6AA47A' },
          { label: '650 lx', color: '#E2C067' },
          { label: '≥1000 lx (Silau)', color: '#B85D38' },
        ]
      : mode === 'sda'
      ? [
          { label: '0–25%', color: '#202B27' },
          { label: '50% (Ambang sDA)', color: '#67A37C' },
          { label: '75%', color: '#2E7A5D' },
          { label: '100% Jam Kerja', color: '#1E5643' },
        ]
      : [
          { label: '0 j (Aman)', color: '#F2F0EA' },
          { label: '120 j', color: '#E9DFC4' },
          { label: '250 j (Batas ASE)', color: '#E5B263' },
          { label: '>450 j (Silau)', color: '#A94426' },
        ];

  return (
    <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Heatmap Spasial Daylight Ruang Tipikal (D3.js · Bidang Kerja 0,85 m)
          </h2>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
            Grid {cols}×{rows} sensor ({cols * rows} titik) · Fasad {orientationLabel} · sDA {sdaPct.toFixed(0)}% · ASE {asePct.toFixed(1)}%
          </p>
        </div>

        {/* Interactive Metric Layer Switcher */}
        <div
          role="group"
          aria-label="Pilih mode heatmap daylight"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#ECEAE3] dark:bg-[#171E1B]"
        >
          {(
            [
              { id: 'lux', label: 'Lux' },
              { id: 'sda', label: 'sDA 300/50%' },
              { id: 'ase', label: 'ASE Silau' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === tab.id
                  ? 'bg-white dark:bg-[#141A17] text-[#1E5643] dark:text-[#34D399] shadow-xs font-semibold'
                  : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* D3 SVG Canvas */}
      <div className="w-full overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox="0 0 580 278"
          className="w-full h-auto min-w-[460px]"
          role="img"
          aria-label="Visualisasi heatmap D3 distribusi pencahayaan alami di dalam ruangan"
        />
      </div>

      {/* Interactive Sensor Readout + Color Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECEAE3] dark:border-[#222B26] text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {legendStops.map((stop) => (
            <div key={stop.label} className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-xs border border-black/10 shrink-0"
                style={{ backgroundColor: stop.color }}
              />
              <span className="font-mono-data text-[#515C55] dark:text-[#A4B0A9]">
                {stop.label}
              </span>
            </div>
          ))}
        </div>

        <div className="font-mono-data text-[#171B18] dark:text-[#EEF1EF] bg-[#FAF8F4] dark:bg-[#0F1412] border border-[#E4DFD5] dark:border-[#222B26] rounded-lg px-2.5 py-1">
          {hoveredCell ? (
            <span>
              Titik ({hoveredCell.xMeters.toFixed(1)}m, {hoveredCell.yMeters.toFixed(1)}m) ·{' '}
              <strong>{Math.round(hoveredCell.lux)} lux</strong> · sDA{' '}
              <strong>{Math.round(hoveredCell.sdaHoursPct)}%</strong> · ASE{' '}
              <strong
                className={
                  hoveredCell.exceedsAse
                    ? 'text-[#B85D38] dark:text-[#F09A79]'
                    : 'text-[#1E5643] dark:text-[#34D399]'
                }
              >
                {Math.round(hoveredCell.directSunHours)} jam/thn
              </strong>
            </span>
          ) : (
            <span className="text-[#647068] dark:text-[#8E9B93]">
              Arahkan kursor ke sel sensor untuk melihat nilai lux, sDA &amp; jam silau
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
