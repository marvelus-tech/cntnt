import type {
  EditRecipe,
  PhraseEdl,
  PipelineRunManifest,
  QaGates,
} from "@cntnt/edit-recipe";
import type { AssetIngestRow, PrepareHouseReelResult } from "../reel/prepareHouseReel.js";
import type { TranscribeResult } from "../reel/transcribe.js";
import { evaluateCaptionGate, transcriptTokens } from "./captionGate.js";
import { evaluateFrameSanityGate } from "./frameSanityGate.js";
import { evaluateVideoSpecGate } from "./ffprobeGate.js";
import { evaluateLoudnessGate } from "./loudnessGate.js";
import type { FfprobeFormat, LoudnessMeasurement } from "./types.js";
import { mergeQaResults } from "./mergeQa.js";

export function inferCutSource(phrases: PhraseEdl[]): PipelineRunManifest["cutSource"] {
  if (!phrases.length) return "unknown";
  let energy = 0;
  let fallback = 0;
  for (const p of phrases) {
    const hint = p.cutHint ?? "";
    if (/energy/i.test(hint)) energy += 1;
    else if (/word timing|fallback/i.test(hint)) fallback += 1;
  }
  if (energy > 0 && fallback > 0) return "mixed";
  if (energy > 0) return "energy";
  if (fallback > 0) return "word-timing";
  return "unknown";
}

export function summarizeExtractStatus(
  voiceRows: PrepareHouseReelResult["houseProject"]["sources"]["voice"],
): PipelineRunManifest["extractStatus"] {
  if (voiceRows.length === 1) {
    return voiceRows[0]?.extractStatus ?? "planned";
  }
  const map: Record<string, "planned" | "ready" | "queued" | "stub"> = {};
  for (const row of voiceRows) {
    map[row.id] = row.extractStatus ?? "planned";
  }
  return map;
}

export function buildPrepareRunManifest(
  prepared: Pick<
    PrepareHouseReelResult,
    "ingest" | "transcribe" | "houseProject" | "stubPipeline"
  >,
  vocabularyHint?: string,
): PipelineRunManifest {
  const { ingest, transcribe, houseProject } = prepared;
  const wordsByTake: Record<string, import("../reel/transcribe.js").TranscribeWord[]> =
    {};
  for (const t of transcribe) {
    wordsByTake[t.takeId] = t.words;
  }
  const captionGate = evaluateCaptionGate({
    captions: houseProject.captions,
    wordsByTake,
    vocabularyHint,
    phraseTexts: houseProject.phrases.map((p) => p.text),
  });

  const prepareQa: QaGates = {
    pass: !prepared.stubPipeline && captionGate.pass,
    failures: [
      ...(prepared.stubPipeline ? ["prepare: stubPipeline (no real STT)"] : []),
      ...captionGate.failures,
    ],
    checks: {
      stubPipeline: !prepared.stubPipeline,
      captions: captionGate.pass,
    },
  };

  return {
    schemaVersion: "1.0.0",
    updatedAt: new Date().toISOString(),
    probe: ingest.map((row) => probeRowSummary(row)),
    extractStatus: summarizeExtractStatus(houseProject.sources.voice),
    sttModel: transcribe.map((t) => t.model).join(", ") || undefined,
    cutSource: inferCutSource(houseProject.phrases),
    audioReport:
      houseProject.sources.voice.find((v) => v.audioProcess)?.audioProcess ??
      houseProject.audioAssembly ??
      undefined,
    renderStatus: "pending",
    qaGates: prepareQa,
  };
}

function probeRowSummary(row: AssetIngestRow): NonNullable<PipelineRunManifest["probe"]>[number] {
  return {
    path: row.probe.path,
    role: row.role,
    probeSource: row.probe.probeSource,
    codec: row.probe.codec,
    rotation: row.probe.rotation,
    fps: row.probe.fps,
    durationSec: row.probe.durationSec,
  };
}

export interface PostExportQaInput {
  ffprobe?: FfprobeFormat;
  loudness?: LoudnessMeasurement;
  frameVariance?: number;
  captions?: PrepareHouseReelResult["houseProject"]["captions"];
  wordsByTake?: Record<string, import("../reel/transcribe.js").TranscribeWord[]>;
  vocabularyHint?: string;
  phraseTexts?: string[];
}

export function runPostExportQa(input: PostExportQaInput): QaGates {
  const parts: Array<{ pass: boolean; failures: string[]; checks?: Record<string, boolean> }> =
    [];
  if (input.ffprobe) {
    const v = evaluateVideoSpecGate(input.ffprobe);
    parts.push({
      ...v,
      checks: { videoSpec: v.pass },
    });
  }
  if (input.loudness) {
    const l = evaluateLoudnessGate(input.loudness);
    parts.push({
      ...l,
      checks: { loudness: l.pass },
    });
  }
  if (input.frameVariance !== undefined) {
    const f = evaluateFrameSanityGate(input.frameVariance);
    parts.push({
      ...f,
      checks: { frameSanity: f.pass },
    });
  }
  if (input.captions && input.wordsByTake) {
    const c = evaluateCaptionGate({
      captions: input.captions,
      wordsByTake: input.wordsByTake,
      vocabularyHint: input.vocabularyHint,
      phraseTexts: input.phraseTexts,
    });
    parts.push({
      ...c,
      checks: { captions: c.pass },
    });
  }
  return mergeQaResults(parts);
}

export function attachManifestToRecipe(
  recipe: EditRecipe,
  manifest: PipelineRunManifest,
): EditRecipe {
  return {
    ...recipe,
    pipelineRunManifest: {
      ...recipe.pipelineRunManifest,
      ...manifest,
      schemaVersion: "1.0.0",
      updatedAt: new Date().toISOString(),
    },
  };
}

export function mergeRenderIntoManifest(
  existing: PipelineRunManifest | undefined,
  render: {
    renderStatus: PipelineRunManifest["renderStatus"];
    exportQa?: QaGates;
    toolVersions?: Record<string, string>;
    audioReport?: unknown;
  },
): PipelineRunManifest {
  const base: PipelineRunManifest = {
    schemaVersion: "1.0.0",
    ...existing,
  };
  const qaGates = mergeQaResults([
    { pass: existing?.qaGates?.pass ?? true, failures: existing?.qaGates?.failures ?? [] },
    render.exportQa ?? { pass: true, failures: [] },
  ]);
  return {
    ...base,
    renderStatus: render.renderStatus,
    audioReport: render.audioReport ?? base.audioReport,
    toolVersions: { ...base.toolVersions, ...render.toolVersions },
    qaGates,
    updatedAt: new Date().toISOString(),
  };
}

export function runManifestComplete(manifest?: PipelineRunManifest): boolean {
  if (!manifest?.qaGates?.pass) return false;
  if (manifest.renderStatus !== "succeeded") return false;
  return true;
}

export function wordsByTakeFromTranscribe(
  transcribe: TranscribeResult[],
): Record<string, import("../reel/transcribe.js").TranscribeWord[]> {
  const out: Record<string, import("../reel/transcribe.js").TranscribeWord[]> = {};
  for (const t of transcribe) {
    out[t.takeId] = t.words;
  }
  return out;
}

export function transcriptTokenCount(
  wordsByTake: Record<string, import("../reel/transcribe.js").TranscribeWord[]>,
): number {
  return transcriptTokens(wordsByTake).length;
}