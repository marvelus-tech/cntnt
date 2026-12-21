/** Deterministic poster colors and labels for run cards (no thumbnail URL in API yet). */

const POSTER_SAT = "72%";
const POSTER_LIGHT = "52%";

/** Ready export banner: stable success green (not runId hash). */
export function exportReadyPosterStyle(): {
  background: string;
  foreground: string;
} {
  return { background: "#16a34a", foreground: "#faf9f7" };
}

export function posterStyleFromRunId(runId: string): {
  background: string;
  foreground: string;
} {
  let hash = 0;
  for (let i = 0; i < runId.length; i++) {
    hash = (hash * 31 + runId.charCodeAt(i)) >>> 0;
  }
  const hue = hash % 360;
  const background = `hsl(${hue} ${POSTER_SAT} ${POSTER_LIGHT})`;
  const foreground = hue > 40 && hue < 200 ? "#121110" : "#faf9f7";
  return { background, foreground };
}

export function runCardTitle(briefPreview: string, max = 56): string {
  const trimmed = briefPreview.trim();
  if (trimmed.length <= max) return trimmed || "Untitled run";
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

export function runCardBlurb(captionPreview: string, max = 120): string {
  const trimmed = captionPreview.trim();
  if (!trimmed) return "Open in the editor to keep editing with AI.";
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}