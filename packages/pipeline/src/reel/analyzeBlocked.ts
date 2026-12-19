import type { TranscribeResult } from "./transcribe.js";

export const HOUSE_TRANSCRIBE_BLOCKED_MESSAGE =
  "Could not transcribe your voice. Try re-recording or upload again.";

export class HouseAnalyzeBlockedError extends Error {
  readonly analyzeBlocked = true as const;

  constructor(
    message: string = HOUSE_TRANSCRIBE_BLOCKED_MESSAGE,
    readonly transcribe?: Array<{
      takeId: string;
      model: string;
      stub: boolean;
      wordCount: number;
    }>,
  ) {
    super(message);
    this.name = "HouseAnalyzeBlockedError";
  }
}

export function assertRealTranscripts(
  transcribe: TranscribeResult[],
): void {
  if (transcribe.length === 0) {
    throw new HouseAnalyzeBlockedError();
  }
  const stubPipeline = transcribe.every((t) => t.stub);
  const emptyWords = transcribe.some((t) => t.words.length === 0);
  if (stubPipeline || emptyWords) {
    throw new HouseAnalyzeBlockedError(
      HOUSE_TRANSCRIBE_BLOCKED_MESSAGE,
      transcribe.map((t) => ({
        takeId: t.takeId,
        model: t.model,
        stub: t.stub,
        wordCount: t.words.length,
      })),
    );
  }
}