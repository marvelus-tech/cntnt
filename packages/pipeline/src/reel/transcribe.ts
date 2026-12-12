/**
 * Transcription hooks (reference §6). Workers run faster-whisper; API returns job handles.
 */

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
  /** Domain/filler hint for initial_prompt */
  vocabularyHint?: string;
  vadFilter?: boolean;
}

export type TranscribeProvider = (
  req: TranscribeRequest,
) => Promise<TranscribeResult>;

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

/** Word timestamps from xAI when wired; deterministic stub offline or when audio API pending. */
export function createTranscribeProvider(options?: {
  xaiApiKey?: string;
}): TranscribeProvider {
  if (!options?.xaiApiKey) {
    return stubTranscribeProvider;
  }
  return async (req) => {
    try {
      const res = await fetch("https://api.x.ai/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.xaiApiKey}`,
        },
        body: JSON.stringify({
          model: "whisper-large-v3",
          file: req.wavPath,
          response_format: "verbose_json",
          timestamp_granularities: ["word"],
        }),
      });
      if (!res.ok) {
        throw new Error(`xAI transcribe ${res.status}`);
      }
      const body = (await res.json()) as {
        words?: Array<{ word: string; start: number; end: number }>;
      };
      if (!body.words?.length) {
        throw new Error("xAI transcribe returned no words");
      }
      return {
        takeId: req.takeId,
        model: "xai-whisper-large-v3",
        language: "en",
        stub: false,
        words: body.words.map((w) => ({
          text: w.word,
          start: w.start,
          end: w.end,
        })),
      };
    } catch {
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
          model: "xai-stub-hint",
          stub: true,
          words,
        };
      }
      return { ...stub, model: "xai-stub-fallback", stub: true };
    }
  };
}