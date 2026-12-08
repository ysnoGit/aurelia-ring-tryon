import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Gem,
  Hand,
  Loader2,
  MoveHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  FINGER_LABELS,
  type FingerId,
  type HandAnalysis,
  type RingAsset,
  type TryOnSettings,
} from '../types/tryon';
import { renderTryOnComposite } from '../engine';

const FINGER_ORDER: FingerId[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];

interface StudioCanvasProps {
  handImage: HTMLImageElement | null;
  handUrl: string | null;
  handAnalysis: HandAnalysis | null;
  isAnalyzingHand: boolean;
  ringAsset: RingAsset | null;
  isSegmentingRing: boolean;
  settings: TryOnSettings;
  onUpdateSettings: (patch: Partial<TryOnSettings>) => void;
  aiResultUrl: string | null;
  viewMode: 'local' | 'ai';
  onViewModeChange: (mode: 'local' | 'ai') => void;
  onCompositeReady: (canvas: HTMLCanvasElement | null) => void;
  onHandFileSelect: (file: File) => void;
  onRingFileSelect: (file: File) => void;
  onLoadSampleLook: () => void;
  onUseStudioHand: () => void;
  isLoadingSample: boolean;
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  handImage,
  handUrl,
  handAnalysis,
  isAnalyzingHand,
  ringAsset,
  isSegmentingRing,
  settings,
  onUpdateSettings,
  aiResultUrl,
  viewMode,
  onViewModeChange,
  onCompositeReady,
  onHandFileSelect,
  onRingFileSelect,
  onLoadSampleLook,
  onUseStudioHand,
  isLoadingSample,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageFrameRef = useRef<HTMLDivElement>(null);
  const handInputRef = useRef<HTMLInputElement>(null);
  const ringInputRef = useRef<HTMLInputElement>(null);

  const [showGuides, setShowGuides] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [splitPercent, setSplitPercent] = useState(50);
  const [zoom2x, setZoom2x] = useState(false);
  const [isDraggingRing, setIsDraggingRing] = useState(false);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPos: number;
  } | null>(null);

  const splitDraggingRef = useRef(false);

  const hasComposite = Boolean(
    handImage && handAnalysis && ringAsset && ringAsset.processedCanvas,
  );

  // Render real-time photorealistic composite whenever inputs or settings change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (
      !canvas ||
      !handImage ||
      !handAnalysis ||
      !ringAsset ||
      !ringAsset.processedCanvas
    ) {
      onCompositeReady(null);
      return;
    }

    renderTryOnComposite(handImage, handAnalysis, ringAsset, settings, canvas);
    onCompositeReady(canvas);
  }, [handImage, handAnalysis, ringAsset, settings, onCompositeReady]);

  // Turn off compare mode if there's no composite yet
  useEffect(() => {
    if (!hasComposite && compareMode) {
      setCompareMode(false);
    }
  }, [hasComposite, compareMode]);

  // Compute normalized ring center (0..1, 0..1) for 2x zoom transformOrigin
  const zoomOrigin = useMemo(() => {
    if (!handAnalysis) return { x: 50, y: 50 };
    const fg = handAnalysis.fingers[settings.finger];
    if (!fg || handAnalysis.imageWidth <= 0 || handAnalysis.imageHeight <= 0) {
      return { x: 50, y: 50 };
    }
    const px =
      fg.basePoint.x +
      (fg.tipPoint.x - fg.basePoint.x) * settings.positionAlongFinger;
    const py =
      fg.basePoint.y +
      (fg.tipPoint.y - fg.basePoint.y) * settings.positionAlongFinger;
    const xPct = Math.max(5, Math.min(95, (px / handAnalysis.imageWidth) * 100));
    const yPct = Math.max(
      5,
      Math.min(95, (py / handAnalysis.imageHeight) * 100),
    );
    return { x: xPct, y: yPct };
  }, [handAnalysis, settings.finger, settings.positionAlongFinger]);

  // Direct pointer drag along the active finger
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasComposite || !handAnalysis || compareMode || splitDraggingRef.current)
      return;
    if ((e.target as HTMLElement).closest('[data-stage-interactive="true"]')) {
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    if (viewMode === 'ai') {
      onViewModeChange('local');
    }

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPos: settings.positionAlongFinger,
    };
    setIsDraggingRing(true);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !handAnalysis || !stageFrameRef.current) return;

    const fg = handAnalysis.fingers[settings.finger];
    if (!fg) return;

    const rect = stageFrameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const scaleX = handAnalysis.imageWidth / rect.width;
    const scaleY = handAnalysis.imageHeight / rect.height;

    const dxImg = (e.clientX - drag.startX) * scaleX;
    const dyImg = (e.clientY - drag.startY) * scaleY;

    const boneLen = Math.hypot(
      fg.tipPoint.x - fg.basePoint.x,
      fg.tipPoint.y - fg.basePoint.y,
    );
    const projected = dxImg * fg.directionVec.x + dyImg * fg.directionVec.y;
    const deltaT = projected / Math.max(boneLen, 24);

    const nextPos = Math.max(0.05, Math.min(0.95, drag.startPos + deltaT));
    onUpdateSettings({ positionAlongFinger: Number(nextPos.toFixed(3)) });
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      setIsDraggingRing(false);
    }
  };

  // Split comparison slider drag
  const updateSplitFromClientX = (clientX: number) => {
    const frame = stageFrameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.max(2, Math.min(98, pct)));
  };

  const handleSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    splitDraggingRef.current = true;
    updateSplitFromClientX(e.clientX);
  };

  const handleSplitPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!splitDraggingRef.current) return;
    e.stopPropagation();
    updateSplitFromClientX(e.clientX);
  };

  const handleSplitPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (splitDraggingRef.current) {
      e.stopPropagation();
      splitDraggingRef.current = false;
    }
  };

  const isComparingAi = Boolean(compareMode && aiResultUrl);
  const leftCompareLabel = isComparingAi ? 'Instant Local' : 'Original Hand';
  const rightCompareLabel = isComparingAi ? 'AI Studio' : 'Fitted Ring';

  return (
    <main className="relative flex-1 min-h-[520px] lg:min-h-0 flex flex-col bg-obsidian-950 overflow-hidden select-none">
      {/* Subtle radial studio spotlight */}
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(212, 180, 124, 0.07) 0%, rgba(12, 11, 10, 0) 64%)',
        }}
      />

      {/* Hidden inputs for empty/partial state CTAs */}
      <input
        ref={handInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onHandFileSelect(f);
          e.target.value = '';
        }}
      />
      <input
        ref={ringInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onRingFileSelect(f);
          e.target.value = '';
        }}
      />

      {/* Top Stage Toolbar (only when hand is loaded) */}
      {handImage && (
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 pt-4 pb-2">
          {/* Left: View status pill */}
          <div className="flex items-center gap-2">
            {hasComposite && (
              <span className="inline-flex items-center gap-2 rounded-full border border-obsidian-700/90 bg-obsidian-900/85 backdrop-blur-md px-3 py-1 text-[11px] font-medium text-ivory-200">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    viewMode === 'ai' && aiResultUrl
                      ? 'bg-gold-400'
                      : 'bg-emerald-400'
                  }`}
                />
                {compareMode
                  ? isComparingAi
                    ? 'Comparing Local vs AI Studio'
                    : 'Comparing Before & After'
                  : viewMode === 'ai' && aiResultUrl
                    ? 'AI Studio Photorealism'
                    : `Live Try-On · ${FINGER_LABELS[settings.finger]} Finger`}
              </span>
            )}
          </div>

          {/* Right: Guides, Compare, Zoom Controls */}
          <div className="flex items-center gap-1.5">
            {handAnalysis && hasComposite && (
              <button
                type="button"
                onClick={() => setShowGuides((v) => !v)}
                aria-pressed={showGuides}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  showGuides
                    ? 'border-gold-400/70 bg-gold-400/15 text-gold-300'
                    : 'border-obsidian-700/90 bg-obsidian-900/80 text-ivory-300 hover:text-ivory-100 hover:border-obsidian-600'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Show Guides</span>
              </button>
            )}

            {hasComposite && (
              <button
                type="button"
                onClick={() => setCompareMode((v) => !v)}
                aria-pressed={compareMode}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  compareMode
                    ? 'border-gold-400/70 bg-gold-400/15 text-gold-300'
                    : 'border-obsidian-700/90 bg-obsidian-900/80 text-ivory-300 hover:text-ivory-100 hover:border-obsidian-600'
                }`}
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" />
                <span>{aiResultUrl ? 'Compare AI' : 'Before / After'}</span>
              </button>
            )}

            {hasComposite && (
              <button
                type="button"
                onClick={() => setZoom2x((v) => !v)}
                aria-pressed={zoom2x}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  zoom2x
                    ? 'border-gold-400/70 bg-gold-400/15 text-gold-300'
                    : 'border-obsidian-700/90 bg-obsidian-900/80 text-ivory-300 hover:text-ivory-100 hover:border-obsidian-600'
                }`}
              >
                {zoom2x ? (
                  <>
                    <ZoomOut className="w-3.5 h-3.5" />
                    <span>Full Hand</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>Close-Up 2×</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Center Stage Area */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6">
        {/* EMPTY STATE: Neither hand nor ring loaded */}
        {!handImage && !ringAsset && (
          <div className="max-w-lg w-full rounded-2xl border border-obsidian-700/80 bg-obsidian-900/70 backdrop-blur-md p-8 sm:p-10 text-center space-y-6 shadow-[0_24px_80px_rgba(0,0,0,0.55)]">
            <div className="space-y-3">
              <div className="mx-auto w-12 h-12 rounded-full border border-gold-400/45 bg-obsidian-950 flex items-center justify-center shadow-[0_0_24px_rgba(212,180,124,0.14)]">
                <Sparkles className="w-5 h-5 text-gold-400" />
              </div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-gold-400">
                Aurelia Digital Atelier
              </p>
              <h1 className="font-editorial text-3xl sm:text-4xl font-medium text-ivory-50 leading-tight">
                Try fine rings on your own hand
              </h1>
              <p className="text-xs sm:text-sm text-ivory-300/90 leading-relaxed max-w-md mx-auto">
                Upload a hand photograph and any ring image. Our on-device
                vision engine maps finger geometry, lighting, and natural skin
                occlusion in real time.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handInputRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-xl border border-obsidian-700 hover:border-gold-400/60 bg-obsidian-950/80 hover:bg-obsidian-800 px-4 py-3 text-xs font-medium text-ivory-100 transition-all cursor-pointer"
              >
                <Hand className="w-4 h-4 text-gold-400" />
                <span>Upload Hand Photo</span>
              </button>

              <button
                type="button"
                onClick={() => ringInputRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-xl border border-obsidian-700 hover:border-gold-400/60 bg-obsidian-950/80 hover:bg-obsidian-800 px-4 py-3 text-xs font-medium text-ivory-100 transition-all cursor-pointer"
              >
                <Gem className="w-4 h-4 text-gold-400" />
                <span>Upload Ring Photo</span>
              </button>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={onLoadSampleLook}
                disabled={isLoadingSample}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gold-400 hover:bg-gold-300 text-obsidian-950 px-6 py-3 text-xs font-semibold tracking-wider uppercase transition-all cursor-pointer shadow-[0_0_28px_rgba(212,180,124,0.22)] disabled:opacity-50"
              >
                {isLoadingSample ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>Try Instant Demo</span>
              </button>
            </div>
          </div>
        )}

        {/* PARTIAL STATE: Ring loaded, waiting for hand */}
        {!handImage && ringAsset && (
          <div className="max-w-md w-full rounded-2xl border border-obsidian-700/80 bg-obsidian-900/75 p-7 text-center space-y-5">
            <div className="mx-auto w-28 h-28 rounded-xl bg-checker-dark border border-obsidian-700 p-3 flex items-center justify-center">
              <img
                src={ringAsset.processedUrl || ringAsset.originalUrl}
                alt={ringAsset.name}
                className="max-w-full max-h-full object-contain"
              />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-editorial text-2xl text-ivory-50">
                {ringAsset.name} Ready
              </h2>
              <p className="text-xs text-ivory-400">
                Upload a photo of your hand or use our studio model to preview
                this piece.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => handInputRef.current?.click()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-gold-400 hover:bg-gold-300 text-obsidian-950 px-5 py-2.5 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>Upload Hand Photo</span>
              </button>
              <button
                type="button"
                onClick={onUseStudioHand}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-obsidian-600 hover:border-gold-400/60 bg-obsidian-950 px-5 py-2.5 text-xs font-medium text-ivory-100 transition-colors cursor-pointer"
              >
                <span>Use Studio Hand</span>
              </button>
            </div>
          </div>
        )}

        {/* ACTIVE STAGE: Hand loaded (with or without ring) */}
        {handImage && (
          <div className="relative max-w-full max-h-full flex items-center justify-center overflow-hidden rounded-2xl border border-obsidian-700/80 bg-obsidian-900/60 shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
            <div
              ref={stageFrameRef}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              style={{
                transform: zoom2x ? 'scale(2)' : 'scale(1)',
                transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
              }}
              className={`relative inline-block leading-none transition-transform duration-300 ease-out ${
                hasComposite && !compareMode
                  ? isDraggingRing
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : 'cursor-default'
              }`}
            >
              {/* Base Canvas (when composite ready) or raw Hand Image */}
              {hasComposite ? (
                <canvas
                  ref={canvasRef}
                  className="block max-w-full max-h-[calc(100vh-14.5rem)] w-auto h-auto"
                />
              ) : (
                handUrl && (
                  <img
                    src={handUrl}
                    alt="Hand portrait"
                    className="block max-w-full max-h-[calc(100vh-14.5rem)] w-auto h-auto"
                  />
                )
              )}

              {/* AI Studio Full Overlay (when not comparing and viewMode === 'ai') */}
              {hasComposite &&
                !compareMode &&
                viewMode === 'ai' &&
                aiResultUrl && (
                  <img
                    src={aiResultUrl}
                    alt="AI Studio enhanced try-on"
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                  />
                )}

              {/* BEFORE / AFTER SPLIT COMPARISON OVERLAY */}
              {hasComposite && compareMode && (
                <>
                  {isComparingAi && aiResultUrl ? (
                    <img
                      src={aiResultUrl}
                      alt="AI Studio enhanced"
                      style={{
                        clipPath: `inset(0 0 0 ${splitPercent}%)`,
                      }}
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />
                  ) : (
                    handUrl && (
                      <img
                        src={handUrl}
                        alt="Original hand"
                        style={{
                          clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
                        }}
                        className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                      />
                    )
                  )}

                  {/* Vertical Divider & Draggable Handle */}
                  <div
                    data-stage-interactive="true"
                    onPointerDown={handleSplitPointerDown}
                    onPointerMove={handleSplitPointerMove}
                    onPointerUp={handleSplitPointerUp}
                    onPointerCancel={handleSplitPointerUp}
                    style={{ left: `${splitPercent}%` }}
                    className="absolute top-0 bottom-0 -translate-x-1/2 w-8 flex items-center justify-center cursor-ew-resize z-30"
                  >
                    <div className="w-[1.5px] h-full bg-gold-400 shadow-[0_0_10px_rgba(212,180,124,0.8)]" />
                    <div className="absolute w-8 h-8 rounded-full border border-gold-300 bg-obsidian-950/90 text-gold-300 flex items-center justify-center shadow-[0_4px_16px_rgba(0,0,0,0.65)]">
                      <MoveHorizontal className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  {/* Comparison Corner Labels */}
                  <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-full bg-obsidian-950/80 border border-obsidian-700/80 px-2.5 py-0.5 text-[10px] font-medium tracking-wider uppercase text-ivory-200">
                    {leftCompareLabel}
                  </div>
                  <div className="pointer-events-none absolute top-3 right-3 z-20 rounded-full bg-obsidian-950/80 border border-gold-400/40 px-2.5 py-0.5 text-[10px] font-medium tracking-wider uppercase text-gold-300">
                    {rightCompareLabel}
                  </div>
                </>
              )}

              {/* FINGER TARGET GUIDES OVERLAY */}
              {hasComposite &&
                showGuides &&
                !compareMode &&
                handAnalysis &&
                handAnalysis.imageWidth > 0 &&
                handAnalysis.imageHeight > 0 && (
                  <div className="absolute inset-0 pointer-events-none z-20">
                    {FINGER_ORDER.map((fid) => {
                      const fg = handAnalysis.fingers[fid];
                      if (!fg) return null;
                      const leftPct =
                        (fg.ringSeatPoint.x / handAnalysis.imageWidth) * 100;
                      const topPct =
                        (fg.ringSeatPoint.y / handAnalysis.imageHeight) * 100;
                      const isActive = settings.finger === fid;
                      return (
                        <button
                          key={fid}
                          type="button"
                          data-stage-interactive="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateSettings({ finger: fid });
                          }}
                          style={{
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                          }}
                          className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 group flex items-center justify-center rounded-full transition-all cursor-pointer ${
                            isActive
                              ? 'w-7 h-7 border-2 border-gold-300 bg-gold-400/30 shadow-[0_0_16px_rgba(212,180,124,0.75)]'
                              : 'w-5 h-5 border border-ivory-200/75 bg-obsidian-950/60 hover:border-gold-300 hover:scale-110'
                          }`}
                          title={`Place ring on ${FINGER_LABELS[fid]} finger`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActive ? 'bg-gold-300' : 'bg-ivory-200'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

              {/* Prompt overlay if hand is loaded but no ring yet */}
              {!ringAsset && !isAnalyzingHand && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 rounded-full border border-gold-400/35 bg-obsidian-950/88 backdrop-blur-md px-4 py-2 text-xs text-ivory-200 whitespace-nowrap shadow-lg">
                  Select a curated ring or upload your own piece on the left
                </div>
              )}

              {/* Smooth Loading Overlay */}
              {(isAnalyzingHand || isSegmentingRing) && (
                <div className="absolute inset-0 z-30 bg-obsidian-950/65 backdrop-blur-[3px] flex flex-col items-center justify-center gap-3 text-center px-6">
                  <div className="w-10 h-10 rounded-full border border-gold-400/40 bg-obsidian-900/90 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 text-gold-400 animate-spin" />
                  </div>
                  <p className="font-editorial text-lg text-ivory-50 tracking-wide">
                    {isAnalyzingHand
                      ? 'Mapping hand geometry & lighting...'
                      : 'Isolating ring silhouette...'}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Finger Selector Bar & Drag Hint */}
      {hasComposite && (
        <div className="relative z-20 pb-4 pt-1 px-4 flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-full border border-obsidian-700/90 bg-obsidian-900/90 backdrop-blur-md p-1 shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
            {FINGER_ORDER.map((fid) => {
              const active = settings.finger === fid;
              return (
                <button
                  key={fid}
                  type="button"
                  onClick={() => onUpdateSettings({ finger: fid })}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium tracking-wide transition-all cursor-pointer ${
                    active
                      ? 'bg-gold-400 text-obsidian-950 font-semibold shadow-[0_0_14px_rgba(212,180,124,0.3)]'
                      : 'text-ivory-300 hover:text-ivory-50 hover:bg-obsidian-800/80'
                  }`}
                >
                  {FINGER_LABELS[fid]}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-ivory-400/85 tracking-wide">
            {compareMode
              ? 'Drag the golden divider to compare renders'
              : 'Drag directly on the canvas to slide the ring along the finger'}
          </p>
        </div>
      )}
    </main>
  );
};
