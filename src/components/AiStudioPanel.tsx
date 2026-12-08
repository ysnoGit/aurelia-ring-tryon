import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { AiEnhanceConfig } from '../types/tryon';

interface AiStudioPanelProps {
  config: AiEnhanceConfig;
  onConfigChange: (patch: Partial<AiEnhanceConfig>) => void;
  onGenerate: () => void;
  canGenerate: boolean;
  aiResultUrl: string | null;
  viewMode: 'local' | 'ai';
  onViewModeChange: (mode: 'local' | 'ai') => void;
}

const GEMINI_MODELS = [
  {
    id: 'gemini-2.5-flash-image',
    label: 'Gemini 2.5 Flash Image (Default)',
  },
  {
    id: 'gemini-3.1-flash-image',
    label: 'Gemini 3.1 Flash Image',
  },
];

export const AiStudioPanel: React.FC<AiStudioPanelProps> = ({
  config,
  onConfigChange,
  onGenerate,
  canGenerate,
  aiResultUrl,
  viewMode,
  onViewModeChange,
}) => {
  const [showKey, setShowKey] = useState(false);
  const isGenerating = config.status === 'generating';

  return (
    <section className="rounded-xl border border-gold-400/30 bg-gradient-to-b from-obsidian-800/75 to-obsidian-950/90 p-4 space-y-4 shadow-[0_8px_30px_rgba(0,0,0,0.28)]">
      {/* Header */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-400">
            <Sparkles className="w-3 h-3" />
            AI Photorealistic Studio
          </span>
          <span className="rounded-full border border-obsidian-700 bg-obsidian-900/90 px-2 py-0.5 text-[10px] text-ivory-400">
            Optional BYOK
          </span>
        </div>
        <h3 className="font-editorial text-lg font-medium text-ivory-50 leading-snug">
          Upgrade to Generative Photorealism
        </h3>
        <p className="text-[11px] leading-relaxed text-ivory-400">
          Re-lights specular reflections, skin contact shadows, and refraction
          using your own Gemini API key.
        </p>
      </div>

      {/* API Key Input */}
      <div className="space-y-1.5">
        <label
          htmlFor="gemini-api-key"
          className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.05em] uppercase text-ivory-300"
        >
          <KeyRound className="w-3 h-3 text-gold-400/80" />
          Gemini API Key
        </label>
        <div className="relative">
          <input
            id="gemini-api-key"
            type={showKey ? 'text' : 'password'}
            value={config.apiKey}
            onChange={(e) =>
              onConfigChange({
                apiKey: e.target.value,
                enabled: e.target.value.trim().length > 0,
                error: undefined,
                status: config.status === 'error' ? 'idle' : config.status,
              })
            }
            placeholder="AIzaSy..."
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-lg border border-obsidian-700 bg-obsidian-950/90 pl-3 pr-9 py-2 text-xs text-ivory-100 placeholder:text-ivory-400/45 focus:outline-none focus:border-gold-400/70 transition-colors font-mono"
          />
          <button
            type="button"
            onClick={() => setShowKey((prev) => !prev)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ivory-400 hover:text-ivory-100 transition-colors cursor-pointer"
            aria-label={showKey ? 'Hide API key' : 'Show API key'}
          >
            {showKey ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
        <p className="text-[10px] text-ivory-400/80">
          Saved only in browser localStorage · Sent directly to Google Gemini.
        </p>
      </div>

      {/* Model Select */}
      <div className="space-y-1.5">
        <label
          htmlFor="gemini-model-select"
          className="block text-[11px] font-medium tracking-[0.05em] uppercase text-ivory-300"
        >
          Studio Model
        </label>
        <select
          id="gemini-model-select"
          value={config.model}
          onChange={(e) => onConfigChange({ model: e.target.value })}
          className="w-full rounded-lg border border-obsidian-700 bg-obsidian-950/90 px-3 py-2 text-xs text-ivory-100 focus:outline-none focus:border-gold-400/70 transition-colors cursor-pointer"
        >
          {GEMINI_MODELS.map((m) => (
            <option
              key={m.id}
              value={m.id}
              className="bg-obsidian-950 text-ivory-100"
            >
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {/* Generate CTA */}
      <button
        type="button"
        onClick={onGenerate}
        disabled={!canGenerate || !config.apiKey.trim() || isGenerating}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gold-400 hover:bg-gold-300 text-obsidian-950 px-4 py-2.5 text-xs font-semibold tracking-wide transition-all cursor-pointer shadow-[0_0_20px_rgba(212,180,124,0.16)] disabled:opacity-35 disabled:shadow-none disabled:cursor-not-allowed"
      >
        {isGenerating ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Rendering AI Studio Look...</span>
          </>
        ) : (
          <>
            <Wand2 className="w-3.5 h-3.5" />
            <span>Generate AI Studio Look</span>
          </>
        )}
      </button>

      {/* Error Message */}
      {config.status === 'error' && config.error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-300">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{config.error}</span>
        </div>
      )}

      {/* Local vs AI Toggle when AI result exists */}
      {aiResultUrl && (
        <div className="pt-1 space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ivory-400">
            <Layers className="w-3 h-3 text-gold-400" />
            <span>Active Studio Render</span>
          </div>
          <div className="grid grid-cols-2 rounded-lg border border-obsidian-700 bg-obsidian-950/90 p-1">
            <button
              type="button"
              onClick={() => onViewModeChange('local')}
              className={`rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                viewMode === 'local'
                  ? 'bg-obsidian-800 text-ivory-50 shadow-sm'
                  : 'text-ivory-400 hover:text-ivory-200'
              }`}
            >
              Instant Local
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('ai')}
              className={`rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                viewMode === 'ai'
                  ? 'bg-gold-400/20 text-gold-300 border border-gold-400/35'
                  : 'text-ivory-400 hover:text-ivory-200'
              }`}
            >
              AI Studio
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
