import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Compass, Layers, Sun } from 'lucide-react';
import {
  computeAnnualFacadeShading,
  computeSolarPosition,
  evaluateFacadeShading,
  FACADE_ORIENTATIONS,
  SOLAR_MONTHS,
  stereographicPoint,
  stereographicRadius,
  toSignedLatitude,
  TROPICAL_LATITUDE_PRESETS,
  type FacadeOrientationOption,
  type Hemisphere,
} from '../utils/solarGeometry';

interface TropicalSolarPathD3Props {
  hour: number;
  onChangeHour: (nextHour: number) => void;
  latAbs: number;
  hemisphere: Hemisphere;
  monthIndex: number;
  onChangeLatAbs: (val: number) => void;
  onChangeHemisphere: (val: Hemisphere) => void;
  onChangeMonthIndex: (val: number) => void;
  overhangRatio?: number;
  onChangeOverhangRatio?: (val: number) => void;
  finRatio?: number;
  onChangeFinRatio?: (val: number) => void;
}

interface HoveredSolarSample {
  monthIndex: number;
  monthDateLabel: string;
  hour: number;
  altitudeDeg: number;
  azimuthDeg: number;
  vsaDeg: number | null;
  hsaDeg: number | null;
  status: 'behind' | 'shaded' | 'exposed' | 'night';
  shadedByOverhang: boolean;
  shadedByFin: boolean;
}

function formatHourLabel(hour: number): string {
  const hh = Math.floor(hour);
  const mm = Math.round((hour - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function getStatusText(
  status: 'behind' | 'shaded' | 'exposed' | 'night',
  shadedByOverhang: boolean,
  shadedByFin: boolean
): string {
  if (status === 'night') return 'Di Bawah Horizon';
  if (status === 'behind') return 'Di Belakang Fasad';
  if (status === 'shaded') {
    if (shadedByOverhang && shadedByFin) return 'Ternaungi Overstek + Sirip';
    if (shadedByOverhang) return 'Ternaungi Overstek';
    return 'Ternaungi Sirip Vertikal';
  }
  return 'Terpapar Radiasi Langsung';
}

export const TropicalSolarPathD3: React.FC<TropicalSolarPathD3Props> = ({
  hour,
  onChangeHour,
  latAbs,
  hemisphere,
  monthIndex,
  onChangeLatAbs,
  onChangeHemisphere,
  onChangeMonthIndex,
  overhangRatio: controlledOverhangRatio,
  onChangeOverhangRatio,
  finRatio: controlledFinRatio,
  onChangeFinRatio,
}) => {
  const [facadeKey, setFacadeKey] = useState<FacadeOrientationOption['key']>('W');
  const [internalOverhangRatio, setInternalOverhangRatio] = useState(0.55); // P/H
  const [internalFinRatio, setInternalFinRatio] = useState(0.4); // Pf/W
  const overhangRatio = controlledOverhangRatio ?? internalOverhangRatio;
  const finRatio = controlledFinRatio ?? internalFinRatio;
  const setOverhangRatio = (val: number) => {
    setInternalOverhangRatio(val);
    onChangeOverhangRatio?.(val);
  };
  const setFinRatio = (val: number) => {
    setInternalFinRatio(val);
    onChangeFinRatio?.(val);
  };
  const [showShadingMask, setShowShadingMask] = useState(true);
  const [showAnalemma, setShowAnalemma] = useState(true);
  const [hoveredSample, setHoveredSample] = useState<HoveredSolarSample | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false
  );

  const polarSvgRef = useRef<SVGSVGElement | null>(null);
  const profileSvgRef = useRef<SVGSVGElement | null>(null);

  // Sync D3 chart theme dynamically whenever <html> toggles .dark
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  const signedLat = useMemo(
    () => toSignedLatitude(latAbs, hemisphere),
    [latAbs, hemisphere]
  );

  const activeMonth = SOLAR_MONTHS[monthIndex] || SOLAR_MONTHS[5];
  const activeFacade =
    FACADE_ORIENTATIONS.find((f) => f.key === facadeKey) || FACADE_ORIENTATIONS[6];

  const activeSolarPos = useMemo(
    () => computeSolarPosition(signedLat, activeMonth.dayOfYear, hour),
    [signedLat, activeMonth.dayOfYear, hour]
  );

  const activeShading = useMemo(
    () =>
      evaluateFacadeShading(
        activeSolarPos,
        activeFacade.azimuthDeg,
        overhangRatio,
        finRatio
      ),
    [activeSolarPos, activeFacade.azimuthDeg, overhangRatio, finRatio]
  );

  const annualSummary = useMemo(
    () =>
      computeAnnualFacadeShading(
        signedLat,
        activeFacade.azimuthDeg,
        overhangRatio,
        finRatio
      ),
    [signedLat, activeFacade.azimuthDeg, overhangRatio, finRatio]
  );

  // =========================================================================
  // CHART 1: D3 STEREOGRAPHIC ANNUAL SOLAR PATH & FACADE SHADING MASK DIAGRAM
  // =========================================================================
  useEffect(() => {
    const svgEl = polarSvgRef.current;
    if (!svgEl) return;

    const size = 440;
    const cx = size / 2;
    const cy = size / 2;
    const maxR = 176;

    const palette = isDark
      ? {
          bg: '#0E1412',
          skyFill: '#121A17',
          ringStroke: '#25312B',
          ringLabel: '#7E8D85',
          spokeStroke: '#1E2823',
          compassText: '#C5D0C9',
          bandFill: 'rgba(217, 138, 28, 0.12)',
          junStroke: '#38BDF8',
          eqStroke: '#34D399',
          decStroke: '#F59E0B',
          midMonthStroke: '#384740',
          activeMonthStroke: '#FBBF24',
          analemmaStroke: 'rgba(148, 163, 184, 0.28)',
          hourText: '#94A39B',
          behindFill: 'rgba(15, 20, 18, 0.56)',
          exposedFill: 'rgba(245, 158, 11, 0.12)',
          maskFill: 'rgba(52, 211, 153, 0.22)',
          maskStroke: '#34D399',
          facadeWall: '#EEF1EF',
        }
      : {
          bg: '#FAF9F6',
          skyFill: '#FFFFFF',
          ringStroke: '#E2E0D9',
          ringLabel: '#737F78',
          spokeStroke: '#ECEAE3',
          compassText: '#2A332E',
          bandFill: 'rgba(217, 138, 28, 0.11)',
          junStroke: '#0284C7',
          eqStroke: '#1F5C46',
          decStroke: '#C2591A',
          midMonthStroke: '#CFCBC0',
          activeMonthStroke: '#B45309',
          analemmaStroke: 'rgba(100, 112, 104, 0.28)',
          hourText: '#5A6760',
          behindFill: 'rgba(23, 27, 24, 0.08)',
          exposedFill: 'rgba(217, 138, 28, 0.11)',
          maskFill: 'rgba(31, 92, 70, 0.19)',
          maskStroke: '#1F5C46',
          facadeWall: '#171B18',
        };

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const defs = svg.append('defs');
    defs
      .append('clipPath')
      .attr('id', 'tropical-sky-dome-clip')
      .append('circle')
      .attr('cx', 0)
      .attr('cy', 0)
      .attr('r', maxR);

    const root = svg.append('g').attr('transform', `translate(${cx}, ${cy})`);

    // 1. Sky Dome Horizon Disc
    root
      .append('circle')
      .attr('r', maxR)
      .attr('fill', palette.skyFill)
      .attr('stroke', palette.ringStroke)
      .attr('stroke-width', 1.4);

    // 2. Facade Half-Plane & Shading Mask (Clipped inside horizon circle)
    const maskLayer = root
      .append('g')
      .attr('clip-path', 'url(#tropical-sky-dome-clip)');

    const deg2rad = Math.PI / 180;
    const facadeRad = activeFacade.azimuthDeg * deg2rad;

    if (showShadingMask) {
      // Behind-facade sector (180° opposite the facade normal)
      const behindArc = d3
        .arc<unknown>()
        .innerRadius(0)
        .outerRadius(maxR)
        .startAngle(facadeRad + Math.PI / 2)
        .endAngle(facadeRad + (3 * Math.PI) / 2);

      maskLayer
        .append('path')
        .attr('d', behindArc({}) || '')
        .attr('fill', palette.behindFill);

      // Front-of-facade exposed sky sector
      const frontArc = d3
        .arc<unknown>()
        .innerRadius(0)
        .outerRadius(maxR)
        .startAngle(facadeRad - Math.PI / 2)
        .endAngle(facadeRad + Math.PI / 2);

      maskLayer
        .append('path')
        .attr('d', frontArc({}) || '')
        .attr('fill', palette.exposedFill);

      // Horizontal Overhang VSA Shading Mask:
      // All sky points with VSA >= overhangCutOffDeg inside [-90°, +90°] from facade normal
      if (overhangRatio > 0.001) {
        const thetaVRad = Math.atan(1 / overhangRatio);
        const overhangPts: [number, number][] = [[0, 0]];
        for (let hsaDeg = -89; hsaDeg <= 89; hsaDeg += 2) {
          const cosHsa = Math.cos(hsaDeg * deg2rad);
          const altRad = Math.atan(Math.tan(thetaVRad) * cosHsa);
          const altDeg = (altRad * 180) / Math.PI;
          const azDeg = (activeFacade.azimuthDeg + hsaDeg + 360) % 360;
          overhangPts.push(stereographicPoint(altDeg, azDeg, maxR));
        }
        overhangPts.push([0, 0]);

        const overhangLine = d3.line<[number, number]>().curve(d3.curveLinearClosed);
        maskLayer
          .append('path')
          .datum(overhangPts)
          .attr('d', overhangLine)
          .attr('fill', palette.maskFill)
          .attr('stroke', palette.maskStroke)
          .attr('stroke-width', 1.35)
          .attr('stroke-dasharray', '4 3');
      }

      // Vertical Fin HSA Shading Mask (two symmetrical side wedges)
      if (finRatio > 0.001) {
        const finCutOffRad = Math.atan(1 / finRatio);
        const leftFinArc = d3
          .arc<unknown>()
          .innerRadius(0)
          .outerRadius(maxR)
          .startAngle(facadeRad - Math.PI / 2)
          .endAngle(facadeRad - finCutOffRad);

        const rightFinArc = d3
          .arc<unknown>()
          .innerRadius(0)
          .outerRadius(maxR)
          .startAngle(facadeRad + finCutOffRad)
          .endAngle(facadeRad + Math.PI / 2);

        maskLayer
          .append('path')
          .attr('d', leftFinArc({}) || '')
          .attr('fill', palette.maskFill)
          .attr('stroke', palette.maskStroke)
          .attr('stroke-width', 1.15);

        maskLayer
          .append('path')
          .attr('d', rightFinArc({}) || '')
          .attr('fill', palette.maskFill)
          .attr('stroke', palette.maskStroke)
          .attr('stroke-width', 1.15);
      }
    }

    // 3. Stereographic Concentric Altitude Rings (15°, 30°, 45°, 60°, 75°)
    const altitudeRings = [15, 30, 45, 60, 75];
    const gridGroup = root.append('g').attr('pointer-events', 'none');

    gridGroup
      .selectAll('circle.alt-ring')
      .data(altitudeRings)
      .join('circle')
      .attr('class', 'alt-ring')
      .attr('r', (alt) => stereographicRadius(alt, maxR))
      .attr('fill', 'none')
      .attr('stroke', palette.ringStroke)
      .attr('stroke-width', (alt) => (alt === 45 ? 1 : 0.75))
      .attr('stroke-dasharray', (alt) => (alt === 45 ? 'none' : '2 3'));

    // 4. Azimuth Radial Spokes every 30°
    const spokeAngles = d3.range(0, 360, 30);
    gridGroup
      .selectAll('line.az-spoke')
      .data(spokeAngles)
      .join('line')
      .attr('class', 'az-spoke')
      .attr('x1', 0)
      .attr('y1', 0)
      .attr('x2', (deg) => maxR * Math.sin(deg * deg2rad))
      .attr('y2', (deg) => -maxR * Math.cos(deg * deg2rad))
      .attr('stroke', palette.spokeStroke)
      .attr('stroke-width', (deg) => (deg % 90 === 0 ? 1 : 0.7));

    // Altitude labels along South-East meridian for unobstructed readability
    gridGroup
      .selectAll('text.alt-label')
      .data([15, 30, 45, 60, 75])
      .join('text')
      .attr('class', 'alt-label')
      .attr('x', (alt) => stereographicRadius(alt, maxR) * Math.sin(150 * deg2rad))
      .attr('y', (alt) => -stereographicRadius(alt, maxR) * Math.cos(150 * deg2rad))
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'middle')
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('font-size', 8.5)
      .attr('fill', palette.ringLabel)
      .text((alt) => `${alt}°`);

    // 5. Annual Solar Path Band (June Solstice <-> December Solstice)
    const sampleMonthPoints = (dayOfYear: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (let h = 5.4; h <= 18.6; h += 0.15) {
        const p = computeSolarPosition(signedLat, dayOfYear, h);
        if (p.altitudeDeg >= 0) {
          pts.push(stereographicPoint(p.altitudeDeg, p.azimuthDeg, maxR));
        }
      }
      return pts;
    };

    const junPts = sampleMonthPoints(172); // 21 Jun
    const eqPts = sampleMonthPoints(80); // 21 Mar / 23 Sep
    const decPts = sampleMonthPoints(355); // 21 Des
    const activePts = sampleMonthPoints(activeMonth.dayOfYear);

    const pathGen = d3.line<[number, number]>().curve(d3.curveCatmullRom.alpha(0.5));

    if (junPts.length > 2 && decPts.length > 2) {
      const bandPolygon = [...junPts, ...decPts.slice().reverse()];
      maskLayer
        .append('path')
        .datum(bandPolygon)
        .attr('d', d3.line<[number, number]>().curve(d3.curveLinearClosed))
        .attr('fill', palette.bandFill);
    }

    // Intermediate monthly arcs (Jan/Nov, Feb/Oct, Apr/Aug, May/Jul)
    const intermediateDoys = [21, 52, 111, 141];
    intermediateDoys.forEach((doy) => {
      const pts = sampleMonthPoints(doy);
      if (pts.length > 1) {
        maskLayer
          .append('path')
          .datum(pts)
          .attr('d', pathGen)
          .attr('fill', 'none')
          .attr('stroke', palette.midMonthStroke)
          .attr('stroke-width', 0.85)
          .attr('opacity', 0.75);
      }
    });

    // 6. Hourly Analemma / Figure-8 Hour Curves (07:00 – 17:00)
    if (showAnalemma) {
      const hoursList = d3.range(7, 18);
      hoursList.forEach((hr) => {
        const pts: [number, number][] = [];
        for (let d = 1; d <= 365; d += 12) {
          const p = computeSolarPosition(signedLat, d, hr);
          if (p.altitudeDeg >= 0.5) {
            pts.push(stereographicPoint(p.altitudeDeg, p.azimuthDeg, maxR));
          }
        }
        if (pts.length > 2) {
          maskLayer
            .append('path')
            .datum(pts)
            .attr('d', d3.line<[number, number]>().curve(d3.curveCatmullRomClosed))
            .attr('fill', 'none')
            .attr('stroke', palette.analemmaStroke)
            .attr('stroke-width', hr === 12 ? 1.15 : 0.85);
        }

        // Compact hour tick label placed just above June solstice arc
        if (hr % 2 === 1 || hr === 12) {
          const pJun = computeSolarPosition(signedLat, 172, hr);
          if (pJun.altitudeDeg > 4) {
            const [lx, ly] = stereographicPoint(
              Math.max(2, pJun.altitudeDeg - 4.5),
              pJun.azimuthDeg,
              maxR
            );
            root
              .append('text')
              .attr('x', lx)
              .attr('y', ly)
              .attr('text-anchor', 'middle')
              .attr('dominant-baseline', 'middle')
              .attr('font-family', 'JetBrains Mono, monospace')
              .attr('font-size', 8.5)
              .attr('font-weight', hr === 12 ? 600 : 500)
              .attr('fill', palette.hourText)
              .attr('pointer-events', 'none')
              .text(`${String(hr).padStart(2, '0')}h`);
          }
        }
      });
    }

    // 7. Key Solstice & Equinox Curves
    const keyCurves = [
      { pts: junPts, stroke: palette.junStroke, width: 1.8, dash: '5 3' },
      { pts: eqPts, stroke: palette.eqStroke, width: 1.7, dash: 'none' },
      { pts: decPts, stroke: palette.decStroke, width: 1.8, dash: '5 3' },
    ];
    keyCurves.forEach((c) => {
      if (c.pts.length > 1) {
        maskLayer
          .append('path')
          .datum(c.pts)
          .attr('d', pathGen)
          .attr('fill', 'none')
          .attr('stroke', c.stroke)
          .attr('stroke-width', c.width)
          .attr('stroke-dasharray', c.dash === 'none' ? null : c.dash);
      }
    });

    // Active Selected Month Curve
    if (activePts.length > 1) {
      maskLayer
        .append('path')
        .datum(activePts)
        .attr('d', pathGen)
        .attr('fill', 'none')
        .attr('stroke', palette.activeMonthStroke)
        .attr('stroke-width', 2.4);
    }

    // 8. Facade Wall Line & Normal Direction Indicator at Center
    const wallLen = 28;
    const wallX1 = wallLen * Math.sin((activeFacade.azimuthDeg - 90) * deg2rad);
    const wallY1 = -wallLen * Math.cos((activeFacade.azimuthDeg - 90) * deg2rad);
    const wallX2 = wallLen * Math.sin((activeFacade.azimuthDeg + 90) * deg2rad);
    const wallY2 = -wallLen * Math.cos((activeFacade.azimuthDeg + 90) * deg2rad);

    root
      .append('line')
      .attr('x1', wallX1)
      .attr('y1', wallY1)
      .attr('x2', wallX2)
      .attr('y2', wallY2)
      .attr('stroke', palette.facadeWall)
      .attr('stroke-width', 3)
      .attr('stroke-linecap', 'round');

    const normLen = 22;
    const nx = normLen * Math.sin(facadeRad);
    const ny = -normLen * Math.cos(facadeRad);
    root
      .append('line')
      .attr('x1', 0)
      .attr('y1', 0)
      .attr('x2', nx)
      .attr('y2', ny)
      .attr('stroke', palette.maskStroke)
      .attr('stroke-width', 2)
      .attr('stroke-linecap', 'round');

    root
      .append('circle')
      .attr('cx', nx)
      .attr('cy', ny)
      .attr('r', 3)
      .attr('fill', palette.maskStroke);

    // 9. Active Sun Position Vector & Marker
    if (activeSolarPos.isDaylight) {
      const [sx, sy] = stereographicPoint(
        activeSolarPos.altitudeDeg,
        activeSolarPos.azimuthDeg,
        maxR
      );

      const sunColor =
        activeShading.status === 'exposed'
          ? '#D97706'
          : activeShading.status === 'shaded'
          ? palette.maskStroke
          : '#64748B';

      root
        .append('line')
        .attr('x1', 0)
        .attr('y1', 0)
        .attr('x2', sx)
        .attr('y2', sy)
        .attr('stroke', sunColor)
        .attr('stroke-width', 1.4)
        .attr('stroke-dasharray', '3 3')
        .attr('opacity', 0.85);

      root
        .append('circle')
        .attr('cx', sx)
        .attr('cy', sy)
        .attr('r', 11)
        .attr('fill', sunColor)
        .attr('opacity', 0.22);

      root
        .append('circle')
        .attr('cx', sx)
        .attr('cy', sy)
        .attr('r', 5.5)
        .attr('fill', sunColor)
        .attr('stroke', isDark ? '#0E1412' : '#FFFFFF')
        .attr('stroke-width', 1.6);
    }

    // 10. Cardinal & Intercardinal Compass Labels around Outer Rim
    const compassPoints = [
      { label: 'U 0°', deg: 0, major: true },
      { label: 'TL', deg: 45, major: false },
      { label: 'T 90°', deg: 90, major: true },
      { label: 'TG', deg: 135, major: false },
      { label: 'S 180°', deg: 180, major: true },
      { label: 'BD', deg: 225, major: false },
      { label: 'B 270°', deg: 270, major: true },
      { label: 'BL', deg: 315, major: false },
    ];

    const labelR = maxR + 19;
    root
      .selectAll('text.compass-lbl')
      .data(compassPoints)
      .join('text')
      .attr('class', 'compass-lbl')
      .attr('x', (d) => labelR * Math.sin(d.deg * deg2rad))
      .attr('y', (d) => -labelR * Math.cos(d.deg * deg2rad))
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'middle')
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('font-size', (d) => (d.major ? 10.5 : 9))
      .attr('font-weight', (d) => (d.major ? 600 : 500))
      .attr('fill', (d) =>
        d.deg === activeFacade.azimuthDeg ? palette.maskStroke : palette.compassText
      )
      .text((d) => d.label);

    // 11. Interactive Crosshair Hover & Click Inspection over Solar Samples
    interface PlotPoint extends HoveredSolarSample {
      x: number;
      y: number;
    }

    const interactiveSamples: PlotPoint[] = [];
    SOLAR_MONTHS.forEach((m) => {
      for (let h = 6; h <= 18; h += 0.5) {
        const p = computeSolarPosition(signedLat, m.dayOfYear, h);
        if (!p.isDaylight) continue;
        const ev = evaluateFacadeShading(
          p,
          activeFacade.azimuthDeg,
          overhangRatio,
          finRatio
        );
        const [px, py] = stereographicPoint(p.altitudeDeg, p.azimuthDeg, maxR);
        interactiveSamples.push({
          x: px,
          y: py,
          monthIndex: m.monthIndex,
          monthDateLabel: m.dateLabel,
          hour: h,
          altitudeDeg: p.altitudeDeg,
          azimuthDeg: p.azimuthDeg,
          vsaDeg: ev.vsaDeg,
          hsaDeg: ev.hsaDeg,
          status: ev.status,
          shadedByOverhang: ev.shadedByOverhang,
          shadedByFin: ev.shadedByFin,
        });
      }
    });

    const hoverRing = root
      .append('circle')
      .attr('r', 7.5)
      .attr('fill', 'none')
      .attr('stroke', palette.activeMonthStroke)
      .attr('stroke-width', 1.8)
      .attr('pointer-events', 'none')
      .style('opacity', 0);

    const findNearest = (mx: number, my: number): PlotPoint | null => {
      let best: PlotPoint | null = null;
      let bestDistSq = 28 * 28;
      for (let i = 0; i < interactiveSamples.length; i++) {
        const pt = interactiveSamples[i];
        const dx = pt.x - mx;
        const dy = pt.y - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          best = pt;
        }
      }
      return best;
    };

    root
      .append('circle')
      .attr('r', maxR)
      .attr('fill', 'transparent')
      .style('cursor', 'crosshair')
      .on('mousemove', (event: MouseEvent) => {
        const [mx, my] = d3.pointer(event, root.node());
        const hit = findNearest(mx, my);
        if (hit) {
          hoverRing.attr('cx', hit.x).attr('cy', hit.y).style('opacity', 1);
          setHoveredSample(hit);
        } else {
          hoverRing.style('opacity', 0);
          setHoveredSample(null);
        }
      })
      .on('mouseleave', () => {
        hoverRing.style('opacity', 0);
        setHoveredSample(null);
      })
      .on('click', (event: MouseEvent) => {
        const [mx, my] = d3.pointer(event, root.node());
        const hit = findNearest(mx, my);
        if (hit) {
          onChangeMonthIndex(hit.monthIndex);
          onChangeHour(hit.hour);
        }
      });
  }, [
    signedLat,
    activeMonth.dayOfYear,
    activeFacade.azimuthDeg,
    overhangRatio,
    finRatio,
    showShadingMask,
    showAnalemma,
    activeSolarPos,
    activeShading.status,
    isDark,
    onChangeHour,
    onChangeMonthIndex,
  ]);

  // =========================================================================
  // CHART 2: D3 HOURLY ALTITUDE & FACADE VSA PROFILE CHART (06:00–18:00)
  // =========================================================================
  useEffect(() => {
    const svgEl = profileSvgRef.current;
    if (!svgEl) return;

    const width = 460;
    const height = 264;
    const margin = { top: 18, right: 16, bottom: 34, left: 42 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const palette = isDark
      ? {
          grid: '#202924',
          axis: '#5C6A62',
          axisText: '#96A39B',
          jun: '#38BDF8',
          eq: '#34D399',
          dec: '#F59E0B',
          activeAlt: '#FBBF24',
          activeVsa: '#F87171',
          cutoffFill: 'rgba(52, 211, 153, 0.12)',
          cutoffLine: '#34D399',
          cursor: '#EEF1EF',
        }
      : {
          grid: '#ECEAE3',
          axis: '#A6ADA8',
          axisText: '#5A6760',
          jun: '#0284C7',
          eq: '#1F5C46',
          dec: '#C2591A',
          activeAlt: '#B45309',
          activeVsa: '#B91C1C',
          cutoffFill: 'rgba(31, 92, 70, 0.1)',
          cutoffLine: '#1F5C46',
          cursor: '#171B18',
        };

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    const xScale = d3.scaleLinear().domain([6, 18]).range([0, innerW]);
    const yScale = d3.scaleLinear().domain([0, 90]).range([innerH, 0]);

    // Grid lines
    const yTicks = [0, 15, 30, 45, 60, 75, 90];
    g.selectAll('line.h-grid')
      .data(yTicks)
      .join('line')
      .attr('class', 'h-grid')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', palette.grid)
      .attr('stroke-width', 1);

    // Shaded Overhang Cut-Off Zone (VSA >= overhangCutOffDeg)
    const cutOffDeg = activeShading.overhangCutOffDeg;
    if (showShadingMask && overhangRatio > 0.001 && cutOffDeg < 89.5) {
      g.append('rect')
        .attr('x', 0)
        .attr('y', yScale(90))
        .attr('width', innerW)
        .attr('height', Math.max(0, yScale(cutOffDeg) - yScale(90)))
        .attr('fill', palette.cutoffFill);

      g.append('line')
        .attr('x1', 0)
        .attr('x2', innerW)
        .attr('y1', yScale(cutOffDeg))
        .attr('y2', yScale(cutOffDeg))
        .attr('stroke', palette.cutoffLine)
        .attr('stroke-width', 1.35)
        .attr('stroke-dasharray', '5 3');

      g.append('text')
        .attr('x', innerW - 4)
        .attr('y', Math.max(10, yScale(cutOffDeg) - 5))
        .attr('text-anchor', 'end')
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('font-size', 9)
        .attr('font-weight', 600)
        .attr('fill', palette.cutoffLine)
        .text(`Batas Overstek VSA ${cutOffDeg.toFixed(0)}°`);
    }

    const hourGrid = d3.range(6, 18.01, 0.25);

    const buildAltSeries = (doy: number) =>
      hourGrid.map((h) => {
        const p = computeSolarPosition(signedLat, doy, h);
        return { h, val: Math.max(0, p.altitudeDeg) };
      });

    const lineGen = d3
      .line<{ h: number; val: number }>()
      .x((d) => xScale(d.h))
      .y((d) => yScale(d.val))
      .curve(d3.curveMonotoneX);

    // Reference Solstice & Equinox Altitude Curves
    const refSeries = [
      { data: buildAltSeries(172), color: palette.jun, dash: '4 3', width: 1.4 },
      { data: buildAltSeries(80), color: palette.eq, dash: 'none', width: 1.4 },
      { data: buildAltSeries(355), color: palette.dec, dash: '4 3', width: 1.4 },
    ];
    refSeries.forEach((s) => {
      g.append('path')
        .datum(s.data)
        .attr('d', lineGen)
        .attr('fill', 'none')
        .attr('stroke', s.color)
        .attr('stroke-width', s.width)
        .attr('stroke-dasharray', s.dash === 'none' ? null : s.dash)
        .attr('opacity', 0.85);
    });

    // Active Month Altitude Curve
    const activeAltSeries = buildAltSeries(activeMonth.dayOfYear);
    g.append('path')
      .datum(activeAltSeries)
      .attr('d', lineGen)
      .attr('fill', 'none')
      .attr('stroke', palette.activeAlt)
      .attr('stroke-width', 2.3);

    // Active Month Facade VSA (Profile Angle) Curve where sun is in front of facade
    const vsaSeries = hourGrid.map((h) => {
      const p = computeSolarPosition(signedLat, activeMonth.dayOfYear, h);
      const ev = evaluateFacadeShading(
        p,
        activeFacade.azimuthDeg,
        overhangRatio,
        finRatio
      );
      return {
        h,
        val: ev.vsaDeg !== null && p.altitudeDeg > 0.5 ? Math.min(90, ev.vsaDeg) : null,
      };
    });

    const vsaLineGen = d3
      .line<{ h: number; val: number | null }>()
      .defined((d) => d.val !== null)
      .x((d) => xScale(d.h))
      .y((d) => yScale(d.val as number))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(vsaSeries)
      .attr('d', vsaLineGen)
      .attr('fill', 'none')
      .attr('stroke', palette.activeVsa)
      .attr('stroke-width', 1.75)
      .attr('stroke-dasharray', '2 2');

    // Axes (D3)
    const xAxis = d3
      .axisBottom(xScale)
      .tickValues([6, 8, 10, 12, 14, 16, 18])
      .tickFormat((d) => `${String(d).padStart(2, '0')}:00`)
      .tickSize(4);

    const yAxis = d3
      .axisLeft(yScale)
      .tickValues([0, 30, 60, 90])
      .tickFormat((d) => `${d}°`)
      .tickSize(4);

    const xAxisG = g
      .append('g')
      .attr('transform', `translate(0, ${innerH})`)
      .call(xAxis);
    xAxisG.select('.domain').attr('stroke', palette.axis);
    xAxisG.selectAll('line').attr('stroke', palette.axis);
    xAxisG
      .selectAll('text')
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('font-size', 9.5)
      .attr('fill', palette.axisText);

    const yAxisG = g.append('g').call(yAxis);
    yAxisG.select('.domain').attr('stroke', palette.axis);
    yAxisG.selectAll('line').attr('stroke', palette.axis);
    yAxisG
      .selectAll('text')
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('font-size', 9.5)
      .attr('fill', palette.axisText);

    // Active Time Cursor & Points
    const cursorX = xScale(Math.max(6, Math.min(18, hour)));
    g.append('line')
      .attr('x1', cursorX)
      .attr('x2', cursorX)
      .attr('y1', 0)
      .attr('y2', innerH)
      .attr('stroke', palette.cursor)
      .attr('stroke-width', 1.1)
      .attr('stroke-dasharray', '3 3')
      .attr('opacity', 0.65);

    if (activeSolarPos.isDaylight) {
      g.append('circle')
        .attr('cx', cursorX)
        .attr('cy', yScale(Math.max(0, activeSolarPos.altitudeDeg)))
        .attr('r', 4.5)
        .attr('fill', palette.activeAlt)
        .attr('stroke', isDark ? '#0E1412' : '#FFFFFF')
        .attr('stroke-width', 1.5);

      if (activeShading.vsaDeg !== null) {
        g.append('circle')
          .attr('cx', cursorX)
          .attr('cy', yScale(Math.min(90, activeShading.vsaDeg)))
          .attr('r', 4)
          .attr('fill', palette.activeVsa)
          .attr('stroke', isDark ? '#0E1412' : '#FFFFFF')
          .attr('stroke-width', 1.5);
      }
    }

    // Click/Drag Scrubbing Overlay on the Profile Chart
    g.append('rect')
      .attr('width', innerW)
      .attr('height', innerH)
      .attr('fill', 'transparent')
      .style('cursor', 'crosshair')
      .on('click', (event: MouseEvent) => {
        const [mx] = d3.pointer(event, g.node());
        const rawHour = xScale.invert(mx);
        const snapped = Math.max(6, Math.min(18, Math.round(rawHour * 2) / 2));
        onChangeHour(snapped);
      })
      .on('mousemove', (event: MouseEvent) => {
        const [mx] = d3.pointer(event, g.node());
        const rawHour = xScale.invert(mx);
        const snapped = Math.max(6, Math.min(18, Math.round(rawHour * 2) / 2));
        const p = computeSolarPosition(signedLat, activeMonth.dayOfYear, snapped);
        const ev = evaluateFacadeShading(
          p,
          activeFacade.azimuthDeg,
          overhangRatio,
          finRatio
        );
        setHoveredSample({
          monthIndex,
          monthDateLabel: activeMonth.dateLabel,
          hour: snapped,
          altitudeDeg: p.altitudeDeg,
          azimuthDeg: p.azimuthDeg,
          vsaDeg: ev.vsaDeg,
          hsaDeg: ev.hsaDeg,
          status: ev.status,
          shadedByOverhang: ev.shadedByOverhang,
          shadedByFin: ev.shadedByFin,
        });
      })
      .on('mouseleave', () => setHoveredSample(null));
  }, [
    signedLat,
    monthIndex,
    activeMonth.dayOfYear,
    activeMonth.dateLabel,
    activeFacade.azimuthDeg,
    overhangRatio,
    finRatio,
    showShadingMask,
    hour,
    activeSolarPos,
    activeShading.overhangCutOffDeg,
    activeShading.vsaDeg,
    isDark,
    onChangeHour,
  ]);

  const readout = hoveredSample || {
    monthIndex,
    monthDateLabel: activeMonth.dateLabel,
    hour,
    altitudeDeg: activeSolarPos.altitudeDeg,
    azimuthDeg: activeSolarPos.azimuthDeg,
    vsaDeg: activeShading.vsaDeg,
    hsaDeg: activeShading.hsaDeg,
    status: activeShading.status,
    shadedByOverhang: activeShading.shadedByOverhang,
    shadedByFin: activeShading.shadedByFin,
  };

  const statusToneClass =
    readout.status === 'shaded'
      ? 'text-[#1F5C46] dark:text-[#34D399]'
      : readout.status === 'exposed'
      ? 'text-[#B45309] dark:text-[#FBBF24]'
      : 'text-[#647068] dark:text-[#8E9B93]';

  return (
    <div className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 sm:p-6 space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ECEAE3] dark:border-[#222B26] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#1F5C46] dark:text-[#34D399]">
            <Compass className="w-4 h-4 shrink-0" />
            <span>Diagram Lintasan Matahari Tahunan (D3 Stereographic · Lintang Tropis 0°–10°)</span>
          </div>
          <h3 className="font-serif-display text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF] tracking-tight">
            Analisis Sudut Surya &amp; Kebutuhan Peneduh Fasad
          </h3>
          <p className="text-xs text-[#647068] dark:text-[#8E9B93] max-w-2xl">
            Visualisasi proyeksi stereografis lintasan matahari tahunan (Solstis Juni, Ekuinoks, Solstis Desember) serta masker bayangan overstek dan sirip vertikal untuk menentukan kebutuhan peneduh di wilayah tropis khatulistiwa.
          </p>
        </div>

        {/* Quick View Layer Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowShadingMask((v) => !v)}
            aria-pressed={showShadingMask}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showShadingMask
                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#515C55] dark:text-[#A4B0A9]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Masker Peneduh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAnalemma((v) => !v)}
            aria-pressed={showAnalemma}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showAnalemma
                ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#EDF6F2] dark:bg-[#152821] text-[#1F5C46] dark:text-[#34D399]'
                : 'border-[#D8D5CD] dark:border-[#2A352F] text-[#515C55] dark:text-[#A4B0A9]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Garis Jam (Analemma)</span>
          </button>
        </div>
      </div>

      {/* Parameter Control Console (Latitude 0–10°, Month, Facade, Overhang & Fin Ratios) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-[#F7F6F3] dark:bg-[#0D110F] rounded-xl border border-[#E6E4DD] dark:border-[#202924] p-4">
        {/* Tropical Latitude (0–10°) + Presets */}
        <div className="lg:col-span-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="tropical-lat-range"
              className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]"
            >
              Lintang Tropis (0°–10°)
            </label>
            <div className="flex items-center gap-1.5">
              <span className="font-mono-data tabular-nums text-xs font-semibold text-[#1F5C46] dark:text-[#34D399]">
                {latAbs.toFixed(1)}° {latAbs === 0 ? 'Khatulistiwa' : hemisphere === 'S' ? 'LS' : 'LU'}
              </span>
              <div className="inline-flex rounded-md bg-[#ECEAE3] dark:bg-[#171E1B] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onChangeHemisphere('S')}
                  className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                    hemisphere === 'S'
                      ? 'bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399]'
                      : 'text-[#647068] dark:text-[#8E9B93]'
                  }`}
                >
                  LS
                </button>
                <button
                  type="button"
                  onClick={() => onChangeHemisphere('N')}
                  className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                    hemisphere === 'N'
                      ? 'bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399]'
                      : 'text-[#647068] dark:text-[#8E9B93]'
                  }`}
                >
                  LU
                </button>
              </div>
            </div>
          </div>

          <input
            id="tropical-lat-range"
            type="range"
            min={0}
            max={10}
            step={0.1}
            value={latAbs}
            onChange={(e) => onChangeLatAbs(Number(e.target.value))}
            className="w-full cursor-pointer"
          />

          <div className="flex flex-wrap gap-1.5">
            {TROPICAL_LATITUDE_PRESETS.map((preset) => {
              const isSelected =
                Math.abs(preset.latAbs - latAbs) < 0.05 &&
                (preset.latAbs === 0 || preset.hemisphere === hemisphere);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onChangeLatAbs(preset.latAbs);
                    onChangeHemisphere(preset.hemisphere);
                  }}
                  className={`px-2 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#1F5C46] dark:border-[#34D399] bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399]'
                      : 'border-[#DCD9D0] dark:border-[#242D28] text-[#515C55] dark:text-[#96A39B] hover:border-[#1F5C46] dark:hover:border-[#34D399]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Facade Orientation & Active Month */}
        <div className="lg:col-span-4 space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">Orientasi Fasad</span>
              <span className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
                {activeFacade.label} ({activeFacade.azimuthDeg}°)
              </span>
            </div>
            <div className="grid grid-cols-8 gap-1">
              {FACADE_ORIENTATIONS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFacadeKey(f.key)}
                  className={`py-1.5 rounded-md border text-[11px] font-mono-data font-semibold transition-colors cursor-pointer ${
                    facadeKey === f.key
                      ? 'border-[#1F5C46] dark:border-[#34D399] bg-[#1F5C46] dark:bg-[#34D399] text-white dark:text-[#0B1411]'
                      : 'border-[#DCD9D0] dark:border-[#242D28] bg-white dark:bg-[#141A17] text-[#515C55] dark:text-[#A4B0A9] hover:border-[#1F5C46]'
                  }`}
                >
                  {f.short}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="solar-month-select"
                className="font-medium text-[#171B18] dark:text-[#EEF1EF]"
              >
                Bulan / Posisi Tahunan
              </label>
              <span className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
                δ {activeSolarPos.declinationDeg >= 0 ? '+' : ''}
                {activeSolarPos.declinationDeg.toFixed(1)}°
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                id="solar-month-select"
                value={monthIndex}
                onChange={(e) => onChangeMonthIndex(Number(e.target.value))}
                className="flex-1 px-2.5 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] text-xs text-[#171B18] dark:text-[#EEF1EF]"
              >
                {SOLAR_MONTHS.map((m) => (
                  <option key={m.monthIndex} value={m.monthIndex}>
                    {m.dateLabel} — {m.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onChangeMonthIndex(5)}
                title="Solstis Juni (21 Jun)"
                className={`px-2 py-1.5 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                  monthIndex === 5
                    ? 'border-[#0284C7] text-[#0284C7] dark:text-[#38BDF8] bg-white dark:bg-[#141A17]'
                    : 'border-[#DCD9D0] dark:border-[#242D28] text-[#515C55] dark:text-[#96A39B]'
                }`}
              >
                Jun
              </button>
              <button
                type="button"
                onClick={() => onChangeMonthIndex(2)}
                title="Ekuinoks Maret (21 Mar)"
                className={`px-2 py-1.5 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                  monthIndex === 2 || monthIndex === 8
                    ? 'border-[#1F5C46] text-[#1F5C46] dark:text-[#34D399] bg-white dark:bg-[#141A17]'
                    : 'border-[#DCD9D0] dark:border-[#242D28] text-[#515C55] dark:text-[#96A39B]'
                }`}
              >
                Eq
              </button>
              <button
                type="button"
                onClick={() => onChangeMonthIndex(11)}
                title="Solstis Desember (21 Des)"
                className={`px-2 py-1.5 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                  monthIndex === 11
                    ? 'border-[#C2591A] text-[#C2591A] dark:text-[#F59E0B] bg-white dark:bg-[#141A17]'
                    : 'border-[#DCD9D0] dark:border-[#242D28] text-[#515C55] dark:text-[#96A39B]'
                }`}
              >
                Des
              </button>
            </div>
          </div>
        </div>

        {/* Shading Device Geometry Sliders */}
        <div className="lg:col-span-3 space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="overhang-ratio-range"
                className="font-medium text-[#171B18] dark:text-[#EEF1EF]"
              >
                Overstek (P/H)
              </label>
              <span className="font-mono-data tabular-nums text-[11px] text-[#1F5C46] dark:text-[#34D399] font-semibold">
                {overhangRatio.toFixed(2)} · VSA {activeShading.overhangCutOffDeg.toFixed(0)}°
              </span>
            </div>
            <input
              id="overhang-ratio-range"
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={overhangRatio}
              onChange={(e) => setOverhangRatio(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="fin-ratio-range"
                className="font-medium text-[#171B18] dark:text-[#EEF1EF]"
              >
                Sirip Vertikal (P/W)
              </label>
              <span className="font-mono-data tabular-nums text-[11px] text-[#1F5C46] dark:text-[#34D399] font-semibold">
                {finRatio.toFixed(2)} · HSA ±{activeShading.finCutOffDeg.toFixed(0)}°
              </span>
            </div>
            <input
              id="fin-ratio-range"
              type="range"
              min={0}
              max={1.2}
              step={0.05}
              value={finRatio}
              onChange={(e) => setFinRatio(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Live Calibrated Sun-Angle Telemetry Row (Zero-Pill, Tabular Monospace) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-3 border-y border-[#ECEAE3] dark:border-[#202924]">
        <div>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {hoveredSample ? 'Inspeksi Titik' : 'Posisi Surya Aktif'} ({readout.monthDateLabel} · {formatHourLabel(readout.hour)})
          </p>
          <p className="font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
            α {Math.max(0, readout.altitudeDeg).toFixed(1)}° · γ {readout.azimuthDeg.toFixed(0)}°
          </p>
        </div>

        <div>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Sudut Bayangan Fasad ({activeFacade.label})
          </p>
          <p className="font-mono-data tabular-nums text-base font-semibold text-[#171B18] dark:text-[#EEF1EF] mt-0.5">
            {readout.vsaDeg !== null && readout.hsaDeg !== null
              ? `VSA ${readout.vsaDeg.toFixed(1)}° · HSA ${readout.hsaDeg >= 0 ? '+' : ''}${readout.hsaDeg.toFixed(0)}°`
              : '— (Tidak Terkena)'}
          </p>
        </div>

        <div>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Status Peneduh Saat Ini
          </p>
          <p className={`text-sm font-semibold mt-1 ${statusToneClass}`}>
            {getStatusText(
              readout.status,
              readout.shadedByOverhang,
              readout.shadedByFin
            )}
          </p>
        </div>

        <div>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Efektivitas Peneduh Tahunan ({activeFacade.short})
          </p>
          <p className="font-mono-data tabular-nums text-base font-semibold text-[#1F5C46] dark:text-[#34D399] mt-0.5">
            {annualSummary.shadingEffectivenessPct}%{' '}
            <span className="text-[11px] font-normal text-[#647068] dark:text-[#8E9B93]">
              ({annualSummary.annualShadedHours}/{annualSummary.annualFacadeSunHours} jam/thn)
            </span>
          </p>
        </div>
      </div>

      {/* Dual D3 Visualization Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: D3 Stereographic Sun-Path & Shading Mask */}
        <div className="lg:col-span-6 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              Diagram Lintasan Surya Stereografis
            </span>
            <span className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Arahkan kursor / klik titik untuk inspeksi sudut
            </span>
          </div>

          <div className="rounded-lg border border-[#E6E4DD] dark:border-[#222B26] bg-[#FAF9F6] dark:bg-[#0E1412] p-2">
            <svg
              ref={polarSvgRef}
              viewBox="0 0 440 440"
              className="w-full max-w-[440px] mx-auto h-auto block"
              role="img"
              aria-label={`Diagram stereografis lintasan matahari tahunan untuk lintang ${latAbs.toFixed(1)} derajat dan orientasi fasad ${activeFacade.label}`}
            />
          </div>

          {/* Clean Inline Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#515C55] dark:text-[#A4B0A9] px-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 border-t-2 border-dashed border-[#0284C7] dark:border-[#38BDF8]" />
              <span>21 Jun (Solstis Utara)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-[#1F5C46] dark:bg-[#34D399]" />
              <span>21 Mar / 23 Sep (Ekuinoks)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 border-t-2 border-dashed border-[#C2591A] dark:border-[#F59E0B]" />
              <span>21 Des (Solstis Selatan)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#1F5C46]/25 dark:bg-[#34D399]/25 border border-[#1F5C46] dark:border-[#34D399]" />
              <span>Zona Ternaungi</span>
            </span>
          </div>
        </div>

        {/* Right: D3 Hourly Altitude & VSA Profile Chart + Tropical Design Guidance */}
        <div className="lg:col-span-6 space-y-4">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                Profil Elevasi Matahari (α) &amp; Sudut VSA Fasad {activeFacade.label}
              </span>
              <span className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                Klik grafik untuk ubah jam
              </span>
            </div>

            <div className="rounded-lg border border-[#E6E4DD] dark:border-[#222B26] bg-[#FAF9F6] dark:bg-[#0E1412] p-2">
              <svg
                ref={profileSvgRef}
                viewBox="0 0 460 264"
                className="w-full h-auto block"
                role="img"
                aria-label={`Grafik profil sudut elevasi matahari dan VSA fasad ${activeFacade.label} dari pukul 06:00 hingga 18:00`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#515C55] dark:text-[#A4B0A9] px-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-[#B45309] dark:bg-[#FBBF24]" />
                <span>Elevasi α ({activeMonth.short})</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dotted border-[#B91C1C] dark:border-[#F87171]" />
                <span>VSA Fasad {activeFacade.short}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-[#1F5C46] dark:border-[#34D399]" />
                <span>Batas Cut-Off Overstek</span>
              </span>
            </div>
          </div>

          {/* Tropical Shading Design Brief (Single-Elevation Hairline Panel) */}
          <div className="rounded-lg border border-[#E6E4DD] dark:border-[#222B26] bg-[#F7F6F3] dark:bg-[#0D110F] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                Ringkasan Kebutuhan Peneduh Tropis ({latAbs.toFixed(1)}° {hemisphere === 'S' ? 'LS' : 'LU'})
              </span>
              <span className="font-mono-data tabular-nums text-[11px] text-[#1F5C46] dark:text-[#34D399]">
                Kulminasi Zenit: {annualSummary.zenithDatesLabel}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#424D46] dark:text-[#B4C0B9]">
              {annualSummary.guidance}
            </p>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#E6E4DD] dark:border-[#202924] text-[11px]">
              <div>
                <span className="block text-[#647068] dark:text-[#8E9B93]">VSA Kritis (09–15h)</span>
                <span className="font-mono-data tabular-nums font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {annualSummary.peakExposedVsaDeg !== null
                    ? `${annualSummary.peakExposedVsaDeg.toFixed(1)}°`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="block text-[#647068] dark:text-[#8E9B93]">Saran Rasio Overstek</span>
                <span className="font-mono-data tabular-nums font-semibold text-[#1F5C46] dark:text-[#34D399]">
                  P/H ≥ {annualSummary.recommendedOverhangRatio.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="block text-[#647068] dark:text-[#8E9B93]">Jam Terpapar Sisa</span>
                <span className="font-mono-data tabular-nums font-semibold text-[#B45309] dark:text-[#FBBF24]">
                  {annualSummary.annualExposedHours} jam/thn
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
