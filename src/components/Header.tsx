import React from 'react';
import { Download, Loader2, ShieldCheck, Sparkles } from 'lucide-react';

interface HeaderProps {
  onLoadSampleLook: () => void;
  onExportPng: () => void;
  canExport: boolean;
  isLoadingSample: boolean;
  isAiViewActive: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onLoadSampleLook,
  onExportPng,
  canExport,
  isLoadingSample,
  isAiViewActive,
}) => {
  return (
    <header className="h-16 shrink-0 border-b border-obsidian-700/80 bg-obsidian-950/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4 z-30">
      {/* Left: Brand Wordmark + Privacy Pill */}
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          {/* Minimal Luxury Solitaire Emblem */}
          <div className="w-8 h-8 rounded-full border border-gold-400/50 bg-obsidian-900 flex items-center justify-center shrink-0 shadow-[0_0_18px_rgba(212,180,124,0.12)]">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-4 h-4 text-gold-400"
              aria-hidden="true"
            >
              <path
                d="M12 3L15.2 6.5L12 9.5L8.8 6.5L12 3Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <circle
                cx="12"
                cy="14.8"
                r="5.6"
                stroke="currentColor"
                strokeWidth="1.4"
              />
            </svg>
          </div>

          <div className="flex items-baseline gap-2.5 truncate">
            <span className="font-editorial text-xl sm:text-2xl font-medium tracking-[0.24em] text-ivory-50 leading-none">
              AURELIA
            </span>
            <span className="hidden sm:inline-block text-gold-500/60 text-xs">
              ·
            </span>
            <span className="hidden sm:inline-block font-editorial italic text-[15px] tracking-wide text-ivory-300">
              Virtual Ring Atelier
            </span>
          </div>
        </div>

        <div className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-obsidian-700/90 bg-obsidian-900/90 px-3 py-1 text-[11px] font-medium tracking-wide text-ivory-300">
          <ShieldCheck className="w-3.5 h-3.5 text-gold-400 shrink-0" />
          <span>100% On-Device · Private</span>
        </div>
      </div>

      {/* Right: Studio Quick Actions */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onLoadSampleLook}
          disabled={isLoadingSample}
          className="inline-flex items-center gap-2 rounded-full border border-gold-400/40 bg-obsidian-900/80 hover:bg-obsidian-800 hover:border-gold-400/75 px-3.5 py-1.5 text-xs font-medium tracking-wide text-ivory-100 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isLoadingSample ? (
            <Loader2 className="w-3.5 h-3.5 text-gold-400 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-gold-400" />
          )}
          <span className="hidden sm:inline">Load Sample Look</span>
          <span className="sm:hidden">Sample</span>
        </button>

        <button
          type="button"
          onClick={onExportPng}
          disabled={!canExport}
          className="inline-flex items-center gap-2 rounded-full bg-gold-400 hover:bg-gold-300 text-obsidian-950 px-4 py-1.5 text-xs font-semibold tracking-wide transition-all cursor-pointer shadow-[0_0_20px_rgba(212,180,124,0.18)] disabled:opacity-35 disabled:shadow-none disabled:cursor-not-allowed"
          title={
            isAiViewActive
              ? 'Download AI Studio enhanced PNG'
              : 'Download high-resolution try-on PNG'
          }
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export HD PNG</span>
        </button>
      </div>
    </header>
  );
};
