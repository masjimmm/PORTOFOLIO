import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import type { SiteClimateSummary } from './siteClimateFetcher';
import {
  getUnitLabels,
  toDisplayArea,
  toDisplayCo2Ton,
  toDisplayDeltaT,
  toDisplayFlux,
  toDisplayIke,
  toDisplayMass,
  toDisplayThickness,
  toDisplayU,
  type UnitSystem,
} from './units';

export type PdfThemeId = 'emerald' | 'slate' | 'cobalt' | 'terracotta' | 'bronze' | 'custom';

export interface PdfThemePreset {
  id: Exclude<PdfThemeId, 'custom'>;
  name: string;
  hex: string;
  primary: [number, number, number];
  subtitleTint: [number, number, number];
  surface: [number, number, number];
}

export const PDF_THEME_PRESETS: PdfThemePreset[] = [
  {
    id: 'emerald',
    name: 'Emerald Arsitektur',
    hex: '#1F5C46',
    primary: [31, 92, 70],
    subtitleTint: [220, 238, 230],
    surface: [247, 246, 243],
  },
  {
    id: 'slate',
    name: 'Graphite Slate',
    hex: '#1E293B',
    primary: [30, 41, 59],
    subtitleTint: [215, 224, 236],
    surface: [244, 246, 248],
  },
  {
    id: 'cobalt',
    name: 'Blueprint Cobalt',
    hex: '#1D4E89',
    primary: [29, 78, 137],
    subtitleTint: [215, 230, 248],
    surface: [243, 246, 251],
  },
  {
    id: 'terracotta',
    name: 'Terracotta Studio',
    hex: '#8C3B2B',
    primary: [140, 59, 43],
    subtitleTint: [246, 221, 215],
    surface: [250, 245, 243],
  },
  {
    id: 'bronze',
    name: 'Warm Bronze',
    hex: '#5C492E',
    primary: [92, 73, 46],
    subtitleTint: [238, 229, 215],
    surface: [248, 246, 241],
  },
];

export type ReportPaperSize = 'a4' | 'f4' | 'a3';
export type ReportPaperOrientation = 'portrait' | 'landscape';

export const REPORT_PAPER_MM: Record<ReportPaperSize, { width: number; height: number; label: string; desc: string }> = {
  a4: { width: 210, height: 297, label: 'A4', desc: 'Standar dokumen umum' },
  f4: { width: 215, height: 330, label: 'F4 / Folio', desc: 'Standar dokumen proyek Indonesia' },
  a3: { width: 297, height: 420, label: 'A3', desc: 'Format lembar lebar teknis' },
};

export interface PdfReportBranding {
  themeId: PdfThemeId;
  customPrimaryHex?: string;
  projectTitle?: string;
  clientName?: string;
  preparedBy?: string;
  logoDataUrl?: string | null;
  logoAspectRatio?: number; // width / height
  includeRecommendations?: boolean;
  includeSiteClimate?: boolean;
  paperSize?: ReportPaperSize;
  paperOrientation?: ReportPaperOrientation;
}

export interface OttvDirectionRow {
  name: string;
  short: string;
  areaM2: number;
  wwrPct: number;
  frameShort: string;
  sf: number;
  cw: number;
  cg: number;
  rg: number;
  tot: number;
  pass: boolean;
}

export interface PdfReportData {
  generatedBy: string;
  unitSystem: UnitSystem;
  branding?: PdfReportBranding;
  siteClimate?: SiteClimateSummary | null;
  ottv: {
    city: string;
    typologyName?: string;
    limit?: number;
    activeFacadeName: string;
    totalAreaM2: number;
    wwrPct: number;
    glassName: string;
    shadingName: string;
    alphaEff: number;
    uw: number;
    ufSys: number;
    tdek: number;
    mass: number;
    totalThick: number;
    avg: number;
    maxVal: number;
    maxDir: string;
    minVal: number;
    minDir: string;
    passCount: number;
    activeCount: number;
    pass: boolean;
    rows: OttvDirectionRow[];
  };
  rttv: {
    city: string;
    ar: number;
    as: number;
    alpha: number;
    ur: number;
    us: number;
    sc: number;
    sf: number;
    tdeq: number;
    srr: number;
    termRad: number;
    total: number;
    limit: number;
    pass: boolean;
    curvePts?: { p: number; v: number }[];
  };
  ike: {
    typologyName: string;
    area: number;
    tariff: number;
    ac: number;
    light: number;
    equip: number;
    util: number;
    totalKwh: number;
    ikeMonth: number;
    ikeYear: number;
    costLabel: string;
    co2Ton: number;
    status: string;
    criteria?: {
      se: number;
      ef: number;
      ce: number;
    };
  };
}

export interface ResolvedPdfTheme {
  primaryHex: string;
  primaryRgb: [number, number, number];
  tintHex: string;
  surfaceHex: string;
  borderTintHex: string;
  subtitleTintRgb: [number, number, number];
  surfaceRgb: [number, number, number];
}

export function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return [31, 92, 70];
  }
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return (
    '#' +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function mixWithWhite(rgb: [number, number, number], whiteRatio: number): [number, number, number] {
  return [
    Math.round(rgb[0] * (1 - whiteRatio) + 255 * whiteRatio),
    Math.round(rgb[1] * (1 - whiteRatio) + 255 * whiteRatio),
    Math.round(rgb[2] * (1 - whiteRatio) + 255 * whiteRatio),
  ];
}

export function resolvePdfTheme(branding?: PdfReportBranding): ResolvedPdfTheme {
  if (branding?.themeId === 'custom' && branding.customPrimaryHex) {
    const primaryRgb = hexToRgb(branding.customPrimaryHex);
    const subtitleTintRgb = mixWithWhite(primaryRgb, 0.84);
    const surfaceRgb = mixWithWhite(primaryRgb, 0.95);
    const borderRgb = mixWithWhite(primaryRgb, 0.72);
    return {
      primaryHex: rgbToHex(primaryRgb),
      primaryRgb,
      tintHex: rgbToHex(mixWithWhite(primaryRgb, 0.9)),
      surfaceHex: rgbToHex(surfaceRgb),
      borderTintHex: rgbToHex(borderRgb),
      subtitleTintRgb,
      surfaceRgb,
    };
  }
  const preset =
    PDF_THEME_PRESETS.find((t) => t.id === branding?.themeId) || PDF_THEME_PRESETS[0];
  const borderRgb = mixWithWhite(preset.primary, 0.72);
  return {
    primaryHex: preset.hex,
    primaryRgb: preset.primary,
    tintHex: rgbToHex(mixWithWhite(preset.primary, 0.91)),
    surfaceHex: rgbToHex(preset.surface),
    borderTintHex: rgbToHex(borderRgb),
    subtitleTintRgb: preset.subtitleTint,
    surfaceRgb: preset.surface,
  };
}

export function buildPdfFileName(branding?: PdfReportBranding, now = new Date()): string {
  const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const projectTitle = branding?.projectTitle?.trim();
  const slug = projectTitle
    ? projectTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 36)
    : 'Green-Building-Lab';
  return `Laporan-Teknis-${slug || 'Green-Building-Lab'}-${dateStamp}.pdf`;
}

// ============================================================================
// TAILWIND V4 COLOR SANITIZER FOR HTML2CANVAS (RESOLVES OKLCH / OKLAB / COLOR-MIX)
// ============================================================================

const UNSUPPORTED_COLOR_FN_RE = /\b(oklch|oklab|lch|lab|color-mix)\(/i;

function createCssColorResolver() {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const cache = new Map<string, string>();

  return (cssColor: string): string => {
    const trimmed = cssColor.trim();
    const cached = cache.get(trimmed);
    if (cached) return cached;
    if (!ctx) return '#171B18';

    try {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000000';
      ctx.fillStyle = trimmed;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      const a = Number((data[3] / 255).toFixed(3));
      const resolved =
        a >= 0.999
          ? `rgb(${data[0]}, ${data[1]}, ${data[2]})`
          : `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${a})`;
      cache.set(trimmed, resolved);
      return resolved;
    } catch {
      cache.set(trimmed, '#171B18');
      return '#171B18';
    }
  };
}

function replaceModernColorFunctions(cssText: string, resolveColor: (c: string) => string): string {
  if (!UNSUPPORTED_COLOR_FN_RE.test(cssText)) return cssText;

  const fnNames = ['color-mix(', 'oklch(', 'oklab(', 'lch(', 'lab('];
  let out = '';
  let i = 0;

  while (i < cssText.length) {
    let matchedName: string | null = null;
    const lowerSlice = cssText.slice(i, i + 12).toLowerCase();
    for (const fn of fnNames) {
      if (lowerSlice.startsWith(fn)) {
        // Ensure function name is not part of a longer identifier (e.g. "my-lab(")
        const prevChar = i > 0 ? cssText[i - 1] : '';
        if (!/[a-zA-Z0-9_-]/.test(prevChar)) {
          matchedName = fn;
          break;
        }
      }
    }

    if (!matchedName) {
      out += cssText[i];
      i += 1;
      continue;
    }

    // Walk balanced parentheses
    let depth = 0;
    let end = i;
    for (let j = i; j < cssText.length; j += 1) {
      if (cssText[j] === '(') depth += 1;
      else if (cssText[j] === ')') {
        depth -= 1;
        if (depth === 0) {
          end = j + 1;
          break;
        }
      }
    }

    if (end <= i) {
      out += cssText[i];
      i += 1;
      continue;
    }

    const expr = cssText.slice(i, end);
    // Do not try to resolve expressions containing CSS custom properties like var(...)
    if (expr.includes('var(')) {
      out += 'rgba(23, 27, 24, 0.12)';
    } else {
      out += resolveColor(expr);
    }
    i = end;
  }

  return out;
}

function sanitizeClonedDocumentForHtml2Canvas(clonedDoc: Document, clonedRoot: HTMLElement) {
  const resolveColor = createCssColorResolver();

  // Force crisp light paper mode even if the active app is in Dark Mode
  clonedDoc.documentElement.classList.remove('dark');
  clonedDoc.documentElement.style.backgroundColor = '#FFFFFF';
  clonedDoc.documentElement.style.color = '#171B18';
  if (clonedDoc.body) {
    clonedDoc.body.style.backgroundColor = '#FFFFFF';
    clonedDoc.body.style.color = '#171B18';
  }

  // Sanitize inline <style> tags (where Tailwind v4 injects oklch/oklab/color-mix rules)
  const styleTags = Array.from(clonedDoc.querySelectorAll('style'));
  for (const tag of styleTags) {
    const raw = tag.textContent || '';
    if (UNSUPPORTED_COLOR_FN_RE.test(raw)) {
      tag.textContent = replaceModernColorFunctions(raw, resolveColor);
    }
  }

  // Also sanitize computed color properties on all elements within the captured sheet
  const view = clonedDoc.defaultView;
  if (!view) return;

  const colorProps = [
    'color',
    'background-color',
    'border-top-color',
    'border-right-color',
    'border-bottom-color',
    'border-left-color',
    'outline-color',
  ] as const;

  const nodes: Element[] = [clonedRoot, ...Array.from(clonedRoot.querySelectorAll('*'))];
  for (const node of nodes) {
    if (!(node instanceof clonedDoc.defaultView.HTMLElement)) continue;
    const cs = view.getComputedStyle(node);
    for (const prop of colorProps) {
      const val = cs.getPropertyValue(prop);
      if (val && UNSUPPORTED_COLOR_FN_RE.test(val)) {
        node.style.setProperty(prop, resolveColor(val));
      }
    }
    const bgImg = cs.getPropertyValue('background-image');
    if (bgImg && bgImg !== 'none' && UNSUPPORTED_COLOR_FN_RE.test(bgImg)) {
      node.style.setProperty('background-image', 'none');
    }
    const boxShadow = cs.getPropertyValue('box-shadow');
    if (boxShadow && boxShadow !== 'none' && UNSUPPORTED_COLOR_FN_RE.test(boxShadow)) {
      node.style.setProperty('box-shadow', 'none');
    }
  }
}

/**
 * Primary PDF generator using `html2canvas` + `jsPDF`.
 * Captures each `[data-pdf-page]` A4 sheet at 2x resolution for crisp print output,
 * sanitizing Tailwind v4 color functions so capture works cleanly in Light & Dark modes.
 */
export async function exportReportElementToPdf(
  containerEl: HTMLElement,
  data: PdfReportData
): Promise<string> {
  // Ensure webfonts (Cormorant Garamond, Plus Jakarta Sans, JetBrains Mono) are ready
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if font readiness rejects
    }
  }

  // Give the browser two animation frames to finalize layout & SVG geometry
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );

  const pageNodes = Array.from(containerEl.querySelectorAll<HTMLElement>('[data-pdf-page]'));
  const targets = pageNodes.length > 0 ? pageNodes : [containerEl];

  const paperKey: ReportPaperSize = data.branding?.paperSize || 'a4';
  const orientation: ReportPaperOrientation = data.branding?.paperOrientation || 'portrait';
  const basePaper = REPORT_PAPER_MM[paperKey] || REPORT_PAPER_MM.a4;
  const formatTuple: [number, number] =
    orientation === 'landscape'
      ? [basePaper.height, basePaper.width]
      : [basePaper.width, basePaper.height];

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: formatTuple,
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  for (let i = 0; i < targets.length; i += 1) {
    const pageEl = targets[i];
    const width = Math.max(1, Math.round(pageEl.offsetWidth || 794));
    const height = Math.max(1, Math.round(pageEl.offsetHeight || 1123));

    const canvas = await html2canvas(pageEl, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#FFFFFF',
      logging: false,
      width,
      height,
      windowWidth: width,
      windowHeight: height,
      scrollX: 0,
      scrollY: 0,
      onclone: (clonedDoc, clonedEl) => {
        sanitizeClonedDocumentForHtml2Canvas(clonedDoc, clonedEl);
      },
    });

    if (i > 0) {
      doc.addPage(formatTuple, orientation);
    }

    const imgData = canvas.toDataURL('image/png', 1.0);
    const imgRatio = canvas.width / canvas.height;
    const pageRatio = pageW / pageH;

    let drawW = pageW;
    let drawH = pageW / imgRatio;
    let offsetX = 0;
    let offsetY = 0;

    if (drawH > pageH) {
      drawH = pageH;
      drawW = pageH * imgRatio;
      offsetX = (pageW - drawW) / 2;
    } else if (Math.abs(imgRatio - pageRatio) < 0.015) {
      drawW = pageW;
      drawH = pageH;
    } else {
      offsetY = 0;
    }

    doc.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH, `page-${i + 1}`, 'FAST');
  }

  const fileName = buildPdfFileName(data.branding);
  doc.save(fileName);
  return fileName;
}

/**
 * Pure vector jsPDF fallback kept for resilient emergency fallback if canvas capture is blocked.
 */
export function exportGreenBuildingPdfFallback(data: PdfReportData): string {
  const u = data.unitSystem;
  const lbl = getUnitLabels(u);
  const fluxDec = u === 'metric' ? 1 : 2;
  const ottvLimitSi = data.ottv.limit ?? 35;
  const sni35 = toDisplayFlux(ottvLimitSi, u);

  const branding = data.branding;
  const theme = resolvePdfTheme(branding);
  const projectTitle = branding?.projectTitle?.trim();
  const authorLine = branding?.preparedBy?.trim() || data.generatedBy;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentW = pageW - marginX * 2;

  const now = new Date();
  const dateStr = now.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const primary = theme.primaryRgb;
  const subtitleTint = theme.subtitleTintRgb;
  const surface = theme.surfaceRgb;
  const ink: [number, number, number] = [23, 27, 24];
  const muted: [number, number, number] = [96, 108, 101];
  const hairline: [number, number, number] = [220, 218, 211];
  const alert: [number, number, number] = [158, 74, 42];

  const headerH = 28;
  doc.setFillColor(...primary);
  doc.rect(0, 0, pageW, headerH, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(
    projectTitle || 'Green Building Lab — Laporan Ringkasan Teknis',
    marginX,
    12
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...subtitleTint);
  doc.text(
    `SNI 6389:2020 & Permen ESDM 13/2012  |  ${lbl.systemName}  |  ${dateStr}`,
    marginX,
    18.5
  );
  doc.text(`Disusun oleh: ${authorLine}`, marginX, 23.5);

  let y = headerH + 8;
  const rttvLimDisp = toDisplayFlux(data.rttv.limit, u);
  const co2Disp = Math.round(toDisplayCo2Ton(data.ike.co2Ton, u)).toLocaleString('id-ID');

  const cards = [
    {
      title: 'OTTV Terbobot',
      val: `${toDisplayFlux(data.ottv.avg, u).toFixed(fluxDec)} ${lbl.fluxAscii}`,
      sub: `${data.ottv.pass ? 'LULUS' : 'TIDAK LULUS'} · ${data.ottv.city}`,
      ok: data.ottv.pass,
    },
    {
      title: 'RTTV Atap',
      val: `${toDisplayFlux(data.rttv.total, u).toFixed(fluxDec)} ${lbl.fluxAscii}`,
      sub: `${data.rttv.pass ? 'LULUS' : 'MELEBIHI'} (<= ${rttvLimDisp.toFixed(fluxDec)})`,
      ok: data.rttv.pass,
    },
    {
      title: 'IKE Bulanan',
      val: `${toDisplayIke(data.ike.ikeMonth, u).toFixed(2)} ${lbl.ikeMonthAscii}`,
      sub: `${data.ike.status} · ${co2Disp} ${lbl.co2TonAscii}`,
      ok: data.ike.status !== 'Boros',
    },
  ];

  const cardW = (contentW - 8) / 3;
  cards.forEach((c, idx) => {
    const x = marginX + idx * (cardW + 4);
    doc.setFillColor(...surface);
    doc.setDrawColor(...hairline);
    doc.roundedRect(x, y, cardW, 24, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...muted);
    doc.text(c.title, x + 3, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...ink);
    doc.text(c.val, x + 3, y + 13.5);
    doc.setFontSize(7);
    doc.setTextColor(...(c.ok ? primary : alert));
    doc.text(c.sub, x + 3, y + 20);
  });

  y += 32;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...muted);
  doc.text(
    `OTTV Aktif (${data.ottv.activeFacadeName}): Uw ${toDisplayU(data.ottv.uw, u).toFixed(2)} ${lbl.uValAscii}, TDEk ${toDisplayDeltaT(data.ottv.tdek, u).toFixed(0)} ${lbl.deltaT}, Tebal ${toDisplayThickness(data.ottv.totalThick, u)} ${lbl.thickness} (${Math.round(toDisplayMass(data.ottv.mass, u))} ${lbl.mass}), Luas ${toDisplayArea(data.ottv.totalAreaM2, u)} ${u === 'metric' ? 'm2' : 'ft2'}, Batas <= ${sni35.toFixed(fluxDec)} ${lbl.fluxAscii}.`,
    marginX,
    y,
    { maxWidth: contentW }
  );

  doc.setFontSize(7);
  doc.text(`${authorLine}  |  Green Building Lab`, marginX, pageH - 12);

  const fileName = buildPdfFileName(branding, now);
  doc.save(fileName);
  return fileName;
}
