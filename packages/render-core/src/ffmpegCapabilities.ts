import { access } from "node:fs/promises";
import { join } from "node:path";
import { spawn } from "node:child_process";
import {
  DEFAULT_RNNOISE_MODELS_DIR,
  HOUSE_RNNOISE_MODEL_FILES,
} from "./houseAudio.js";

let arnndnCache: boolean | undefined;

/**
 * True when ffmpeg lists the `arnndn` audio filter (RNNoise). Cached per process.
 */
export async function ffmpegSupportsArnndn(): Promise<boolean> {
  if (arnndnCache !== undefined) return arnndnCache;
  const filters = await ffmpegFilterList();
  arnndnCache = /\sarnndn\s/.test(` ${filters} `);
  return arnndnCache;
}

export function resetFfmpegCapabilityCacheForTests(): void {
  arnndnCache = undefined;
}

/** True when both bundled RNNoise weights exist on disk. */
export async function rnnoiseModelsReady(
  modelsDir: string = DEFAULT_RNNOISE_MODELS_DIR,
): Promise<boolean> {
  try {
    await Promise.all([
      access(join(modelsDir, HOUSE_RNNOISE_MODEL_FILES.bd)),
      access(join(modelsDir, HOUSE_RNNOISE_MODEL_FILES.sh)),
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function houseVoiceStage1Available(
  modelsDir: string = DEFAULT_RNNOISE_MODELS_DIR,
): Promise<boolean> {
  return (await ffmpegSupportsArnndn()) && (await rnnoiseModelsReady(modelsDir));
}

function ffmpegFilterList(): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn("ffmpeg", ["-hide_banner", "-filters"], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    let out = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
    });
    child.on("error", () => resolve(""));
    child.on("close", () => resolve(out));
  });
}