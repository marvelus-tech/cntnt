import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DEFAULT_RNNOISE_MODELS_DIR,
  buildHouseVoiceStage1Filter,
  houseVoiceStage1Available,
  houseVoiceTakeVariant,
  resolveHouseAudioPreset,
} from "@cntnt/render-core";
import type { MediaIngestPlan } from "./mediaIngest.js";

export type AudioExtractStatus = "planned" | "ready" | "stub";

export interface AudioExtractResult {
  status: AudioExtractStatus;
  wavBytes?: Buffer;
  /** Local path when a worker wrote the file (ephemeral on Vercel). */
  wavPath?: string;
  error?: string;
}

export interface RunAudioExtractOptions {
  /** Skip RNNoise stage-1 (plain 48 kHz for quiet-stretch detection). */
  plainExtract?: boolean;
  /** When false, only return planned status (no ffmpeg attempt). */
  tryFfmpeg?: boolean;
  /** House voice take id (`main`, `outro`, …) for stage-1 RNNoise when preset is v2. */
  takeId?: string;
  /** Directory containing `bd.rnnn` / `sh.rnnn` (Modal worker path). */
  rnnoiseModelsDir?: string;
  /** Override `SOSHL_HOUSE_AUDIO_PRESET` for tests. */
  houseAudioPresetEnv?: NodeJS.ProcessEnv;
}

/**
 * Run 48 kHz mono extract when ffmpeg is on PATH (local dev, Modal worker).
 * On Vercel without ffmpeg, returns planned so a Modal job can run later.
 */
export async function runAudioExtract(
  plan: MediaIngestPlan,
  inputBytes: Buffer,
  inputName: string,
  options: RunAudioExtractOptions = {},
): Promise<AudioExtractResult> {
  if (options.tryFfmpeg === false) {
    return { status: "planned", wavPath: plan.audioExtractTarget };
  }

  const ffmpegOk = await commandExists("ffmpeg");
  if (!ffmpegOk) {
    return { status: "planned", wavPath: plan.audioExtractTarget };
  }

  const work = await mkdtemp(join(tmpdir(), "cntnt-audio-"));
  try {
    const safeName = inputName.replace(/[^\w.-]+/g, "_") || "input.bin";
    const inputPath = join(work, safeName);
    const outputPath = join(work, "out_48k.wav");
    await writeFile(inputPath, inputBytes);

    const args = ["-y", "-i", inputPath];
    const stage1 = options.plainExtract
      ? undefined
      : await resolveStage1Filter(options);
    if (stage1) {
      args.push("-af", stage1);
    }
    args.push(
      "-ac",
      "1",
      "-ar",
      "48000",
      "-c:a",
      "pcm_f32le",
      "-sample_fmt",
      "flt",
      outputPath,
    );
    await execFile("ffmpeg", args);
    const wavBytes = await readFile(outputPath);
    return {
      status: "ready",
      wavBytes,
      wavPath: plan.audioExtractTarget,
    };
  } catch (e) {
    return {
      status: "stub",
      wavPath: plan.audioExtractTarget,
      error: e instanceof Error ? e.message : "ffmpeg extract failed",
    };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function commandExists(cmd: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(cmd, ["-version"], { stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

function execFile(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "ignore" });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited ${code}`));
    });
  });
}

export function isRiffWavBytes(bytes: Buffer): boolean {
  return (
    bytes.length >= 12 &&
    bytes.toString("latin1", 0, 4) === "RIFF" &&
    bytes.toString("latin1", 8, 12) === "WAVE"
  );
}

function voiceMetaNeedsDecode(mime?: string, filename?: string): boolean {
  const m = mime?.toLowerCase() ?? "";
  const lower = filename?.toLowerCase() ?? "";
  if (/\.(wav)$/i.test(lower) && (m.includes("wav") || m === "audio/wav")) {
    return false;
  }
  if (m.startsWith("video/") || m.includes("webm")) return true;
  if (/\.(webm|mkv|mov|mp4|m4v)$/i.test(lower)) return true;
  if (m.startsWith("audio/") && !/\.(wav|mp3|m4a|aac)$/i.test(lower)) {
    return true;
  }
  return false;
}

/** True when Modal/ffmpeg decode is needed before reliable xAI STT (e.g. H.264-in-WebM voiceovers). */
export async function applyVoiceStage1ToWav(
  wavBytes: Buffer,
  options: RunAudioExtractOptions & {
    noiseProfileWindow?: [number, number];
  },
): Promise<Buffer | undefined> {
  if (!(await commandExists("ffmpeg"))) return undefined;
  const stage1 = await resolveStage1Filter(options, options.noiseProfileWindow);
  if (!stage1) return wavBytes;
  const work = await mkdtemp(join(tmpdir(), "cntnt-stage1-"));
  try {
    const inputPath = join(work, "in.wav");
    const outputPath = join(work, "out_48k.wav");
    await writeFile(inputPath, wavBytes);
    await execFile("ffmpeg", [
      "-y",
      "-i",
      inputPath,
      "-af",
      stage1,
      "-ac",
      "1",
      "-ar",
      "48000",
      "-c:a",
      "pcm_f32le",
      "-sample_fmt",
      "flt",
      outputPath,
    ]);
    return await readFile(outputPath);
  } catch {
    return wavBytes;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function resolveStage1Filter(
  options: RunAudioExtractOptions,
  noiseProfileWindow?: [number, number],
): Promise<string | undefined> {
  const preset = resolveHouseAudioPreset(options.houseAudioPresetEnv);
  if (preset !== "soshl_house_voice_v2") return undefined;
  const modelsDir =
    options.rnnoiseModelsDir?.trim() ||
    process.env.CNTNT_RNNOISE_MODELS_DIR?.trim() ||
    DEFAULT_RNNOISE_MODELS_DIR;
  if (!(await houseVoiceStage1Available(modelsDir))) return undefined;
  const takeId = options.takeId ?? "main";
  const variant = houseVoiceTakeVariant(takeId);
  return buildHouseVoiceStage1Filter(variant, modelsDir, noiseProfileWindow);
}

export function voiceContainerNeedsDecode(
  bytes: Buffer,
  mime?: string,
  filename?: string,
): boolean {
  if (!bytes.length) {
    return voiceMetaNeedsDecode(mime, filename);
  }
  if (isRiffWavBytes(bytes)) return false;
  if (voiceMetaNeedsDecode(mime, filename)) return true;
  return true;
}

function isRiffWav(bytes: Buffer): boolean {
  return isRiffWavBytes(bytes);
}

/**
 * Lightweight mono WAV for xAI STT when ffmpeg is on PATH (local / worker).
 * Skips RNNoise stage-1 — transcription only needs intelligible speech bytes.
 */
export async function extractWavForStt(
  inputBytes: Buffer,
  inputName: string,
): Promise<Buffer | undefined> {
  if (!inputBytes.length || isRiffWav(inputBytes)) {
    return inputBytes.length ? inputBytes : undefined;
  }
  if (!(await commandExists("ffmpeg"))) {
    return undefined;
  }

  const work = await mkdtemp(join(tmpdir(), "cntnt-stt-"));
  try {
    const safeName = inputName.replace(/[^\w.-]+/g, "_") || "input.bin";
    const inputPath = join(work, safeName);
    const outputPath = join(work, "stt_16k.wav");
    await writeFile(inputPath, inputBytes);
    await execFile("ffmpeg", [
      "-y",
      "-i",
      inputPath,
      "-vn",
      "-ac",
      "1",
      "-ar",
      "16000",
      outputPath,
    ]);
    return await readFile(outputPath);
  } catch {
    return undefined;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}