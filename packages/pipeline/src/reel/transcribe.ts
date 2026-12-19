/**
 * Transcription hooks (reference §6). Workers run faster-whisper; API uses xAI when keyed.
 */

import { inferTranscribeUploadMeta } from "./transcribeUpload.js";

export {
  buildStubPipelineNotice,
  type HouseTranscribeStubRow,
} from "./stubPipelineNotice.js";

export interface TranscribeWord {
  text: string;
  start: number;
  end: number;
}

export interface TranscribeResult {
  takeId: string;
  model: string;
  words: TranscribeWord[];
  language: string;
  stub: boolean;
}

export interface TranscribeRequest {
  takeId: string;
  wavPath: string;
  /** Original ingest path (`voice/foo.webm`) for container sniffing when WAV extract is skipped. */
  sourceFile?: string;
  /** Client/browser MIME for the source upload (e.g. `video/webm` mic + camera). */
  sourceMime?: string;
  /** Domain/filler hint for initial_prompt */
  vocabularyHint?: string;
  vadFilter?: boolean;
}

export type TranscribeProvider = (
  req: TranscribeRequest,
) => Promise<TranscribeResult>;

/** Resolve audio bytes for a take (48 kHz WAV preferred). */
export type TranscribeAudioReader = (
  req: TranscribeRequest,
) => Promise<Buffer | undefined>;

/** Deterministic stub for unit tests and offline dev. */
export const stubTranscribeProvider: TranscribeProvider = async (req) => ({
  takeId: req.takeId,
  model: "stub-medium.en",
  language: "en",
  stub: true,
  words: [
    { text: "AI", start: 0.2, end: 0.5 },
    { text: "isn't", start: 0.55, end: 0.9 },
    { text: "gonna", start: 0.95, end: 1.2 },
  ],
});

export async function transcribeVoiceTake(
  req: TranscribeRequest,
  provider: TranscribeProvider = stubTranscribeProvider,
): Promise<TranscribeResult> {
  return provider(req);
}

/** xAI batch STT (`POST /v1/stt`); not OpenAI `/audio/transcriptions`. */
const XAI_STT_URL = "https://api.x.ai/v1/stt";
const XAI_TRANSCRIBE_MODEL_LABEL = "xai-stt";

interface XaiVerboseJson {
  words?: Array<{ word?: string; text?: string; start: number; end: number }>;
  segments?: Array<{
    start: number;
    end: number;
    text: string;
  }>;
  text?: string;
}

function audioBufferToBlob(audio: Buffer, mime: string): Blob {
  return new Blob([Uint8Array.from(audio)], { type: mime });
}

function wordsFromVerboseJson(body: XaiVerboseJson): TranscribeWord[] {
  if (body.words?.length) {
    return body.words
      .map((w) => ({
        text: (w.word ?? w.text ?? "").trim(),
        start: w.start,
        end: w.end,
      }))
      .filter((w) => w.text.length > 0);
  }
  if (body.segments?.length) {
    const out: TranscribeWord[] = [];
    for (const seg of body.segments) {
      const tokens = seg.text.trim().split(/\s+/).filter(Boolean);
      if (tokens.length === 0) continue;
      const dur = Math.max(seg.end - seg.start, 0.05);
      const step = dur / tokens.length;
      tokens.forEach((text, i) => {
        const start = seg.start + i * step;
        out.push({ text, start, end: start + step });
      });
    }
    return out;
  }
  if (body.text?.trim()) {
    const tokens = body.text.trim().split(/\s+/);
    let t = 0.2;
    return tokens.map((text) => {
      const start = t;
      const end = t + 0.32;
      t = end + 0.08;
      return { text, start, end };
    });
  }
  return [];
}

function logXaiSttFailure(takeId: string, detail: string): void {
  console.warn(`[cntnt] xAI STT failed takeId=${takeId} ${detail}`);
}

function appendVocabularyKeyterms(form: FormData, hint?: string): void {
  const terms = (hint ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  for (const term of terms) {
    form.append("keyterm", term.slice(0, 50));
  }
}

/** Word timestamps from xAI when keyed; deterministic stub without XAI_API_KEY or audio bytes. */
export function createTranscribeProvider(options?: {
  xaiApiKey?: string;
  readAudio?: TranscribeAudioReader;
}): TranscribeProvider {
  if (!options?.xaiApiKey) {
    return stubTranscribeProvider;
  }
  return async (req) => {
    const audio = await options.readAudio?.(req);
    if (!audio?.length) {
      return hintOrStub(req, "xai-stub-no-audio");
    }
    try {
      const form = new FormData();
      const upload = inferTranscribeUploadMeta(
        audio,
        req.sourceFile,
        req.sourceMime,
      );
      const blob = audioBufferToBlob(audio, upload.mime);
      form.append("language", "en");
      appendVocabularyKeyterms(form, req.vocabularyHint);
      // xAI requires the file field after all other multipart fields.
      form.append("file", blob, upload.filename);

      const res = await fetch(XAI_STT_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.xaiApiKey}`,
        },
        body: form,
      });
      if (!res.ok) {
        const errBody = (await res.text()).replace(/\s+/g, " ").slice(0, 240);
        throw new Error(`status=${res.status} body=${errBody || "(empty)"}`);
      }
      const body = (await res.json()) as XaiVerboseJson;
      const words = wordsFromVerboseJson(body);
      if (!words.length) {
        throw new Error("response had no words or text");
      }
      return {
        takeId: req.takeId,
        model: XAI_TRANSCRIBE_MODEL_LABEL,
        language: "en",
        stub: false,
        words,
      };
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : typeof err === "string" ? err : "unknown";
      logXaiSttFailure(req.takeId, detail);
      return hintOrStub(req, "xai-stub-fallback");
    }
  };
}

async function hintOrStub(
  req: TranscribeRequest,
  model: string,
): Promise<TranscribeResult> {
  const stub = await stubTranscribeProvider(req);
  const hintWords = (req.vocabularyHint ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  if (hintWords.length > 0) {
    let t = 0.2;
    const words = hintWords.map((text) => {
      const start = t;
      const end = t + 0.32;
      t = end + 0.08;
      return { text, start, end };
    });
    return {
      ...stub,
      model,
      stub: true,
      words,
    };
  }
  return { ...stub, model, stub: true };
}