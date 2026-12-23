import { canvasToBlobAsync } from './studioTools';

export type CartoonStyleId =
  | 'classic-cel'
  | 'comic-ink'
  | 'pop-art'
  | 'anime-clean'
  | 'pencil-sketch'
  | 'watercolor';

export interface CartoonOptions {
  style: CartoonStyleId;
  edgeStrength: number; // 0..100
  colorLevels: number; // 2..12
  smoothness: number; // 1..4 passes
  vibrancy: number; // 50..200 (%)
  halftone: boolean;
}

export const CARTOON_STYLES: {
  id: CartoonStyleId;
  label: string;
  hint: string;
  defaults: Partial<CartoonOptions>;
}[] = [
  {
    id: 'classic-cel',
    label: 'Classic Cel',
    hint: 'Vibrant flat shading & crisp ink lines',
    defaults: { edgeStrength: 62, colorLevels: 6, smoothness: 2, vibrancy: 135, halftone: false },
  },
  {
    id: 'comic-ink',
    label: 'Comic Ink',
    hint: 'Bold outlines with halftone dots',
    defaults: { edgeStrength: 82, colorLevels: 5, smoothness: 2, vibrancy: 145, halftone: true },
  },
  {
    id: 'anime-clean',
    label: 'Anime Clean',
    hint: 'Soft bright fills & fine indigo ink',
    defaults: { edgeStrength: 46, colorLevels: 8, smoothness: 3, vibrancy: 128, halftone: false },
  },
  {
    id: 'pop-art',
    label: 'Pop Art',
    hint: 'Posterized high-contrast graphic',
    defaults: { edgeStrength: 76, colorLevels: 3, smoothness: 2, vibrancy: 175, halftone: true },
  },
  {
    id: 'pencil-sketch',
    label: 'Pencil Sketch',
    hint: 'Graphite shading on crisp paper',
    defaults: { edgeStrength: 78, colorLevels: 8, smoothness: 1, vibrancy: 0, halftone: false },
  },
  {
    id: 'watercolor',
    label: 'Watercolor',
    hint: 'Soft painted washes & light edges',
    defaults: { edgeStrength: 28, colorLevels: 9, smoothness: 4, vibrancy: 118, halftone: false },
  },
];

/**
 * Lightweight edge-preserving bilateral-like smoothing pass using a 3x3 weighted
 * color-similarity kernel so skin/sky flatten cleanly without blurring crisp edges.
 */
function edgePreservingSmoothPass(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  w: number,
  h: number,
  sigmaColor: number
): void {
  const threshSq = sigmaColor * sigmaColor;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const cr = src[idx];
      const cg = src[idx + 1];
      const cb = src[idx + 2];

      let sumR = cr * 2;
      let sumG = cg * 2;
      let sumB = cb * 2;
      let sumW = 2;

      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(w - 1, x + 1);

      for (let ny = y0; ny <= y1; ny++) {
        for (let nx = x0; nx <= x1; nx++) {
          if (nx === x && ny === y) continue;
          const nIdx = (ny * w + nx) * 4;
          const nr = src[nIdx];
          const ng = src[nIdx + 1];
          const nb = src[nIdx + 2];
          const dr = nr - cr;
          const dg = ng - cg;
          const db = nb - cb;
          const distSq = dr * dr + dg * dg + db * db;
          if (distSq < threshSq * 3.5) {
            const weight = Math.exp(-distSq / (2 * threshSq));
            sumR += nr * weight;
            sumG += ng * weight;
            sumB += nb * weight;
            sumW += weight;
          }
        }
      }

      dst[idx] = Math.round(sumR / sumW);
      dst[idx + 1] = Math.round(sumG / sumW);
      dst[idx + 2] = Math.round(sumB / sumW);
      dst[idx + 3] = 255;
    }
  }
}

function adjustSaturation(r: number, g: number, b: number, satFactor: number): [number, number, number] {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const nr = Math.max(0, Math.min(255, Math.round(lum + (r - lum) * satFactor)));
  const ng = Math.max(0, Math.min(255, Math.round(lum + (g - lum) * satFactor)));
  const nb = Math.max(0, Math.min(255, Math.round(lum + (b - lum) * satFactor)));
  return [nr, ng, nb];
}

export async function renderCartoonImage(
  img: HTMLImageElement,
  opts: CartoonOptions,
  maxDim = 1080
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const natW = img.naturalWidth || img.width || 900;
  const natH = img.naturalHeight || img.height || 675;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(64, Math.round(natW * scale));
  const h = Math.max(64, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  let workA = new Uint8ClampedArray(imageData.data);
  let workB = new Uint8ClampedArray(imageData.data.length);

  // 1. Edge-preserving smoothing iterations
  const passes = Math.max(1, Math.min(4, opts.smoothness));
  const sigma = opts.style === 'watercolor' ? 58 : opts.style === 'anime-clean' ? 48 : 42;
  for (let p = 0; p < passes; p++) {
    edgePreservingSmoothPass(workA, workB, w, h, sigma);
    const tmp = workA;
    workA = workB;
    workB = tmp;
  }

  // 2. Compute grayscale luminance map for Sobel ink outlines
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    lum[i] = 0.299 * workA[idx] + 0.587 * workA[idx + 1] + 0.114 * workA[idx + 2];
  }

  const levels = Math.max(2, Math.min(12, opts.colorLevels));
  const step = 255 / (levels - 1);
  const satFactor = opts.style === 'pencil-sketch' ? 0 : Math.max(0, opts.vibrancy / 100);

  // Edge threshold mapped from slider (higher slider => more/stronger ink lines)
  const edgeCutoff = Math.max(16, 130 - opts.edgeStrength * 1.05);
  const isAnime = opts.style === 'anime-clean';
  const isSketch = opts.style === 'pencil-sketch';
  const isWatercolor = opts.style === 'watercolor';
  const isPopArt = opts.style === 'pop-art';

  const inkR = isAnime ? 34 : isWatercolor ? 86 : 18;
  const inkG = isAnime ? 30 : isWatercolor ? 76 : 18;
  const inkB = isAnime ? 56 : isWatercolor ? 72 : 22;

  const out = imageData.data;

  for (let y = 0; y < h; y++) {
    const yUp = Math.max(0, y - 1);
    const yDn = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xLt = Math.max(0, x - 1);
      const xRt = Math.min(w - 1, x + 1);
      const p = y * w + x;
      const idx = p * 4;

      // Sobel gradient magnitude
      const tl = lum[yUp * w + xLt];
      const tc = lum[yUp * w + x];
      const tr = lum[yUp * w + xRt];
      const ml = lum[y * w + xLt];
      const mr = lum[y * w + xRt];
      const bl = lum[yDn * w + xLt];
      const bc = lum[yDn * w + x];
      const br = lum[yDn * w + xRt];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.sqrt(gx * gx + gy * gy);

      let r = workA[idx];
      let g = workA[idx + 1];
      let b = workA[idx + 2];

      if (isSketch) {
        // Warm white paper with soft graphite shading + crisp contour strokes
        const l = lum[p];
        const shade = Math.min(250, Math.max(24, l * 1.1 + 26));
        const hatch = (x + y) % 6 === 0 && l < 120 ? 0.85 : 1;
        const paper = shade * hatch;
        const edgeMix = opts.edgeStrength > 0 ? Math.min(1, Math.max(0, (mag - edgeCutoff * 0.55) / 85)) : 0;
        out[idx] = Math.round(paper * (1 - edgeMix) + 28 * edgeMix);
        out[idx + 1] = Math.round((paper - 2) * (1 - edgeMix) + 28 * edgeMix);
        out[idx + 2] = Math.round((paper - 6) * (1 - edgeMix) + 32 * edgeMix);
        out[idx + 3] = 255;
        continue;
      }

      // Quantize RGB into crisp cel bands
      if (isWatercolor) {
        // Softer partial quantization keeps painterly washes
        const qr = Math.round(r / step) * step;
        const qg = Math.round(g / step) * step;
        const qb = Math.round(b / step) * step;
        r = Math.round(r * 0.55 + qr * 0.45);
        g = Math.round(g * 0.55 + qg * 0.45);
        b = Math.round(b * 0.55 + qb * 0.45);
      } else {
        r = Math.round(r / step) * step;
        g = Math.round(g / step) * step;
        b = Math.round(b / step) * step;
      }

      [r, g, b] = adjustSaturation(r, g, b, satFactor);

      if (isAnime) {
        // Brighter clean cel tone
        r = Math.min(255, Math.round(r * 1.06 + 10));
        g = Math.min(255, Math.round(g * 1.06 + 10));
        b = Math.min(255, Math.round(b * 1.08 + 12));
      } else if (isPopArt) {
        // High-contrast vivid pop curve
        r = r > 128 ? Math.min(255, Math.round(r * 1.12)) : Math.round(r * 0.85);
        g = g > 128 ? Math.min(255, Math.round(g * 1.12)) : Math.round(g * 0.85);
        b = b > 128 ? Math.min(255, Math.round(b * 1.12)) : Math.round(b * 0.85);
      }

      // Optional Ben-Day comic halftone dots in mid-dark shadows
      if (opts.halftone) {
        const l = lum[p];
        if (l < 138) {
          const cell = 6;
          const dx = (x % cell) - cell / 2;
          const dy = (y % cell) - cell / 2;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const dotRadius = ((138 - l) / 138) * (cell * 0.44);
          if (dist < dotRadius) {
            r = Math.round(r * 0.58);
            g = Math.round(g * 0.58);
            b = Math.round(b * 0.62);
          }
        }
      }

      // Blend crisp ink outline over cel shading
      if (opts.edgeStrength > 0 && mag > edgeCutoff) {
        const edgeOpacity = Math.min(
          isWatercolor ? 0.42 : 0.96,
          ((mag - edgeCutoff) / (isWatercolor ? 160 : 72)) * (opts.edgeStrength / 60)
        );
        r = Math.round(r * (1 - edgeOpacity) + inkR * edgeOpacity);
        g = Math.round(g * (1 - edgeOpacity) + inkG * edgeOpacity);
        b = Math.round(b * (1 - edgeOpacity) + inkB * edgeOpacity);
      }

      out[idx] = r;
      out[idx + 1] = g;
      out[idx + 2] = b;
      out[idx + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const blob = await canvasToBlobAsync(canvas, 'image/png');
  return {
    blob,
    url: URL.createObjectURL(blob),
    width: w,
    height: h,
  };
}
