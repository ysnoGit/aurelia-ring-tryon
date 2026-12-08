/**
 * Shared TypeScript types for the Virtual Ring Try-On Studio.
 */

/** Canonical identifier for each finger on a hand. */
export type FingerId = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

/** 2D coordinate in image pixel space (or unit vector when representing a direction). */
export interface Point2D {
  x: number;
  y: number;
}

/** 3D landmark coordinate (typically normalized or pixel-scaled x/y with relative depth z). */
export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/** Geometric measurements for a single detected finger in image pixel space. */
export interface FingerGeometry {
  fingerId: FingerId;
  /** Proximal knuckle / MCP joint position in image pixels. */
  basePoint: Point2D;
  /** Distal tip or PIP/DIP reference point along the finger axis in image pixels. */
  tipPoint: Point2D;
  /** Default anatomical seat point where a ring naturally rests in image pixels. */
  ringSeatPoint: Point2D;
  /** Finger axis orientation in radians (atan2 of directionVec). */
  angleRad: number;
  /** Measured width of the finger perpendicular to its bone at the ring seat, in pixels. */
  estimatedWidthPx: number;
  /** Unit vector pointing from basePoint toward tipPoint. */
  directionVec: Point2D;
  /** Unit vector perpendicular to directionVec across the finger width. */
  normalVec: Point2D;
}

/** Estimated local lighting & color temperature sampled from the hand photograph. */
export interface LightingProfile {
  /** Average ambient RGB color [0..255] sampled around the hand/finger. */
  ambientColor: [number, number, number];
  /** Estimated dominant key-light direction in radians. */
  keyLightDir: number;
  /** Local contrast factor (typically ~0.5 to 1.5, 1.0 = neutral). */
  contrast: number;
  /** Color temperature warmth shift (-1 = cool, 0 = neutral, +1 = warm). */
  warmth: number;
  /** Average luminance brightness (0..1). */
  brightness: number;
}

/** Complete client-side analysis result for an uploaded hand photograph. */
export interface HandAnalysis {
  imageWidth: number;
  imageHeight: number;
  detected: boolean;
  handedness: 'Left' | 'Right' | 'Unknown';
  landmarks: Point3D[];
  fingers: Record<FingerId, FingerGeometry>;
  lighting: LightingProfile;
  /** Optional offscreen canvas holding a binary/soft skin mask aligned to the hand image. */
  skinMaskCanvas?: HTMLCanvasElement;
}

/** A ring asset (uploaded by the user or chosen from the curated studio collection). */
export interface RingAsset {
  id: string;
  name: string;
  /** Original source image URL (object URL, data URL, or bundled asset URL). */
  originalUrl: string;
  /** Background-removed RGBA canvas ready for compositing, or null while processing. */
  processedCanvas: HTMLCanvasElement | null;
  /** Data/object URL of the background-removed ring preview. */
  processedUrl: string;
  /** Processed ring width in pixels. */
  width: number;
  /** Processed ring height in pixels. */
  height: number;
  /** Estimated visual band height relative to total ring height (0..1). */
  bandThicknessRatio: number;
  /** True once background segmentation / matting has completed. */
  isSegmented: boolean;
}

/** Interactive placement and photorealistic compositing controls. */
export interface TryOnSettings {
  /** Active finger on which the ring is worn. */
  finger: FingerId;
  /** Normalized slide position along the proximal phalanx (0 = base/knuckle, 1 = upper joint). */
  positionAlongFinger: number;
  /** Ring scale multiplier relative to the measured finger width (e.g. 1.0 = natural fit). */
  scale: number;
  /** Manual rotation offset in degrees relative to the finger's perpendicular axis. */
  rotationOffsetDeg: number;
  /** Contact shadow & ambient occlusion opacity/strength (0..1). */
  shadowIntensity: number;
  /** Strength of ambient color, warmth, and luminance matching to the hand photo (0..1). */
  lightingMatch: number;
  /** Cylindrical wrap curvature amount across the finger surface (0..1). */
  wrapCurvature: number;
  /** Perspective tilt of the ring band around the finger (e.g. -1..1 or 0..1). */
  bandPerspective: number;
  /** Edge skin occlusion / feathering where the band wraps behind the finger silhouette (0..1). */
  skinOcclusion: number;
  /** Vertically or horizontally flip the ring orientation (e.g. for asymmetric/pear/chevron designs). */
  flipRing: boolean;
}

/** Configuration and runtime state for optional BYOK generative photorealism enhancement. */
export interface AiEnhanceConfig {
  enabled: boolean;
  apiKey: string;
  model: string;
  status: 'idle' | 'generating' | 'done' | 'error';
  error?: string;
}

/** Sensible studio defaults for TryOnSettings. */
export const DEFAULT_TRYON_SETTINGS: TryOnSettings = {
  finger: 'ring',
  positionAlongFinger: 0.36,
  scale: 1.0,
  rotationOffsetDeg: 0,
  shadowIntensity: 0.65,
  lightingMatch: 0.6,
  wrapCurvature: 0.55,
  bandPerspective: 0.25,
  skinOcclusion: 0.7,
  flipRing: false,
};

/** Display labels for each finger. */
export const FINGER_LABELS: Record<FingerId, string> = {
  thumb: 'Thumb',
  index: 'Index',
  middle: 'Middle',
  ring: 'Ring',
  pinky: 'Pinky',
};
