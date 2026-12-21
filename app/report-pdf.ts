import { chartColors, layoutReport, PAGE_HEIGHT, PAGE_WIDTH, reportFilename } from './report-layout';
import type { Drawing, Font, ReportData } from './report-layout';
import { createImagePdf } from './pdf-document';

const scale = 3;
function fontString(font: Font) {
  return `${font.bold ? '600' : '400'} ${font.size}px Arial, sans-serif`;
}
function draw(ctx: CanvasRenderingContext2D, item: Drawing, logo: HTMLImageElement | null) {
  if (item.kind === 'text') {
    ctx.font = fontString(item.font);
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, item.x, item.y);
  } else if (item.kind === 'rect') {
    ctx.fillStyle = item.fill;
    ctx.fillRect(item.x, item.y, item.w, item.h);
    if (item.stroke) {
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = item.stroke;
      ctx.strokeRect(item.x, item.y, item.w, item.h);
    }
  } else if (item.kind === 'logo') {
    if (logo) ctx.drawImage(logo, item.x, item.y, item.w, item.h);
    else {
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.fillStyle = '#062744';
      ctx.fillText('SANTIS Training AG', item.x, item.y + 10);
    }
  } else {
    const total = item.counts.reduce((sum, count) => sum + count, 0);
    if (!total) return;
    if (item.pie) {
      const radius = item.h / 2;
      const cx = item.x + item.w / 2;
      const cy = item.y + radius;
      let start = -Math.PI / 2;
      item.counts.forEach((count, index) => {
        if (!count) return;
        const end = start + 2 * Math.PI * count / total;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, start, end);
        ctx.closePath();
        ctx.fillStyle = chartColors[index % chartColors.length];
        ctx.fill();
        if (count < total) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
        start = end;
      });
    } else {
      const available = item.w * 0.78;
      const columnWidth = available / item.counts.length;
      const start = item.x + (item.w - available) / 2;
      ctx.fillStyle = '#d9e3ec';
      ctx.fillRect(start, item.y + item.h, available, 0.75);
      item.counts.forEach((count, index) => {
        ctx.fillStyle = chartColors[index % chartColors.length];
        const barHeight = item.h * count / total;
        ctx.fillRect(start + columnWidth * (index + 0.15), item.y + item.h - barHeight, columnWidth * 0.7, barHeight);
      });
    }
  }
}

export async function downloadGroupReport(data: ReportData) {
  const date = new Date();
  const logoImage = new Image();
  logoImage.src = '/santis.png';
  const logo = await logoImage.decode().then(() => logoImage, () => null);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PAGE_WIDTH * scale);
  canvas.height = Math.round(PAGE_HEIGHT * scale);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas not available');
  ctx.scale(canvas.width / PAGE_WIDTH, canvas.height / PAGE_HEIGHT);
  ctx.textBaseline = 'top';
  const pages = layoutReport(data, (text, font) => {
    ctx.font = fontString(font);
    return ctx.measureText(text).width;
  }, date);
  const images = [];
  for (const page of pages) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
    page.forEach(item => draw(ctx, item, logo));
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(result => result ? resolve(result) : reject(new Error('PDF page could not be rendered')), 'image/jpeg', 0.95));
    images.push({ bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height });
  }
  const pdf = createImagePdf(images);
  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = reportFilename(data.groupName, date);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
