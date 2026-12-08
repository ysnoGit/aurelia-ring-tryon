import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type {
  FingerGeometry,
  FingerId,
  HandAnalysis,
  LightingProfile,
  Point2D,
  Point3D,
} from '../types/tryon';
import {
  isSampleHandUrl,
  SAMPLE_HAND_FINGERS,
  SAMPLE_HAND_HEIGHT,
  SAMPLE_HAND_WIDTH,
} from './sampleAssets';

const WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const INIT_TIMEOUT_MS = 4500;

/** MediaPipe hand landmark indices [proximal base, distal joint] for each finger's ring-wearing phalanx. */
const FINGER_BONE_INDICES: Record<FingerId, [number, number]> = {
  thumb: [2, 3],
  index: [5, 6],
  middle: [9, 10],
  ring: [13, 14],
  pinky: [17, 18],
};

const FINGER_IDS: FingerId[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];

let handLandmarker: HandLandmarker | null = null;
let initPromise: Promise<void> | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Lazily initializes the MediaPipe HandLandmarker (GPU with automatic CPU fallback),
 * guarded by strict timeouts so slow/offline/headless environments never hang.
 */
export async function initHandDetector(): Promise<void> {
  if (handLandmarker) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const vision = await withTimeout(
        FilesetResolver.forVisionTasks(WASM_URL),
        INIT_TIMEOUT_MS,
        'MediaPipe WASM load',
      );
      try {
        handLandmarker = await withTimeout(
          HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'IMAGE',
            numHands: 2,
          }),
          INIT_TIMEOUT_MS,
          'HandLandmarker GPU init',
        );
      } catch {
        // Fallback to CPU delegate when WebGL is restricted, slow, or unsupported.
        handLandmarker = await withTimeout(
          HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'IMAGE',
            numHands: 2,
          }),
          INIT_TIMEOUT_MS,
          'HandLandmarker CPU init',
        );
      }
    } catch (err) {
      console.warn(
        '[vision-engine] HandLandmarker initialization skipped or timed out; using fallback geometry:',
        err,
      );
      handLandmarker = null;
    }
  })();

  return initPromise;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerpPoint(a: Point2D, b: Point2D, t: number): Point2D {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

function rgbToYCbCr(r: number, g: number, b: number): [number, number, number] {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return [y, cb, cr];
}

function samplePixel(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
): [number, number, number] {
  const ix = clamp(Math.round(x), 0, w - 1);
  const iy = clamp(Math.round(y), 0, h - 1);
  const idx = (iy * w + ix) * 4;
  return [data[idx], data[idx + 1], data[idx + 2]];
}

function sampleLuma(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
): number {
  const [r, g, b] = samplePixel(data, w, h, x, y);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Measures true perpendicular finger width at seat S = lerp(MCP, PIP, 0.38)
 * using a local YCbCr skin patch, 5 parallel scanlines along ±normal up to 0.6 * boneLen,
 * and combined skin-color distance + perpendicular luminance gradient peak detection.
 */
function measureFingerGeometry(
  fingerId: FingerId,
  mcp: Point2D,
  pip: Point2D,
  imgData: ImageData,
  scaleToAnalysis: number,
): FingerGeometry {
  const dx = pip.x - mcp.x;
  const dy = pip.y - mcp.y;
  const boneLen = Math.max(12, Math.hypot(dx, dy));
  const dir: Point2D = { x: dx / boneLen, y: dy / boneLen };
  const normal: Point2D = { x: -dir.y, y: dir.x };
  const angleRad = Math.atan2(normal.y, normal.x);

  const rawSeat = lerpPoint(mcp, pip, 0.38);

  const w = imgData.width;
  const h = imgData.height;
  const data = imgData.data;

  const seatA: Point2D = {
    x: rawSeat.x * scaleToAnalysis,
    y: rawSeat.y * scaleToAnalysis,
  };
  const boneLenA = boneLen * scaleToAnalysis;

  let sumY = 0;
  let sumCb = 0;
  let sumCr = 0;
  let count = 0;
  for (let oy = -2; oy <= 2; oy++) {
    for (let ox = -2; ox <= 2; ox++) {
      const [r, g, b] = samplePixel(data, w, h, seatA.x + ox, seatA.y + oy);
      const [y, cb, cr] = rgbToYCbCr(r, g, b);
      sumY += y;
      sumCb += cb;
      sumCr += cr;
      count++;
    }
  }
  const skinY = sumY / count;
  const skinCb = sumCb / count;
  const skinCr = sumCr / count;

  const scanOffsets = [-0.12, -0.06, 0, 0.06, 0.12];
  const minDistA = Math.max(3, boneLenA * 0.09);
  const maxDistA = Math.max(minDistA + 4, boneLenA * 0.6);

  const leftDists: number[] = [];
  const rightDists: number[] = [];

  const scanSide = (origin: Point2D, sign: -1 | 1): number => {
    let bestD = boneLenA * 0.17;
    let bestScore = -1;
    let firstStrongEdge = -1;

    for (let d = minDistA; d <= maxDistA; d += 1) {
      const px = origin.x + normal.x * sign * d;
      const py = origin.y + normal.y * sign * d;
      if (px < 1 || px >= w - 1 || py < 1 || py >= h - 1) {
        if (firstStrongEdge < 0) firstStrongEdge = d;
        break;
      }

      const [r, g, b] = samplePixel(data, w, h, px, py);
      const [y, cb, cr] = rgbToYCbCr(r, g, b);

      const dY = Math.abs(y - skinY);
      const dCb = Math.abs(cb - skinCb);
      const dCr = Math.abs(cr - skinCr);
      const skinDist = Math.hypot(dY * 0.45, dCb * 1.9, dCr * 1.9);

      const lPrev = sampleLuma(
        data,
        w,
        h,
        px - normal.x * sign * 1.2,
        py - normal.y * sign * 1.2,
      );
      const lNext = sampleLuma(
        data,
        w,
        h,
        px + normal.x * sign * 1.2,
        py + normal.y * sign * 1.2,
      );
      const grad = Math.abs(lNext - lPrev);

      const creaseDrop = Math.max(0, skinY - y) * 0.65;
      const edgeScore = skinDist * 0.85 + grad * 1.35 + creaseDrop * 0.4;

      if (
        firstStrongEdge < 0 &&
        (skinDist > 30 || (grad > 22 && d > boneLenA * 0.11))
      ) {
        firstStrongEdge = d;
      }

      if (edgeScore > bestScore) {
        bestScore = edgeScore;
        bestD = d;
      }

      if (skinDist > 52 && d > boneLenA * 0.12) {
        return d;
      }
    }

    if (firstStrongEdge > 0 && bestD > firstStrongEdge * 1.45) {
      return firstStrongEdge;
    }
    return bestD;
  };

  for (const frac of scanOffsets) {
    const origin: Point2D = {
      x: seatA.x + dir.x * boneLenA * frac,
      y: seatA.y + dir.y * boneLenA * frac,
    };
    leftDists.push(scanSide(origin, -1));
    rightDists.push(scanSide(origin, 1));
  }

  const dL = median(leftDists) / scaleToAnalysis;
  const dR = median(rightDists) / scaleToAnalysis;

  const minWidth = boneLen * 0.22;
  const maxWidth = boneLen * 0.45;
  const estimatedWidthPx = clamp(dL + dR, minWidth, maxWidth);

  const rawShift = (dR - dL) / 2;
  const shift = clamp(
    rawShift,
    -estimatedWidthPx * 0.16,
    estimatedWidthPx * 0.16,
  );

  const recenteredBase: Point2D = {
    x: mcp.x + normal.x * shift,
    y: mcp.y + normal.y * shift,
  };
  const recenteredTip: Point2D = {
    x: pip.x + normal.x * shift,
    y: pip.y + normal.y * shift,
  };
  const ringSeatPoint: Point2D = {
    x: rawSeat.x + normal.x * shift,
    y: rawSeat.y + normal.y * shift,
  };

  return {
    fingerId,
    basePoint: recenteredBase,
    tipPoint: recenteredTip,
    ringSeatPoint,
    angleRad,
    estimatedWidthPx,
    directionVec: dir,
    normalVec: normal,
  };
}

/**
 * Estimates ambient color, key-light direction, contrast, warmth, and brightness
 * from local finger skin patches.
 */
function estimateLightingProfile(
  fingers: Record<FingerId, FingerGeometry>,
  imgData: ImageData,
  scaleToAnalysis: number,
): LightingProfile {
  const w = imgData.width;
  const h = imgData.height;
  const data = imgData.data;

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumLuma = 0;
  let sumLumaSq = 0;
  let sampleCount = 0;

  let lightVecX = 0;
  let lightVecY = 0;

  const targetFingers: FingerId[] = ['ring', 'middle', 'index'];
  for (const id of targetFingers) {
    const f = fingers[id];
    const seatX = f.ringSeatPoint.x * scaleToAnalysis;
    const seatY = f.ringSeatPoint.y * scaleToAnalysis;
    const halfW = Math.max(3, f.estimatedWidthPx * scaleToAnalysis * 0.32);

    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const [r, g, b] = samplePixel(data, w, h, seatX + dx, seatY + dy);
        const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        sumR += r;
        sumG += g;
        sumB += b;
        sumLuma += luma;
        sumLumaSq += luma * luma;
        sampleCount++;
      }
    }

    const lPlusN = sampleLuma(
      data,
      w,
      h,
      seatX + f.normalVec.x * halfW,
      seatY + f.normalVec.y * halfW,
    );
    const lMinusN = sampleLuma(
      data,
      w,
      h,
      seatX - f.normalVec.x * halfW,
      seatY - f.normalVec.y * halfW,
    );
    const lPlusD = sampleLuma(
      data,
      w,
      h,
      seatX + f.directionVec.x * halfW,
      seatY + f.directionVec.y * halfW,
    );
    const lMinusD = sampleLuma(
      data,
      w,
      h,
      seatX - f.directionVec.x * halfW,
      seatY - f.directionVec.y * halfW,
    );

    const dn = lPlusN - lMinusN;
    const dd = lPlusD - lMinusD;
    lightVecX += f.normalVec.x * dn + f.directionVec.x * dd;
    lightVecY += f.normalVec.y * dn + f.directionVec.y * dd;
  }

  if (sampleCount === 0) {
    return {
      ambientColor: [215, 178, 152],
      keyLightDir: -Math.PI * 0.75,
      contrast: 1.0,
      warmth: 0.12,
      brightness: 0.62,
    };
  }

  const avgR = Math.round(sumR / sampleCount);
  const avgG = Math.round(sumG / sampleCount);
  const avgB = Math.round(sumB / sampleCount);
  const brightness = clamp(sumLuma / sampleCount, 0.1, 0.95);
  const variance = Math.max(
    0,
    sumLumaSq / sampleCount - brightness * brightness,
  );
  const stdDev = Math.sqrt(variance);
  const contrast = clamp(0.65 + stdDev * 3.8, 0.5, 1.5);

  const rbDiff = (avgR - avgB) / 255;
  const warmth = clamp((rbDiff - 0.16) * 2.4, -1, 1);

  const lightMag = Math.hypot(lightVecX, lightVecY);
  const keyLightDir =
    lightMag > 4 ? Math.atan2(lightVecY, lightVecX) : -Math.PI * 0.75;

  return {
    ambientColor: [avgR, avgG, avgB],
    keyLightDir,
    contrast,
    warmth,
    brightness,
  };
}

/**
 * Builds instant, pixel-accurate HandAnalysis for the built-in Studio Sample Hand
 * so the instant demo never blocks on CDN/WASM initialization and fits all 5 fingers seamlessly.
 */
function buildSampleHandAnalysis(
  imageWidth: number,
  imageHeight: number,
  imgData: ImageData,
  scaleToAnalysis: number,
): HandAnalysis {
  const sx = imageWidth / SAMPLE_HAND_WIDTH;
  const sy = imageHeight / SAMPLE_HAND_HEIGHT;

  const fingers = {} as Record<FingerId, FingerGeometry>;
  const landmarks: Point3D[] = [{ x: 440 * sx, y: 840 * sy, z: 0 }];

  for (const id of FINGER_IDS) {
    const spec = SAMPLE_HAND_FINGERS[id];
    const basePoint: Point2D = { x: spec.mcp.x * sx, y: spec.mcp.y * sy };
    const tipPoint: Point2D = { x: spec.pip.x * sx, y: spec.pip.y * sy };
    const dx = tipPoint.x - basePoint.x;
    const dy = tipPoint.y - basePoint.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const directionVec: Point2D = { x: dx / len, y: dy / len };
    const normalVec: Point2D = { x: -directionVec.y, y: directionVec.x };

    fingers[id] = {
      fingerId: id,
      basePoint,
      tipPoint,
      ringSeatPoint: lerpPoint(basePoint, tipPoint, 0.38),
      angleRad: Math.atan2(normalVec.y, normalVec.x),
      estimatedWidthPx: spec.widthPx * ((sx + sy) * 0.5),
      directionVec,
      normalVec,
    };

    landmarks.push(
      { x: spec.mcp.x * sx, y: spec.mcp.y * sy, z: 0 },
      { x: spec.pip.x * sx, y: spec.pip.y * sy, z: 0 },
      { x: spec.dip.x * sx, y: spec.dip.y * sy, z: 0 },
      { x: spec.tip.x * sx, y: spec.tip.y * sy, z: 0 },
    );
  }

  const lighting = estimateLightingProfile(fingers, imgData, scaleToAnalysis);

  return {
    imageWidth,
    imageHeight,
    detected: true,
    handedness: 'Right',
    landmarks,
    fingers,
    lighting,
  };
}

/**
 * Generates clean, anatomically proportioned fallback fingers centered in the image
 * when MediaPipe detects no hand or runs offline.
 */
function buildFallbackFingers(
  w: number,
  h: number,
): Record<FingerId, FingerGeometry> {
  const unit = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.52;

  const specs: Record<
    FingerId,
    { bx: number; by: number; tx: number; ty: number; width: number }
  > = {
    thumb: {
      bx: cx - unit * 0.21,
      by: cy + unit * 0.12,
      tx: cx - unit * 0.3,
      ty: cy - unit * 0.01,
      width: unit * 0.072,
    },
    index: {
      bx: cx - unit * 0.11,
      by: cy - unit * 0.02,
      tx: cx - unit * 0.135,
      ty: cy - unit * 0.21,
      width: unit * 0.064,
    },
    middle: {
      bx: cx - unit * 0.015,
      by: cy - unit * 0.04,
      tx: cx - unit * 0.015,
      ty: cy - unit * 0.24,
      width: unit * 0.066,
    },
    ring: {
      bx: cx + unit * 0.08,
      by: cy - unit * 0.02,
      tx: cx + unit * 0.095,
      ty: cy - unit * 0.21,
      width: unit * 0.062,
    },
    pinky: {
      bx: cx + unit * 0.165,
      by: cy + unit * 0.02,
      tx: cx + unit * 0.195,
      ty: cy - unit * 0.13,
      width: unit * 0.052,
    },
  };

  const result = {} as Record<FingerId, FingerGeometry>;
  for (const id of FINGER_IDS) {
    const s = specs[id];
    const basePoint: Point2D = { x: s.bx, y: s.by };
    const tipPoint: Point2D = { x: s.tx, y: s.ty };
    const dx = tipPoint.x - basePoint.x;
    const dy = tipPoint.y - basePoint.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const directionVec: Point2D = { x: dx / len, y: dy / len };
    const normalVec: Point2D = { x: -directionVec.y, y: directionVec.x };
    result[id] = {
      fingerId: id,
      basePoint,
      tipPoint,
      ringSeatPoint: lerpPoint(basePoint, tipPoint, 0.38),
      angleRad: Math.atan2(normalVec.y, normalVec.x),
      estimatedWidthPx: s.width,
      directionVec,
      normalVec,
    };
  }
  return result;
}

/**
 * Analyzes an uploaded hand image: detects 21 MediaPipe landmarks, measures true
 * perpendicular finger widths via YCbCr + luminance-gradient scanlines, and estimates
 * local lighting. Fast-paths the built-in Studio Sample Hand and falls back gracefully
 * to centered hand geometry if offline or undetected.
 */
export async function analyzeHandImage(
  img: HTMLImageElement,
): Promise<HandAnalysis> {
  const imageWidth = img.naturalWidth || img.width || 800;
  const imageHeight = img.naturalHeight || img.height || 800;

  const maxAnalysisDim = 1024;
  const scaleToAnalysis = Math.min(
    1,
    maxAnalysisDim / Math.max(imageWidth, imageHeight),
  );
  const analysisW = Math.max(1, Math.round(imageWidth * scaleToAnalysis));
  const analysisH = Math.max(1, Math.round(imageHeight * scaleToAnalysis));

  const canvas = document.createElement('canvas');
  canvas.width = analysisW;
  canvas.height = analysisH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    const fallbackFingers = buildFallbackFingers(imageWidth, imageHeight);
    return {
      imageWidth,
      imageHeight,
      detected: false,
      handedness: 'Unknown',
      landmarks: [],
      fingers: fallbackFingers,
      lighting: {
        ambientColor: [215, 178, 152],
        keyLightDir: -Math.PI * 0.75,
        contrast: 1.0,
        warmth: 0.1,
        brightness: 0.62,
      },
    };
  }
  ctx.drawImage(img, 0, 0, analysisW, analysisH);
  const imgData = ctx.getImageData(0, 0, analysisW, analysisH);

  // Instant, pixel-accurate calibration for the built-in Studio Sample Hand
  if (isSampleHandUrl(img.src)) {
    return buildSampleHandAnalysis(
      imageWidth,
      imageHeight,
      imgData,
      scaleToAnalysis,
    );
  }

  await initHandDetector();

  let detectedLandmarks: Point3D[] = [];
  let handedness: 'Left' | 'Right' | 'Unknown' = 'Unknown';
  let detected = false;

  if (handLandmarker) {
    try {
      const result = handLandmarker.detect(canvas);
      if (result.landmarks && result.landmarks.length > 0) {
        const primary = result.landmarks[0];
        detectedLandmarks = primary.map((lm) => ({
          x: lm.x * imageWidth,
          y: lm.y * imageHeight,
          z: lm.z * imageWidth,
        }));
        detected = true;

        const rawHand = result.handednesses?.[0]?.[0]?.categoryName;
        if (rawHand === 'Left' || rawHand === 'Right') {
          handedness = rawHand;
        }
      }
    } catch (err) {
      console.warn('[vision-engine] Hand detection error:', err);
    }
  }

  if (!detected || detectedLandmarks.length < 21) {
    const fallbackFingers = buildFallbackFingers(imageWidth, imageHeight);
    const lighting = estimateLightingProfile(
      fallbackFingers,
      imgData,
      scaleToAnalysis,
    );
    return {
      imageWidth,
      imageHeight,
      detected: false,
      handedness: 'Unknown',
      landmarks: [],
      fingers: fallbackFingers,
      lighting,
    };
  }

  const fingers = {} as Record<FingerId, FingerGeometry>;
  for (const id of FINGER_IDS) {
    const [mcpIdx, pipIdx] = FINGER_BONE_INDICES[id];
    const mcp = detectedLandmarks[mcpIdx];
    const pip = detectedLandmarks[pipIdx];
    fingers[id] = measureFingerGeometry(
      id,
      { x: mcp.x, y: mcp.y },
      { x: pip.x, y: pip.y },
      imgData,
      scaleToAnalysis,
    );
  }

  const lighting = estimateLightingProfile(fingers, imgData, scaleToAnalysis);

  return {
    imageWidth,
    imageHeight,
    detected: true,
    handedness,
    landmarks: detectedLandmarks,
    fingers,
    lighting,
  };
}
