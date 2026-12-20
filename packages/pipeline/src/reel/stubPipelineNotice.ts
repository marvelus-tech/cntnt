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
    return "Caption preview is showing placeholder words, not your voice. Real transcription did not run on the server.";
  }

  if (models.has("xai-stub-no-audio")) {
    return "Caption preview is showing placeholder words because no audio was available. Make sure large clips finished uploading, then analyze again.";
  }

  if ([...models].some((m) => m.startsWith("xai-stub"))) {
    return "Could not transcribe your voice. Try re-recording or upload again.";
  }

  return "Caption preview may not match your recording. A fallback was used instead of your full take.";
}

/** Technical detail for logs and dev tools only. */
export function stubPipelineTechnicalDetail(input: {
  stubPipeline?: boolean;
  transcribe?: HouseTranscribeStubRow[];
}): string | null {
  const rows = input.transcribe ?? [];
  const stubRows = rows.filter((r) => r.stub);
  if (!input.stubPipeline && stubRows.length === 0) return null;
  const models = [...new Set(stubRows.map((r) => r.model))];
  if (models.includes("stub-medium.en")) {
    return `stub transcribe models=${models.join(",")}; missing XAI_API_KEY on server`;
  }
  return `stub transcribe models=${models.join(",")}`;
}