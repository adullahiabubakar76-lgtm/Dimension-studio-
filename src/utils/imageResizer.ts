import JSZip from 'jszip';
import {
  ContainBackdrop,
  DimensionTarget,
  FitMode,
  OutputFormat,
  PassportPreset,
  PrintPaperPreset,
  ResizedOutput,
  SourceImageItem,
  WatermarkConfig,
} from '../types/studio';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function getFormatExtension(format: OutputFormat): string {
  if (format === 'image/jpeg') return 'jpg';
  if (format === 'image/png') return 'png';
  return 'webp';
}

export function computeRatioLabel(w: number, h: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(Math.round(w), Math.round(h)) || 1;
  const rw = Math.round(w / divisor);
  const rh = Math.round(h / divisor);
  if (rw > 32 || rh > 32) {
    return `${(w / h).toFixed(2)}:1`;
  }
  return `${rw}:${rh}`;
}

export function evaluatePrintDpi(
  srcW: number,
  srcH: number,
  printInches: { w: number; h: number }
): { effectiveDpi: number; status: 'sharp' | 'good' | 'low' } {
  const dpiW = srcW / printInches.w;
  const dpiH = srcH / printInches.h;
  const effectiveDpi = Math.round(Math.min(dpiW, dpiH));
  if (effectiveDpi >= 260) return { effectiveDpi, status: 'sharp' };
  if (effectiveDpi >= 150) return { effectiveDpi, status: 'good' };
  return { effectiveDpi, status: 'low' };
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for processing.'));
    img.src = src;
  });
}

function progressiveScale(
  source: HTMLImageElement | HTMLCanvasElement,
  srcX: number,
  srcY: number,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number
): HTMLCanvasElement {
  let currentCanvas = document.createElement('canvas');
  let curW = Math.max(1, Math.round(srcW));
  let curH = Math.max(1, Math.round(srcH));
  currentCanvas.width = curW;
  currentCanvas.height = curH;
  const initCtx = currentCanvas.getContext('2d');
  if (!initCtx) return currentCanvas;
  initCtx.imageSmoothingEnabled = true;
  initCtx.imageSmoothingQuality = 'high';
  initCtx.drawImage(source, srcX, srcY, srcW, srcH, 0, 0, curW, curH);

  while (curW * 0.5 > destW && curH * 0.5 > destH) {
    const nextW = Math.max(destW, Math.round(curW * 0.5));
    const nextH = Math.max(destH, Math.round(curH * 0.5));
    const nextCanvas = document.createElement('canvas');
    nextCanvas.width = nextW;
    nextCanvas.height = nextH;
    const nextCtx = nextCanvas.getContext('2d');
    if (!nextCtx) break;
    nextCtx.imageSmoothingEnabled = true;
    nextCtx.imageSmoothingQuality = 'high';
    nextCtx.drawImage(currentCanvas, 0, 0, curW, curH, 0, 0, nextW, nextH);
    currentCanvas = nextCanvas;
    curW = nextW;
    curH = nextH;
  }

  if (curW === destW && curH === destH) {
    return currentCanvas;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = destW;
  finalCanvas.height = destH;
  const finalCtx = finalCanvas.getContext('2d');
  if (finalCtx) {
    finalCtx.imageSmoothingEnabled = true;
    finalCtx.imageSmoothingQuality = 'high';
    finalCtx.drawImage(currentCanvas, 0, 0, curW, curH, 0, 0, destW, destH);
  }
  return finalCanvas;
}

export async function applyWatermarkToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  watermark: WatermarkConfig,
  logoImg?: HTMLImageElement | null
): Promise<void> {
  if (watermark.mode === 'none') return;
  const hasText = watermark.text.trim().length > 0;
  if (!hasText && !logoImg) return;

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(0.95, watermark.opacity));

  const minSide = Math.min(width, height);
  const fontSize = Math.max(12, Math.round(minSide * 0.042 * watermark.scale));
  const fillColor = watermark.tone === 'light' ? '#FFFFFF' : '#18181B';
  const shadowColor =
    watermark.tone === 'light' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.45)';

  if (watermark.mode === 'corner') {
    const pad = Math.max(14, Math.round(minSide * 0.035));
    if (logoImg) {
      const targetLogoH = Math.max(20, Math.round(minSide * 0.08 * watermark.scale));
      const logoAspect = (logoImg.naturalWidth || 1) / (logoImg.naturalHeight || 1);
      const targetLogoW = Math.round(targetLogoH * logoAspect);
      ctx.drawImage(
        logoImg,
        width - targetLogoW - pad,
        height - targetLogoH - pad,
        targetLogoW,
        targetLogoH
      );
    } else if (hasText) {
      ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.shadowColor = shadowColor;
      ctx.shadowBlur = 4;
      ctx.fillStyle = fillColor;
      ctx.fillText(watermark.text.trim(), width - pad, height - pad);
    }
  } else if (watermark.mode === 'tiled') {
    const stepX = Math.max(140, Math.round(width * 0.36));
    const stepY = Math.max(100, Math.round(height * 0.28));
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = 3;
    ctx.fillStyle = fillColor;

    const span = Math.max(width, height) * 1.6;
    for (let y = -span; y <= span; y += stepY) {
      for (let x = -span; x <= span; x += stepX) {
        if (logoImg) {
          const h = Math.max(22, Math.round(minSide * 0.085 * watermark.scale));
          const w = Math.round(h * ((logoImg.naturalWidth || 1) / (logoImg.naturalHeight || 1)));
          ctx.drawImage(logoImg, x - w / 2, y - h / 2, w, h);
        } else if (hasText) {
          ctx.fillText(watermark.text.trim(), x, y);
        }
      }
    }
  }

  ctx.restore();
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  format: OutputFormat,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode resized image.'));
      },
      format,
      format === 'image/png' ? undefined : quality
    );
  });
}

async function encodeWithinTargetKb(
  canvas: HTMLCanvasElement,
  format: OutputFormat,
  initialQuality: number,
  maxKb: number
): Promise<Blob> {
  const maxBytes = maxKb * 1024;
  if (format === 'image/png') {
    return encodeCanvas(canvas, format);
  }

  // Try initial quality first
  let bestBlob = await encodeCanvas(canvas, format, initialQuality);
  if (bestBlob.size <= maxBytes) return bestBlob;

  // Binary search across quality 0.12 .. initialQuality
  let low = 0.12;
  let high = initialQuality;
  for (let i = 0; i < 6; i++) {
    const mid = (low + high) / 2;
    const candidate = await encodeCanvas(canvas, format, mid);
    if (candidate.size <= maxBytes) {
      bestBlob = candidate;
      low = mid;
    } else {
      if (candidate.size < bestBlob.size) {
        bestBlob = candidate;
      }
      high = mid;
    }
  }

  return bestBlob;
}

export async function resizeImageToTarget(
  img: HTMLImageElement,
  source: SourceImageItem,
  target: DimensionTarget,
  options: {
    fitMode: FitMode;
    backdrop: ContainBackdrop;
    format: OutputFormat;
    quality: number;
    maxFileSizeKb?: number | null;
    watermark?: WatermarkConfig;
    watermarkLogoImg?: HTMLImageElement | null;
  }
): Promise<ResizedOutput> {
  const {
    fitMode,
    backdrop,
    format,
    quality,
    maxFileSizeKb,
    watermark,
    watermarkLogoImg,
  } = options;
  const targetW = Math.max(16, Math.round(target.width));
  const targetH = Math.max(16, Math.round(target.height));
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const supportsAlpha = format !== 'image/jpeg';

  if (fitMode === 'cover') {
    const srcAspect = srcW / srcH;
    const dstAspect = targetW / targetH;
    let cropW = srcW;
    let cropH = srcH;
    let cropX = 0;
    let cropY = 0;

    if (srcAspect > dstAspect) {
      cropW = srcH * dstAspect;
      const maxOffset = srcW - cropW;
      cropX = Math.max(0, Math.min(maxOffset, source.focalPoint.x * srcW - cropW / 2));
    } else if (srcAspect < dstAspect) {
      cropH = srcW / dstAspect;
      const maxOffset = srcH - cropH;
      cropY = Math.max(0, Math.min(maxOffset, source.focalPoint.y * srcH - cropH / 2));
    }

    const scaled = progressiveScale(img, cropX, cropY, cropW, cropH, targetW, targetH);
    ctx.drawImage(scaled, 0, 0);
  } else if (fitMode === 'contain') {
    if (backdrop === 'blur') {
      ctx.save();
      const bgScale = Math.max(targetW / srcW, targetH / srcH);
      const bgW = srcW * bgScale;
      const bgH = srcH * bgScale;
      const bgX = (targetW - bgW) / 2;
      const bgY = (targetH - bgH) / 2;
      ctx.filter = 'blur(28px) brightness(0.85)';
      ctx.drawImage(img, bgX - 24, bgY - 24, bgW + 48, bgH + 48);
      ctx.restore();
    } else if (backdrop === 'white' || (!supportsAlpha && backdrop === 'transparent')) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    } else if (backdrop === 'black') {
      ctx.fillStyle = '#09090B';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    const scale = Math.min(targetW / srcW, targetH / srcH);
    const drawW = Math.max(1, Math.round(srcW * scale));
    const drawH = Math.max(1, Math.round(srcH * scale));
    const drawX = Math.round((targetW - drawW) / 2);
    const drawY = Math.round((targetH - drawH) / 2);

    const scaled = progressiveScale(img, 0, 0, srcW, srcH, drawW, drawH);
    ctx.drawImage(scaled, drawX, drawY);
  } else {
    const scaled = progressiveScale(img, 0, 0, srcW, srcH, targetW, targetH);
    ctx.drawImage(scaled, 0, 0);
  }

  if (watermark && watermark.mode !== 'none') {
    await applyWatermarkToCanvas(ctx, targetW, targetH, watermark, watermarkLogoImg);
  }

  const blob =
    maxFileSizeKb && maxFileSizeKb > 0 && format !== 'image/png'
      ? await encodeWithinTargetKb(canvas, format, quality, maxFileSizeKb)
      : await encodeCanvas(canvas, format, quality);

  const url = URL.createObjectURL(blob);

  const printCheck = target.printInches
    ? evaluatePrintDpi(srcW, srcH, target.printInches)
    : undefined;

  return {
    targetId: target.id,
    label: target.label,
    ratioLabel: target.ratioLabel,
    width: targetW,
    height: targetH,
    url,
    blob,
    byteSize: blob.size,
    format,
    sourceName: source.name,
    printDpi: printCheck?.effectiveDpi,
    printInches: target.printInches,
  };
}

export function buildOutputFilename(
  output: ResizedOutput,
  prefix?: string,
  index?: number
): string {
  const cleanPrefix = prefix
    ? prefix
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/(^-|-$)/g, '')
    : '';
  const baseName =
    cleanPrefix ||
    output.sourceName
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-');
  const ext = getFormatExtension(output.format);
  const slug = output.label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const seq = typeof index === 'number' ? `${String(index + 1).padStart(2, '0')}-` : '';
  return `${baseName}-${seq}${slug}-${output.width}x${output.height}.${ext}`;
}

export function triggerSingleDownload(
  output: ResizedOutput,
  prefix?: string
): void {
  const filename = buildOutputFilename(output, prefix);
  const a = document.createElement('a');
  a.href = output.url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadOutputsAsZip(
  outputs: ResizedOutput[],
  sourceName: string,
  prefix?: string
): Promise<void> {
  const zip = new JSZip();
  const cleanPrefix = prefix?.trim();
  const baseName = (cleanPrefix || sourceName.replace(/\.[^/.]+$/, ''))
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-');

  outputs.forEach((item, idx) => {
    const filename = buildOutputFilename(item, cleanPrefix, idx);
    zip.file(filename, item.blob);
  });

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const zipUrl = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = zipUrl;
  a.download = `${baseName}-dimensions.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(zipUrl), 4000);
}

export async function downloadMultiSourceBatchZip(
  sources: SourceImageItem[],
  targets: DimensionTarget[],
  options: {
    fitMode: FitMode;
    backdrop: ContainBackdrop;
    format: OutputFormat;
    quality: number;
    maxFileSizeKb?: number | null;
    watermark?: WatermarkConfig;
    watermarkLogoImg?: HTMLImageElement | null;
    prefix?: string;
  }
): Promise<void> {
  const zip = new JSZip();
  const enabled = targets.filter((t) => t.enabled);

  for (let sIdx = 0; sIdx < sources.length; sIdx++) {
    const src = sources[sIdx];
    const img = await loadImageElement(src.url);
    const folderName = options.prefix?.trim()
      ? `${options.prefix.trim()}-${String(sIdx + 1).padStart(2, '0')}`
      : src.name.replace(/\.[^/.]+$/, '');
    const folder = zip.folder(folderName);

    for (let tIdx = 0; tIdx < enabled.length; tIdx++) {
      const out = await resizeImageToTarget(img, src, enabled[tIdx], options);
      const filename = buildOutputFilename(out, options.prefix, tIdx);
      folder?.file(filename, out.blob);
      URL.revokeObjectURL(out.url);
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const zipUrl = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = zipUrl;
  a.download = `${options.prefix?.trim() || 'studio-batch'}-all-sources.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(zipUrl), 4000);
}

export async function renderPassportPrintSheet(
  img: HTMLImageElement,
  focalPoint: { x: number; y: number },
  zoom: number,
  preset: PassportPreset,
  paper: PrintPaperPreset,
  options: {
    showCutMarks: boolean;
    backdropColor: string;
  }
): Promise<{ url: string; blob: Blob; count: number; cols: number; rows: number }> {
  const sheet = document.createElement('canvas');
  sheet.width = paper.widthPx;
  sheet.height = paper.heightPx;
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  // Create cropped single ID tile
  const tile = document.createElement('canvas');
  tile.width = preset.widthPx;
  tile.height = preset.heightPx;
  const tCtx = tile.getContext('2d');
  if (!tCtx) throw new Error('Canvas unavailable.');

  tCtx.fillStyle = options.backdropColor;
  tCtx.fillRect(0, 0, tile.width, tile.height);

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const tileAspect = tile.width / tile.height;
  const srcAspect = srcW / srcH;

  let baseCropW = srcW;
  let baseCropH = srcH;
  if (srcAspect > tileAspect) {
    baseCropW = srcH * tileAspect;
  } else {
    baseCropH = srcW / tileAspect;
  }

  const zoomedW = baseCropW / Math.max(1, zoom);
  const zoomedH = baseCropH / Math.max(1, zoom);
  const cropX = Math.max(0, Math.min(srcW - zoomedW, focalPoint.x * srcW - zoomedW / 2));
  const cropY = Math.max(0, Math.min(srcH - zoomedH, focalPoint.y * srcH - zoomedH / 2));

  tCtx.imageSmoothingEnabled = true;
  tCtx.imageSmoothingQuality = 'high';
  tCtx.drawImage(img, cropX, cropY, zoomedW, zoomedH, 0, 0, tile.width, tile.height);

  // Calculate layout grid on print sheet
  const margin = 64;
  const gap = 36;
  const availW = sheet.width - margin * 2;
  const availH = sheet.height - margin * 2;
  const cols = Math.max(1, Math.floor((availW + gap) / (tile.width + gap)));
  const rows = Math.max(1, Math.floor((availH + gap) / (tile.height + gap)));

  const gridW = cols * tile.width + (cols - 1) * gap;
  const gridH = rows * tile.height + (rows - 1) * gap;
  const startX = Math.round((sheet.width - gridW) / 2);
  const startY = Math.round((sheet.height - gridH) / 2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = startX + c * (tile.width + gap);
      const y = startY + r * (tile.height + gap);
      ctx.drawImage(tile, x, y);

      if (options.showCutMarks) {
        ctx.strokeStyle = '#D4D4D8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, tile.width, tile.height);

        const mark = 14;
        ctx.strokeStyle = '#52525B';
        ctx.lineWidth = 2;
        const corners = [
          [x, y, -1, -1],
          [x + tile.width, y, 1, -1],
          [x, y + tile.height, -1, 1],
          [x + tile.width, y + tile.height, 1, 1],
        ];
        corners.forEach(([cx, cy, dx, dy]) => {
          ctx.beginPath();
          ctx.moveTo(cx + dx * mark, cy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx, cy + dy * mark);
          ctx.stroke();
        });
      }
    }
  }

  // Quiet sheet footer metadata
  ctx.fillStyle = '#71717A';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `${preset.label} · ${preset.physicalLabel} · ${cols * rows} prints · 300 DPI`,
    sheet.width / 2,
    sheet.height - 24
  );

  const blob = await encodeCanvas(sheet, 'image/jpeg', 0.96);
  const url = URL.createObjectURL(blob);
  return { url, blob, count: cols * rows, cols, rows };
}

export async function renderContactProofSheet(
  sources: SourceImageItem[],
  options: {
    title: string;
    columns: number;
    showFilenames: boolean;
    showDimensions: boolean;
    watermark?: WatermarkConfig;
  }
): Promise<{ url: string; blob: Blob; width: number; height: number }> {
  const cols = Math.max(2, Math.min(6, options.columns));
  const sheetW = 2480;
  const pad = 110;
  const headerH = 140;
  const gap = 44;
  const rows = Math.max(1, Math.ceil(sources.length / cols));
  const cellW = Math.floor((sheetW - pad * 2 - gap * (cols - 1)) / cols);
  const cellImgH = Math.round(cellW * 0.78);
  const labelH = options.showFilenames || options.showDimensions ? 66 : 16;
  const sheetH = Math.max(1600, pad * 2 + headerH + rows * (cellImgH + labelH + gap));

  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  // Header
  ctx.fillStyle = '#18181B';
  ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(options.title.trim() || 'Client Contact Proof Sheet', pad, pad + 38);

  ctx.fillStyle = '#71717A';
  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${sources.length} frames · ${new Date().toLocaleDateString()}`,
    sheetW - pad,
    pad + 36
  );

  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, pad + 72);
  ctx.lineTo(sheetW - pad, pad + 72);
  ctx.stroke();

  for (let i = 0; i < sources.length; i++) {
    const src = sources[i];
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = pad + c * (cellW + gap);
    const y = pad + headerH + r * (cellImgH + labelH + gap);

    ctx.fillStyle = '#F4F4F5';
    ctx.fillRect(x, y, cellW, cellImgH);
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cellW, cellImgH);

    try {
      const img = await loadImageElement(src.url);
      const scale = Math.min(cellW / img.naturalWidth, cellImgH / img.naturalHeight);
      const dw = Math.round(img.naturalWidth * scale);
      const dh = Math.round(img.naturalHeight * scale);
      const dx = x + Math.round((cellW - dw) / 2);
      const dy = y + Math.round((cellImgH - dh) / 2);
      ctx.drawImage(img, dx, dy, dw, dh);

      if (options.watermark && options.watermark.mode !== 'none') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx, dy, dw, dh);
        ctx.clip();
        ctx.translate(dx, dy);
        await applyWatermarkToCanvas(ctx, dw, dh, options.watermark);
        ctx.restore();
      }
    } catch {
      // Leave cell frame intact if unreadable
    }

    if (options.showFilenames || options.showDimensions) {
      ctx.textAlign = 'left';
      if (options.showFilenames) {
        ctx.fillStyle = '#18181B';
        ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
        const label = `#${String(i + 1).padStart(2, '0')} ${src.name}`;
        ctx.fillText(label.slice(0, 34), x, y + cellImgH + 30);
      }
      if (options.showDimensions) {
        ctx.fillStyle = '#71717A';
        ctx.font = '500 19px "JetBrains Mono", monospace';
        ctx.fillText(
          `${src.width}×${src.height} · ${computeRatioLabel(src.width, src.height)}`,
          x,
          y + cellImgH + (options.showFilenames ? 56 : 30)
        );
      }
    }
  }

  const blob = await encodeCanvas(canvas, 'image/jpeg', 0.92);
  const url = URL.createObjectURL(blob);
  return { url, blob, width: sheetW, height: sheetH };
}

export async function renderStudioBackdropCleanup(
  img: HTMLImageElement,
  options: {
    tolerance: number;
    feather: number;
    backdrop: 'transparent' | 'white' | 'gray' | 'dark';
  }
): Promise<{ url: string; blob: Blob }> {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample average edge color from the 4 corners
  const corners = [
    [2, 2],
    [w - 3, 2],
    [2, h - 3],
    [w - 3, h - 3],
  ];
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (const [cx, cy] of corners) {
    const idx = (Math.max(0, cy) * w + Math.max(0, cx)) * 4;
    rSum += data[idx];
    gSum += data[idx + 1];
    bSum += data[idx + 2];
  }
  const bgR = rSum / 4;
  const bgG = gSum / 4;
  const bgB = bSum / 4;

  const tol = options.tolerance * 2.5;
  const feather = Math.max(6, options.feather * 2);

  for (let i = 0; i < data.length; i += 4) {
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist < tol) {
      data[i + 3] = 0;
    } else if (dist < tol + feather) {
      const alphaScale = (dist - tol) / feather;
      data[i + 3] = Math.round(data[i + 3] * alphaScale);
    }
  }

  // Put alpha mask onto temporary canvas then composite onto desired backdrop
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) throw new Error('Canvas unavailable.');
  maskCtx.putImageData(imgData, 0, 0);

  ctx.clearRect(0, 0, w, h);
  if (options.backdrop !== 'transparent') {
    ctx.fillStyle =
      options.backdrop === 'white'
        ? '#FFFFFF'
        : options.backdrop === 'gray'
        ? '#F4F4F5'
        : '#09090B';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(maskCanvas, 0, 0);

  const format: OutputFormat =
    options.backdrop === 'transparent' ? 'image/png' : 'image/png';
  const blob = await encodeCanvas(canvas, format);
  const url = URL.createObjectURL(blob);
  return { url, blob };
}
