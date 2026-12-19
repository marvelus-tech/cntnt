export interface HouseTranscribeStubRow {
  takeId: string;
  model: string;
  stub: boolean;
}

/** User-facing copy when ingest used placeholder transcript text. */
export function buildStubPipelineNotice(input: {
  stubPipeline?: boolean;
  transcribe?: HouseTranscribeStubRow[];
}): string | null {
  const rows = input.transcribe ?? [];
  const stubRows = rows.filter((r) => r.stub);
  if (!input.stubPipeline && stubRows.length === 0) return null;

  const models = new Set(stubRows.map((r) => r.model));

  if (models.has("stub-medium.en") && models.size === 1) {
    return (
      "Caption preview is showing placeholder words, not your voiceover. " +
      "The server is missing an xAI API key (XAI_API_KEY), so real transcription did not run."
    );
  }

  if (models.has("xai-stub-no-audio")) {
    return (
      "Caption preview is showing placeholder words because no audio bytes were available for transcription. " +
      "Check that large clips finished uploading to storage, then run Analyze reel again."
    );
  }

  if ([...models].some((m) => m.startsWith("xai-stub"))) {
    return (
      "Could not transcribe your voice. Try re-recording or upload again."
    );
  }

  return (
    "Caption preview may not match your recording. Transcription used a fallback instead of your full take."
  );
}