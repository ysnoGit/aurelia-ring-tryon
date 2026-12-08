import React from 'react';
import { RotateCcw, Sliders, SunMedium } from 'lucide-react';
import type { TryOnSettings } from '../types/tryon';

interface ControlsPanelProps {
  settings: TryOnSettings;
  onChange: (patch: Partial<TryOnSettings>) => void;
  onResetAutoFit: () => void;
  disabled: boolean;
}

interface SliderRowProps {
  label: string;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  valueDisplay,
  min,
  max,
  step,
  value,
  disabled,
  onChange,
}) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-medium tracking-[0.06em] uppercase text-ivory-300">
          {label}
        </label>
        <span className="text-[11px] font-mono tabular-nums text-gold-300/95">
          {valueDisplay}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="atelier-slider disabled:opacity-40 disabled:cursor-not-allowed"
      />
    </div>
  );
};

export const ControlsPanel: React.FC<ControlsPanelProps> = ({
  settings,
  onChange,
  onResetAutoFit,
  disabled,
}) => {
  return (
    <div className="space-y-6">
      {/* Section 1: Fit & Placement */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-3.5 h-3.5 text-gold-400" />
            <h2 className="font-editorial text-lg font-medium text-ivory-50 tracking-wide">
              Fit &amp; Placement
            </h2>
          </div>

          <button
            type="button"
            onClick={onResetAutoFit}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ivory-300 hover:text-gold-300 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            title="Reset position, scale, and rotation to automatic fit"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Auto-Fit</span>
          </button>
        </div>

        <div className="rounded-xl border border-obsidian-700/80 bg-obsidian-950/60 p-4 space-y-4">
          <SliderRow
            label="Position Along Finger"
            valueDisplay={`${Math.round(settings.positionAlongFinger * 100)}%`}
            min={0.05}
            max={0.95}
            step={0.01}
            value={settings.positionAlongFinger}
            disabled={disabled}
            onChange={(v) => onChange({ positionAlongFinger: v })}
          />

          <SliderRow
            label="Ring Size (Scale)"
            valueDisplay={`${settings.scale.toFixed(2)}×`}
            min={0.55}
            max={1.65}
            step={0.01}
            value={settings.scale}
            disabled={disabled}
            onChange={(v) => onChange({ scale: v })}
          />

          <SliderRow
            label="Rotation Fine-Tune"
            valueDisplay={`${settings.rotationOffsetDeg > 0 ? '+' : ''}${Math.round(settings.rotationOffsetDeg)}°`}
            min={-45}
            max={45}
            step={1}
            value={settings.rotationOffsetDeg}
            disabled={disabled}
            onChange={(v) => onChange({ rotationOffsetDeg: v })}
          />
        </div>
      </section>

      {/* Section 2: Photorealism & Lighting */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <SunMedium className="w-3.5 h-3.5 text-gold-400" />
          <h2 className="font-editorial text-lg font-medium text-ivory-50 tracking-wide">
            Photorealism &amp; Lighting
          </h2>
        </div>

        <div className="rounded-xl border border-obsidian-700/80 bg-obsidian-950/60 p-4 space-y-4">
          <SliderRow
            label="Contact Shadow & AO"
            valueDisplay={`${Math.round(settings.shadowIntensity * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            value={settings.shadowIntensity}
            disabled={disabled}
            onChange={(v) => onChange({ shadowIntensity: v })}
          />

          <SliderRow
            label="Lighting & Skin Match"
            valueDisplay={`${Math.round(settings.lightingMatch * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            value={settings.lightingMatch}
            disabled={disabled}
            onChange={(v) => onChange({ lightingMatch: v })}
          />

          <SliderRow
            label="Cylindrical Wrap"
            valueDisplay={`${Math.round(settings.wrapCurvature * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            value={settings.wrapCurvature}
            disabled={disabled}
            onChange={(v) => onChange({ wrapCurvature: v })}
          />

          <SliderRow
            label="Band Perspective"
            valueDisplay={`${Math.round(settings.bandPerspective * 100)}%`}
            min={-0.5}
            max={1}
            step={0.01}
            value={settings.bandPerspective}
            disabled={disabled}
            onChange={(v) => onChange({ bandPerspective: v })}
          />

          <SliderRow
            label="Edge Skin Occlusion"
            valueDisplay={`${Math.round(settings.skinOcclusion * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            value={settings.skinOcclusion}
            disabled={disabled}
            onChange={(v) => onChange({ skinOcclusion: v })}
          />
        </div>
      </section>
    </div>
  );
};
