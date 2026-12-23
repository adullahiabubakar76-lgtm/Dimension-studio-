import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import { PassportPreset, PrintPaperPreset } from '../types/studio';
import { loadImageElement, renderPassportPrintSheet } from './imageResizer';

export function triggerBlobDownload(blobOrUrl: Blob | string, filename: string): void {
  const isBlob = typeof blobOrUrl !== 'string';
  const url = isBlob ? URL.createObjectURL(blobOrUrl) : blobOrUrl;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (isBlob) {
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}

export function sanitizeFileSlug(name: string, fallback = 'studio-asset'): string {
  const base = name.replace(/\.[^/.]+$/, '').trim().toLowerCase();
  const slug = base.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return slug || fallback;
}

export function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Failed to export canvas image.'));
        else resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

/**
 * Dynamically converts iPhone .heic/.heif files to standard JPEG in the browser.
 * Leaves all other image formats untouched.
 */
export async function convertHeicFileIfNeeded(file: File): Promise<File> {
  const lower = file.name.toLowerCase();
  const isHeic =
    lower.endsWith('.heic') ||
    lower.endsWith('.heif') ||
    file.type === 'image/heic' ||
    file.type === 'image/heif';

  if (!isHeic) return file;

  try {
    const heicModule = await import('heic2any');
    const convert = heicModule.default;
    const output = await convert({
      blob: file,
      toType: 'image/jpeg',
      quality: 0.92,
    });
    const resultBlob = Array.isArray(output) ? output[0] : output;
    if (!resultBlob) return file;
    const newName = file.name.replace(/\.(heic|heif)$/i, '.jpg');
    return new File([resultBlob], newName, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

/**
 * Encodes a canvas under a strict KB budget by adjusting quality and, if needed,
 * gently downscaling dimensions (ideal for exam/visa/bank upload portals).
 */
export async function encodeCanvasUnderKb(
  sourceCanvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png',
  maxKb: number | null,
  preferredQuality = 0.92
): Promise<{ blob: Blob; width: number; height: number; qualityUsed: number }> {
  if (!maxKb || maxKb <= 0 || mimeType === 'image/png') {
    const blob = await canvasToBlobAsync(sourceCanvas, mimeType, preferredQuality);
    return {
      blob,
      width: sourceCanvas.width,
      height: sourceCanvas.height,
      qualityUsed: preferredQuality,
    };
  }

  const maxBytes = maxKb * 1024;
  let workingCanvas = sourceCanvas;
  let width = sourceCanvas.width;
  let height = sourceCanvas.height;

  for (let scaleStep = 0; scaleStep < 5; scaleStep++) {
    // Quick check at preferred quality
    const initial = await canvasToBlobAsync(workingCanvas, mimeType, preferredQuality);
    if (initial.size <= maxBytes) {
      return { blob: initial, width, height, qualityUsed: preferredQuality };
    }

    // Binary search quality between 0.25 and preferredQuality
    let low = 0.25;
    let high = preferredQuality;
    let bestBlob: Blob | null = null;
    let bestQ = low;

    for (let i = 0; i < 6; i++) {
      const mid = (low + high) / 2;
      const attempt = await canvasToBlobAsync(workingCanvas, mimeType, mid);
      if (attempt.size <= maxBytes) {
        bestBlob = attempt;
        bestQ = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    if (bestBlob) {
      return { blob: bestBlob, width, height, qualityUsed: bestQ };
    }

    // Still too large at low quality — scale down by 20% and retry
    const nextW = Math.max(120, Math.round(width * 0.8));
    const nextH = Math.max(60, Math.round(height * 0.8));
    if (nextW === width && nextH === height) break;

    const scaled = document.createElement('canvas');
    scaled.width = nextW;
    scaled.height = nextH;
    const ctx = scaled.getContext('2d');
    if (!ctx) break;
    ctx.fillStyle = '#FFFFFF';
    if (mimeType === 'image/jpeg') ctx.fillRect(0, 0, nextW, nextH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(workingCanvas, 0, 0, width, height, 0, 0, nextW, nextH);
    workingCanvas = scaled;
    width = nextW;
    height = nextH;
  }

  const fallbackBlob = await canvasToBlobAsync(workingCanvas, mimeType, 0.28);
  return { blob: fallbackBlob, width, height, qualityUsed: 0.28 };
}

/* ============================================================================
 * 1. SIGNATURE CLEANER & EXACT-KB RESIZER
 * ============================================================================ */

export type SignatureInkColor = 'black' | 'navy' | 'original';

export interface SignatureCleanOptions {
  threshold: number; // 0..100 (higher removes more gray paper)
  strength: number; // 0..100 (ink darkness boost)
  inkColor: SignatureInkColor;
  transparent: boolean;
  cropTight: boolean;
  maxKb: number | null; // null = full quality PNG/JPG
  outputFormat?: 'image/png' | 'image/jpeg';
}

export async function renderCleanedSignature(
  img: HTMLImageElement,
  opts: SignatureCleanOptions
): Promise<{ blob: Blob; url: string; width: number; height: number; format: 'image/png' | 'image/jpeg' }> {
  const maxDim = 1800;
  const natW = img.naturalWidth || img.width || 800;
  const natH = img.naturalHeight || img.height || 300;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Estimate bright paper baseline using top-percentile luminance sampling
  const lumSamples: number[] = [];
  const step = Math.max(1, Math.floor((w * h) / 4000));
  for (let i = 0; i < data.length; i += 4 * step) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    lumSamples.push(lum);
  }
  lumSamples.sort((a, b) => a - b);
  const paperLum = lumSamples[Math.min(lumSamples.length - 1, Math.floor(lumSamples.length * 0.85))] || 235;

  // Cutoff below paper luminance where pixels are considered ink
  const thresholdShift = 18 + (opts.threshold / 100) * 145;
  const cutoff = Math.max(60, paperLum - thresholdShift * 0.55);
  const softness = Math.max(12, 58 - (opts.strength / 100) * 40);

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let hasInk = false;

  const targetRgb =
    opts.inkColor === 'navy'
      ? [16, 42, 118]
      : opts.inkColor === 'black'
        ? [17, 24, 39]
        : null;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Normalized ink density: 0 = pure paper, 1 = solid ink
      let inkAlpha = (cutoff - lum) / softness;
      inkAlpha = Math.max(0, Math.min(1, inkAlpha));

      // Apply darkness curve
      if (inkAlpha > 0) {
        const boost = 1 + (opts.strength / 100) * 1.4;
        inkAlpha = Math.min(1, Math.pow(inkAlpha, 1 / boost));
      }

      if (inkAlpha > 0.08) {
        hasInk = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }

      const inkR = targetRgb ? targetRgb[0] : Math.max(0, Math.round(r * 0.65));
      const inkG = targetRgb ? targetRgb[1] : Math.max(0, Math.round(g * 0.65));
      const inkB = targetRgb ? targetRgb[2] : Math.max(0, Math.round(b * 0.65));

      if (opts.transparent) {
        data[idx] = inkR;
        data[idx + 1] = inkG;
        data[idx + 2] = inkB;
        data[idx + 3] = Math.round(inkAlpha * 255);
      } else {
        data[idx] = Math.round(255 * (1 - inkAlpha) + inkR * inkAlpha);
        data[idx + 1] = Math.round(255 * (1 - inkAlpha) + inkG * inkAlpha);
        data[idx + 2] = Math.round(255 * (1 - inkAlpha) + inkB * inkAlpha);
        data[idx + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  let finalCanvas = work;
  if (opts.cropTight && hasInk && maxX > minX && maxY > minY) {
    const padX = Math.max(20, Math.round((maxX - minX) * 0.08));
    const padY = Math.max(16, Math.round((maxY - minY) * 0.16));
    const sx = Math.max(0, minX - padX);
    const sy = Math.max(0, minY - padY);
    const sw = Math.min(w - sx, maxX - minX + padX * 2);
    const sh = Math.min(h - sy, maxY - minY + padY * 2);

    const cropped = document.createElement('canvas');
    cropped.width = sw;
    cropped.height = sh;
    const cctx = cropped.getContext('2d');
    if (cctx) {
      if (!opts.transparent) {
        cctx.fillStyle = '#FFFFFF';
        cctx.fillRect(0, 0, sw, sh);
      }
      cctx.drawImage(work, sx, sy, sw, sh, 0, 0, sw, sh);
      finalCanvas = cropped;
    }
  }

  const desiredFormat: 'image/png' | 'image/jpeg' =
    opts.outputFormat ?? (opts.transparent ? 'image/png' : 'image/jpeg');

  const encoded = await encodeCanvasUnderKb(
    finalCanvas,
    desiredFormat,
    desiredFormat === 'image/jpeg' ? opts.maxKb : null,
    0.92
  );

  // If user requested max KB on a transparent PNG and it exceeds target, keep PNG unless very large, or resize cleanly
  let finalBlob = encoded.blob;
  let finalW = encoded.width;
  let finalH = encoded.height;
  if (desiredFormat === 'image/png' && opts.maxKb && finalBlob.size > opts.maxKb * 1024) {
    const ratio = Math.sqrt((opts.maxKb * 1024) / finalBlob.size) * 0.92;
    const nw = Math.max(180, Math.round(finalCanvas.width * ratio));
    const nh = Math.max(80, Math.round(finalCanvas.height * ratio));
    const resized = document.createElement('canvas');
    resized.width = nw;
    resized.height = nh;
    const rctx = resized.getContext('2d');
    if (rctx) {
      rctx.imageSmoothingEnabled = true;
      rctx.imageSmoothingQuality = 'high';
      rctx.drawImage(finalCanvas, 0, 0, nw, nh);
      finalBlob = await canvasToBlobAsync(resized, 'image/png');
      finalW = nw;
      finalH = nh;
    }
  }

  return {
    blob: finalBlob,
    url: URL.createObjectURL(finalBlob),
    width: finalW,
    height: finalH,
    format: desiredFormat,
  };
}

/* ============================================================================
 * 2. MULTI-PHOTO IMAGE TO PDF CONVERTER
 * ============================================================================ */

export interface PdfImageInput {
  name: string;
  url: string;
}

export interface PdfExportOptions {
  pageSize: 'a4' | 'letter' | 'fit';
  orientation: 'auto' | 'portrait' | 'landscape';
  marginMm: number;
  quality: number; // 0.5..0.95
  title?: string;
}

export async function generateImagesPdf(
  items: PdfImageInput[],
  opts: PdfExportOptions
): Promise<{ blob: Blob; url: string; pageCount: number; byteSize: number }> {
  if (items.length === 0) {
    throw new Error('Add at least one image to generate a PDF.');
  }

  const pageDimsMm = {
    a4: { w: 210, h: 297 },
    letter: { w: 215.9, h: 279.4 },
  };

  let pdf: jsPDF | null = null;

  for (let i = 0; i < items.length; i++) {
    const img = await loadImageElement(items[i].url);
    const natW = img.naturalWidth || 1200;
    const natH = img.naturalHeight || 900;

    // Limit extreme dimensions so mobile RAM stays comfortable while keeping print crispness
    const maxEdge = 2200;
    const scale = Math.min(1, maxEdge / Math.max(natW, natH));
    const drawW = Math.max(1, Math.round(natW * scale));
    const drawH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = drawW;
    canvas.height = drawH;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, drawW, drawH);
    ctx.drawImage(img, 0, 0, drawW, drawH);
    const dataUrl = canvas.toDataURL('image/jpeg', opts.quality);

    if (opts.pageSize === 'fit') {
      // 96 DPI approx -> mm (25.4 / 96) with cap so PDF viewers scale neatly
      const pageW = Math.max(60, Math.min(350, drawW * 0.2));
      const pageH = pageW * (drawH / drawW);
      const orient = pageW >= pageH ? 'landscape' : 'portrait';
      if (!pdf) {
        pdf = new jsPDF({ orientation: orient, unit: 'mm', format: [pageW, pageH] });
      } else {
        pdf.addPage([pageW, pageH], orient);
      }
      pdf.addImage(dataUrl, 'JPEG', 0, 0, pageW, pageH);
    } else {
      const base = pageDimsMm[opts.pageSize];
      const useLandscape =
        opts.orientation === 'landscape' ||
        (opts.orientation === 'auto' && drawW > drawH * 1.05);
      const orient = useLandscape ? 'landscape' : 'portrait';
      const pageW = useLandscape ? base.h : base.w;
      const pageH = useLandscape ? base.w : base.h;

      if (!pdf) {
        pdf = new jsPDF({ orientation: orient, unit: 'mm', format: opts.pageSize });
      } else {
        pdf.addPage(opts.pageSize, orient);
      }

      const margin = Math.max(0, Math.min(30, opts.marginMm));
      const availW = Math.max(20, pageW - margin * 2);
      const availH = Math.max(20, pageH - margin * 2);
      const ratio = Math.min(availW / drawW, availH / drawH);
      const renderW = drawW * ratio;
      const renderH = drawH * ratio;
      const offsetX = (pageW - renderW) / 2;
      const offsetY = (pageH - renderH) / 2;

      pdf.addImage(dataUrl, 'JPEG', offsetX, offsetY, renderW, renderH);
    }
  }

  if (!pdf) {
    throw new Error('Could not render PDF pages.');
  }

  if (opts.title?.trim()) {
    pdf.setProperties({ title: opts.title.trim() });
  }

  const blob = pdf.output('blob');
  return {
    blob,
    url: URL.createObjectURL(blob),
    pageCount: items.length,
    byteSize: blob.size,
  };
}

/* ============================================================================
 * 3. PRIVACY BLUR & REDACT TOOL
 * ============================================================================ */

export interface RedactRegion {
  id: string;
  x: number; // 0..1 normalized
  y: number;
  w: number;
  h: number;
  mode: 'blur' | 'pixelate' | 'blackout';
}

export async function renderBlurredImage(
  img: HTMLImageElement,
  regions: RedactRegion[],
  strength: number // 4..36
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const natW = img.naturalWidth || img.width || 1200;
  const natH = img.naturalHeight || img.height || 800;
  const maxDim = 2400;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(img, 0, 0, w, h);

  for (const r of regions) {
    const rx = Math.max(0, Math.round(r.x * w));
    const ry = Math.max(0, Math.round(r.y * h));
    const rw = Math.max(4, Math.min(w - rx, Math.round(r.w * w)));
    const rh = Math.max(4, Math.min(h - ry, Math.round(r.h * h)));

    if (r.mode === 'blackout') {
      ctx.fillStyle = '#09090B';
      ctx.fillRect(rx, ry, rw, rh);
      continue;
    }

    // Pixelate region via tiny offscreen canvas (bulletproof privacy & cross-browser safe)
    const blockFactor = Math.max(4, Math.round((strength / 100) * Math.max(40, Math.min(rw, rh) * 0.45) + strength * 0.7));
    const smallW = Math.max(2, Math.round(rw / blockFactor));
    const smallH = Math.max(2, Math.round(rh / blockFactor));

    const temp = document.createElement('canvas');
    temp.width = smallW;
    temp.height = smallH;
    const tctx = temp.getContext('2d');
    if (!tctx) continue;
    tctx.imageSmoothingEnabled = r.mode === 'blur';
    tctx.drawImage(img, (rx / w) * natW, (ry / h) * natH, (rw / w) * natW, (rh / h) * natH, 0, 0, smallW, smallH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();
    ctx.imageSmoothingEnabled = r.mode === 'blur';
    ctx.drawImage(temp, 0, 0, smallW, smallH, rx, ry, rw, rh);
    if (r.mode === 'blur') {
      // Soft second pass so blurred faces look smooth & natural
      ctx.globalAlpha = 0.55;
      ctx.drawImage(temp, 0, 0, smallW, smallH, rx - 3, ry - 3, rw + 6, rh + 6);
    }
    ctx.restore();
  }

  const blob = await canvasToBlobAsync(canvas, 'image/png');
  return {
    blob,
    url: URL.createObjectURL(blob),
    width: w,
    height: h,
  };
}

/* ============================================================================
 * 4. INSTAGRAM CAROUSEL & 3×3 GRID SPLITTER
 * ============================================================================ */

export interface GridSliceResult {
  index: number;
  row: number;
  col: number;
  label: string;
  width: number;
  height: number;
  blob: Blob;
  url: string;
}

export async function sliceImageGrid(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  format: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality = 0.92
): Promise<GridSliceResult[]> {
  const natW = img.naturalWidth || img.width || 1200;
  const natH = img.naturalHeight || img.height || 1200;
  const tileW = Math.floor(natW / cols);
  const tileH = Math.floor(natH / rows);

  const slices: GridSliceResult[] = [];
  let index = 1;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, tileW);
      canvas.height = Math.max(1, tileH);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      if (format === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, c * tileW, r * tileH, tileW, tileH, 0, 0, canvas.width, canvas.height);
      const blob = await canvasToBlobAsync(canvas, format, quality);
      slices.push({
        index,
        row: r + 1,
        col: c + 1,
        label: rows === 1 ? `Slide ${index}` : `Row ${r + 1} · Col ${c + 1}`,
        width: canvas.width,
        height: canvas.height,
        blob,
        url: URL.createObjectURL(blob),
      });
      index++;
    }
  }

  return slices;
}

export async function downloadGridSlicesZip(
  slices: GridSliceResult[],
  baseName: string,
  ext: 'jpg' | 'png'
): Promise<void> {
  const zip = new JSZip();
  const slug = sanitizeFileSlug(baseName, 'grid-split');
  slices.forEach((s) => {
    const num = String(s.index).padStart(2, '0');
    zip.file(`${slug}-part-${num}.${ext}`, s.blob);
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${slug}-${slices.length}-parts.zip`);
}

/* ============================================================================
 * 5. FAVICON & WEB APP ICON PACK GENERATOR
 * ============================================================================ */

function buildPngInIcoBlob(entries: { size: number; data: Uint8Array }[]): Blob {
  const headerSize = 6 + entries.length * 16;
  let totalSize = headerSize;
  for (const e of entries) totalSize += e.data.byteLength;

  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // ICONDIR header
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type = 1 (icon)
  view.setUint16(4, entries.length, true);

  let offset = headerSize;
  entries.forEach((entry, idx) => {
    const dirOffset = 6 + idx * 16;
    view.setUint8(dirOffset + 0, entry.size >= 256 ? 0 : entry.size);
    view.setUint8(dirOffset + 1, entry.size >= 256 ? 0 : entry.size);
    view.setUint8(dirOffset + 2, 0); // palette
    view.setUint8(dirOffset + 3, 0); // reserved
    view.setUint16(dirOffset + 4, 1, true); // color planes
    view.setUint16(dirOffset + 6, 32, true); // bits per pixel
    view.setUint32(dirOffset + 8, entry.data.byteLength, true);
    view.setUint32(dirOffset + 12, offset, true);
    bytes.set(entry.data, offset);
    offset += entry.data.byteLength;
  });

  return new Blob([buffer], { type: 'image/x-icon' });
}

export function buildFaviconHtmlSnippet(appName: string): string {
  const safeName = appName.replace(/["<>]/g, '').trim() || 'My Web App';
  return `<!-- ${safeName} Favicon & PWA Icons -->
<link rel="icon" type="image/x-icon" href="/favicon.ico" />
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
<link rel="manifest" href="/site.webmanifest" />`;
}

export async function generateFaviconPackZip(
  img: HTMLImageElement,
  opts: { appName: string; backgroundColor: string; paddingPct: number; rounded: boolean }
): Promise<{ zipBlob: Blob; fileCount: number; snippet: string }> {
  const zip = new JSZip();
  const sizes = [16, 32, 48, 180, 192, 512];
  const icoEntries: { size: number; data: Uint8Array }[] = [];

  const natW = img.naturalWidth || img.width || 512;
  const natH = img.naturalHeight || img.height || 512;
  const side = Math.min(natW, natH);
  const sx = (natW - side) / 2;
  const sy = (natH - side) / 2;

  for (const size of sizes) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    if (opts.rounded) {
      const r = size * 0.22;
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(size - r, 0);
      ctx.quadraticCurveTo(size, 0, size, r);
      ctx.lineTo(size, size - r);
      ctx.quadraticCurveTo(size, size, size - r, size);
      ctx.lineTo(r, size);
      ctx.quadraticCurveTo(0, size, 0, size - r);
      ctx.lineTo(0, r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.closePath();
      ctx.clip();
    }

    if (opts.backgroundColor !== 'transparent') {
      ctx.fillStyle = opts.backgroundColor;
      ctx.fillRect(0, 0, size, size);
    }

    const pad = (size * Math.max(0, Math.min(25, opts.paddingPct))) / 100;
    const inner = size - pad * 2;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, pad, pad, inner, inner);

    const blob = await canvasToBlobAsync(canvas, 'image/png');
    const filename =
      size === 180
        ? 'apple-touch-icon.png'
        : size === 192 || size === 512
          ? `android-chrome-${size}x${size}.png`
          : `favicon-${size}x${size}.png`;

    zip.file(filename, blob);

    if (size === 16 || size === 32 || size === 48) {
      const buf = new Uint8Array(await blob.arrayBuffer());
      icoEntries.push({ size, data: buf });
    }
  }

  if (icoEntries.length > 0) {
    zip.file('favicon.ico', buildPngInIcoBlob(icoEntries));
  }

  const cleanName = opts.appName.trim() || 'My Web App';
  const manifest = JSON.stringify(
    {
      name: cleanName,
      short_name: cleanName.slice(0, 12),
      icons: [
        { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
      ],
      theme_color: opts.backgroundColor === 'transparent' ? '#18181B' : opts.backgroundColor,
      background_color: '#FFFFFF',
      display: 'standalone',
    },
    null,
    2
  );

  const snippet = buildFaviconHtmlSnippet(cleanName);
  zip.file('site.webmanifest', manifest);
  zip.file('head-snippet.html', snippet);

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return { zipBlob, fileCount: sizes.length + 3, snippet };
}

/* ============================================================================
 * 6. FORMAT CONVERTER + ROTATE / FLIP / CIRCLE AVATAR / ENHANCE
 * ============================================================================ */

export interface PolishConvertOptions {
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  circleCrop: boolean;
  brightness: number; // 50..150
  contrast: number; // 50..150
  grayscale: boolean;
  format: 'image/webp' | 'image/jpeg' | 'image/png';
  quality: number; // 0.4..0.98
  maxKb: number | null;
}

export async function renderPolishedConvertedImage(
  img: HTMLImageElement,
  opts: PolishConvertOptions
): Promise<{ blob: Blob; url: string; width: number; height: number; format: 'image/webp' | 'image/jpeg' | 'image/png' }> {
  const natW = img.naturalWidth || img.width || 1000;
  const natH = img.naturalHeight || img.height || 1000;
  const swap = opts.rotateDeg === 90 || opts.rotateDeg === 270;

  let outW = swap ? natH : natW;
  let outH = swap ? natW : natH;

  if (opts.circleCrop) {
    const side = Math.min(outW, outH);
    outW = side;
    outH = side;
  }

  const maxDim = 2600;
  const scale = Math.min(1, maxDim / Math.max(outW, outH));
  outW = Math.max(1, Math.round(outW * scale));
  outH = Math.max(1, Math.round(outH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  const effectiveFormat: 'image/webp' | 'image/jpeg' | 'image/png' =
    opts.circleCrop && opts.format === 'image/jpeg' ? 'image/png' : opts.format;

  if (effectiveFormat === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
  }

  if (opts.circleCrop) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(outW / 2, outH / 2, Math.min(outW, outH) / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  }

  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((opts.rotateDeg * Math.PI) / 180);
  ctx.scale(opts.flipH ? -1 : 1, opts.flipV ? -1 : 1);

  const filterParts = [
    `brightness(${opts.brightness}%)`,
    `contrast(${opts.contrast}%)`,
  ];
  if (opts.grayscale) filterParts.push('grayscale(100%)');
  ctx.filter = filterParts.join(' ');

  const drawNatW = swap ? outH : outW;
  const drawNatH = swap ? outW : outH;

  if (opts.circleCrop) {
    const coverScale = Math.max(drawNatW / natW, drawNatH / natH);
    const dw = natW * coverScale;
    const dh = natH * coverScale;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.drawImage(img, -drawNatW / 2, -drawNatH / 2, drawNatW, drawNatH);
  }

  if (opts.circleCrop) {
    ctx.restore();
  }

  const encoded = await encodeCanvasUnderKb(canvas, effectiveFormat, opts.maxKb, opts.quality);
  return {
    blob: encoded.blob,
    url: URL.createObjectURL(encoded.blob),
    width: encoded.width,
    height: encoded.height,
    format: effectiveFormat,
  };
}

/* ============================================================================
 * 7. SIGNATURE DIFFERENTIATOR — ONE-CLICK PORTAL SUBMISSION KIT (.ZIP)
 * ============================================================================ */

export interface PortalKitPreset {
  id: 'visa' | 'passport-job' | 'exam' | 'bank-kyc';
  label: string;
  subtitle: string;
  passportPresetId: string;
  paperPresetId: string;
  photoMaxKb: number;
  signatureMaxKb: number;
  pdfPageSize: 'a4' | 'letter';
}

export const PORTAL_KIT_PRESETS: PortalKitPreset[] = [
  {
    id: 'visa',
    label: 'Visa & Schengen Portal',
    subtitle: '35×45 mm biometric photo + 4×6 print sheet + 50 KB signature + A4 PDF',
    passportPresetId: 'uk-eu-35x45',
    paperPresetId: '4x6-landscape',
    photoMaxKb: 240,
    signatureMaxKb: 50,
    pdfPageSize: 'a4',
  },
  {
    id: 'passport-job',
    label: 'US Passport / Job Application',
    subtitle: '2×2 in photo + 4×6 print sheet + 50 KB signature + Letter PDF',
    passportPresetId: 'us-2x2',
    paperPresetId: '4x6-landscape',
    photoMaxKb: 240,
    signatureMaxKb: 50,
    pdfPageSize: 'letter',
  },
  {
    id: 'exam',
    label: 'Exam / Student Registration',
    subtitle: 'Compact 50 KB photo + crisp 20 KB signature + A4 document PDF',
    passportPresetId: 'visa-35x35',
    paperPresetId: '4x6-landscape',
    photoMaxKb: 50,
    signatureMaxKb: 20,
    pdfPageSize: 'a4',
  },
  {
    id: 'bank-kyc',
    label: 'Bank & KYC Verification',
    subtitle: 'Standard portrait + print sheet + 30 KB signature + A4 KYC PDF',
    passportPresetId: 'us-2x2',
    paperPresetId: '5x7-landscape',
    photoMaxKb: 150,
    signatureMaxKb: 30,
    pdfPageSize: 'a4',
  },
];

export async function buildPortalSubmissionKitZip(params: {
  preset: PortalKitPreset;
  passportPreset: PassportPreset;
  paperPreset: PrintPaperPreset;
  portraitUrl: string;
  portraitName: string;
  signatureUrl?: string | null;
  documentItems?: PdfImageInput[];
  applicantName?: string;
}): Promise<{ zipBlob: Blob; filename: string; summaryLines: string[] }> {
  const zip = new JSZip();
  const slug = sanitizeFileSlug(params.applicantName || params.portraitName, 'submission-kit');
  const summaryLines: string[] = [];

  // 1. Single compliant passport photo under KB cap
  const portraitImg = await loadImageElement(params.portraitUrl);
  const singleCanvas = document.createElement('canvas');
  singleCanvas.width = params.passportPreset.widthPx;
  singleCanvas.height = params.passportPreset.heightPx;
  const sctx = singleCanvas.getContext('2d');
  if (!sctx) throw new Error('Canvas unavailable.');
  sctx.fillStyle = '#FFFFFF';
  sctx.fillRect(0, 0, singleCanvas.width, singleCanvas.height);

  const cover = Math.max(
    singleCanvas.width / portraitImg.naturalWidth,
    singleCanvas.height / portraitImg.naturalHeight
  );
  const dw = portraitImg.naturalWidth * cover;
  const dh = portraitImg.naturalHeight * cover;
  // Slightly favor upper-center framing for portraits
  const dx = (singleCanvas.width - dw) / 2;
  const dy = (singleCanvas.height - dh) * 0.3;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(portraitImg, dx, dy, dw, dh);

  const singlePhoto = await encodeCanvasUnderKb(
    singleCanvas,
    'image/jpeg',
    params.preset.photoMaxKb,
    0.92
  );
  const photoFile = `01-passport-photo-${params.passportPreset.id}.jpg`;
  zip.file(photoFile, singlePhoto.blob);
  summaryLines.push(
    `${photoFile} — ${singlePhoto.width}×${singlePhoto.height} px · ${(singlePhoto.blob.size / 1024).toFixed(1)} KB (limit ${params.preset.photoMaxKb} KB)`
  );

  // 2. 300 DPI Lab Print Sheet
  const sheet = await renderPassportPrintSheet(
    portraitImg,
    { x: 0.5, y: 0.4 },
    1.0,
    params.passportPreset,
    params.paperPreset,
    { showCutMarks: true, backdropColor: '#FFFFFF' }
  );
  URL.revokeObjectURL(sheet.url);
  const sheetFile = `02-print-sheet-300dpi-${params.paperPreset.id}.jpg`;
  zip.file(sheetFile, sheet.blob);
  summaryLines.push(
    `${sheetFile} — ${sheet.count} photos (${sheet.cols}×${sheet.rows}) · ${params.paperPreset.widthPx}×${params.paperPreset.heightPx} px @ 300 DPI`
  );

  // 3. Cleaned signature (transparent PNG + portal KB JPG)
  if (params.signatureUrl) {
    const sigImg = await loadImageElement(params.signatureUrl);
    const sigPng = await renderCleanedSignature(sigImg, {
      threshold: 45,
      strength: 62,
      inkColor: 'navy',
      transparent: true,
      cropTight: true,
      maxKb: null,
      outputFormat: 'image/png',
    });
    URL.revokeObjectURL(sigPng.url);
    const sigJpg = await renderCleanedSignature(sigImg, {
      threshold: 45,
      strength: 62,
      inkColor: 'black',
      transparent: false,
      cropTight: true,
      maxKb: params.preset.signatureMaxKb,
      outputFormat: 'image/jpeg',
    });
    URL.revokeObjectURL(sigJpg.url);

    zip.file('03-signature-transparent.png', sigPng.blob);
    zip.file('04-signature-portal-upload.jpg', sigJpg.blob);
    summaryLines.push(
      `03-signature-transparent.png — ${sigPng.width}×${sigPng.height} px · ${(sigPng.blob.size / 1024).toFixed(1)} KB`
    );
    summaryLines.push(
      `04-signature-portal-upload.jpg — ${sigJpg.width}×${sigJpg.height} px · ${(sigJpg.blob.size / 1024).toFixed(1)} KB (limit ${params.preset.signatureMaxKb} KB)`
    );
  }

  // 4. Combined supporting documents PDF
  if (params.documentItems && params.documentItems.length > 0) {
    const pdfRes = await generateImagesPdf(params.documentItems, {
      pageSize: params.preset.pdfPageSize,
      orientation: 'auto',
      marginMm: 10,
      quality: 0.85,
      title: `${params.preset.label} Documents`,
    });
    URL.revokeObjectURL(pdfRes.url);
    const pdfFile = '05-supporting-documents.pdf';
    zip.file(pdfFile, pdfRes.blob);
    summaryLines.push(
      `${pdfFile} — ${pdfRes.pageCount} page(s) · ${params.preset.pdfPageSize.toUpperCase()} · ${(pdfRes.byteSize / 1024).toFixed(1)} KB`
    );
  }

  const readme = [
    `Dimension Studio — ${params.preset.label}`,
    `Generated locally in your browser (nothing uploaded to external servers).`,
    ``,
    `Included Files:`,
    ...summaryLines.map((line) => `- ${line}`),
    ``,
    `Tip: Upload the individual photo/signature files directly to online portals,`,
    `and take the 300 DPI sheet to any photo lab or printer at 100% scale.`,
  ].join('\n');

  zip.file('README-submission-checklist.txt', readme);
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return {
    zipBlob,
    filename: `${slug}-${params.preset.id}-kit.zip`,
    summaryLines,
  };
}
