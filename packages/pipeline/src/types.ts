/** MVP: Instagram captions only. Other platforms are v2 stubs. */
export type MvpPlatform = "instagram";

// v2 — uncomment when multi-platform ships:
// export type FuturePlatform = "x" | "linkedin" | "x_thread";
// export type Platform = MvpPlatform | FuturePlatform;

export type ParseStatus = "pending" | "parsed" | "failed";

export interface RawDocument {
  id: string;
  name: string;
  mime: string;
  text: string;
  byteLength: number;
}

export interface Chunk {
  id: string;
  sourceId: string;
  ordinal: number;
  text: string;
  tokenEstimate: number;
}

export interface EmbeddedChunk extends Chunk {
  /** Placeholder vector until pgvector / external embedder is wired */
  vector: number[];
}

export interface StylePack {
  id: string;
  name: string;
  locale: string;
  voice: {
    tone: string[];
    pov: "we" | "I";
    sentenceLength: "short" | "mixed";
  };
  platformRules: {
    instagram: {
      maxCaptionChars: number;
      hashtagPolicy: string;
      emojiOk: boolean;
    };
  };
  banned: string[];
  examples?: Array<{
    platform: MvpPlatform;
    caption: string;
  }>;
}

export interface GenerationBrief {
  angle?: string;
  audience?: string;
  cta?: string;
  notes?: string;
}

export interface InstagramOutput {
  platform: "instagram";
  caption: string;
  hashtagsBlock: string;
  charCount: number;
}

export type PlatformOutput = InstagramOutput;

export interface PipelineContext {
  projectId: string;
  stylePack: StylePack;
  brief: GenerationBrief;
  chunks: EmbeddedChunk[];
}

export interface GenerateResult {
  runId: string;
  model: string;
  outputs: PlatformOutput[];
  /** TODO: surface retrieved chunk ids for provenance UI */
  retrievalIds: string[];
  stub: true;
}