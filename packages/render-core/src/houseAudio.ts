import { join } from "node:path";

/** RNNoise weights used by reference §8.1 (`arnndn`). */
export const HOUSE_RNNOISE_MODEL_FILES = {
  bd: "bd.rnnn",
  sh: "sh.rnnn",
} as const;

export const DEFAULT_RNNOISE_MODELS_DIR = "/opt/cntnt/rnnoise-models";

export const HOUSE_AUDIO_PRESETS = [
  "soshl_house_voice_v1",
  "soshl_house_voice_v2",
] as const;

export type HouseAudioPreset = (typeof HOUSE_AUDIO_PRESETS)[number];

export type HouseVoiceTakeVariant = "main" | "outro";

/** Stage 1 quiet-stretch windows for `asendcmd` + `afftdn` (reference §8.1). */
export const HOUSE_VOICE_STAGE1_WINDOWS: Record<
  HouseVoiceTakeVariant,
  {
    gainDb: number;
    noiseStartSec: string;
    noiseEndSec: string;
    afftdnNr: number;
  }
> = {
  main: { gainDb: 8, noiseStartSec: "0.15", noiseEndSec: "1.30", afftdnNr: 6 },
  outro: { gainDb: 10, noiseStartSec: "0.05", noiseEndSec: "0.60", afftdnNr: 8 },
};

/**
 * Roll back house prepare / mux to MVP chain: `SOSHL_HOUSE_AUDIO_PRESET=v1`.
 */
export function resolveHouseAudioPreset(
  env: NodeJS.ProcessEnv = process.env,
): HouseAudioPreset {
  const raw = env.SOSHL_HOUSE_AUDIO_PRESET?.trim().toLowerCase();
  if (raw === "v1" || raw === "soshl_house_voice_v1") {
    return "soshl_house_voice_v1";
  }
  return "soshl_house_voice_v2";
}

export function houseVoiceTakeVariant(takeId: string): HouseVoiceTakeVariant {
  return takeId === "outro" ? "outro" : "main";
}

function modelPath(modelsDir: string, file: string): string {
  return join(modelsDir, file).replace(/\\/g, "/");
}

/**
 * Reference §8.1 per-take chain: gain, dual highpass, RNNoise, timed afftdn profile.
 */
export function buildHouseVoiceStage1Filter(
  variant: HouseVoiceTakeVariant,
  modelsDir: string = DEFAULT_RNNOISE_MODELS_DIR,
  noiseProfileWindow?: [number, number],
): string {
  const cfg = HOUSE_VOICE_STAGE1_WINDOWS[variant];
  const bd = modelPath(modelsDir, HOUSE_RNNOISE_MODEL_FILES.bd);
  const sh = modelPath(modelsDir, HOUSE_RNNOISE_MODEL_FILES.sh);
  const hp = "highpass=f=80:poles=2,highpass=f=80:poles=2";
  const afftdn = `afftdn=nr=${cfg.afftdnNr}:nf=-55:tn=0:ad=0.5:gs=8`;
  const noiseStart =
    noiseProfileWindow != null
      ? noiseProfileWindow[0].toFixed(2)
      : cfg.noiseStartSec;
  const noiseEnd =
    noiseProfileWindow != null
      ? noiseProfileWindow[1].toFixed(2)
      : cfg.noiseEndSec;
  const asendcmd = `asendcmd=c='${noiseStart} afftdn sn start;${noiseEnd} afftdn sn stop'`;

  if (variant === "outro") {
    return [
      `volume=${cfg.gainDb}dB`,
      hp,
      `arnndn=m=${bd}:mix=1.0`,
      `arnndn=m=${sh}:mix=0.5`,
      asendcmd,
      afftdn,
    ].join(",");
  }

  return [
    `volume=${cfg.gainDb}dB`,
    hp,
    `arnndn=m=${bd}:mix=0.8`,
    asendcmd,
    afftdn,
  ].join(",");
}

/** Stage 3 per-take loudness target before `acompressor` (reference §8.3). */
export const HOUSE_VOICE_STAGE3_TARGET_LUFS = -20;

/** Stage 3 gentle compression (reference §8.3); applied on Modal after scipy de-ess + LUFS. */
export const HOUSE_VOICE_STAGE3_COMPRESSOR_FILTER =
  "acompressor=threshold=0.1:ratio=1.8:attack=12:release=180:knee=6:makeup=1";

/** Reference §8.6 loudness targets (integrated / true peak / LRA). */
export const HOUSE_VOICE_MASTER_LOUDNORM = {
  integratedLufs: -14,
  truePeakDb: -1.0,
  lra: 11,
} as const;

export const HOUSE_VOICE_V2_ALIMITER_FILTER =
  "alimiter=limit=0.891:attack=3:release=60:level=disabled";

/** Single-pass fallback for mux when Modal stage 6 did not run. */
export const HOUSE_VOICE_V2_MASTER_FILTER = `loudnorm=I=${HOUSE_VOICE_MASTER_LOUDNORM.integratedLufs}:TP=${HOUSE_VOICE_MASTER_LOUDNORM.truePeakDb.toFixed(1)}:LRA=${HOUSE_VOICE_MASTER_LOUDNORM.lra},${HOUSE_VOICE_V2_ALIMITER_FILTER}`;

export interface HouseVoiceLoudnormMeasure {
  measured_I: string;
  measured_TP: string;
  measured_LRA: string;
  measured_thresh: string;
  offset: string;
}

/** Second-pass ffmpeg `loudnorm` + limiter after measure pass (reference §8.6). */
export function buildHouseVoiceMasterTwoPassFilter(
  measured: HouseVoiceLoudnormMeasure,
): string {
  const { integratedLufs, truePeakDb, lra } = HOUSE_VOICE_MASTER_LOUDNORM;
  const loudnorm = [
    `loudnorm=I=${integratedLufs}:TP=${truePeakDb.toFixed(1)}:LRA=${lra}`,
    `measured_I=${measured.measured_I}`,
    `measured_TP=${measured.measured_TP}`,
    `measured_LRA=${measured.measured_LRA}`,
    `measured_thresh=${measured.measured_thresh}`,
    `offset=${measured.offset}`,
    "linear=true",
  ].join(":");
  return `${loudnorm},${HOUSE_VOICE_V2_ALIMITER_FILTER}`;
}

export const HOUSE_VOICE_MASTER_MEASURE_FILTER = `loudnorm=I=${HOUSE_VOICE_MASTER_LOUDNORM.integratedLufs}:TP=${HOUSE_VOICE_MASTER_LOUDNORM.truePeakDb.toFixed(1)}:LRA=${HOUSE_VOICE_MASTER_LOUDNORM.lra}:print_format=json`;

/** Modal / prepare pipeline report for stages 1–3. */
export interface HouseVoiceAudioProcessReport {
  takeId: string;
  stage1?: boolean;
  stage2?: boolean;
  stage3?: boolean;
  stage4?: boolean;
  stage5?: boolean;
  stage6?: boolean;
  outroBandErrorDb?: number;
  whooshCount?: number;
  masterIntegratedLufs?: number;
  masterTruePeakDb?: number;
  ebur128PeakDb?: number;
  ebur128Ok?: boolean;
  notes?: string[];
}

export interface HouseVoiceAssemblyReport {
  stage4?: boolean;
  stage5?: boolean;
  stage6?: boolean;
  durationSec?: number;
  whooshEnabled?: boolean;
  whooshCount?: number;
  masterIntegratedLufs?: number;
  masterTruePeakDb?: number;
  ebur128PeakDb?: number;
  ebur128Ok?: boolean;
  notes?: string[];
}

export function parseHouseVoiceAudioReports(
  payload: unknown,
): HouseVoiceAudioProcessReport[] {
  const reports = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object"
      ? (payload as { reports?: unknown }).reports
      : undefined;
  if (!Array.isArray(reports)) return [];
  return reports.filter(
    (r): r is HouseVoiceAudioProcessReport =>
      Boolean(r) && typeof r === "object" && typeof (r as HouseVoiceAudioProcessReport).takeId === "string",
  );
}

/** Env gate for Modal scipy stages (default on when not v1 rollback). */
export function houseAudioStages23Enabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (resolveHouseAudioPreset(env) !== "soshl_house_voice_v2") return false;
  const raw = env.HOUSE_AUDIO_STAGES_23?.trim().toLowerCase();
  return !(raw === "0" || raw === "false" || raw === "off");
}

export function parseHouseVoiceAssemblyReport(
  payload: unknown,
): HouseVoiceAssemblyReport | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  return payload as HouseVoiceAssemblyReport;
}

/** Env gate for Modal stage 4–5 assembly (default on for v2). */
export function houseAudioStages45Enabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (resolveHouseAudioPreset(env) !== "soshl_house_voice_v2") return false;
  const raw = env.HOUSE_AUDIO_STAGES_45?.trim().toLowerCase();
  return !(raw === "0" || raw === "false" || raw === "off");
}

/** Env gate for Modal stage 6 master loudnorm (default on for v2). */
export function houseAudioStages6Enabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (resolveHouseAudioPreset(env) !== "soshl_house_voice_v2") return false;
  const raw = env.HOUSE_AUDIO_STAGES_6?.trim().toLowerCase();
  return !(raw === "0" || raw === "false" || raw === "off");
}