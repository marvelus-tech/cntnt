import {
  coerceModalMediaProbe,
  houseBrandColors,
  houseGradeHints,
  houseWhooshCutTimes,
  parseEditRecipe,
  parseHouseReelProject,
  type EditRecipe,
  type HouseReelProject,
  phraseOutputSpans,
  type PhraseEdl,
} from "@cntnt/edit-recipe";
import {
  DEFAULT_RNNOISE_MODELS_DIR,
  houseVoiceStage1Available,
  houseVoiceTakeVariant,
  resolveHouseAudioPreset,
} from "@cntnt/render-core";
import type { HouseVoiceAudioProcessReport } from "@cntnt/render-core";
import { assertRealTranscripts } from "./analyzeBlocked.js";
import {
  attachManifestToRecipe,
  buildPrepareRunManifest,
} from "../qa/runManifest.js";
import { buildToolVersionsForManifest } from "../qa/toolVersions.js";
import {
  applyVoiceStage1ToWav,
  runAudioExtract,
  voiceContainerNeedsDecode,
} from "./audioExtract.js";
import { probeMediaMetadata } from "./mediaIngest.js";
import { isBrowserSuppliedSttWav } from "./sttWav.js";
import { fetchStudioBlobBytes } from "./fetchStudioBlobBytes.js";
import { applyHouseVoiceAudioReports } from "./houseVoiceAudioReports.js";
import { applyHouseVoiceAssemblyReport } from "./houseVoiceAssembly.js";
import { buildCutListFromPhrases, type CutListRow } from "./cutList.js";
import {
  planAudioExtract,
  type MediaIngestPlan,
  type MediaProbeResult,
} from "./mediaIngest.js";
import { runLocalFfprobe } from "./ffprobeRun.js";
import {
  detectQuietStretches,
  pickStage1NoiseProfileWindow,
} from "./quietStretches.js";
import { attachHouseReviewArtifacts } from "./houseReviewArtifacts.js";
import { mergeHouseProjectIntoRecipe } from "./mergeHouseRecipe.js";
import { finalizeStoryboardShots } from "./finalizeStoryboardShots.js";
import { buildOutputStoryboard, inferClipKindFromName } from "./storyboardTimeline.js";
import { enrichVoiceMediaProbe } from "./voiceProbeDuration.js";
import { computeEnergyRegionsAdaptive } from "./energyRegions.js";
import {
  buildPhrasesFromEnergyTranscript,
  buildPhrasesFromTranscript,
} from "./phrasesFromTranscript.js";
import { decodeMonoWavToFloat32 } from "./wavSamples.js";
import {
  createTranscribeProvider,
  TranscribeFailedError,
  transcribeVoiceTake,
  type TranscribeProvider,
  type TranscribeResult,
  type TranscribeAudioReader,
} from "./transcribe.js";
import { analyzeStyleFlavor } from "./visionIngest.js";
import {
  buildCaptionPlan,
  cleanWordsByTake,
  refineEndCard,
} from "./buildCaptionPlan.js";
import {
  cappedRecipeDurationSec,
  trimPhrasesToTargetReelDuration,
} from "./trimPhraseEdl.js";

const AUDIO_EXT = /\.(m4a|wav|mp3|aac)$/i;
const VIDEO_EXT = /\.(mov|mp4|m4v|webm|mkv)$/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif)$/i;

function outputTimelineSecFromPhrases(phrases: PhraseEdl[]): number {
  if (phrases.length === 0) return 0;
  const spans = phraseOutputSpans(phrases);
  const last = phrases[phrases.length - 1]!;
  return spans[spans.length - 1]!.outEnd + last.gapAfter;
}

export interface HousePrepareAsset {
  name: string;
  mime: string;
  /** Base64 audio/video bytes for ingest + xAI transcribe (small Studio uploads). */
  base64?: string;
  /** Client-uploaded source on Vercel Blob (large video/audio). */
  blobUrl?: string;
  /** Browser-encoded 16 kHz mono WAV for xAI STT (inline). */
  sttWavBase64?: string;
  /** Browser-encoded STT WAV on Blob (large voice uploads). */
  sttWavBlobUrl?: string;
  contentLength?: number;
  /**
   * Resolved media bytes on the server (from base64 or blob fetch).
   * Not accepted from untrusted JSON clients; set in API route only.
   */
  rawBytes?: Buffer;
}

export interface PrepareHouseBrand {
  name: string;
  handle?: string;
  logo?: string;
}

export interface PrepareHouseReelInput {
  assets: HousePrepareAsset[];
  brand?: PrepareHouseBrand;
  vocabularyHint?: string;
  /** Existing recipe to merge houseProject into. */
  recipe?: EditRecipe;
  projectId?: string;
}

export interface AssetIngestRow {
  name: string;
  role: "voice" | "clip" | "still";
  probe: MediaProbeResult;
  extractPlan?: MediaIngestPlan;
}

export interface PrepareHouseReelResult {
  houseProject: HouseReelProject;
  cutList: CutListRow[];
  recipe: EditRecipe;
  ingest: AssetIngestRow[];
  transcribe: TranscribeResult[];
  stubPipeline: boolean;
  /** True when phrase EDL was shortened to MAX_EXPORT_SECONDS. */
  reelTrimmedToTarget?: boolean;
}

export interface PrepareHouseReelOptions {
  xaiApiKey?: string;
  transcribeProvider?: TranscribeProvider;
  /** Upload 48 kHz WAV to blob; return public URL for houseProject voice row. */
  uploadExtractedWav?: (
    takeId: string,
    wavBytes: Buffer,
  ) => Promise<string | undefined>;
  /** ffprobe via Modal when Vercel has no local ffprobe. */
  modalMediaProbe?: (input: {
    inputBytes: Buffer;
    inputUrl?: string;
    filename: string;
    logicalPath: string;
  }) => Promise<MediaProbeResult | undefined>;
  /** Modal ffmpeg when local extract returns planned (Vercel serverless). */
  modalAudioExtract?: (input: {
    takeId: string;
    inputBytes: Buffer;
    /** Studio blob URL when voice was direct-uploaded (Modal can fetch). */
    inputUrl?: string;
    filename: string;
  }) => Promise<
    | Buffer
    | {
        wavBytes: Buffer;
        quietStretches?: Array<[number, number]>;
      }
    | undefined
  >;
  /** Vercel prepare logging for Modal extract attempts/skips (no secrets). */
  logModalExtract?: (message: string) => void;
  tryFfmpegExtract?: boolean;
  /** Process env for `SOSHL_HOUSE_AUDIO_PRESET` (defaults to v2). */
  env?: NodeJS.ProcessEnv;
  rnnoiseModelsDir?: string;
  /** When Modal stages 2–3 ran, attach per-take reports (API may return in prepare response). */
  audioReports?: HouseVoiceAudioProcessReport[];
  audioAssembly?: import("@cntnt/render-core").HouseVoiceAssemblyReport;
}

/** Match Studio `isAudioSource` / `isVideoSource` so voiceover WebM is never a clip. */
function classifyAsset(asset: HousePrepareAsset): "voice" | "clip" | "still" | "skip" {
  const lower = asset.name.toLowerCase();
  if (asset.mime.startsWith("image/") || IMAGE_EXT.test(lower)) return "still";
  if (
    asset.mime.startsWith("audio/") ||
    /^voiceover-/i.test(asset.name) ||
    AUDIO_EXT.test(lower)
  ) {
    return "voice";
  }
  if (asset.mime.startsWith("video/") || VIDEO_EXT.test(lower)) return "clip";
  return "skip";
}

function mediaProbeForSource(probe: MediaProbeResult): Omit<MediaProbeResult, "path"> {
  const { path, ...rest } = probe;
  void path;
  return coerceModalMediaProbe(rest as Record<string, unknown>) as Omit<
    MediaProbeResult,
    "path"
  >;
}

async function resolveAssetProbe(
  logicalPath: string,
  bytes: Buffer | undefined,
  inputUrl: string | undefined,
  assetName: string,
  options: PrepareHouseReelOptions,
): Promise<MediaProbeResult> {
  if (bytes?.length) {
    const local = await runLocalFfprobe(bytes, logicalPath);
    if (local?.probeSource === "ffprobe") return local;
    if (options.modalMediaProbe) {
      const modal = await options.modalMediaProbe({
        inputBytes: bytes,
        inputUrl,
        filename: assetName,
        logicalPath,
      });
      if (modal?.probeSource === "ffprobe") return modal;
    }
    if (local) return local;
  } else if (inputUrl?.startsWith("https://") && options.modalMediaProbe) {
    const modal = await options.modalMediaProbe({
      inputBytes: Buffer.alloc(0),
      inputUrl,
      filename: assetName,
      logicalPath,
    });
    if (modal) return modal;
  }
  return probeMediaMetadata(logicalPath);
}

function logicalPath(name: string, role: AssetIngestRow["role"], index: number): string {
  const base = name.replace(/^.*\//, "");
  if (role === "voice") {
    return index === 0 ? `voice/${base}` : `voice/${index === 1 ? "outro" : `take_${index}`}_${base}`;
  }
  if (role === "clip") {
    const hook = /hook|intro|open/i.test(base);
    return `broll/${hook ? "hook" : `clip_${index}`}_${base}`;
  }
  return `stills/${base}`;
}

function defaultRecipeBase(
  brand: PrepareHouseBrand,
  durationSec: number,
  env: NodeJS.ProcessEnv = process.env,
): EditRecipe {
  return parseEditRecipe({
    schemaVersion: "1.0.0",
    title: "House reel draft",
    exportPreset: "instagram_reel_1080x1920",
    fps: 30,
    durationSec,
    width: 1080,
    height: 1920,
    stylePackId: "soshl-house-default",
    renderPreset: "soshl-house",
    visual: {
      preset: "soshl-house",
      grade: { ...houseGradeHints },
    },
    textLayers: [
      {
        id: "hook-kinetic",
        composition: "HouseKineticCaption",
        zIndex: 10,
        startSec: 0,
        endSec: Math.min(4.5, durationSec),
        behindSubject: false,
        props: {
          words: [
            { text: brand.name, kind: "serif" },
            { text: "reel", kind: "sans" },
            { text: "draft", kind: "punch" },
          ],
          color: houseBrandColors.text,
          accentColor: houseBrandColors.accent,
          baseFontSize: 120,
          appearSec: 0.16,
        },
      },
      {
        id: "end-card",
        composition: "EndCard",
        zIndex: 20,
        startSec: Math.max(durationSec - 2, 0),
        endSec: durationSec,
        behindSubject: false,
        props: {
          brandName: brand.name,
          handle: brand.handle,
          logo: brand.logo,
          textColor: houseBrandColors.text,
          accentColor: houseBrandColors.accent,
          inkColor: houseBrandColors.ink,
        },
      },
    ],
    audio: { preset: resolveHouseAudioPreset(env) },
  });
}

export { mergeHouseProjectIntoRecipe } from "./mergeHouseRecipe.js";

export async function prepareHouseReel(
  input: PrepareHouseReelInput,
  options: PrepareHouseReelOptions = {},
): Promise<PrepareHouseReelResult> {
  const explicitBrand = Boolean(input.brand);
  const brand: PrepareHouseBrand = input.brand ?? {
    name: "R33L",
  };

  const voice: HouseReelProject["sources"]["voice"] = [];
  const clips: HouseReelProject["sources"]["clips"] = [];
  const stills: HouseReelProject["sources"]["stills"] = [];
  const ingest: AssetIngestRow[] = [];
  const transcribe: TranscribeResult[] = [];
  const audioBytesByPath = new Map<string, Buffer>();
  const mimeByPath = new Map<string, string>();
  const sourceUrlByPath = new Map<string, string>();
  let voiceIndex = 0;
  let clipIndex = 0;
  const env = options.env ?? process.env;
  const houseAudioPreset = resolveHouseAudioPreset(env);
  const modelsDir =
    options.rnnoiseModelsDir?.trim() ||
    env.CNTNT_RNNOISE_MODELS_DIR?.trim() ||
    DEFAULT_RNNOISE_MODELS_DIR;
  const stage1Enabled =
    houseAudioPreset === "soshl_house_voice_v2" &&
    options.tryFfmpegExtract !== false &&
    (await houseVoiceStage1Available(modelsDir));

  const hasDedicatedAudio = input.assets.some(
    (asset) => classifyAsset(asset) === "voice",
  );
  let promotedFirstVideoAsVoice = false;
  const modalQuietByTake = new Map<string, Array<[number, number]>>();
  const modalStage1ByTake = new Set<string>();

  for (const asset of input.assets) {
    let role = classifyAsset(asset);
    if (
      !hasDedicatedAudio &&
      !promotedFirstVideoAsVoice &&
      role === "clip"
    ) {
      role = "voice";
      promotedFirstVideoAsVoice = true;
    }
    if (role === "skip") continue;
    const path = logicalPath(asset.name, role, role === "voice" ? voiceIndex : clipIndex);
    if (asset.mime?.trim()) {
      mimeByPath.set(path, asset.mime.trim());
    }
    const blobUrl = asset.blobUrl?.trim();
    if (blobUrl?.startsWith("https://")) {
      sourceUrlByPath.set(path, blobUrl);
    }
    let extractPlan: MediaIngestPlan | undefined;
    const raw =
      asset.rawBytes ??
      (asset.base64
        ? (() => {
            try {
              return Buffer.from(asset.base64, "base64");
            } catch {
              return undefined;
            }
          })()
        : undefined);
    if (raw) {
      audioBytesByPath.set(path, raw);
    }
    let probeBytes = raw;
    if (!probeBytes?.length && blobUrl?.startsWith("https://")) {
      try {
        const fetched = await fetchStudioBlobBytes(blobUrl, {
          name: asset.name,
          contentLength: asset.contentLength,
        });
        if (fetched?.length) {
          probeBytes = fetched;
          if (!raw) audioBytesByPath.set(path, fetched);
        }
      } catch {
        /* probe may use Modal inputUrl */
      }
    }
    const probe = await resolveAssetProbe(
      path,
      probeBytes,
      blobUrl,
      asset.name,
      options,
    );

    if (role === "voice") {
      const takeId = voiceIndex === 0 ? "main" : voiceIndex === 1 ? "outro" : `take_${voiceIndex}`;
      const wavTarget = `/tmp/${takeId}_48k.wav`;
      const sttWavTarget = `/tmp/${takeId}_stt_16k.wav`;
      let hasClientSttWav = false;
      const inlineStt = asset.sttWavBase64?.trim();
      if (inlineStt) {
        try {
          const clientWav = Buffer.from(inlineStt, "base64");
          if (clientWav.length && isBrowserSuppliedSttWav(clientWav)) {
            audioBytesByPath.set(sttWavTarget, clientWav);
            hasClientSttWav = true;
            options.logModalExtract?.(
              `takeId=${takeId} path=browser-stt-wav source=inline bytes=${clientWav.length}`,
            );
          }
        } catch {
          /* ignore invalid base64 */
        }
      }
      const sttBlob = asset.sttWavBlobUrl?.trim();
      if (!hasClientSttWav && sttBlob?.startsWith("https://")) {
        try {
          const fetched = await fetchStudioBlobBytes(sttBlob, {
            name: `${asset.name}.stt.wav`,
          });
          if (fetched?.length && isBrowserSuppliedSttWav(fetched)) {
            audioBytesByPath.set(sttWavTarget, fetched);
            hasClientSttWav = true;
            options.logModalExtract?.(
              `takeId=${takeId} path=browser-stt-wav source=blob bytes=${fetched.length}`,
            );
          }
        } catch (e) {
          options.logModalExtract?.(
            `takeId=${takeId} browser-stt-wav blob fetch failed (${
              e instanceof Error ? e.message : "unknown"
            })`,
          );
        }
      }
      extractPlan = planAudioExtract(path, wavTarget, {
        audioFilter: undefined,
      });
      let inputBytes = audioBytesByPath.get(path);
      const trustedBlobUrl = asset.blobUrl?.trim().startsWith("https://")
        ? asset.blobUrl.trim()
        : undefined;

      const loadVoiceBytesFromBlob = async (): Promise<Buffer | undefined> => {
        if (inputBytes?.length) return inputBytes;
        if (!trustedBlobUrl) return undefined;
        try {
          const fetched = await fetchStudioBlobBytes(trustedBlobUrl, {
            name: asset.name,
            contentLength: asset.contentLength,
          });
          if (fetched?.length) {
            inputBytes = fetched;
            audioBytesByPath.set(path, fetched);
          }
        } catch (e) {
          options.logModalExtract?.(
            `takeId=${takeId} skipped: blob fetch failed (${
              e instanceof Error ? e.message : "unknown"
            })`,
          );
        }
        return inputBytes;
      };

      let extractWavUrl: string | undefined;
      let extractStatus: "planned" | "ready" | "queued" | "stub" | undefined;
      let modalExtractAttempted = false;

      const needsDecodeFromMeta = voiceContainerNeedsDecode(
        Buffer.alloc(0),
        asset.mime,
        asset.name,
      );
      if (
        extractPlan &&
        !hasClientSttWav &&
        !inputBytes?.length &&
        trustedBlobUrl &&
        needsDecodeFromMeta &&
        options.modalAudioExtract
      ) {
        extractStatus = "planned";
        await loadVoiceBytesFromBlob();
        options.logModalExtract?.(
          `takeId=${takeId} attempting source=${
            inputBytes?.length ? "blobBytes" : "blobUrl"
          } ffmpeg=planned`,
        );
        modalExtractAttempted = true;
        const modalOut = await options.modalAudioExtract({
          takeId,
          inputBytes: inputBytes ?? Buffer.alloc(0),
          inputUrl: trustedBlobUrl,
          filename: asset.name,
        });
        const modalWav = Buffer.isBuffer(modalOut)
          ? modalOut
          : modalOut?.wavBytes;
        if (modalOut && !Buffer.isBuffer(modalOut) && modalOut.quietStretches?.length) {
          modalQuietByTake.set(takeId, modalOut.quietStretches);
          modalStage1ByTake.add(takeId);
        }
        if (modalWav?.length) {
          audioBytesByPath.set(wavTarget, modalWav);
          extractStatus = "ready";
          extractWavUrl = await options.uploadExtractedWav?.(takeId, modalWav);
        }
      }

      const hasExtractedWav = () => audioBytesByPath.has(wavTarget);

      if (!inputBytes?.length && extractPlan && !hasExtractedWav()) {
        await loadVoiceBytesFromBlob();
      }

      if (inputBytes?.length && extractPlan && !hasExtractedWav()) {
        const needsDecode = voiceContainerNeedsDecode(
          inputBytes,
          asset.mime,
          asset.name,
        );
        const extracted = await runAudioExtract(
          extractPlan,
          inputBytes,
          asset.name,
          {
            tryFfmpeg: options.tryFfmpegExtract !== false,
            plainExtract: stage1Enabled,
            takeId,
            rnnoiseModelsDir: modelsDir,
            houseAudioPresetEnv: env,
          },
        );
        if (extracted.status === "ready" && extracted.wavBytes) {
          audioBytesByPath.set(wavTarget, extracted.wavBytes);
          extractStatus = "ready";
          extractWavUrl = await options.uploadExtractedWav?.(
            takeId,
            extracted.wavBytes,
          );
        } else {
          extractStatus = extracted.status === "stub" ? "stub" : "planned";
          if (!needsDecode) {
            options.logModalExtract?.(
              `takeId=${takeId} skipped: source already PCM/WAV container`,
            );
            if (!audioBytesByPath.has(wavTarget)) {
              audioBytesByPath.set(wavTarget, inputBytes);
            }
          } else if (!options.modalAudioExtract) {
            options.logModalExtract?.(
              `takeId=${takeId} skipped: modalAudioExtract not wired`,
            );
            if (!audioBytesByPath.has(wavTarget)) {
              audioBytesByPath.set(wavTarget, inputBytes);
            }
          } else if (hasClientSttWav) {
            options.logModalExtract?.(
              `takeId=${takeId} skipped: Modal fallback (browser STT WAV present)`,
            );
            if (!audioBytesByPath.has(wavTarget)) {
              const stt = audioBytesByPath.get(sttWavTarget);
              if (stt?.length) {
                audioBytesByPath.set(wavTarget, stt);
              } else {
                audioBytesByPath.set(wavTarget, inputBytes);
              }
            }
          } else if (modalExtractAttempted) {
            options.logModalExtract?.(
              `takeId=${takeId} skipped: Modal already attempted for blob voice`,
            );
            if (!audioBytesByPath.has(wavTarget)) {
              audioBytesByPath.set(wavTarget, inputBytes);
            }
          } else {
            options.logModalExtract?.(
              `takeId=${takeId} attempting Modal fallback ffmpeg=${extracted.status}`,
            );
            modalExtractAttempted = true;
            const modalOut = await options.modalAudioExtract({
              takeId,
              inputBytes,
              inputUrl: trustedBlobUrl,
              filename: asset.name,
            });
            const modalWav = Buffer.isBuffer(modalOut)
              ? modalOut
              : modalOut?.wavBytes;
            if (modalOut && !Buffer.isBuffer(modalOut) && modalOut.quietStretches?.length) {
              modalQuietByTake.set(takeId, modalOut.quietStretches);
              modalStage1ByTake.add(takeId);
            }
            if (modalWav?.length) {
              audioBytesByPath.set(wavTarget, modalWav);
              extractStatus = "ready";
              extractWavUrl = await options.uploadExtractedWav?.(
                takeId,
                modalWav,
              );
            } else if (!audioBytesByPath.has(wavTarget)) {
              audioBytesByPath.set(wavTarget, inputBytes);
            }
          }
        }
      } else if (extractPlan && !inputBytes?.length && !hasExtractedWav()) {
        extractStatus = "planned";
        options.logModalExtract?.(
          `takeId=${takeId} skipped: no voice bytes (inline or blob)`,
        );
      }

      let quietStretches = modalQuietByTake.get(takeId);
      const wavBuf = audioBytesByPath.get(wavTarget);
      if (!quietStretches?.length && wavBuf?.length) {
        try {
          const decoded = decodeMonoWavToFloat32(wavBuf);
          if (decoded?.samples?.length) {
            quietStretches = detectQuietStretches(
              decoded.samples,
              decoded.sampleRate || 48_000,
            );
          }
        } catch {
          quietStretches = undefined;
        }
      }
      if (
        wavBuf?.length &&
        stage1Enabled &&
        !modalStage1ByTake.has(takeId) &&
        quietStretches?.length
      ) {
        const noiseWindow = pickStage1NoiseProfileWindow(
          quietStretches,
          houseVoiceTakeVariant(takeId),
        );
        if (noiseWindow) {
          const staged = await applyVoiceStage1ToWav(wavBuf, {
            takeId,
            rnnoiseModelsDir: modelsDir,
            houseAudioPresetEnv: env,
            noiseProfileWindow: noiseWindow,
          });
          if (staged?.length) {
            audioBytesByPath.set(wavTarget, staged);
            extractWavUrl = await options.uploadExtractedWav?.(takeId, staged);
          }
        }
      }

      const voiceWavForProbe =
        audioBytesByPath.get(wavTarget) ?? audioBytesByPath.get(path);
      voice.push({
        id: takeId,
        file: path,
        gainDb: takeId === "main" ? 8 : 10,
        mediaProbe: mediaProbeForSource(
          enrichVoiceMediaProbe(probe, voiceWavForProbe),
        ),
        quietStretches,
        quiet: quietStretches?.length
          ? pickStage1NoiseProfileWindow(
              quietStretches,
              houseVoiceTakeVariant(takeId),
            )
          : undefined,
        extractWavUrl,
        extractStatus,
      });
      voiceIndex++;
    } else if (role === "clip") {
      const id = clipIndex === 0 && /hook/i.test(path) ? "C_hook" : `C${clipIndex + 1}`;
      clips.push({
        id,
        file: path,
        kind: inferClipKindFromName(path),
        mediaProbe: mediaProbeForSource(probe),
      });
      clipIndex++;
    } else {
      stills.push({ id: `S${stills.length + 1}`, file: path });
    }
    ingest.push({ name: asset.name, role, probe, extractPlan });
  }

  if (voice.length === 0) {
    throw new Error("Add at least one voice or audio clip (.m4a, .wav, .mp3) or video with audio");
  }

  const readAudio: TranscribeAudioReader = async (req) => {
    if (req.sttWavPath) {
      const stt = audioBytesByPath.get(req.sttWavPath);
      if (stt?.length) return stt;
    }
    const atWav = audioBytesByPath.get(req.wavPath);
    if (atWav?.length) return atWav;
    if (req.sourceFile) {
      const atSource = audioBytesByPath.get(req.sourceFile);
      if (atSource?.length) return atSource;
    }
    return undefined;
  };

  const provider =
    options.transcribeProvider ??
    createTranscribeProvider({
      xaiApiKey: options.xaiApiKey,
      readAudio,
    });

  const phrases: PhraseEdl[] = [];
  for (const v of voice) {
    const row = ingest.find(
      (r) => r.role === "voice" && r.probe.path === v.file,
    );
    const wavPath =
      row?.extractPlan?.audioExtractTarget ?? `/tmp/${v.id}_48k.wav`;
    if (!audioBytesByPath.has(wavPath)) {
      const raw = audioBytesByPath.get(v.file);
      if (raw) audioBytesByPath.set(wavPath, raw);
    }
    const sttPath = `/tmp/${v.id}_stt_16k.wav`;
    const hasStt = audioBytesByPath.has(sttPath);
    let result: TranscribeResult;
    try {
      result = await transcribeVoiceTake(
        {
          takeId: v.id,
          wavPath,
          sttWavPath: hasStt ? sttPath : undefined,
          sourceFile: v.file,
          sourceMime: mimeByPath.get(v.file),
          sourceUrl: sourceUrlByPath.get(v.file),
          extractWavUrl: v.extractWavUrl,
          vocabularyHint: input.vocabularyHint,
          vadFilter: true,
        },
        provider,
      );
    } catch (e) {
      if (e instanceof TranscribeFailedError) {
        transcribe.push({
          takeId: v.id,
          model: e.code,
          language: "en",
          stub: true,
          words: [],
        });
        assertRealTranscripts(transcribe);
      }
      throw e;
    }
    transcribe.push(result);
    assertRealTranscripts(transcribe);
    const wavBytes = audioBytesByPath.get(wavPath);
    const mono = wavBytes ? decodeMonoWavToFloat32(wavBytes) : undefined;
    const regions = mono
      ? computeEnergyRegionsAdaptive(mono.samples, mono.sampleRate)
      : undefined;
    const energyRegions =
      regions && regions.length > 0 ? regions : undefined;
    const takePhrases = energyRegions
      ? buildPhrasesFromEnergyTranscript(result.words, energyRegions, {
          takeId: v.id,
          hookPhraseCount: v.id === "main" ? 3 : 0,
        })
      : buildPhrasesFromTranscript(result.words, {
          takeId: v.id,
          hookPhraseCount: v.id === "main" ? 3 : 0,
        });
    if (v.id === "outro") {
      for (const p of takePhrases) {
        phrases.push({ ...p, kind: "outro" });
      }
    } else {
      phrases.push(...takePhrases);
    }
  }

  if (phrases.length === 0) {
    throw new Error("Transcription produced no phrases. Check audio levels and try again.");
  }

  const trimResult = trimPhrasesToTargetReelDuration(phrases);
  const trimmedPhrases = trimResult.phrases;

  const rawStoryboard =
    clips.length > 0
      ? buildOutputStoryboard(trimmedPhrases, clips, stills)
      : { shots: [] as HouseReelProject["shots"] };
  const hookClip =
    clips.find((c) => c.kind === "hook") ?? clips[0];
  const storyboard = {
    ...rawStoryboard,
    shots: finalizeStoryboardShots(
      rawStoryboard.shots,
      clips,
      outputTimelineSecFromPhrases(trimmedPhrases),
      rawStoryboard.endCard,
      hookClip,
    ),
  };

  let styleFlavor = "soshl-house-default";
  let styleFlavorSource: HouseReelProject["styleFlavorSource"] = explicitBrand
    ? "user-brand-kit"
    : "heuristic-placeholder";
  let styleFlavorNotes: string | undefined;

  if (!explicitBrand) {
    const reference = input.assets.find((asset) => {
      const role = classifyAsset(asset);
      return role === "still" || asset.mime.startsWith("image/");
    });
    if (reference) {
      let refBytes: Uint8Array | undefined;
      if (reference.base64) {
        try {
          refBytes = Uint8Array.from(Buffer.from(reference.base64, "base64"));
        } catch {
          refBytes = undefined;
        }
      }
      const flavor = await analyzeStyleFlavor(
        {
          fileName: reference.name,
          mime: reference.mime,
          bytes: refBytes,
        },
        { xaiApiKey: options.xaiApiKey },
      );
      styleFlavor = flavor.styleFlavor;
      styleFlavorSource = flavor.source;
      styleFlavorNotes = flavor.notes;
    }
  }

  const wordsByTake = cleanWordsByTake(transcribe);
  const captions = buildCaptionPlan({
    phrases: trimmedPhrases,
    shots: storyboard.shots,
    wordsByTake,
  });
  const endCard = refineEndCard(trimmedPhrases, storyboard.endCard);

  let houseProject = parseHouseReelProject({
    schemaVersion: "1.0.0",
    id: input.projectId ?? `house_${Date.now()}`,
    styleFlavor,
    styleFlavorSource,
    styleFlavorNotes,
    brand: {
      name: brand.name,
      handle: brand.handle,
      logo: brand.logo,
      textColor: houseBrandColors.text,
      accent: houseBrandColors.accent,
      ink: houseBrandColors.ink,
      fontMain: "Inter Black",
      fontContrast: "Instrument Serif Italic",
    },
    sources: { voice, clips, stills },
    phrases: trimmedPhrases,
    shots: storyboard.shots,
    hook: storyboard.hook,
    endCard,
    captions,
    whooshEnabled: true,
    sfx: { whoosh: true, cuts: houseWhooshCutTimes(trimmedPhrases) },
    cutListApproved: false,
    exportProfile: { tier: "master" },
  });

  if (options.audioReports?.length) {
    houseProject = applyHouseVoiceAudioReports(houseProject, options.audioReports);
  }
  if (options.audioAssembly) {
    houseProject = applyHouseVoiceAssemblyReport(
      houseProject,
      options.audioAssembly,
    );
  }

  const cutList = buildCutListFromPhrases(houseProject.phrases);
  const baseRecipe =
    input.recipe ??
    defaultRecipeBase(brand, cappedRecipeDurationSec(trimmedPhrases), env);
  let recipe = mergeHouseProjectIntoRecipe(baseRecipe, houseProject, {
    clipSourceUrls: sourceUrlByPath,
  });
  houseProject = attachHouseReviewArtifacts(houseProject, {
    width: recipe.width,
    height: recipe.height,
    fps: recipe.fps,
    durationSec: recipe.durationSec,
  });
  recipe = mergeHouseProjectIntoRecipe(recipe, houseProject, {
    clipSourceUrls: sourceUrlByPath,
  });
  const stubPipeline = transcribe.every((t) => t.stub);

  const pipelineRunManifest = {
    ...buildPrepareRunManifest(
      { ingest, transcribe, houseProject, stubPipeline },
      input.vocabularyHint,
    ),
    toolVersions: buildToolVersionsForManifest(),
  };
  recipe = attachManifestToRecipe(recipe, pipelineRunManifest);

  return {
    houseProject,
    cutList,
    recipe,
    ingest,
    transcribe,
    stubPipeline,
    reelTrimmedToTarget: trimResult.trimmed,
  };
}