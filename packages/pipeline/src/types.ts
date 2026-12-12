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

/** Section 11 project brand block (studio + future ingest). */
export interface BrandKit {
  name: string;
  handle: string;
  logo?: string;
  textColor: string;
  accent: string;
  ink: string;
  fontMain: string;
  fontContrast: string;
}

/** Minimal sources stub for future voice / clip ingest. */
export interface ReelProjectSources {
  voice?: Array<{
    id: string;
    file: string;
    gainDb?: number;
    quiet?: [number, number];
  }>;
  clips?: Array<{
    id: string;
    file: string;
    kind: string;
  }>;
  stills?: Array<{
    id: string;
    file: string;
    boxes?: Record<string, [number, number, number, number][]>;
  }>;
}

export interface ReelProjectDocument {
  brand: BrandKit;
  sources: ReelProjectSources;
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
  /** Short-form video constraints for EditRecipe generation */
  video?: {
    visualPreset?: "soshl-house" | "legacy";
    hookTypography?: {
      font?: string;
      fontSize?: number;
      color?: string;
      tiltDeg?: number;
      safeMargin?: number;
    };
    caption?: {
      position?: "bottom" | "center";
      highlightColor?: string;
    };
    audioPreset?:
      | "reel_hook_v1"
      | "podcast_v1"
      | "soshl_house_voice_v1"
      | "soshl_house_voice_v2";
    maxDurationSec?: number;
    defaultBrand?: Pick<BrandKit, "name" | "handle" | "logo">;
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
  /** Maps chunk sourceId (document id) to display name */
  documentNames?: Record<string, string>;
}

export interface RetrievalSnippet {
  chunkId: string;
  sourceName: string;
  text: string;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  latencyMs?: number;
}

export interface GenerateResult {
  runId: string;
  model: string;
  outputs: PlatformOutput[];
  retrievalIds: string[];
  retrievalSnippets?: RetrievalSnippet[];
  stub: boolean;
  recipe?: import("@cntnt/edit-recipe").EditRecipe;
  usage?: TokenUsage;
}