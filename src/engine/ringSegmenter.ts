import type { RingAsset } from '../types/tryon';

export interface SegmentOptions {
  /** Color distance tolerance for background removal (default: 32, typical range 10..80). */
  threshold?: number;
  /** Detect and remove enclosed background visible through the inner ring band opening (default: true). */
  removeInnerHole?: boolean;
  /** Soft-alpha edge feathering radius in pixels (default: 1.5). */
  featherPx?: number;
  /** Remove background color spill/halos along semi-transparent edges (default: true). */
  decontaminate?: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  // Perceptually weighted RGB distance
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db) * 1.732;
}

/**
 * Checks whether the image already has significant transparency along its outer border (>10%).
 */
function hasTransparentBorder(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): boolean {
  let borderTotal = 0;
  let borderTransparent = 0;

  const checkPixel = (x: number, y: number) => {
    const a = data[(y * w + x) * 4 + 3];
    borderTotal++;
    if (a < 200) borderTransparent++;
  };

  for (let x = 0; x < w; x++) {
    checkPixel(x, 0);
    if (h > 1) checkPixel(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    checkPixel(0, y);
    if (w > 1) checkPixel(w - 1, y);
  }

  return borderTotal > 0 && borderTransparent / borderTotal > 0.1;
}

/**
 * Samples the 4 image borders to build a robust background color model (median RGB + std dev).
 */
function estimateBorderBackground(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): { r: number; g: number; b: number; std: number } {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const frame = Math.min(4, Math.floor(Math.min(w, h) / 6));

  const pushPx = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    if (data[idx + 3] < 128) return;
    rs.push(data[idx]);
    gs.push(data[idx + 1]);
    bs.push(data[idx + 2]);
  };

  const stepX = Math.max(1, Math.floor(w / 120));
  const stepY = Math.max(1, Math.floor(h / 120));

  for (let f = 0; f < Math.max(1, frame); f++) {
    for (let x = 0; x < w; x += stepX) {
      pushPx(x, f);
      pushPx(x, h - 1 - f);
    }
    for (let y = 0; y < h; y += stepY) {
      pushPx(f, y);
      pushPx(w - 1 - f, y);
    }
  }

  if (rs.length === 0) {
    return { r: 255, g: 255, b: 255, std: 10 };
  }

  const sortedR = [...rs].sort((a, b) => a - b);
  const sortedG = [...gs].sort((a, b) => a - b);
  const sortedB = [...bs].sort((a, b) => a - b);
  const mid = Math.floor(sortedR.length / 2);
  const medR = sortedR[mid];
  const medG = sortedG[mid];
  const medB = sortedB[mid];

  let distSum = 0;
  for (let i = 0; i < rs.length; i++) {
    distSum += colorDist(rs[i], gs[i], bs[i], medR, medG, medB);
  }
  const std = clamp(distSum / rs.length, 3, 28);

  return { r: medR, g: medG, b: medB, std };
}

/**
 * Computes a Sobel gradient magnitude map from RGBA pixel data.
 */
function computeSobelGradient(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): Float32Array {
  const luma = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    luma[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  const grad = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const tl = luma[row - w + x - 1];
      const tc = luma[row - w + x];
      const tr = luma[row - w + x + 1];
      const ml = luma[row + x - 1];
      const mr = luma[row + x + 1];
      const bl = luma[row + w + x - 1];
      const bc = luma[row + w + x];
      const br = luma[row + w + x + 1];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      grad[row + x] = Math.hypot(gx, gy) * 0.25;
    }
  }
  return grad;
}

/**
 * Estimates the ring's visual band thickness relative to total cropped height (0.15..0.85).
 */
function estimateBandThicknessRatio(
  canvas: HTMLCanvasElement,
): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width < 4 || canvas.height < 4) return 0.35;

  const { width: w, height: h } = canvas;
  const data = ctx.getImageData(0, 0, w, h).data;

  // Measure vertical opaque span near the left and right flanks of the ring (where the band sits)
  const sampleXs = [
    Math.floor(w * 0.14),
    Math.floor(w * 0.2),
    Math.floor(w * 0.8),
    Math.floor(w * 0.86),
  ];

  let spanSum = 0;
  let validCols = 0;
  for (const x of sampleXs) {
    let minY = h;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      if (data[(y * w + x) * 4 + 3] > 60) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxY >= minY) {
      spanSum += (maxY - minY + 1) / h;
      validCols++;
    }
  }

  if (validCols === 0) return 0.35;
  return clamp(spanSum / validCols, 0.15, 0.85);
}

/**
 * Tightly crops a canvas to its non-transparent bounding box with 2px padding.
 */
function autoCropCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = src.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;

  const { width: w, height: h } = src;
  const data = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (data[(row + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Fallback if segmentation removed everything
  if (maxX < minX || maxY < minY) {
    return src;
  }

  const pad = 2;
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
  const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);

  const cropped = document.createElement('canvas');
  cropped.width = cw;
  cropped.height = ch;
  const cCtx = cropped.getContext('2d');
  if (cCtx) {
    cCtx.drawImage(src, cx, cy, cw, ch, 0, 0, cw, ch);
  }
  return cropped;
}

/**
 * Segments a ring image on the client with zero ML downloads:
 * - Preserves existing alpha if border is already transparent (>10%).
 * - Otherwise runs border BG modeling, Sobel edge map, edge-aware BFS flood fill,
 *   optional enclosed inner-band hole removal, soft-alpha edge feathering, and
 *   color decontamination to eliminate white/dark halos.
 */
export async function segmentRingImage(
  img: HTMLImageElement,
  name: string,
  options?: SegmentOptions,
): Promise<RingAsset> {
  const threshold = options?.threshold ?? 32;
  const removeInnerHole = options?.removeInnerHole ?? true;
  const featherPx = options?.featherPx ?? 1.5;
  const decontaminate = options?.decontaminate ?? true;

  const natW = img.naturalWidth || img.width || 512;
  const natH = img.naturalHeight || img.height || 512;

  // Cap working resolution at 1024px so BFS + Sobel runs in <50ms
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Unable to initialize 2D canvas context for ring segmentation.');
  }
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  if (!hasTransparentBorder(data, w, h)) {
    const bg = estimateBorderBackground(data, w, h);
    const grad = computeSobelGradient(data, w, h);

    const tBg = threshold + bg.std * 1.15;
    const tEdge = Math.max(22, threshold * 1.3);

    // 1 = background, 0 = foreground
    const isBg = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let qHead = 0;
    let qTail = 0;

    const trySeed = (x: number, y: number) => {
      const idx = y * w + x;
      if (isBg[idx]) return;
      const p = idx * 4;
      const d = colorDist(data[p], data[p + 1], data[p + 2], bg.r, bg.g, bg.b);
      if (d < tBg * 1.35) {
        isBg[idx] = 1;
        queue[qTail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      trySeed(x, 0);
      trySeed(x, h - 1);
    }
    for (let y = 1; y < h - 1; y++) {
      trySeed(0, y);
      trySeed(w - 1, y);
    }

    // 4-connected edge-aware BFS flood fill from image borders
    const dx4 = [-1, 1, 0, 0];
    const dy4 = [0, 0, -1, 1];

    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      const cp = cur * 4;
      const cr = data[cp];
      const cg = data[cp + 1];
      const cb = data[cp + 2];

      for (let k = 0; k < 4; k++) {
        const nx = cx + dx4[k];
        const ny = cy + dy4[k];
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const nIdx = ny * w + nx;
        if (isBg[nIdx]) continue;

        const np = nIdx * 4;
        const nr = data[np];
        const ng = data[np + 1];
        const nb = data[np + 2];

        const g = grad[nIdx];
        if (g >= tEdge) continue;

        const dGlobal = colorDist(nr, ng, nb, bg.r, bg.g, bg.b);
        const dLocal = colorDist(nr, ng, nb, cr, cg, cb);

        if (
          dGlobal < tBg ||
          (dLocal < tBg * 0.4 && dGlobal < tBg * 1.45 && g < tEdge * 0.75)
        ) {
          isBg[nIdx] = 1;
          queue[qTail++] = nIdx;
        }
      }
    }

    // Optional enclosed inner-band hole removal
    if (removeInnerHole) {
      const visited = new Uint8Array(w * h);
      const compQueue = new Int32Array(w * h);
      const totalPixels = w * h;
      const minHoleArea = Math.max(24, Math.floor(totalPixels * 0.002));
      const maxHoleArea = Math.floor(totalPixels * 0.42);

      for (let i = 0; i < totalPixels; i++) {
        if (isBg[i] || visited[i]) continue;
        const p = i * 4;
        const d = colorDist(data[p], data[p + 1], data[p + 2], bg.r, bg.g, bg.b);
        if (d >= tBg * 1.05 || grad[i] >= tEdge * 0.85) continue;

        // Explore candidate interior hole component
        let cHead = 0;
        let cTail = 0;
        visited[i] = 1;
        compQueue[cTail++] = i;
        let distSum = d;
        let gradSum = grad[i];

        while (cHead < cTail) {
          const cur = compQueue[cHead++];
          const cx = cur % w;
          const cy = (cur - cx) / w;

          for (let k = 0; k < 4; k++) {
            const nx = cx + dx4[k];
            const ny = cy + dy4[k];
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            const nIdx = ny * w + nx;
            if (isBg[nIdx] || visited[nIdx]) continue;
            const np = nIdx * 4;
            const nd = colorDist(
              data[np],
              data[np + 1],
              data[np + 2],
              bg.r,
              bg.g,
              bg.b,
            );
            if (nd < tBg * 1.15 && grad[nIdx] < tEdge * 0.9) {
              visited[nIdx] = 1;
              compQueue[cTail++] = nIdx;
              distSum += nd;
              gradSum += grad[nIdx];
            }
          }
        }

        const area = cTail;
        const meanDist = distSum / area;
        const meanGrad = gradSum / area;
        if (
          area >= minHoleArea &&
          area <= maxHoleArea &&
          meanDist < tBg * 0.9 &&
          meanGrad < tEdge * 0.45
        ) {
          for (let j = 0; j < cTail; j++) {
            isBg[compQueue[j]] = 1;
          }
        }
      }
    }

    // Build initial alpha buffer (0 for BG, 1 for FG)
    const alpha = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      alpha[i] = isBg[i] ? 0 : 1;
    }

    // Soft-alpha edge feathering only near the foreground/background boundary
    const radius = Math.max(0, Math.round(featherPx));
    if (radius > 0) {
      // Identify boundary band (pixels within radius+1 of a transition)
      const isEdge = new Uint8Array(w * h);
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const idx = row + x;
          const v = isBg[idx];
          if (
            isBg[idx - 1] !== v ||
            isBg[idx + 1] !== v ||
            isBg[idx - w] !== v ||
            isBg[idx + w] !== v
          ) {
            isEdge[idx] = 1;
          }
        }
      }

      const feathered = new Float32Array(alpha);
      for (let y = radius; y < h - radius; y++) {
        const row = y * w;
        for (let x = radius; x < w - radius; x++) {
          const idx = row + x;
          // Only blur pixels on or immediately adjacent to the edge
          if (
            !isEdge[idx] &&
            !isEdge[idx - 1] &&
            !isEdge[idx + 1] &&
            !isEdge[idx - w] &&
            !isEdge[idx + w]
          ) {
            continue;
          }

          let sum = 0;
          let weightSum = 0;
          for (let oy = -radius; oy <= radius; oy++) {
            for (let ox = -radius; ox <= radius; ox++) {
              const distSq = ox * ox + oy * oy;
              const weight = Math.exp(-distSq / (2 * featherPx * featherPx));
              sum += alpha[(y + oy) * w + (x + ox)] * weight;
              weightSum += weight;
            }
          }
          feathered[idx] = sum / weightSum;
        }
      }

      // Apply alpha and color decontamination: C_fg = (C - (1 - a) * C_bg) / a
      for (let i = 0; i < w * h; i++) {
        const a = feathered[i];
        const p = i * 4;
        if (a <= 0.02) {
          data[p + 3] = 0;
        } else {
          data[p + 3] = Math.round(clamp(a, 0, 1) * 255);
          if (decontaminate && a < 0.96) {
            const safeA = Math.max(a, 0.22);
            const blend = clamp((0.96 - a) / 0.75, 0, 1);
            const fgR = clamp((data[p] - (1 - safeA) * bg.r) / safeA, 0, 255);
            const fgG = clamp(
              (data[p + 1] - (1 - safeA) * bg.g) / safeA,
              0,
              255,
            );
            const fgB = clamp(
              (data[p + 2] - (1 - safeA) * bg.b) / safeA,
              0,
              255,
            );
            data[p] = Math.round(data[p] * (1 - blend) + fgR * blend);
            data[p + 1] = Math.round(data[p + 1] * (1 - blend) + fgG * blend);
            data[p + 2] = Math.round(data[p + 2] * (1 - blend) + fgB * blend);
          }
        }
      }
    } else {
      for (let i = 0; i < w * h; i++) {
        data[i * 4 + 3] = isBg[i] ? 0 : 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const cropped = autoCropCanvas(workCanvas);
  const bandThicknessRatio = estimateBandThicknessRatio(cropped);
  const processedUrl = cropped.toDataURL('image/png');

  return {
    id: `ring-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    originalUrl: img.src,
    processedCanvas: cropped,
    processedUrl,
    width: cropped.width,
    height: cropped.height,
    bandThicknessRatio,
    isSegmented: true,
  };
}
