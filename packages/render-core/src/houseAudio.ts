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
): string {
  const cfg = HOUSE_VOICE_STAGE1_WINDOWS[variant];
  const bd = modelPath(modelsDir, HOUSE_RNNOISE_MODEL_FILES.bd);
  const sh = modelPath(modelsDir, HOUSE_RNNOISE_MODEL_FILES.sh);
  const hp = "highpass=f=80:poles=2,highpass=f=80:poles=2";
  const afftdn = `afftdn=nr=${cfg.afftdnNr}:nf=-55:tn=0:ad=0.5:gs=8`;
  const asendcmd = `asendcmd=c='${cfg.noiseStartSec} afftdn sn start;${cfg.noiseEndSec} afftdn sn stop'`;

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

/** Master mux chain after assembly (reference §8.6 single-pass approximation). */
export const HOUSE_VOICE_V2_MASTER_FILTER =
  "loudnorm=I=-14:TP=-1.0:LRA=11,alimiter=limit=0.891:attack=3:release=60:level=disabled";