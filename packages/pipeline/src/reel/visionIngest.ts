import { resolveXaiVisionModel } from "../xaiModels.js";

/**
 * Template/reference still ingest → styleFlavor (reference §10 + plan vision-ingest).
 */

export interface StyleFlavorResult {
  styleFlavor: string;
  source: "xai-vision" | "heuristic-placeholder";
  notes: string;
}

export interface VisionIngestInput {
  fileName: string;
  mime: string;
  /** Optional raw bytes when a worker has the file in memory */
  bytes?: Uint8Array;
}

interface XaiFlavorJson {
  styleFlavor?: string;
  summary?: string;
}

const VISION_PROMPT =
  'You analyze a short-form social reel reference still. Reply with JSON only: {"styleFlavor":"<kebab-case slug>","summary":"<one short plain sentence>"}. Prefer house reel cues: cream text, lime accent, dark ink, kinetic sans and serif mix.';

async function xaiVisionStyleFlavor(
  input: VisionIngestInput,
  xaiApiKey: string,
): Promise<StyleFlavorResult> {
  if (!input.bytes?.length) {
    throw new Error("vision requires image bytes");
  }
  const b64 = Buffer.from(input.bytes).toString("base64");
  const dataUrl = `data:${input.mime};base64,${b64}`;

  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${xaiApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: resolveXaiVisionModel(),
      temperature: 0.2,
      messages: [
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: dataUrl, detail: "low" } },
            { type: "text", text: VISION_PROMPT },
          ],
        },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) {
    throw new Error(`xAI vision ${res.status}`);
  }

  const body = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("empty xAI vision response");
  }

  let parsed: XaiFlavorJson;
  try {
    parsed = JSON.parse(content) as XaiFlavorJson;
  } catch {
    throw new Error("xAI vision returned non-JSON");
  }

  const slug =
    parsed.styleFlavor?.trim().replace(/\s+/g, "-").toLowerCase() ??
    "soshl-house-default";

  return {
    styleFlavor: slug.slice(0, 64),
    source: "xai-vision",
    notes: parsed.summary?.trim() || "Vision-derived style flavor from reference still.",
  };
}

function heuristicStyleFlavor(input: VisionIngestInput): StyleFlavorResult {
  const name = input.fileName.toLowerCase();
  let flavor = "soshl-house-default";
  if (name.includes("dark") || name.includes("night")) {
    flavor = "house-ink-heavy";
  } else if (name.includes("serif") || name.includes("editorial")) {
    flavor = "house-serif-contrast";
  }

  return {
    styleFlavor: flavor,
    source: "heuristic-placeholder",
    notes:
      "Heuristic from filename only (no XAI_API_KEY or image bytes). Upload a brand kit or set XAI_API_KEY for vision ingest.",
  };
}

/**
 * Analyze uploaded template stills/clips for default look when no brand kit exists.
 * Uses xAI vision when `xaiApiKey` and image bytes are set; otherwise a labeled heuristic.
 */
export async function analyzeStyleFlavor(
  input: VisionIngestInput,
  options?: { xaiApiKey?: string },
): Promise<StyleFlavorResult> {
  if (options?.xaiApiKey && input.mime.startsWith("image/") && input.bytes?.length) {
    try {
      return await xaiVisionStyleFlavor(input, options.xaiApiKey);
    } catch {
      const fallback = heuristicStyleFlavor(input);
      return {
        ...fallback,
        notes: `${fallback.notes} (xAI vision failed; using heuristic.)`,
      };
    }
  }

  return heuristicStyleFlavor(input);
}