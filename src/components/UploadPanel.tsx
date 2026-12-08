import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  FlipVertical2,
  Gem,
  Hand,
  ImagePlus,
  Loader2,
  Sparkles,
  Upload,
  AlertCircle,
} from 'lucide-react';
import type { HandAnalysis, RingAsset } from '../types/tryon';
import type { SampleItem, SegmentOptions } from '../engine';

interface UploadPanelProps {
  handUrl: string | null;
  handAnalysis: HandAnalysis | null;
  isAnalyzingHand: boolean;
  handError: string | null;
  onHandFileSelect: (file: File) => void;
  onUseStudioHand: () => void;

  ringAsset: RingAsset | null;
  isSegmentingRing: boolean;
  ringError: string | null;
  onRingFileSelect: (file: File) => void;

  segmentOptions: SegmentOptions;
  onSegmentOptionsChange: (patch: Partial<SegmentOptions>) => void;
  flipRing: boolean;
  onToggleFlipRing: () => void;

  sampleRings: SampleItem[];
  activeSampleRingId: string | null;
  onSelectSampleRing: (sample: SampleItem) => void;
}

export const UploadPanel: React.FC<UploadPanelProps> = ({
  handUrl,
  handAnalysis,
  isAnalyzingHand,
  handError,
  onHandFileSelect,
  onUseStudioHand,
  ringAsset,
  isSegmentingRing,
  ringError,
  onRingFileSelect,
  segmentOptions,
  onSegmentOptionsChange,
  flipRing,
  onToggleFlipRing,
  sampleRings,
  activeSampleRingId,
  onSelectSampleRing,
}) => {
  const handInputRef = useRef<HTMLInputElement>(null);
  const ringInputRef = useRef<HTMLInputElement>(null);
  const [draggingTarget, setDraggingTarget] = useState<'hand' | 'ring' | null>(
    null,
  );

  const handleDrop = (
    e: React.DragEvent<HTMLDivElement>,
    target: 'hand' | 'ring',
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingTarget(null);
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    if (target === 'hand') {
      onHandFileSelect(file);
    } else {
      onRingFileSelect(file);
    }
  };

  const handleDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    target: 'hand' | 'ring',
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggingTarget !== target) setDraggingTarget(target);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingTarget(null);
  };

  const thresholdValue = segmentOptions.threshold ?? 34;
  const removeInnerHole = segmentOptions.removeInnerHole ?? true;

  return (
    <div className="space-y-6">
      {/* 01 · Hand Portrait */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono tracking-widest text-gold-400/80">
              01
            </span>
            <h2 className="font-editorial text-lg font-medium text-ivory-50 tracking-wide">
              Hand Portrait
            </h2>
          </div>

          <button
            type="button"
            onClick={onUseStudioHand}
            className="inline-flex items-center gap-1.5 rounded-full border border-obsidian-700 hover:border-gold-400/60 bg-obsidian-950/70 hover:bg-obsidian-800 px-2.5 py-1 text-[11px] font-medium text-ivory-200 transition-colors cursor-pointer"
          >
            <Hand className="w-3 h-3 text-gold-400" />
            <span>Use Studio Hand</span>
          </button>
        </div>

        <input
          ref={handInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onHandFileSelect(file);
            e.target.value = '';
          }}
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => handInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handInputRef.current?.click();
            }
          }}
          onDrop={(e) => handleDrop(e, 'hand')}
          onDragOver={(e) => handleDragOver(e, 'hand')}
          onDragLeave={handleDragLeave}
          className={`group relative rounded-xl border border-dashed transition-all overflow-hidden cursor-pointer ${
            draggingTarget === 'hand'
              ? 'border-gold-400 bg-gold-400/10'
              : handUrl
                ? 'border-obsidian-700 hover:border-gold-400/50 bg-obsidian-950/60'
                : 'border-obsidian-600 hover:border-gold-400/60 bg-obsidian-950/40'
          }`}
        >
          {handUrl ? (
            <div className="relative h-32 w-full">
              <img
                src={handUrl}
                alt="Uploaded hand portrait"
                className="w-full h-full object-cover opacity-90 group-hover:opacity-75 transition-opacity"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-obsidian-950/85 via-transparent to-transparent" />
              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                <span className="text-[11px] font-medium text-ivory-100">
                  Hand Photo Loaded
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-obsidian-900/90 border border-obsidian-700 px-2.5 py-0.5 text-[10px] font-medium text-gold-300 group-hover:border-gold-400/60 transition-colors">
                  <Upload className="w-2.5 h-2.5" />
                  Replace
                </span>
              </div>
            </div>
          ) : (
            <div className="py-6 px-4 flex flex-col items-center text-center gap-2">
              <div className="w-9 h-9 rounded-full border border-obsidian-700 bg-obsidian-900 flex items-center justify-center text-gold-400 group-hover:border-gold-400/60 transition-colors">
                <ImagePlus className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-medium text-ivory-100">
                  Drop hand photo or browse
                </p>
                <p className="text-[11px] text-ivory-400 mt-0.5">
                  Well-lit back of hand works best
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Hand Analysis Status Pill */}
        {isAnalyzingHand && (
          <div className="flex items-center gap-2 rounded-lg border border-gold-400/25 bg-gold-400/5 px-3 py-2 text-[11px] text-gold-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Mapping hand landmarks &amp; lighting...</span>
          </div>
        )}

        {!isAnalyzingHand && handAnalysis && handAnalysis.detected && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-950/25 px-3 py-2">
            <div className="flex items-center gap-2 text-[11px] font-medium text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Hand Mapped · 5 Fingers</span>
            </div>
            {handAnalysis.handedness !== 'Unknown' && (
              <span className="text-[10px] uppercase tracking-wider text-ivory-400">
                {handAnalysis.handedness}
              </span>
            )}
          </div>
        )}

        {!isAnalyzingHand && handAnalysis && !handAnalysis.detected && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Manual Placement Mode</span>
            </div>
            <p className="text-[11px] leading-relaxed text-ivory-400">
              No hand landmarks were auto-detected. Drag the ring on the canvas
              or use the fit sliders to place it precisely.
            </p>
          </div>
        )}

        {handError && (
          <p className="text-[11px] text-rose-400 px-1">{handError}</p>
        )}
      </section>

      <div className="h-px bg-obsidian-800" />

      {/* 02 · Ring Piece */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono tracking-widest text-gold-400/80">
              02
            </span>
            <h2 className="font-editorial text-lg font-medium text-ivory-50 tracking-wide">
              Ring Piece
            </h2>
          </div>

          {ringAsset && (
            <button
              type="button"
              onClick={() => ringInputRef.current?.click()}
              className="text-[11px] font-medium text-gold-300 hover:text-gold-200 transition-colors cursor-pointer"
            >
              Upload New
            </button>
          )}
        </div>

        <input
          ref={ringInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onRingFileSelect(file);
            e.target.value = '';
          }}
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => ringInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              ringInputRef.current?.click();
            }
          }}
          onDrop={(e) => handleDrop(e, 'ring')}
          onDragOver={(e) => handleDragOver(e, 'ring')}
          onDragLeave={handleDragLeave}
          className={`group relative rounded-xl border border-dashed transition-all overflow-hidden cursor-pointer ${
            draggingTarget === 'ring'
              ? 'border-gold-400 bg-gold-400/10'
              : ringAsset
                ? 'border-obsidian-700 hover:border-gold-400/50 bg-checker-dark'
                : 'border-obsidian-600 hover:border-gold-400/60 bg-obsidian-950/40'
          }`}
        >
          {ringAsset ? (
            <div className="relative h-36 w-full flex items-center justify-center p-4">
              <img
                src={ringAsset.processedUrl || ringAsset.originalUrl}
                alt={ringAsset.name}
                className={`max-h-full max-w-full object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.55)] transition-transform duration-300 ${
                  flipRing ? '-scale-y-100' : ''
                }`}
              />
              {isSegmentingRing && (
                <div className="absolute inset-0 bg-obsidian-950/70 backdrop-blur-[2px] flex items-center justify-center gap-2 text-xs text-gold-300">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Isolating ring...</span>
                </div>
              )}
              <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
                <span className="truncate rounded-full bg-obsidian-950/85 border border-obsidian-700/80 px-2.5 py-0.5 text-[10px] font-medium text-ivory-200">
                  {ringAsset.name}
                </span>
                <span className="rounded-full bg-obsidian-950/85 border border-obsidian-700/80 px-2 py-0.5 text-[10px] text-gold-300">
                  RGBA Cutout
                </span>
              </div>
            </div>
          ) : (
            <div className="py-6 px-4 flex flex-col items-center text-center gap-2">
              <div className="w-9 h-9 rounded-full border border-obsidian-700 bg-obsidian-900 flex items-center justify-center text-gold-400 group-hover:border-gold-400/60 transition-colors">
                <Gem className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-medium text-ivory-100">
                  Drop ring photo or product shot
                </p>
                <p className="text-[11px] text-ivory-400 mt-0.5">
                  Auto background removal on-device
                </p>
              </div>
            </div>
          )}
        </div>

        {ringError && (
          <p className="text-[11px] text-rose-400 px-1">{ringError}</p>
        )}

        {/* Quick Segmentation & Orientation Controls */}
        {ringAsset && (
          <div className="rounded-xl border border-obsidian-700/80 bg-obsidian-950/60 p-3.5 space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium tracking-[0.05em] uppercase text-ivory-300">
                  Background Sensitivity
                </label>
                <span className="text-[11px] font-mono tabular-nums text-gold-300">
                  {thresholdValue}
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={90}
                step={1}
                value={thresholdValue}
                onChange={(e) =>
                  onSegmentOptionsChange({
                    threshold: parseInt(e.target.value, 10),
                  })
                }
                className="atelier-slider"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() =>
                  onSegmentOptionsChange({ removeInnerHole: !removeInnerHole })
                }
                aria-pressed={removeInnerHole}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  removeInnerHole
                    ? 'border-gold-400/55 bg-gold-400/10 text-ivory-50'
                    : 'border-obsidian-700 bg-obsidian-900/70 text-ivory-300 hover:border-obsidian-600'
                }`}
              >
                <span className="truncate">Inner Hole</span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    removeInnerHole ? 'bg-gold-400' : 'bg-obsidian-600'
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={onToggleFlipRing}
                aria-pressed={flipRing}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  flipRing
                    ? 'border-gold-400/55 bg-gold-400/10 text-ivory-50'
                    : 'border-obsidian-700 bg-obsidian-900/70 text-ivory-300 hover:border-obsidian-600'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <FlipVertical2 className="w-3 h-3 text-gold-400 shrink-0" />
                  Flip Ring
                </span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    flipRing ? 'bg-gold-400' : 'bg-obsidian-600'
                  }`}
                />
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="h-px bg-obsidian-800" />

      {/* 03 · Curated Sample Rings */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-gold-400" />
          <h2 className="font-editorial text-lg font-medium text-ivory-50 tracking-wide">
            Curated Collection
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {sampleRings.map((sample) => {
            const isActive = activeSampleRingId === sample.id;
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSelectSampleRing(sample)}
                className={`group flex items-center gap-3 rounded-xl border p-2 text-left transition-all cursor-pointer ${
                  isActive
                    ? 'border-gold-400/80 bg-obsidian-800/90 shadow-[0_0_16px_rgba(212,180,124,0.1)]'
                    : 'border-obsidian-700/80 bg-obsidian-950/50 hover:border-gold-400/45 hover:bg-obsidian-900/80'
                }`}
              >
                <div className="w-12 h-12 rounded-lg bg-checker-dark border border-obsidian-700/70 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
                  <img
                    src={sample.url}
                    alt={sample.name}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-ivory-50 truncate">
                    {sample.name}
                  </p>
                  <p className="text-[11px] text-ivory-400 truncate mt-0.5">
                    {sample.subtitle}
                  </p>
                </div>
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-gold-400 mr-1.5 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
