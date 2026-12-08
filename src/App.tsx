import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TRYON_SETTINGS,
  FINGER_LABELS,
  type AiEnhanceConfig,
  type HandAnalysis,
  type RingAsset,
  type TryOnSettings,
} from './types/tryon';
import {
  analyzeHandImage,
  enhanceWithGemini,
  getSampleHand,
  getSampleRings,
  initHandDetector,
  segmentRingImage,
  type SampleItem,
  type SegmentOptions,
} from './engine';
import { Header } from './components/Header';
import { UploadPanel } from './components/UploadPanel';
import { StudioCanvas } from './components/StudioCanvas';
import { ControlsPanel } from './components/ControlsPanel';
import { AiStudioPanel } from './components/AiStudioPanel';

const LS_API_KEY = 'aurelia_gemini_api_key';
const LS_MODEL_KEY = 'aurelia_gemini_model';

const DEFAULT_SEGMENT_OPTIONS: SegmentOptions = {
  threshold: 34,
  removeInnerHole: true,
  featherPx: 1.5,
  decontaminate: true,
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = url;
  });
}

function readStoredString(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function App() {
  const sampleRings = useMemo(() => getSampleRings(), []);

  // Hand state
  const [handImage, setHandImage] = useState<HTMLImageElement | null>(null);
  const [handUrl, setHandUrl] = useState<string | null>(null);
  const [handAnalysis, setHandAnalysis] = useState<HandAnalysis | null>(null);
  const [isAnalyzingHand, setIsAnalyzingHand] = useState(false);
  const [handError, setHandError] = useState<string | null>(null);
  const handBlobUrlRef = useRef<string | null>(null);

  // Ring state
  const [ringSourceImage, setRingSourceImage] =
    useState<HTMLImageElement | null>(null);
  const [ringName, setRingName] = useState<string>('');
  const [ringAsset, setRingAsset] = useState<RingAsset | null>(null);
  const [isSegmentingRing, setIsSegmentingRing] = useState(false);
  const [ringError, setRingError] = useState<string | null>(null);
  const [activeSampleRingId, setActiveSampleRingId] = useState<string | null>(
    null,
  );
  const [segmentOptions, setSegmentOptions] = useState<SegmentOptions>(
    DEFAULT_SEGMENT_OPTIONS,
  );
  const ringBlobUrlRef = useRef<string | null>(null);

  // Try-on settings
  const [settings, setSettings] = useState<TryOnSettings>(
    DEFAULT_TRYON_SETTINGS,
  );

  // Sample loading state
  const [isLoadingSample, setIsLoadingSample] = useState(false);

  // Latest rendered composite canvas ref (for PNG export & Gemini AI Studio)
  const compositeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // AI Studio state (BYOK Gemini)
  const [aiConfig, setAiConfig] = useState<AiEnhanceConfig>(() => {
    const savedKey = readStoredString(LS_API_KEY, '');
    const savedModel = readStoredString(LS_MODEL_KEY, 'gemini-2.5-flash-image');
    return {
      enabled: savedKey.trim().length > 0,
      apiKey: savedKey,
      model: savedModel,
      status: 'idle',
    };
  });
  const [aiResultUrl, setAiResultUrl] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'local' | 'ai'>('local');

  // Warm up on-device hand detector on mount
  useEffect(() => {
    initHandDetector().catch(() => {
      // Non-fatal: analyzeHandImage falls back gracefully if MediaPipe cannot load
    });
  }, []);

  // Cleanup any created object URLs on unmount
  useEffect(() => {
    return () => {
      if (handBlobUrlRef.current) URL.revokeObjectURL(handBlobUrlRef.current);
      if (ringBlobUrlRef.current) URL.revokeObjectURL(ringBlobUrlRef.current);
    };
  }, []);

  // Persist API key & model to localStorage
  const handleAiConfigChange = useCallback(
    (patch: Partial<AiEnhanceConfig>) => {
      setAiConfig((prev) => {
        const next = { ...prev, ...patch };
        try {
          if (patch.apiKey !== undefined) {
            if (patch.apiKey.trim()) {
              window.localStorage.setItem(LS_API_KEY, patch.apiKey);
            } else {
              window.localStorage.removeItem(LS_API_KEY);
            }
          }
          if (patch.model !== undefined) {
            window.localStorage.setItem(LS_MODEL_KEY, patch.model);
          }
        } catch {
          // Ignore storage quota / private mode restrictions
        }
        return next;
      });
    },
    [],
  );

  // Load & analyze a hand image from URL
  const processHandUrl = useCallback(async (url: string, isBlob: boolean) => {
    setHandError(null);
    setIsAnalyzingHand(true);
    setAiResultUrl(null);
    setViewMode('local');

    if (handBlobUrlRef.current && handBlobUrlRef.current !== url) {
      URL.revokeObjectURL(handBlobUrlRef.current);
      handBlobUrlRef.current = null;
    }
    if (isBlob) {
      handBlobUrlRef.current = url;
    }

    try {
      const img = await loadImage(url);
      setHandImage(img);
      setHandUrl(url);
      const analysis = await analyzeHandImage(img);
      setHandAnalysis(analysis);
    } catch (err) {
      setHandError(
        err instanceof Error ? err.message : 'Failed to analyze hand image.',
      );
    } finally {
      setIsAnalyzingHand(false);
    }
  }, []);

  const handleHandFileSelect = useCallback(
    (file: File) => {
      const blobUrl = URL.createObjectURL(file);
      void processHandUrl(blobUrl, true);
    },
    [processHandUrl],
  );

  const handleUseStudioHand = useCallback(() => {
    const sampleHand = getSampleHand();
    void processHandUrl(sampleHand.url, false);
  }, [processHandUrl]);

  // Load & segment a ring image from URL
  const processRingUrl = useCallback(
    async (
      url: string,
      name: string,
      isBlob: boolean,
      sampleId: string | null,
      options: SegmentOptions,
    ) => {
      setRingError(null);
      setIsSegmentingRing(true);
      setActiveSampleRingId(sampleId);
      setAiResultUrl(null);
      setViewMode('local');

      if (ringBlobUrlRef.current && ringBlobUrlRef.current !== url) {
        URL.revokeObjectURL(ringBlobUrlRef.current);
        ringBlobUrlRef.current = null;
      }
      if (isBlob) {
        ringBlobUrlRef.current = url;
      }

      try {
        const img = await loadImage(url);
        setRingSourceImage(img);
        setRingName(name);
        const asset = await segmentRingImage(img, name, options);
        setRingAsset(asset);
      } catch (err) {
        setRingError(
          err instanceof Error ? err.message : 'Failed to process ring image.',
        );
      } finally {
        setIsSegmentingRing(false);
      }
    },
    [],
  );

  const handleRingFileSelect = useCallback(
    (file: File) => {
      const blobUrl = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, '') || 'Custom Ring';
      void processRingUrl(blobUrl, cleanName, true, null, segmentOptions);
    },
    [processRingUrl, segmentOptions],
  );

  const handleSelectSampleRing = useCallback(
    (sample: SampleItem) => {
      void processRingUrl(
        sample.url,
        sample.name,
        false,
        sample.id,
        segmentOptions,
      );
    },
    [processRingUrl, segmentOptions],
  );

  // Re-segment current ring smoothly when segmentation sliders/toggles change
  const segVersionRef = useRef(0);
  const handleSegmentOptionsChange = useCallback(
    (patch: Partial<SegmentOptions>) => {
      setSegmentOptions((prev) => {
        const next = { ...prev, ...patch };
        if (ringSourceImage) {
          const currentVersion = ++segVersionRef.current;
          window.setTimeout(async () => {
            if (currentVersion !== segVersionRef.current) return;
            setIsSegmentingRing(true);
            try {
              const updated = await segmentRingImage(
                ringSourceImage,
                ringName || 'Ring',
                next,
              );
              if (currentVersion === segVersionRef.current) {
                setRingAsset(updated);
              }
            } catch (err) {
              if (currentVersion === segVersionRef.current) {
                setRingError(
                  err instanceof Error
                    ? err.message
                    : 'Failed to update ring cutout.',
                );
              }
            } finally {
              if (currentVersion === segVersionRef.current) {
                setIsSegmentingRing(false);
              }
            }
          }, 90);
        }
        return next;
      });
    },
    [ringSourceImage, ringName],
  );

  // One-click "Load Sample Look"
  const handleLoadSampleLook = useCallback(async () => {
    setIsLoadingSample(true);
    try {
      const sampleHand = getSampleHand();
      const firstRing = sampleRings[0];
      await Promise.all([
        processHandUrl(sampleHand.url, false),
        firstRing
          ? processRingUrl(
              firstRing.url,
              firstRing.name,
              false,
              firstRing.id,
              segmentOptions,
            )
          : Promise.resolve(),
      ]);
    } finally {
      setIsLoadingSample(false);
    }
  }, [processHandUrl, processRingUrl, sampleRings, segmentOptions]);

  // Settings updates
  const handleUpdateSettings = useCallback((patch: Partial<TryOnSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetAutoFit = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      positionAlongFinger: DEFAULT_TRYON_SETTINGS.positionAlongFinger,
      scale: DEFAULT_TRYON_SETTINGS.scale,
      rotationOffsetDeg: DEFAULT_TRYON_SETTINGS.rotationOffsetDeg,
    }));
  }, []);

  const handleCompositeReady = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      compositeCanvasRef.current = canvas;
    },
    [],
  );

  // Generative Photorealism via Gemini BYOK
  const handleGenerateAiStudio = useCallback(async () => {
    const canvas = compositeCanvasRef.current;
    if (!canvas || !ringAsset || !aiConfig.apiKey.trim()) return;

    setAiConfig((prev) => ({
      ...prev,
      status: 'generating',
      error: undefined,
    }));

    try {
      const enhancedDataUrl = await enhanceWithGemini(
        canvas,
        ringAsset,
        aiConfig,
        FINGER_LABELS[settings.finger],
      );
      setAiResultUrl(enhancedDataUrl);
      setViewMode('ai');
      setAiConfig((prev) => ({ ...prev, status: 'done', error: undefined }));
    } catch (err) {
      setAiConfig((prev) => ({
        ...prev,
        status: 'error',
        error:
          err instanceof Error
            ? err.message
            : 'Gemini enhancement failed. Check your API key and model access.',
      }));
    }
  }, [aiConfig, ringAsset, settings.finger]);

  // Export HD PNG
  const handleExportPng = useCallback(() => {
    let dataUrl: string | null = null;
    if (viewMode === 'ai' && aiResultUrl) {
      dataUrl = aiResultUrl;
    } else if (compositeCanvasRef.current) {
      dataUrl = compositeCanvasRef.current.toDataURL('image/png');
    }
    if (!dataUrl) return;

    const link = document.createElement('a');
    link.href = dataUrl;
    const suffix = viewMode === 'ai' && aiResultUrl ? 'ai-studio' : 'atelier';
    link.download = `aurelia-ring-${settings.finger}-${suffix}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [aiResultUrl, settings.finger, viewMode]);

  const hasComposite = Boolean(
    handImage && handAnalysis && ringAsset && ringAsset.processedCanvas,
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-obsidian-950 text-ivory-100">
      <Header
        onLoadSampleLook={handleLoadSampleLook}
        onExportPng={handleExportPng}
        canExport={hasComposite}
        isLoadingSample={isLoadingSample}
        isAiViewActive={Boolean(viewMode === 'ai' && aiResultUrl)}
      />

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[310px_1fr_320px] xl:grid-cols-[330px_1fr_340px]">
        {/* Left Panel: Uploads, Segmentation & Curated Collection */}
        <aside className="border-b lg:border-b-0 lg:border-r border-obsidian-700/80 bg-obsidian-900/55 lg:overflow-y-auto p-5">
          <UploadPanel
            handUrl={handUrl}
            handAnalysis={handAnalysis}
            isAnalyzingHand={isAnalyzingHand}
            handError={handError}
            onHandFileSelect={handleHandFileSelect}
            onUseStudioHand={handleUseStudioHand}
            ringAsset={ringAsset}
            isSegmentingRing={isSegmentingRing}
            ringError={ringError}
            onRingFileSelect={handleRingFileSelect}
            segmentOptions={segmentOptions}
            onSegmentOptionsChange={handleSegmentOptionsChange}
            flipRing={settings.flipRing}
            onToggleFlipRing={() =>
              handleUpdateSettings({ flipRing: !settings.flipRing })
            }
            sampleRings={sampleRings}
            activeSampleRingId={activeSampleRingId}
            onSelectSampleRing={handleSelectSampleRing}
          />
        </aside>

        {/* Center Stage: Real-time Photorealistic Studio Canvas */}
        <StudioCanvas
          handImage={handImage}
          handUrl={handUrl}
          handAnalysis={handAnalysis}
          isAnalyzingHand={isAnalyzingHand}
          ringAsset={ringAsset}
          isSegmentingRing={isSegmentingRing}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          aiResultUrl={aiResultUrl}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onCompositeReady={handleCompositeReady}
          onHandFileSelect={handleHandFileSelect}
          onRingFileSelect={handleRingFileSelect}
          onLoadSampleLook={handleLoadSampleLook}
          onUseStudioHand={handleUseStudioHand}
          isLoadingSample={isLoadingSample}
        />

        {/* Right Panel: Fit, Photorealism & AI Studio */}
        <aside className="border-t lg:border-t-0 lg:border-l border-obsidian-700/80 bg-obsidian-900/55 lg:overflow-y-auto p-5 space-y-6">
          <ControlsPanel
            settings={settings}
            onChange={handleUpdateSettings}
            onResetAutoFit={handleResetAutoFit}
            disabled={!hasComposite}
          />

          <div className="h-px bg-obsidian-800" />

          <AiStudioPanel
            config={aiConfig}
            onConfigChange={handleAiConfigChange}
            onGenerate={handleGenerateAiStudio}
            canGenerate={hasComposite}
            aiResultUrl={aiResultUrl}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
          />
        </aside>
      </div>
    </div>
  );
}

export default App;
