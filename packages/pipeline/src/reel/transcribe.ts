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