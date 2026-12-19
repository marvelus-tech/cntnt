/**
 * Transcription hooks (reference §6). Workers run faster-whisper; API uses xAI when keyed.
 */

import { extractWavForStt } from "./audioExtract.js";
import { inferTranscribeUploadMeta, type TranscribeUploadMeta } from "./transcribeUpload.js";
import { isEbmlWebm } from "./webmSniff.js";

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
  /** HTTPS blob URL for server-side STT fetch (Vercel Blob after Studio upload). */
  sourceUrl?: string;
  /** 48 kHz mono WAV on Blob when ffmpeg/Modal extract succeeded. */
  extractWavUrl?: string;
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
const XAI_STT_MODEL = "grok-voice-transcribe-2.0";
const XAI_TRANSCRIBE_MODEL_LABEL = "xai-stt";

interface XaiSttWord {
  word?: string;
  text?: string;
  start: number;
  end: number;
}

interface XaiSttChannel {
  text?: string;
  words?: XaiSttWord[];
}

interface XaiVerboseJson {
  words?: XaiSttWord[];
  segments?: Array<{
    start: number;
    end: number;
    text: string;
  }>;
  text?: string;
  channels?: XaiSttChannel[];
}

/** Normalize `/v1/stt` JSON (unwrap envelopes, merge multichannel words). */
export function normalizeXaiSttResponse(raw: unknown): XaiVerboseJson {
  if (!raw || typeof raw !== "object") {
    return {};
  }
  const o = raw as Record<string, unknown>;
  if (o.data && typeof o.data === "object") {
    return normalizeXaiSttResponse(o.data);
  }
  if (o.result && typeof o.result === "object") {
    return normalizeXaiSttResponse(o.result);
  }

  const text =
    typeof o.text === "string"
      ? o.text
      : typeof o.transcript === "string"
        ? o.transcript
        : undefined;

  let words = Array.isArray(o.words) ? (o.words as XaiSttWord[]) : undefined;
  if (!words?.length && Array.isArray(o.channels)) {
    const merged: XaiSttWord[] = [];
    let channelText = "";
    for (const ch of o.channels as XaiSttChannel[]) {
      if (ch.words?.length) {
        merged.push(...ch.words);
      } else if (ch.text?.trim()) {
        channelText = channelText ? `${channelText} ${ch.text.trim()}` : ch.text.trim();
      }
    }
    if (merged.length > 0) {
      words = merged;
    } else if (!text?.trim() && channelText) {
      return { text: channelText, words: undefined, segments: undefined };
    }
  }

  return {
    text,
    words,
    segments: Array.isArray(o.segments)
      ? (o.segments as XaiVerboseJson["segments"])
      : undefined,
    channels: Array.isArray(o.channels)
      ? (o.channels as XaiSttChannel[])
      : undefined,
  };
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

function redactSttUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 56 ? `${u.pathname.slice(0, 56)}…` : u.pathname;
    return `${u.hostname}${path}`;
  } catch {
    return "(invalid-url)";
  }
}

function logXaiSttFailure(takeId: string, detail: string): void {
  console.warn(`[cntnt] xAI STT failed takeId=${takeId} ${detail}`);
}

async function fetchHttpsMedia(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `source fetch failed status=${res.status} url=${redactSttUrl(url)}`,
    );
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) {
    throw new Error(`source fetch empty url=${redactSttUrl(url)}`);
  }
  return buf;
}

async function multipartSttWithWebmRetry(
  apiKey: string,
  sttBytes: Buffer,
  req: TranscribeRequest,
  attempts: string[],
): Promise<{ words: TranscribeWord[]; parsed: unknown }> {
  const upload = inferTranscribeUploadMeta(
    sttBytes,
    req.sourceFile,
    req.sourceMime,
  );
  let { words, parsed } = await postXaiStt(
    apiKey,
    sttBytes,
    upload,
    req.vocabularyHint,
  );
  attempts.push(`file mime=${upload.mime}`);
  if (
    !words.length &&
    isEbmlWebm(sttBytes) &&
    sttResponseHadDuration(parsed)
  ) {
    const alt = alternateWebmUploadMeta(upload);
    if (alt) {
      ({ words, parsed } = await postXaiStt(
        apiKey,
        sttBytes,
        alt,
        req.vocabularyHint,
      ));
      attempts.push(`file mime=${alt.mime}`);
    }
  }
  return { words, parsed };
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

function alternateWebmUploadMeta(
  current: TranscribeUploadMeta,
): TranscribeUploadMeta | undefined {
  if (current.mime === "video/webm") {
    return { mime: "audio/webm", filename: "audio.webm" };
  }
  if (current.mime === "audio/webm") {
    return { mime: "video/webm", filename: "voice.webm" };
  }
  return undefined;
}

function sttResponseHadDuration(parsed: unknown): boolean {
  if (!parsed || typeof parsed !== "object") return false;
  const d = (parsed as Record<string, unknown>).duration;
  return typeof d === "number" && d > 0;
}

async function postXaiSttFromUrl(
  apiKey: string,
  sourceUrl: string,
  vocabularyHint?: string,
): Promise<{ words: TranscribeWord[]; parsed: unknown }> {
  const form = new FormData();
  form.append("model", XAI_STT_MODEL);
  form.append("language", "en");
  appendVocabularyKeyterms(form, vocabularyHint);
  form.append("url", sourceUrl);

  const res = await fetch(XAI_STT_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) {
    const errBody = (await res.text()).replace(/\s+/g, " ").slice(0, 240);
    throw new Error(`status=${res.status} body=${errBody || "(empty)"}`);
  }
  const rawText = await res.text();
  let parsed: unknown;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    throw new Error(
      `invalid JSON body=${rawText.replace(/\s+/g, " ").slice(0, 200) || "(empty)"}`,
    );
  }
  const body = normalizeXaiSttResponse(parsed);
  const words = wordsFromVerboseJson(body);
  return { words, parsed };
}

async function postXaiStt(
  apiKey: string,
  audio: Buffer,
  upload: TranscribeUploadMeta,
  vocabularyHint?: string,
): Promise<{ words: TranscribeWord[]; parsed: unknown }> {
  const form = new FormData();
  const blob = audioBufferToBlob(audio, upload.mime);
  form.append("model", XAI_STT_MODEL);
  form.append("language", "en");
  appendVocabularyKeyterms(form, vocabularyHint);
  form.append("file", blob, upload.filename);

  const res = await fetch(XAI_STT_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) {
    const errBody = (await res.text()).replace(/\s+/g, " ").slice(0, 240);
    throw new Error(`status=${res.status} body=${errBody || "(empty)"}`);
  }
  const rawText = await res.text();
  let parsed: unknown;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    throw new Error(
      `invalid JSON body=${rawText.replace(/\s+/g, " ").slice(0, 200) || "(empty)"}`,
    );
  }
  const body = normalizeXaiSttResponse(parsed);
  const words = wordsFromVerboseJson(body);
  return { words, parsed };
}

function emptySttError(
  parsed: unknown,
  attempts: string[],
  extra = "",
): Error {
  const preview = JSON.stringify(parsed ?? null)
    .replace(/\s+/g, " ")
    .slice(0, 240);
  const via = attempts.length ? ` attempts=${attempts.join(",")}` : "";
  return new Error(
    `response had no words or text preview=${preview || "(empty)"}${via}${extra}`,
  );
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
    const raw = await options.readAudio?.(req);
    const sourceUrl = req.sourceUrl?.trim();
    const hasSourceUrl = Boolean(sourceUrl?.startsWith("https://"));
    if (!raw?.length && !hasSourceUrl) {
      return hintOrStub(req, "xai-stub-no-audio");
    }
    try {
      const attempts: string[] = [];
      let words: TranscribeWord[] = [];
      let parsed: unknown = null;

      if (hasSourceUrl) {
        ({ words, parsed } = await postXaiSttFromUrl(
          options.xaiApiKey!,
          sourceUrl!,
          req.vocabularyHint,
        ));
        attempts.push("url");
      }

      let bytesForMultipart = raw;
      if (!words.length) {
        if (!bytesForMultipart?.length && hasSourceUrl) {
          console.info(
            `[cntnt] xAI STT takeId=${req.takeId} empty url=; fetching ${redactSttUrl(sourceUrl!)} for multipart`,
          );
          bytesForMultipart = await fetchHttpsMedia(sourceUrl!);
          attempts.push("fetch-source");
        }
        if (bytesForMultipart?.length) {
          const inputName =
            req.sourceFile?.replace(/^.*\//, "") ?? `${req.takeId}.bin`;
          const sttBytes =
            (await extractWavForStt(bytesForMultipart, inputName)) ??
            bytesForMultipart;
          ({ words, parsed } = await multipartSttWithWebmRetry(
            options.xaiApiKey!,
            sttBytes,
            req,
            attempts,
          ));
        }
      }

      const extractWavUrl = req.extractWavUrl?.trim();
      if (!words.length && extractWavUrl?.startsWith("https://")) {
        ({ words, parsed } = await postXaiSttFromUrl(
          options.xaiApiKey!,
          extractWavUrl,
          req.vocabularyHint,
        ));
        attempts.push("url-wav");
      }
      if (!words.length && extractWavUrl?.startsWith("https://")) {
        const wavBytes = await fetchHttpsMedia(extractWavUrl);
        ({ words, parsed } = await postXaiStt(
          options.xaiApiKey!,
          wavBytes,
          { mime: "audio/wav", filename: "audio.wav" },
          req.vocabularyHint,
        ));
        attempts.push("file mime=audio/wav");
      }

      if (!words.length) {
        const urlHint = hasSourceUrl
          ? ` sourceUrl=${redactSttUrl(sourceUrl!)}`
          : "";
        throw emptySttError(parsed, attempts, urlHint);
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