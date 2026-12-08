import type { FingerId, Point2D } from '../types/tryon';

export interface SampleItem {
  id: string;
  name: string;
  subtitle: string;
  url: string;
}

export interface SampleFingerSpec {
  mcp: Point2D;
  pip: Point2D;
  dip: Point2D;
  tip: Point2D;
  widthPx: number;
}

export const SAMPLE_HAND_WIDTH = 900;
export const SAMPLE_HAND_HEIGHT = 1100;

/**
 * Exact anatomical finger coordinates for the studio sample hand (900x1100),
 * used both to render the hand and to provide instant, pixel-accurate landmarks.
 */
export const SAMPLE_HAND_FINGERS: Record<FingerId, SampleFingerSpec> = {
  thumb: {
    mcp: { x: 282, y: 654 },
    pip: { x: 214, y: 570 },
    dip: { x: 184, y: 526 },
    tip: { x: 158, y: 486 },
    widthPx: 60,
  },
  index: {
    mcp: { x: 356, y: 530 },
    pip: { x: 334, y: 392 },
    dip: { x: 320, y: 300 },
    tip: { x: 308, y: 222 },
    widthPx: 54,
  },
  middle: {
    mcp: { x: 438, y: 512 },
    pip: { x: 434, y: 358 },
    dip: { x: 432, y: 254 },
    tip: { x: 430, y: 168 },
    widthPx: 56,
  },
  ring: {
    mcp: { x: 518, y: 528 },
    pip: { x: 530, y: 388 },
    dip: { x: 538, y: 294 },
    tip: { x: 546, y: 214 },
    widthPx: 52,
  },
  pinky: {
    mcp: { x: 590, y: 564 },
    pip: { x: 616, y: 454 },
    dip: { x: 634, y: 382 },
    tip: { x: 650, y: 318 },
    widthPx: 44,
  },
};

let cachedRings: SampleItem[] | null = null;
let cachedHand: SampleItem | null = null;

/** Checks if a given image src URL is the built-in studio sample hand. */
export function isSampleHandUrl(url: string): boolean {
  return cachedHand !== null && url === cachedHand.url;
}

/**
 * Draws a crisp multi-faceted round brilliant diamond centered at (cx, cy) with radius r.
 */
function drawRoundDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  const baseGrad = ctx.createRadialGradient(
    -r * 0.25,
    -r * 0.28,
    r * 0.05,
    0,
    0,
    r,
  );
  baseGrad.addColorStop(0, '#ffffff');
  baseGrad.addColorStop(0.45, '#eef5ff');
  baseGrad.addColorStop(0.78, '#b8c8dc');
  baseGrad.addColorStop(1, '#6f8199');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  const facets = 16;
  for (let i = 0; i < facets; i++) {
    const a0 = (i * Math.PI * 2) / facets;
    const a1 = ((i + 1) * Math.PI * 2) / facets;
    const aMid = (a0 + a1) * 0.5;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
    ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
    ctx.closePath();

    const tone =
      i % 3 === 0
        ? 'rgba(255, 255, 255, 0.72)'
        : i % 3 === 1
          ? 'rgba(130, 152, 180, 0.42)'
          : 'rgba(218, 232, 248, 0.55)';
    ctx.fillStyle = tone;
    ctx.fill();

    if (i === 2 || i === 11) {
      ctx.fillStyle = 'rgba(165, 215, 255, 0.35)';
      ctx.fill();
    } else if (i === 6 || i === 14) {
      ctx.fillStyle = 'rgba(255, 224, 185, 0.28)';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(Math.cos(aMid) * r * 0.48, Math.sin(aMid) * r * 0.48);
    ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = Math.max(0.8, r * 0.018);
    ctx.stroke();
  }

  const tableR = r * 0.54;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const x = Math.cos(a) * tableR;
    const y = Math.sin(a) * tableR;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const tableGrad = ctx.createLinearGradient(-tableR, -tableR, tableR, tableR);
  tableGrad.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
  tableGrad.addColorStop(0.5, 'rgba(225, 238, 252, 0.65)');
  tableGrad.addColorStop(1, 'rgba(175, 194, 218, 0.55)');
  ctx.fillStyle = tableGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.stroke();

  const glint = ctx.createRadialGradient(
    -r * 0.22,
    -r * 0.26,
    0,
    -r * 0.22,
    -r * 0.26,
    r * 0.36,
  );
  glint.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glint.addColorStop(0.4, 'rgba(255, 255, 255, 0.45)');
  glint.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glint;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(235, 242, 250, 0.9)';
  ctx.lineWidth = Math.max(1.2, r * 0.03);
  ctx.stroke();
}

function drawMetallicBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  cy: number,
  bandHeight: number,
  palette: {
    dark: string;
    mid: string;
    bright: string;
    highlight: string;
    edge: string;
  },
): void {
  const x0 = w * 0.05;
  const x1 = w * 0.95;
  const bw = x1 - x0;
  const radius = bandHeight * 0.48;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, cy - bandHeight / 2, bw, bandHeight, radius);
  ctx.closePath();
  ctx.clip();

  const hGrad = ctx.createLinearGradient(x0, 0, x1, 0);
  hGrad.addColorStop(0, palette.dark);
  hGrad.addColorStop(0.14, palette.mid);
  hGrad.addColorStop(0.3, palette.bright);
  hGrad.addColorStop(0.42, palette.highlight);
  hGrad.addColorStop(0.52, palette.mid);
  hGrad.addColorStop(0.68, palette.bright);
  hGrad.addColorStop(0.84, palette.mid);
  hGrad.addColorStop(1, palette.dark);
  ctx.fillStyle = hGrad;
  ctx.fillRect(x0, cy - bandHeight / 2, bw, bandHeight);

  const vGrad = ctx.createLinearGradient(
    0,
    cy - bandHeight / 2,
    0,
    cy + bandHeight / 2,
  );
  vGrad.addColorStop(0, 'rgba(30, 18, 10, 0.36)');
  vGrad.addColorStop(0.18, 'rgba(255, 252, 245, 0.55)');
  vGrad.addColorStop(0.36, 'rgba(255, 255, 255, 0.12)');
  vGrad.addColorStop(0.72, 'rgba(20, 12, 8, 0.18)');
  vGrad.addColorStop(0.88, 'rgba(255, 245, 230, 0.25)');
  vGrad.addColorStop(1, 'rgba(18, 10, 6, 0.48)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(x0, cy - bandHeight / 2, bw, bandHeight);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.fillRect(
    x0 + bw * 0.1,
    cy - bandHeight * 0.26,
    bw * 0.8,
    bandHeight * 0.12,
  );

  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(x0, cy - bandHeight / 2, bw, bandHeight, radius);
  ctx.strokeStyle = palette.edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function renderSolitaireGoldRing(): string {
  const w = 512;
  const h = 340;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const cx = w / 2;
  const bandY = h * 0.54;

  drawMetallicBand(ctx, w, bandY, 68, {
    dark: '#6e4d12',
    mid: '#c89b3c',
    bright: '#f2d479',
    highlight: '#fff4cc',
    edge: 'rgba(110, 77, 18, 0.65)',
  });

  const crownShadow = ctx.createRadialGradient(cx, bandY, 20, cx, bandY, 92);
  crownShadow.addColorStop(0, 'rgba(42, 24, 6, 0.55)');
  crownShadow.addColorStop(1, 'rgba(42, 24, 6, 0)');
  ctx.fillStyle = crownShadow;
  ctx.fillRect(cx - 95, bandY - 40, 190, 80);

  const gemR = 66;
  const gemY = bandY - 4;
  ctx.beginPath();
  ctx.arc(cx, gemY, gemR + 8, 0, Math.PI * 2);
  const collarGrad = ctx.createLinearGradient(
    cx - gemR,
    gemY - gemR,
    cx + gemR,
    gemY + gemR,
  );
  collarGrad.addColorStop(0, '#eef2f7');
  collarGrad.addColorStop(0.5, '#9ea7b4');
  collarGrad.addColorStop(1, '#dce3ec');
  ctx.fillStyle = collarGrad;
  ctx.fill();

  drawRoundDiamond(ctx, cx, gemY, gemR);

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const px = cx + Math.cos(a) * (gemR - 2);
    const py = gemY + Math.sin(a) * (gemR - 2);
    const pGrad = ctx.createRadialGradient(px - 2, py - 2, 1, px, py, 10);
    pGrad.addColorStop(0, '#ffffff');
    pGrad.addColorStop(0.55, '#cfd6e0');
    pGrad.addColorStop(1, '#5f6976');
    ctx.beginPath();
    ctx.arc(px, py, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = pGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 78, 90, 0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  return canvas.toDataURL('image/png');
}

function renderEmeraldPlatinumRing(): string {
  const w = 512;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const cx = w / 2;
  const bandY = h * 0.52;

  drawMetallicBand(ctx, w, bandY, 64, {
    dark: '#525b68',
    mid: '#aeb7c4',
    bright: '#e5ebf2',
    highlight: '#ffffff',
    edge: 'rgba(82, 91, 104, 0.7)',
  });

  const drawBaguette = (bx: number, dir: -1 | 1) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bx, bandY - 22);
    ctx.lineTo(bx + dir * 48, bandY - 15);
    ctx.lineTo(bx + dir * 48, bandY + 15);
    ctx.lineTo(bx, bandY + 22);
    ctx.closePath();
    const g = ctx.createLinearGradient(
      bx,
      bandY - 22,
      bx + dir * 48,
      bandY + 22,
    );
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#d6e2f0');
    g.addColorStop(0.8, '#8fa1b8');
    g.addColorStop(1, '#edf4fc');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#687485';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(bx + dir * 8, bandY - 13);
    ctx.lineTo(bx + dir * 40, bandY - 9);
    ctx.lineTo(bx + dir * 40, bandY + 9);
    ctx.lineTo(bx + dir * 8, bandY + 13);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fill();
    ctx.restore();
  };

  drawBaguette(cx - 58, -1);
  drawBaguette(cx + 58, 1);

  const ew = 108;
  const eh = 138;
  const cut = 18;
  const ex0 = cx - ew / 2;
  const ey0 = bandY - eh / 2;

  const traceOctagon = (inset: number) => {
    const x0 = ex0 + inset;
    const y0 = ey0 + inset;
    const x1 = ex0 + ew - inset;
    const y1 = ey0 + eh - inset;
    const c = Math.max(4, cut - inset * 0.5);
    ctx.beginPath();
    ctx.moveTo(x0 + c, y0);
    ctx.lineTo(x1 - c, y0);
    ctx.lineTo(x1, y0 + c);
    ctx.lineTo(x1, y1 - c);
    ctx.lineTo(x1 - c, y1);
    ctx.lineTo(x0 + c, y1);
    ctx.lineTo(x0, y1 - c);
    ctx.lineTo(x0, y0 + c);
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(20, 26, 36, 0.45)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  traceOctagon(-3);
  ctx.fillStyle = '#c8d1dc';
  ctx.fill();
  ctx.restore();

  const steps = [
    { inset: 0, fill: '#9db0c7' },
    { inset: 9, fill: '#eef5fc' },
    { inset: 19, fill: '#7f93ad' },
    { inset: 28, fill: '#dce8f6' },
    { inset: 37, fill: '#ffffff' },
  ];

  for (const s of steps) {
    traceOctagon(s.inset);
    const g = ctx.createLinearGradient(ex0, ey0, ex0 + ew, ey0 + eh);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, s.fill);
    g.addColorStop(1, '#cfdced');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.save();
  traceOctagon(2);
  ctx.clip();
  const flash = ctx.createLinearGradient(ex0, ey0, ex0 + ew, ey0 + eh);
  flash.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  flash.addColorStop(0.35, 'rgba(255, 255, 255, 0.0)');
  flash.addColorStop(0.52, 'rgba(255, 255, 255, 0.65)');
  flash.addColorStop(0.66, 'rgba(180, 215, 255, 0.15)');
  flash.addColorStop(1, 'rgba(255, 255, 255, 0.35)');
  ctx.fillStyle = flash;
  ctx.fillRect(ex0, ey0, ew, eh);
  ctx.restore();

  const corners: Array<[number, number]> = [
    [ex0 + 9, ey0 + 9],
    [ex0 + ew - 9, ey0 + 9],
    [ex0 + 9, ey0 + eh - 9],
    [ex0 + ew - 9, ey0 + eh - 9],
  ];
  for (const [px, py] of corners) {
    const pg = ctx.createRadialGradient(px - 2, py - 2, 1, px, py, 10);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.6, '#c4cdd9');
    pg.addColorStop(1, '#586372');
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fillStyle = pg;
    ctx.fill();
  }

  return canvas.toDataURL('image/png');
}

function renderRosePaveEternityRing(): string {
  const w = 512;
  const h = 240;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const bandY = h * 0.5;

  drawMetallicBand(ctx, w, bandY, 82, {
    dark: '#753d30',
    mid: '#cc8672',
    bright: '#f0b8a4',
    highlight: '#ffe8de',
    edge: 'rgba(117, 61, 48, 0.7)',
  });

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(w * 0.08, bandY - 26, w * 0.84, 52, 22);
  ctx.fillStyle = 'rgba(65, 32, 24, 0.38)';
  ctx.fill();
  ctx.restore();

  const count = 9;
  const startX = w * 0.13;
  const endX = w * 0.87;
  const spacing = (endX - startX) / (count - 1);

  for (let i = 0; i < count; i++) {
    const gx = startX + i * spacing;
    const edgeFactor = 1 - Math.abs((i - 4) / 4.8) * 0.16;
    const r = 20 * edgeFactor;
    drawRoundDiamond(ctx, gx, bandY, r);

    if (i < count - 1) {
      const bx = gx + spacing * 0.5;
      for (const by of [bandY - 19, bandY + 19]) {
        const bg = ctx.createRadialGradient(bx - 1.5, by - 1.5, 0.5, bx, by, 6);
        bg.addColorStop(0, '#fff2eb');
        bg.addColorStop(0.5, '#e2a18c');
        bg.addColorStop(1, '#7a4032');
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = bg;
        ctx.fill();
      }
    }
  }

  return canvas.toDataURL('image/png');
}

/**
 * Traces a single unified, anatomically sculpted hand silhouette (wrist, thenar eminence,
 * smooth thumb webbing, all 5 slender tapered fingers, and inter-digital webs) so there
 * are zero detached seams or flat cartoon cylinders.
 */
function traceUnifiedHandSilhouette(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  // Left wrist rising into thenar base
  ctx.moveTo(334, 1110);
  ctx.bezierCurveTo(332, 985, 324, 875, 294, 790);
  // Outer curve of thumb base (thenar eminence) up to thumb IP & tip
  ctx.bezierCurveTo(256, 715, 206, 636, 152, 548);
  ctx.bezierCurveTo(132, 514, 134, 480, 158, 468);
  ctx.bezierCurveTo(182, 456, 206, 474, 232, 510);
  // Inner curve of thumb down into soft thumb-index webbing
  ctx.bezierCurveTo(254, 540, 274, 568, 298, 586);
  ctx.bezierCurveTo(314, 596, 326, 580, 324, 548);

  // Index finger (left edge -> rounded tip -> right edge into web)
  ctx.bezierCurveTo(318, 468, 304, 344, 286, 236);
  ctx.bezierCurveTo(282, 206, 294, 192, 310, 192);
  ctx.bezierCurveTo(326, 192, 338, 208, 342, 238);
  ctx.bezierCurveTo(356, 336, 372, 434, 386, 496);
  // Soft U-webbing between index & middle
  ctx.bezierCurveTo(391, 514, 403, 514, 406, 492);

  // Middle finger
  ctx.bezierCurveTo(408, 404, 406, 280, 408, 184);
  ctx.bezierCurveTo(408, 152, 418, 138, 434, 138);
  ctx.bezierCurveTo(450, 138, 460, 154, 460, 184);
  ctx.bezierCurveTo(462, 282, 466, 404, 474, 494);
  // Soft U-webbing between middle & ring
  ctx.bezierCurveTo(476, 514, 488, 514, 493, 496);

  // Ring finger
  ctx.bezierCurveTo(504, 416, 514, 308, 524, 224);
  ctx.bezierCurveTo(528, 194, 538, 182, 552, 184);
  ctx.bezierCurveTo(566, 186, 576, 202, 574, 232);
  ctx.bezierCurveTo(568, 322, 560, 428, 554, 514);
  // Soft U-webbing between ring & pinky
  ctx.bezierCurveTo(554, 532, 566, 534, 574, 518);

  // Pinky finger
  ctx.bezierCurveTo(590, 454, 610, 376, 628, 322);
  ctx.bezierCurveTo(638, 294, 650, 286, 662, 290);
  ctx.bezierCurveTo(676, 294, 680, 312, 672, 342);
  ctx.bezierCurveTo(654, 414, 636, 496, 622, 574);

  // Outer right edge of palm tapering gently down to wrist
  ctx.bezierCurveTo(616, 656, 600, 746, 566, 824);
  ctx.bezierCurveTo(542, 882, 540, 992, 544, 1110);
  ctx.closePath();
}

/**
 * Renders an editorial studio-lit hand with unified organic anatomy,
 * soft subsurface skin modeling, subtle knuckle & tendon topography,
 * manicured nails, and organic skin micro-texture.
 */
function renderStudioSampleHand(): string {
  const w = SAMPLE_HAND_WIDTH;
  const h = SAMPLE_HAND_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Editorial warm obsidian-velvet backdrop with subtle studio depth
  const bg = ctx.createRadialGradient(w * 0.36, h * 0.3, 60, w * 0.5, h * 0.5, w * 0.95);
  bg.addColorStop(0, '#2a2422');
  bg.addColorStop(0.5, '#171413');
  bg.addColorStop(1, '#0c0b0b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle warm studio key-light vignette behind hand
  const glow = ctx.createRadialGradient(w * 0.44, h * 0.44, 40, w * 0.48, h * 0.48, 380);
  glow.addColorStop(0, 'rgba(218, 174, 136, 0.14)');
  glow.addColorStop(0.65, 'rgba(180, 130, 95, 0.04)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // 2. Soft studio cast shadow behind the unified hand silhouette
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetX = 20;
  ctx.shadowOffsetY = 18;
  traceUnifiedHandSilhouette(ctx);
  ctx.fillStyle = '#c89275';
  ctx.fill();
  ctx.restore();

  // 3. Clip everything inside the unified hand silhouette for seamless shading
  ctx.save();
  traceUnifiedHandSilhouette(ctx);
  ctx.clip();

  // Base warm studio skin gradient across the whole hand (key light upper-left)
  const baseSkin = ctx.createLinearGradient(160, 180, 670, 920);
  baseSkin.addColorStop(0, '#efd0b8');
  baseSkin.addColorStop(0.32, '#e3b497');
  baseSkin.addColorStop(0.62, '#cc9577');
  baseSkin.addColorStop(0.86, '#a97257');
  baseSkin.addColorStop(1, '#8a5943');
  ctx.fillStyle = baseSkin;
  ctx.fillRect(0, 0, w, h);

  // Soft cylindrical modeling over each finger, feathered seamlessly into the dorsum of the hand
  const fingerEntries = Object.values(SAMPLE_HAND_FINGERS);
  for (const f of fingerEntries) {
    const dx = f.tip.x - f.mcp.x;
    const dy = f.tip.y - f.mcp.y;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx) + Math.PI / 2;
    const halfW = f.widthPx * 0.56;

    // Render finger cylindrical shading onto an offscreen canvas and feather its proximal base
    const fBufW = Math.ceil(halfW * 2.5);
    const fBufH = Math.ceil(len + 64);
    const fBuf = document.createElement('canvas');
    fBuf.width = fBufW;
    fBuf.height = fBufH;
    const fCtx = fBuf.getContext('2d');
    if (fCtx) {
      const cyl = fCtx.createLinearGradient(0, 0, fBufW, 0);
      cyl.addColorStop(0, 'rgba(130, 74, 52, 0.32)');
      cyl.addColorStop(0.24, 'rgba(255, 232, 214, 0.36)');
      cyl.addColorStop(0.5, 'rgba(235, 190, 162, 0.06)');
      cyl.addColorStop(0.78, 'rgba(130, 76, 54, 0.22)');
      cyl.addColorStop(1, 'rgba(72, 36, 24, 0.5)');
      fCtx.fillStyle = cyl;
      fCtx.fillRect(0, 0, fBufW, fBufH);

      // Smoothly fade out the proximal base (bottom 30%) so there is zero seam on the palm
      fCtx.globalCompositeOperation = 'destination-in';
      const fadeY = fCtx.createLinearGradient(0, 0, 0, fBufH);
      fadeY.addColorStop(0, 'rgba(0, 0, 0, 1)');
      fadeY.addColorStop(0.68, 'rgba(0, 0, 0, 1)');
      fadeY.addColorStop(0.86, 'rgba(0, 0, 0, 0.42)');
      fadeY.addColorStop(1, 'rgba(0, 0, 0, 0)');
      fCtx.fillStyle = fadeY;
      fCtx.fillRect(0, 0, fBufW, fBufH);
    }

    ctx.save();
    ctx.translate(f.mcp.x, f.mcp.y);
    ctx.rotate(angle);
    ctx.drawImage(fBuf, -fBufW / 2, -len - 32);

    // Soft knuckle joint folds (PIP & DIP)
    for (const frac of [0.44, 0.72]) {
      const jy = -len * frac;
      const jw = halfW * 0.62;
      const foldGrad = ctx.createRadialGradient(0, jy, 1, 0, jy, jw);
      foldGrad.addColorStop(0, 'rgba(138, 78, 56, 0.2)');
      foldGrad.addColorStop(1, 'rgba(138, 78, 56, 0)');
      ctx.fillStyle = foldGrad;
      ctx.beginPath();
      ctx.ellipse(0, jy, jw, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle highlight ridge right above crease
      ctx.beginPath();
      ctx.ellipse(-halfW * 0.08, jy - 5, jw * 0.7, 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 236, 222, 0.2)';
      ctx.fill();
    }

    // Manicured almond nail at fingertip
    const nailW = halfW * 0.56;
    const nailH = halfW * 0.92;
    const nailY = -len + nailH * 0.12;
    ctx.beginPath();
    ctx.ellipse(0, nailY, nailW, nailH, 0, 0, Math.PI * 2);
    const nailGrad = ctx.createLinearGradient(
      -nailW,
      nailY - nailH,
      nailW,
      nailY + nailH,
    );
    nailGrad.addColorStop(0, '#f9ebe4');
    nailGrad.addColorStop(0.45, '#efd3c6');
    nailGrad.addColorStop(0.85, '#d5afa0');
    nailGrad.addColorStop(1, '#c49b8b');
    ctx.fillStyle = nailGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(155, 102, 82, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Soft pale lunula & specular nail reflection
    ctx.beginPath();
    ctx.ellipse(0, nailY + nailH * 0.58, nailW * 0.55, nailH * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 248, 244, 0.42)';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(
      -nailW * 0.26,
      nailY - nailH * 0.1,
      nailW * 0.16,
      nailH * 0.48,
      -0.08,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fill();

    ctx.restore();
  }

  // Soft 3D dorsal palm dome highlight so the back of the hand reads naturally sculpted
  const palmDome = ctx.createRadialGradient(410, 665, 25, 455, 700, 210);
  palmDome.addColorStop(0, 'rgba(255, 232, 212, 0.2)');
  palmDome.addColorStop(0.6, 'rgba(230, 178, 148, 0.06)');
  palmDome.addColorStop(1, 'rgba(120, 65, 44, 0)');
  ctx.fillStyle = palmDome;
  ctx.fillRect(220, 480, 440, 440);

  // Soft dorsal hand anatomy: gentle MCP knuckle domes & softly blurred extensor tendons
  const knuckles: Point2D[] = [
    { x: 358, y: 544 },
    { x: 438, y: 526 },
    { x: 518, y: 542 },
    { x: 586, y: 576 },
  ];
  for (const k of knuckles) {
    const kg = ctx.createRadialGradient(k.x - 6, k.y - 6, 2, k.x, k.y, 38);
    kg.addColorStop(0, 'rgba(255, 234, 218, 0.24)');
    kg.addColorStop(0.55, 'rgba(220, 168, 140, 0.08)');
    kg.addColorStop(1, 'rgba(180, 120, 92, 0)');
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.arc(k.x, k.y, 38, 0, Math.PI * 2);
    ctx.fill();

    // Softly blurred, organically curved extensor tendon highlight
    ctx.save();
    ctx.filter = 'blur(7px)';
    const endX = k.x * 0.48 + 445 * 0.52;
    const tg = ctx.createLinearGradient(k.x, k.y + 18, endX, 790);
    tg.addColorStop(0, 'rgba(255, 234, 218, 0.16)');
    tg.addColorStop(0.65, 'rgba(255, 228, 210, 0.08)');
    tg.addColorStop(1, 'rgba(255, 228, 210, 0)');
    ctx.strokeStyle = tg;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(k.x - 2, k.y + 20);
    ctx.quadraticCurveTo((k.x + endX) * 0.5 - 4, 675, endX, 785);
    ctx.stroke();
    ctx.restore();
  }

  // Soft inter-digital webbing shadow troughs & thumb web crease
  const webs: Array<{ x: number; y: number; r: number }> = [
    { x: 306, y: 584, r: 42 },
    { x: 396, y: 508, r: 24 },
    { x: 484, y: 508, r: 24 },
    { x: 562, y: 528, r: 24 },
  ];
  for (const web of webs) {
    const wg = ctx.createRadialGradient(web.x, web.y, 2, web.x, web.y, web.r);
    wg.addColorStop(0, 'rgba(92, 44, 30, 0.32)');
    wg.addColorStop(1, 'rgba(92, 44, 30, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(web.x, web.y, web.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft studio rim light on the left contour + warm shadow falloff on right palm & wrist
  const wristShade = ctx.createLinearGradient(0, 760, 0, 1100);
  wristShade.addColorStop(0, 'rgba(40, 20, 14, 0)');
  wristShade.addColorStop(1, 'rgba(24, 14, 10, 0.48)');
  ctx.fillStyle = wristShade;
  ctx.fillRect(0, 760, w, 340);

  // Subtle organic skin micro-grain so the surface reads like photographed skin, not plastic
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 128;
  grainCanvas.height = 128;
  const gCtx = grainCanvas.getContext('2d');
  if (gCtx) {
    const gData = gCtx.createImageData(128, 128);
    let seed = 4219;
    for (let i = 0; i < gData.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const v = (seed & 0xff) > 128 ? 255 : 0;
      gData.data[i] = v;
      gData.data[i + 1] = v;
      gData.data[i + 2] = v;
      gData.data[i + 3] = 7; // ultra-subtle 2.7% skin grain
    }
    gCtx.putImageData(gData, 0, 0);
    const pat = ctx.createPattern(grainCanvas, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
    }
  }

  ctx.restore();

  // Delicate warm studio rim highlight on the silhouette edge
  ctx.save();
  traceUnifiedHandSilhouette(ctx);
  ctx.strokeStyle = 'rgba(255, 224, 200, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Returns curated luxury studio ring sample assets (transparent PNG data URLs).
 */
export function getSampleRings(): SampleItem[] {
  if (cachedRings) return cachedRings;
  cachedRings = [
    {
      id: 'sample-solitaire-gold',
      name: 'Solitaire Brilliance',
      subtitle: '18k Yellow Gold · Round Brilliant Diamond',
      url: renderSolitaireGoldRing(),
    },
    {
      id: 'sample-emerald-platinum',
      name: 'Emerald Heritage',
      subtitle: 'Platinum · Step-Cut Emerald Diamond',
      url: renderEmeraldPlatinumRing(),
    },
    {
      id: 'sample-rose-pave',
      name: 'Rose Pavé Eternity',
      subtitle: '18k Rose Gold · Micro-Pavé Diamonds',
      url: renderRosePaveEternityRing(),
    },
  ];
  return cachedRings;
}

/**
 * Returns an offline-ready studio-lit sample hand asset with clear 5-finger geometry.
 */
export function getSampleHand(): SampleItem {
  if (cachedHand) return cachedHand;
  cachedHand = {
    id: 'sample-studio-hand',
    name: 'Studio Hand Model',
    subtitle: 'Editorial Daylight · 5-Finger Pose',
    url: renderStudioSampleHand(),
  };
  return cachedHand;
}
