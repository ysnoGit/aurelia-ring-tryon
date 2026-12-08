import type { AiEnhanceConfig, RingAsset } from '../types/tryon';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-image';

interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
  inline_data?: {
    mime_type?: string;
    data?: string;
  };
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function stripDataUrlPrefix(dataUrl: string): { mimeType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Failed to encode image payload as base64.');
  }
  return { mimeType: match[1], data: match[2] };
}

/**
 * Calls the Gemini native image-editing API (BYOK, direct client-side fetch) to refine
 * a virtual ring try-on composite into a studio-grade photorealistic image while preserving
 * the exact hand, pose, lighting, background, and ring design.
 */
export async function enhanceWithGemini(
  compositeCanvas: HTMLCanvasElement,
  ringAsset: RingAsset,
  config: AiEnhanceConfig,
  fingerName: string,
): Promise<string> {
  const apiKey = config.apiKey?.trim();
  if (!apiKey) {
    throw new Error('Please enter a valid Gemini API key to use AI photorealism enhancement.');
  }

  const model = (config.model || DEFAULT_GEMINI_MODEL).trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  // Encode composite as high-quality JPEG (kept compact for fast upload)
  const compositeDataUrl = compositeCanvas.toDataURL('image/jpeg', 0.92);
  const compositePayload = stripDataUrlPrefix(compositeDataUrl);

  // Encode segmented ring reference as PNG
  const ringDataUrl = ringAsset.processedCanvas
    ? ringAsset.processedCanvas.toDataURL('image/png')
    : ringAsset.processedUrl;
  const ringPayload = stripDataUrlPrefix(ringDataUrl);

  const prompt = [
    `You are a luxury fine-jewelry photo retoucher.`,
    `Image 1 is a virtual try-on composite showing a ring placed on the person's ${fingerName} finger.`,
    `Image 2 is the exact reference ring isolated on a transparent background.`,
    `Refine Image 1 into an indistinguishable, photorealistic photograph:`,
    `- Preserve the EXACT hand, finger pose, skin tone, pores, knuckles, nails, lighting direction, and background from Image 1 without altering the person or scene.`,
    `- Preserve the EXACT ring design, metal color, stone shape, prongs, and proportions from Image 2.`,
    `- Perfect the 3D cylindrical fit so the band wraps naturally around the sides of the ${fingerName} finger with subtle, realistic skin contact and occlusion.`,
    `- Render physically accurate metallic reflections of the surrounding skin and environment, crisp gemstone fire and internal refraction, and soft warm contact shadows on the skin beneath the band.`,
    `- Output only the refined photorealistic image at the same framing and aspect ratio as Image 1.`,
  ].join('\n');

  const body = {
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: compositePayload.mimeType,
              data: compositePayload.data,
            },
          },
          {
            inlineData: {
              mimeType: ringPayload.mimeType,
              data: ringPayload.data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
    },
  };

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Network error contacting Gemini API: ${msg}`);
  }

  let json: GeminiResponse;
  try {
    json = (await response.json()) as GeminiResponse;
  } catch {
    throw new Error(
      `Gemini API returned an unreadable response (HTTP ${response.status}).`,
    );
  }

  if (!response.ok) {
    const apiMsg =
      json.error?.message || `HTTP ${response.status} ${response.statusText}`;
    throw new Error(`Gemini API error: ${apiMsg}`);
  }

  const parts = json.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const inline = part.inlineData ?? part.inline_data;
    if (inline && inline.data) {
      const mimeType =
        ('mimeType' in inline ? inline.mimeType : undefined) ??
        ('mime_type' in inline ? inline.mime_type : undefined) ??
        'image/png';
      return `data:${mimeType};base64,${inline.data}`;
    }
  }

  const textFallback = parts
    .map((p) => p.text)
    .filter(Boolean)
    .join(' ')
    .trim();
  throw new Error(
    textFallback
      ? `Gemini did not return an image: ${textFallback}`
      : 'Gemini response did not contain an enhanced image.',
  );
}
