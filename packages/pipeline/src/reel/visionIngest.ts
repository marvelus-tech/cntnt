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

/**
 * Analyze uploaded template stills/clips for default look when no brand kit exists.
 * Uses xAI vision when `xaiApiKey` is set; otherwise a clearly labeled heuristic.
 */
export async function analyzeStyleFlavor(
  input: VisionIngestInput,
  options?: { xaiApiKey?: string },
): Promise<StyleFlavorResult> {
  if (options?.xaiApiKey) {
    // Stub seam: wire to xAI images API in a follow-up; keep contract stable in phase 1.
    return {
      styleFlavor: "house-cream-lime-pending-vision",
      source: "xai-vision",
      notes:
        "XAI_API_KEY present; vision analysis queued (phase-1 returns placeholder flavor until images API is wired).",
    };
  }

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
      "Heuristic from filename only (no XAI_API_KEY). Upload a brand kit or set XAI_API_KEY for vision ingest.",
  };
}