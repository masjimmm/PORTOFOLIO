export interface ChartPngMeta {
  filePrefix: string;
  title: string;
  subtitle: string;
  kpiItems: { label: string; value: string; accent?: 'emerald' | 'alert' | 'ink' }[];
  legendItems?: { label: string; color: string }[];
}

function inlineSvgStyles(sourceSvg: SVGSVGElement, clonedSvg: SVGSVGElement) {
  const srcEls = sourceSvg.querySelectorAll('*');
  const dstEls = clonedSvg.querySelectorAll('*');

  const styleProps = [
    'fill',
    'fill-opacity',
    'stroke',
    'stroke-width',
    'stroke-dasharray',
    'stroke-opacity',
    'opacity',
    'font-size',
    'font-weight',
    'text-anchor',
    'dominant-baseline',
  ] as const;

  srcEls.forEach((srcEl, idx) => {
    const dstEl = dstEls[idx] as SVGElement | undefined;
    if (!dstEl) return;
    const computed = window.getComputedStyle(srcEl);
    styleProps.forEach((prop) => {
      const val = computed.getPropertyValue(prop);
      if (val && val !== 'none' && val !== 'normal' && val !== '') {
        // Keep dark-mode light text readable on white report paper
        if (prop === 'fill' && (val === 'rgb(238, 241, 239)' || val === 'rgb(255, 255, 255)')) {
          dstEl.style.setProperty('fill', '#171B18');
        } else {
          dstEl.style.setProperty(prop, val);
        }
      }
    });

    const ff = computed.getPropertyValue('font-family');
    if (ff && ff.toLowerCase().includes('mono')) {
      dstEl.style.setProperty(
        'font-family',
        'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
      );
    } else if (dstEl.tagName.toLowerCase() === 'text' || dstEl.tagName.toLowerCase() === 'tspan') {
      dstEl.style.setProperty(
        'font-family',
        '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
      );
    }
  });
}

export async function exportComparisonChartPng(
  chartContainer: HTMLElement | null,
  meta: ChartPngMeta
): Promise<string> {
  if (!chartContainer) {
    throw new Error('Elemen grafik belum tersedia untuk diekspor.');
  }

  const svgEl = chartContainer.querySelector('svg.recharts-surface') as SVGSVGElement | null;
  if (!svgEl) {
    throw new Error('Grafik SVG tidak ditemukan pada container.');
  }

  const rect = svgEl.getBoundingClientRect();
  const svgW = Math.max(560, Math.round(rect.width || 720));
  const svgH = Math.max(220, Math.round(rect.height || 260));

  const cloned = svgEl.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(svgW));
  cloned.setAttribute('height', String(svgH));
  if (!cloned.getAttribute('viewBox')) {
    cloned.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
  }
  inlineSvgStyles(svgEl, cloned);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(cloned);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Gagal merender grafik SVG menjadi gambar PNG.'));
      image.src = svgUrl;
    });

    // High-resolution 3x print-ready canvas layout
    const scale = 3;
    const padX = 36;
    const headerH = 82;
    const kpiH = 66;
    const legendH = meta.legendItems && meta.legendItems.length > 0 ? 28 : 10;
    const footerH = 38;
    const canvasW = Math.max(820, svgW + padX * 2);
    const canvasH = headerH + kpiH + legendH + svgH + footerH + 24;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW * scale;
    canvas.height = canvasH * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context tidak tersedia.');
    }

    ctx.scale(scale, scale);

    // Crisp white paper background for technical report attachment
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Top emerald accent bar
    ctx.fillStyle = '#1F5C46';
    ctx.fillRect(0, 0, canvasW, 6);

    // Header Title & Subtitle
    ctx.fillStyle = '#171B18';
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.fillText(meta.title, padX, 38);

    ctx.fillStyle = '#5F6C64';
    ctx.font = '400 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.fillText(meta.subtitle, padX, 58);

    // Subtle divider under header
    ctx.strokeStyle = '#E5E3DC';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, 72);
    ctx.lineTo(canvasW - padX, 72);
    ctx.stroke();

    // Executive KPI Strip (3 cards)
    const kpiCount = Math.max(1, meta.kpiItems.length);
    const kpiGap = 12;
    const kpiW = (canvasW - padX * 2 - kpiGap * (kpiCount - 1)) / kpiCount;
    const kpiY = headerH + 4;

    meta.kpiItems.forEach((item, idx) => {
      const x = padX + idx * (kpiW + kpiGap);
      ctx.fillStyle = item.accent === 'emerald' ? '#EDF6F2' : '#F7F6F3';
      ctx.strokeStyle = item.accent === 'emerald' ? '#C6E1D5' : '#E5E3DC';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, kpiY, kpiW, 54, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#5F6C64';
      ctx.font = '500 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      ctx.fillText(item.label, x + 12, kpiY + 19);

      ctx.fillStyle =
        item.accent === 'emerald'
          ? '#1F5C46'
          : item.accent === 'alert'
          ? '#9E4A2A'
          : '#171B18';
      ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.fillText(item.value, x + 12, kpiY + 41);
    });

    // Optional crisp legend row
    const chartTopY = kpiY + 54 + legendH + 8;
    if (meta.legendItems && meta.legendItems.length > 0) {
      let lx = padX;
      const ly = kpiY + 74;
      meta.legendItems.forEach((leg) => {
        ctx.fillStyle = leg.color;
        ctx.fillRect(lx, ly - 8, 10, 10);
        ctx.fillStyle = '#424D46';
        ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
        ctx.fillText(leg.label, lx + 15, ly + 1);
        lx += ctx.measureText(leg.label).width + 36;
      });
    }

    // Draw high-DPI Recharts SVG centered horizontally
    const drawX = Math.round((canvasW - svgW) / 2);
    ctx.drawImage(img, drawX, chartTopY, svgW, svgH);

    // Footer metadata
    const footerY = canvasH - 16;
    ctx.strokeStyle = '#ECEAE3';
    ctx.beginPath();
    ctx.moveTo(padX, footerY - 16);
    ctx.lineTo(canvasW - padX, footerY - 16);
    ctx.stroke();

    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    ctx.fillStyle = '#6B7770';
    ctx.font = '400 10px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.fillText(
      'Green Building Lab — Jimmy Juan, S.Tr.T., IAI · Lampiran Grafik Perbandingan Kinerja Bangunan',
      padX,
      footerY
    );
    const rightText = `Diekspor ${dateStr} · 3× HD PNG`;
    const rtW = ctx.measureText(rightText).width;
    ctx.fillText(rightText, canvasW - padX - rtW, footerY);

    const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const fileName = `${meta.filePrefix}-${dateStamp}.png`;

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0)
    );
    if (!pngBlob) {
      throw new Error('Gagal membuat berkas gambar PNG.');
    }

    const downloadUrl = URL.createObjectURL(pngBlob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);

    return fileName;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
