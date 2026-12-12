import type { EditRecipe } from "@cntnt/edit-recipe";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

let filtersDirCache: string | undefined;

function resolveFiltersDir(): string | undefined {
  if (filtersDirCache) return filtersDirCache;
  try {
    const meta = import.meta.url;
    if (meta) {
      filtersDirCache = join(dirname(fileURLToPath(meta)), "../filters");
      return filtersDirCache;
    }
  } catch {
    /* bundled CJS handler — fall through */
  }
  return undefined;
}

export function getAudioFilterGraph(recipe: EditRecipe): string {
  const name = recipe.audio.preset;
  const filtersDir = resolveFiltersDir();
  if (!filtersDir) {
    return "loudnorm=I=-14:TP=-1:LRA=11";
  }
  try {
    return readFileSync(join(filtersDir, `${name}.ffgraph`), "utf8").trim();
  } catch {
    return "loudnorm=I=-14:TP=-1:LRA=11";
  }
}

export function buildFfmpegAudioArgs(recipe: EditRecipe): string[] {
  const graph = getAudioFilterGraph(recipe);
  if (!recipe.audio.sourceUrl) {
    return ["-an"];
  }
  return ["-i", recipe.audio.sourceUrl, "-af", graph, "-c:a", "aac", "-b:a", "192k"];
}