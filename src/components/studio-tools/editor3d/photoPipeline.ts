import * as THREE from 'three';
import { PhotoEditParams } from './types';

/**
 * Renders the user's edited 2D photo onto an offscreen canvas with color grading,
 * rotation/flip, vignette, and optional studio caption.
 */
export function renderEditedPhotoCanvas(
  img: HTMLImageElement,
  edits: PhotoEditParams,
  maxDim = 1536
): HTMLCanvasElement {
  const natW = img.naturalWidth || img.width || 1024;
  const natH = img.naturalHeight || img.height || 768;
  const swap = edits.rotateDeg === 90 || edits.rotateDeg === 270;

  const baseW = swap ? natH : natW;
  const baseH = swap ? natW : natH;
  const scale = Math.min(1, maxDim / Math.max(baseW, baseH));
  const outW = Math.max(64, Math.round(baseW * scale));
  const outH = Math.max(64, Math.round(baseH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((edits.rotateDeg * Math.PI) / 180);
  ctx.scale(edits.flipH ? -1 : 1, edits.flipV ? -1 : 1);

  const filters = [
    `brightness(${edits.brightness}%)`,
    `contrast(${edits.contrast}%)`,
    `saturate(${edits.saturation}%)`,
  ];
  if (edits.grayscale) filters.push('grayscale(100%)');
  if (edits.sepia) filters.push('sepia(78%)');
  ctx.filter = filters.join(' ');

  const drawW = swap ? outH : outW;
  const drawH = swap ? outW : outH;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  // Warmth / Temperature subtle color wash
  if (edits.warmth !== 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const alpha = Math.min(0.42, Math.abs(edits.warmth) / 115);
    ctx.fillStyle = edits.warmth > 0 ? `rgba(255, 165, 80, ${alpha})` : `rgba(80, 150, 255, ${alpha})`;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // Soft studio vignette
  if (edits.vignette > 0) {
    ctx.save();
    const radius = Math.hypot(outW, outH) * 0.62;
    const grad = ctx.createRadialGradient(outW / 2, outH / 2, radius * 0.35, outW / 2, outH / 2, radius);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(10,12,18,${Math.min(0.75, (edits.vignette / 100) * 0.78)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // Optional clean editorial caption overlay
  const trimmed = edits.captionText.trim();
  if (trimmed) {
    ctx.save();
    const barH = Math.max(44, Math.round(outH * 0.11));
    const y = edits.captionPosition === 'top' ? 0 : outH - barH;
    ctx.fillStyle =
      edits.captionStyle === 'light'
        ? 'rgba(255, 255, 255, 0.88)'
        : 'rgba(15, 16, 20, 0.84)';
    ctx.fillRect(0, y, outW, barH);

    ctx.fillStyle = edits.captionStyle === 'light' ? '#18181B' : '#FAFAFA';
    const fontSize = Math.max(16, Math.round(barH * 0.42));
    ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(trimmed.slice(0, 60), outW / 2, y + barH / 2, outW - 36);
    ctx.restore();
  }

  return canvas;
}

/**
 * Generates a smooth radial contact shadow texture so 3D models sit solidly on the floor.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size * 0.48);
    grad.addColorStop(0, 'rgba(12, 14, 18, 0.72)');
    grad.addColorStop(0.45, 'rgba(12, 14, 18, 0.28)');
    grad.addColorStop(1, 'rgba(12, 14, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle procedural wood/brushed surface texture (no external files/404s).
 */
export function createMicroGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#E6E6E6';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const wave = Math.sin(y * 0.14) * 8 + Math.sin(y * 0.41) * 4;
      const shade = Math.max(195, Math.min(250, Math.round(226 + wave)));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Samples luminance values from a canvas onto a small grid for real 3D relief extrusion.
 */
export function sampleReliefHeights(
  sourceCanvas: HTMLCanvasElement,
  gridW: number,
  gridH: number,
  invert: boolean
): Float32Array {
  const temp = document.createElement('canvas');
  temp.width = gridW;
  temp.height = gridH;
  const ctx = temp.getContext('2d');
  const heights = new Float32Array(gridW * gridH);
  if (!ctx) return heights;

  ctx.drawImage(sourceCanvas, 0, 0, gridW, gridH);
  const data = ctx.getImageData(0, 0, gridW, gridH).data;

  for (let i = 0; i < gridW * gridH; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    heights[i] = invert ? 1 - lum : lum;
  }

  return heights;
}
