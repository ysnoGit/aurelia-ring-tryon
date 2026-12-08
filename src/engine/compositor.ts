import type {
  HandAnalysis,
  LightingProfile,
  RingAsset,
  TryOnSettings,
} from '../types/tryon';

const MAX_COMPOSITE_DIM = 2048;
const NUM_WARP_STRIPS = 48;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Prepares a lighting-harmonized copy of the ring asset (exposure, white-balance warmth,
 * directional key-light specular sheen, and warm skin-tone bounce light on the underside).
 */
function buildLitRingCanvas(
  srcCanvas: HTMLCanvasElement,
  lighting: LightingProfile,
  lightingMatch: number,
  localLightX: number,
  flipRing: boolean,
): HTMLCanvasElement {
  const w = srcCanvas.width;
  const h = srcCanvas.height;

  const buf = document.createElement('canvas');
  buf.width = w;
  buf.height = h;
  const ctx = buf.getContext('2d');
  if (!ctx) return srcCanvas;

  ctx.save();
  if (flipRing) {
    ctx.translate(0, h);
    ctx.scale(1, -1);
  }

  // Gentle exposure & contrast harmonization with the hand photograph
  const match = clamp(lightingMatch, 0, 1);
  if (match > 0.01) {
    // Map hand brightness (neutral ~0.58) to a gentle brightness multiplier [0.82..1.18]
    const brightnessAdj = 1 + (lighting.brightness - 0.58) * 0.55 * match;
    const contrastAdj = 1 + (lighting.contrast - 1.0) * 0.25 * match;
    ctx.filter = `brightness(${clamp(brightnessAdj, 0.78, 1.22).toFixed(3)}) contrast(${clamp(contrastAdj, 0.85, 1.2).toFixed(3)})`;
  }

  ctx.drawImage(srcCanvas, 0, 0, w, h);
  ctx.filter = 'none';
  ctx.restore();

  if (match > 0.01) {
    const [ambR, ambG, ambB] = lighting.ambientColor;

    // 1. Subtle ambient color-temperature tint (15–22% max so metals stay true to their hue)
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = match * 0.18;
    ctx.fillStyle = `rgb(${ambR}, ${ambG}, ${ambB})`;
    ctx.fillRect(0, 0, w, h);

    // 2. Warm/cool temperature nudge based on lighting.warmth
    if (Math.abs(lighting.warmth) > 0.05) {
      ctx.globalAlpha = Math.abs(lighting.warmth) * match * 0.12;
      ctx.fillStyle =
        lighting.warmth > 0 ? 'rgb(255, 205, 145)' : 'rgb(165, 205, 255)';
      ctx.fillRect(0, 0, w, h);
    }

    // 3. Directional key-light specular sheen on the illuminated side of the ring
    const sheenCenterX = w * (0.5 + clamp(localLightX, -1, 1) * 0.26);
    const sheenGrad = ctx.createRadialGradient(
      sheenCenterX,
      h * 0.38,
      w * 0.02,
      sheenCenterX,
      h * 0.42,
      w * 0.42,
    );
    sheenGrad.addColorStop(0, `rgba(255, 252, 245, ${(0.22 * match).toFixed(3)})`);
    sheenGrad.addColorStop(0.5, `rgba(255, 248, 235, ${(0.07 * match).toFixed(3)})`);
    sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 1;
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(0, 0, w, h);

    // 4. Warm skin-tone bounce light reflecting onto the underside of the band
    const bounceR = clamp(Math.round(ambR * 1.08), 0, 255);
    const bounceG = clamp(Math.round(ambG * 0.94), 0, 255);
    const bounceB = clamp(Math.round(ambB * 0.82), 0, 255);
    const bounceGrad = ctx.createLinearGradient(0, h, 0, h * 0.55);
    bounceGrad.addColorStop(
      0,
      `rgba(${bounceR}, ${bounceG}, ${bounceB}, ${(0.28 * match).toFixed(3)})`,
    );
    bounceGrad.addColorStop(1, `rgba(${bounceR}, ${bounceG}, ${bounceB}, 0)`);
    ctx.fillStyle = bounceGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  return buf;
}

/**
 * Draws the 48-strip cylindrical-warped ring into a local buffer with Lambertian limb
 * darkening and soft outer-edge skin occlusion so the band wraps around the finger cylinder.
 */
function buildWarpedRingBuffer(
  litRing: HTMLCanvasElement,
  ringDrawW: number,
  ringDrawH: number,
  fingerWidthPx: number,
  settings: TryOnSettings,
  localLightX: number,
): { canvas: HTMLCanvasElement; padX: number; padY: number } {
  const wrap = clamp(settings.wrapCurvature, 0, 1);
  const persp = clamp(settings.bandPerspective, -1, 1);
  const occlusion = clamp(settings.skinOcclusion, 0, 1);

  const arcAmplitude = (wrap * 0.14 + persp * 0.22) * fingerWidthPx;
  const padX = Math.ceil(ringDrawW * 0.12 + 8);
  const padY = Math.ceil(Math.abs(arcAmplitude) + ringDrawH * 0.25 + 12);

  const bufW = Math.max(4, Math.ceil(ringDrawW + padX * 2));
  const bufH = Math.max(4, Math.ceil(ringDrawH + padY * 2));

  const buf = document.createElement('canvas');
  buf.width = bufW;
  buf.height = bufH;
  const ctx = buf.getContext('2d');
  if (!ctx) return { canvas: buf, padX, padY };

  const centerX = bufW / 2;
  const centerY = bufH / 2;

  const srcW = litRing.width;
  const srcH = litRing.height;
  const thetaMax = 0.28 + wrap * 0.96; // ~16 deg to ~71 deg cylindrical arc
  const sinMax = Math.sin(thetaMax);
  const halfW = ringDrawW / 2;

  // Render 48 vertical slices with cylindrical foreshortening x = R*sin(θ) and arc Δy = k*(1 - cos(θ))
  for (let i = 0; i < NUM_WARP_STRIPS; i++) {
    const f0 = i / NUM_WARP_STRIPS;
    const f1 = (i + 1) / NUM_WARP_STRIPS;
    const u0 = -1 + 2 * f0;
    const u1 = -1 + 2 * f1;
    const uMid = (u0 + u1) * 0.5;

    const x0 =
      wrap > 0.005
        ? halfW * (Math.sin(u0 * thetaMax) / sinMax)
        : u0 * halfW;
    const x1 =
      wrap > 0.005
        ? halfW * (Math.sin(u1 * thetaMax) / sinMax)
        : u1 * halfW;

    const cosTheta = Math.cos(uMid * thetaMax);
    const dy = arcAmplitude * (1 - cosTheta);
    const stripScaleY = 1 - Math.abs(persp) * 0.07 * (1 - cosTheta);
    const dstH = ringDrawH * stripScaleY;

    const sx = f0 * srcW;
    const sw = Math.max(1, (f1 - f0) * srcW);
    const dx = centerX + x0;
    const dw = Math.max(0.5, x1 - x0) + 0.65; // tiny overlap eliminates subpixel seams
    const dstY = centerY - dstH / 2 + dy;

    ctx.drawImage(litRing, sx, 0, sw, srcH, dx, dstY, dw, dstH);
  }

  // Lambertian cylindrical shading on the limb edges (|u| > 0.65), stronger on the shadow side
  if (occlusion > 0.01 || wrap > 0.05) {
    const shadeStrength = clamp(0.18 + occlusion * 0.52 + wrap * 0.12, 0, 0.85);
    const leftBias = localLightX > 0 ? 1.18 : 0.82;
    const rightBias = localLightX < 0 ? 1.18 : 0.82;

    const leftAlpha = clamp(shadeStrength * leftBias, 0, 0.82);
    const rightAlpha = clamp(shadeStrength * rightBias, 0, 0.82);

    const shadeGrad = ctx.createLinearGradient(
      centerX - halfW,
      0,
      centerX + halfW,
      0,
    );
    shadeGrad.addColorStop(0, `rgba(18, 11, 7, ${leftAlpha.toFixed(3)})`);
    shadeGrad.addColorStop(0.12, `rgba(22, 14, 9, ${(leftAlpha * 0.42).toFixed(3)})`);
    shadeGrad.addColorStop(0.28, 'rgba(22, 14, 9, 0)');
    shadeGrad.addColorStop(0.72, 'rgba(22, 14, 9, 0)');
    shadeGrad.addColorStop(0.88, `rgba(22, 14, 9, ${(rightAlpha * 0.42).toFixed(3)})`);
    shadeGrad.addColorStop(1, `rgba(18, 11, 7, ${rightAlpha.toFixed(3)})`);

    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(0, 0, bufW, bufH);
    ctx.restore();
  }

  // Outer limb skin occlusion feathering (|u| > 0.82) so band wraps behind finger edges
  if (occlusion > 0.02) {
    const edgeFeather = occlusion * 0.92;
    const maskGrad = ctx.createLinearGradient(
      centerX - halfW,
      0,
      centerX + halfW,
      0,
    );
    const outerAlpha = clamp(1 - edgeFeather, 0.04, 1);
    const innerEdgeAlpha = clamp(1 - edgeFeather * 0.35, 0.5, 1);

    maskGrad.addColorStop(0, `rgba(0, 0, 0, ${outerAlpha.toFixed(3)})`);
    maskGrad.addColorStop(0.06, `rgba(0, 0, 0, ${innerEdgeAlpha.toFixed(3)})`);
    maskGrad.addColorStop(0.12, 'rgba(0, 0, 0, 1)');
    maskGrad.addColorStop(0.88, 'rgba(0, 0, 0, 1)');
    maskGrad.addColorStop(0.94, `rgba(0, 0, 0, ${innerEdgeAlpha.toFixed(3)})`);
    maskGrad.addColorStop(1, `rgba(0, 0, 0, ${outerAlpha.toFixed(3)})`);

    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = maskGrad;
    ctx.fillRect(0, 0, bufW, bufH);
    ctx.restore();
  }

  return { canvas: buf, padX, padY };
}

/**
 * Draws a curved shadow stroke following the cylindrical band arc inside the finger clip.
 */
function traceBandArcPath(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  arcAmplitude: number,
  yOffset: number,
  xOffset: number,
): void {
  ctx.beginPath();
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const u = -1 + (2 * i) / steps;
    const x = xOffset + u * halfW;
    const y = yOffset + arcAmplitude * (1 - Math.cos(u * 0.85));
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

/**
 * Composites a segmented ring onto a hand photograph with cylindrical 3D wrapping,
 * finger-clipped dual-layer contact + cast shadows, limb occlusion, and lighting match.
 */
export function renderTryOnComposite(
  handImg: HTMLImageElement,
  handAnalysis: HandAnalysis,
  ring: RingAsset,
  settings: TryOnSettings,
  targetCanvas?: HTMLCanvasElement,
): HTMLCanvasElement {
  const natW = handImg.naturalWidth || handImg.width || handAnalysis.imageWidth || 800;
  const natH = handImg.naturalHeight || handImg.height || handAnalysis.imageHeight || 800;

  const scaleFactor = Math.min(1, MAX_COMPOSITE_DIM / Math.max(natW, natH));
  const outW = Math.max(1, Math.round(natW * scaleFactor));
  const outH = Math.max(1, Math.round(natH * scaleFactor));

  const canvas = targetCanvas ?? document.createElement('canvas');
  if (canvas.width !== outW || canvas.height !== outH) {
    canvas.width = outW;
    canvas.height = outH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, outW, outH);
  ctx.drawImage(handImg, 0, 0, outW, outH);

  if (!ring.processedCanvas || ring.width <= 0 || ring.height <= 0) {
    return canvas;
  }

  const finger = handAnalysis.fingers[settings.finger] ?? handAnalysis.fingers.ring;
  const t = clamp(settings.positionAlongFinger, -0.25, 1.25);

  const seatX =
    (finger.basePoint.x + (finger.tipPoint.x - finger.basePoint.x) * t) *
    scaleFactor;
  const seatY =
    (finger.basePoint.y + (finger.tipPoint.y - finger.basePoint.y) * t) *
    scaleFactor;

  const fingerW = Math.max(12, finger.estimatedWidthPx * scaleFactor);
  const angle =
    finger.angleRad + (settings.rotationOffsetDeg * Math.PI) / 180;

  const ringDrawW = fingerW * 1.1 * clamp(settings.scale, 0.4, 2.2);
  const ringDrawH = ringDrawW * (ring.height / Math.max(1, ring.width));
  const bandH = Math.max(
    4,
    ringDrawH * clamp(ring.bandThicknessRatio || 0.35, 0.15, 0.8),
  );

  // Key-light vector rotated into the local finger coordinate frame
  const localLightAngle = handAnalysis.lighting.keyLightDir - angle;
  const localLightX = Math.cos(localLightAngle);
  const localLightY = Math.sin(localLightAngle);

  const wrap = clamp(settings.wrapCurvature, 0, 1);
  const persp = clamp(settings.bandPerspective, -1, 1);
  const arcAmplitude = (wrap * 0.14 + persp * 0.22) * fingerW;

  ctx.save();
  ctx.translate(seatX, seatY);
  ctx.rotate(angle);

  // 1. Finger-clipped dual-layer shadows drawn UNDER the ring
  const shadowStrength = clamp(settings.shadowIntensity, 0, 1);
  if (shadowStrength > 0.01) {
    ctx.save();

    // Clip strictly to the local finger silhouette width (±W/2) so shadows never spill onto the background
    const clipHalfW = fingerW * 0.505;
    const clipHalfH = Math.max(ringDrawH * 1.4, fingerW * 1.5);
    const clipRadius = Math.min(clipHalfW * 0.35, 24);
    ctx.beginPath();
    ctx.roundRect(
      -clipHalfW,
      -clipHalfH,
      clipHalfW * 2,
      clipHalfH * 2,
      clipRadius,
    );
    ctx.clip();

    // Derive a warm-dark shadow color from the hand's ambient skin tone
    const [ambR, ambG, ambB] = handAnalysis.lighting.ambientColor;
    const shR = clamp(Math.round(ambR * 0.2), 16, 62);
    const shG = clamp(Math.round(ambG * 0.13), 10, 42);
    const shB = clamp(Math.round(ambB * 0.1), 8, 34);

    // Layer A: Soft directional cast shadow offset away from keyLightDir
    const castOffsetX = -localLightX * fingerW * 0.055;
    const castOffsetY = clamp(
      -localLightY * fingerW * 0.065 + bandH * 0.22,
      -bandH * 0.3,
      bandH * 0.65,
    );
    const castBlur = Math.max(2, fingerW * 0.055);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = `blur(${castBlur.toFixed(1)}px)`;
    ctx.strokeStyle = `rgba(${shR}, ${shG}, ${shB}, ${(shadowStrength * 0.42).toFixed(3)})`;
    ctx.lineWidth = Math.max(4, bandH * 0.88);
    ctx.lineCap = 'round';
    traceBandArcPath(
      ctx,
      ringDrawW * 0.48,
      arcAmplitude,
      castOffsetY,
      castOffsetX,
    );
    ctx.stroke();
    ctx.restore();

    // Layer B: Tight warm-dark contact Ambient Occlusion right beneath the upper & lower band edges
    const aoBlur = Math.max(1.2, fingerW * 0.022);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = `blur(${aoBlur.toFixed(1)}px)`;
    ctx.strokeStyle = `rgba(${shR}, ${shG}, ${shB}, ${(shadowStrength * 0.62).toFixed(3)})`;
    ctx.lineWidth = Math.max(2, bandH * 0.28);
    ctx.lineCap = 'round';

    // Lower band contact crease
    traceBandArcPath(ctx, ringDrawW * 0.49, arcAmplitude, bandH * 0.36, 0);
    ctx.stroke();

    // Upper band contact crease (slightly lighter)
    ctx.strokeStyle = `rgba(${shR}, ${shG}, ${shB}, ${(shadowStrength * 0.44).toFixed(3)})`;
    traceBandArcPath(ctx, ringDrawW * 0.49, arcAmplitude, -bandH * 0.34, 0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  // 2. Lighting-matched + 48-strip cylindrical-warped ring with limb occlusion
  const litRing = buildLitRingCanvas(
    ring.processedCanvas,
    handAnalysis.lighting,
    settings.lightingMatch,
    localLightX,
    settings.flipRing,
  );

  const { canvas: warpedCanvas } = buildWarpedRingBuffer(
    litRing,
    ringDrawW,
    ringDrawH,
    fingerW,
    settings,
    localLightX,
  );

  ctx.drawImage(
    warpedCanvas,
    -warpedCanvas.width / 2,
    -warpedCanvas.height / 2,
  );

  ctx.restore();
  return canvas;
}
