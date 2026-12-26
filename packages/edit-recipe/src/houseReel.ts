import { z } from "zod";
import { coerceMediaProbeUnknown } from "./mediaProbeNormalize.js";

const mediaProbeOptionalNumber = z
  .number()
  .nullish()
  .transform((v) => v ?? undefined);

const mediaProbeOptionalInt = z
  .number()
  .int()
  .nonnegative()
  .nullish()
  .transform((v) => v ?? undefined);

/** Partial re-render segments (reference §12). */
export const HOUSE_RENDER_SECTIONS = ["hook", "body", "end"] as const;
export type HouseRenderSection = (typeof HOUSE_RENDER_SECTIONS)[number];

export const houseGradeSchema = z.object({
  contrast: z.number().positive().default(1.08),
  saturation: z.number().positive().default(1.1),
  gamma: z.number().positive().default(0.97),
  brightness: z.number().optional(),
});

export const houseBrandSchema = z.object({
  name: z.string().min(1),
  handle: z.string().min(1).optional(),
  logo: z.string().optional(),
  textColor: z.string().default("#EFEAD8"),
  accent: z.string().default("#C8F55A"),
  ink: z.string().default("#10110E"),
  fontMain: z.string().default("Inter Black"),
  fontContrast: z.string().default("Instrument Serif Italic"),
});

export const houseVoiceAudioProcessSchema = z.object({
  stage1: z.boolean().optional(),
  stage2: z.boolean().optional(),
  stage3: z.boolean().optional(),
  stage4: z.boolean().optional(),
  stage5: z.boolean().optional(),
  stage6: z.boolean().optional(),
  outroBandErrorDb: z.number().optional(),
  whooshCount: z.number().optional(),
  masterIntegratedLufs: z.number().optional(),
  masterTruePeakDb: z.number().optional(),
  ebur128PeakDb: z.number().optional(),
  ebur128Ok: z.boolean().optional(),
  notes: z.array(z.string()).optional(),
});

export const houseAudioAssemblySchema = z.object({
  stage4: z.boolean().optional(),
  stage5: z.boolean().optional(),
  stage6: z.boolean().optional(),
  durationSec: z.number().optional(),
  whooshEnabled: z.boolean().optional(),
  whooshCount: z.number().optional(),
  masterIntegratedLufs: z.number().optional(),
  masterTruePeakDb: z.number().optional(),
  ebur128PeakDb: z.number().optional(),
  ebur128Ok: z.boolean().optional(),
  notes: z.array(z.string()).max(8).optional(),
});

export const mediaProbeSchema = z.preprocess(
  coerceMediaProbeUnknown,
  z.object({
    codec: z.string(),
    width: mediaProbeOptionalNumber,
    height: mediaProbeOptionalNumber,
    rotation: mediaProbeOptionalNumber,
    fps: mediaProbeOptionalNumber,
    durationSec: mediaProbeOptionalNumber,
    audioSampleRate: mediaProbeOptionalNumber,
    audioChannels: mediaProbeOptionalNumber,
    audioStreamCount: mediaProbeOptionalInt,
    probeSource: z.enum(["ffprobe", "infer"]).nullish().transform((v) => v ?? undefined),
    ffprobe: z
      .record(z.unknown())
      .nullish()
      .transform((v) => v ?? undefined),
  }),
);

export const voiceSourceSchema = z.object({
  id: z.string().min(1),
  file: z.string().min(1),
  gainDb: z.number().optional(),
  mediaProbe: mediaProbeSchema.optional(),
  quiet: z.tuple([z.number(), z.number()]).optional(),
  /** Quiet source windows on main take for room-tone bed (reference §8.4). */
  quietStretches: z.array(z.tuple([z.number(), z.number()])).optional(),
  /** 48 kHz mono WAV after ingest (blob URL or worker path). */
  extractWavUrl: z.string().url().optional(),
  extractStatus: z.enum(["planned", "ready", "queued", "stub"]).optional(),
  /** Stages 1–3 processing report when Modal scipy pipeline ran. */
  audioProcess: houseVoiceAudioProcessSchema.optional(),
});

export const clipSourceSchema = z.object({
  id: z.string().min(1),
  file: z.string().min(1),
  kind: z.enum(["broll", "screen", "still", "hook"]).default("broll"),
  mediaProbe: mediaProbeSchema.optional(),
});

export const phraseKindSchema = z.enum(["hook", "line", "laugh", "outro"]);

export const phraseEdlSchema = z.object({
  id: z.string().min(1),
  src: z.string().min(1),
  /** Source start (seconds). */
  s: z.number().min(0),
  /** Source end (seconds). */
  e: z.number().positive(),
  gapAfter: z.number().min(0).default(0),
  text: z.string(),
  words: z.tuple([z.number().int(), z.number().int()]).optional(),
  kind: phraseKindSchema,
  /** Creator approved this phrase for assembly (no auto-reorder). */
  approved: z.boolean().default(false),
  /** Studio hint for how this cut was proposed (energy, fillers, gaps). */
  cutHint: z.string().max(160).optional(),
});

const storyboardShotMeta = {
  /** Phrase EDL ids covered by this output-timeline shot. */
  phraseIds: z.array(z.string()).optional(),
  /** Short Studio note (pairing intent). */
  rationale: z.string().max(160).optional(),
};

export const shotSchema = z.discriminatedUnion("type", [
  z.object({
    t0: z.number().min(0),
    t1: z.number().positive(),
    type: z.literal("hook"),
    clip: z.string().optional(),
    ...storyboardShotMeta,
  }),
  z.object({
    t0: z.number().min(0),
    t1: z.number().positive(),
    type: z.literal("vid"),
    clip: z.string(),
    ss: z.number().min(0).optional(),
    z0: z.number().optional(),
    z1: z.number().optional(),
    scr: z.number().optional(),
    ...storyboardShotMeta,
  }),
  z.object({
    t0: z.number().min(0),
    t1: z.number().positive(),
    type: z.literal("sr"),
    clip: z.string().optional(),
    ss: z.number().min(0).optional(),
    speed: z.number().positive().optional(),
    fy: z.number().optional(),
    ...storyboardShotMeta,
  }),
  z.object({
    t0: z.number().min(0),
    t1: z.number().positive(),
    type: z.literal("card"),
    still: z.string(),
    focus: z.tuple([z.number(), z.number()]).optional(),
    w0: z.number().optional(),
    w1: z.number().optional(),
    hl: z.array(z.tuple([z.string(), z.number()])).optional(),
    pan: z.tuple([z.number(), z.number()]).optional(),
    ...storyboardShotMeta,
  }),
]);

export const captionTokenSchema = z.object({
  text: z.string(),
  at: z.number(),
  kind: z.enum(["B", "I", "accent"]).optional(),
  size: z.number().optional(),
  color: z.enum(["cream", "accent", "ink"]).optional(),
});

export const captionBlockSchema = z.object({
  t0: z.number().min(0),
  t1: z.number().positive(),
  y: z.number().optional(),
  box: z.boolean().optional(),
  /** Hook blocks use the pack's hook slot. Omitted blocks use the body slot. */
  role: z.enum(["hook", "body"]).optional(),
  lines: z.array(z.array(captionTokenSchema)),
});

export const hookConfigSchema = z.object({
  clip: z.string(),
  in: z.number().min(0),
  out: z.number().positive(),
  speed: z.number().positive().nullable().optional(),
  zoom: z.tuple([z.number(), z.number()]).optional(),
  focusX: z.number().min(0).max(1).optional(),
  focusY: z.number().min(0).max(1).optional(),
  grade: houseGradeSchema.optional(),
  topScrim: z.number().min(0).max(1).optional(),
  hookEnd: z.number().positive().optional(),
});

/** Reference §12 contact sheet tile size (270x480, 8 per row). */
export const CONTACT_SHEET_TILE_WIDTH = 270;
export const CONTACT_SHEET_TILE_HEIGHT = 480;
export const CONTACT_SHEET_COLUMNS_PER_ROW = 8;

export const contactSheetTileKindSchema = z.enum([
  "hook",
  "shot",
  "caption",
  "cut",
  "end",
]);

export const contactSheetTileSchema = z.object({
  timeSec: z.number().min(0),
  label: z.string().max(96),
  kind: contactSheetTileKindSchema,
  phraseId: z.string().optional(),
  shotIndex: z.number().int().min(0).optional(),
  /** Filled when a renderer exports still frames; Studio uses placeholders until then. */
  frameUrl: z.string().url().optional(),
});

export const contactSheetSchema = z.object({
  tileWidth: z.number().positive().default(CONTACT_SHEET_TILE_WIDTH),
  tileHeight: z.number().positive().default(CONTACT_SHEET_TILE_HEIGHT),
  columnsPerRow: z.number().int().positive().default(CONTACT_SHEET_COLUMNS_PER_ROW),
  tiles: z.array(contactSheetTileSchema).min(1),
  sheetImageUrl: z.string().url().optional(),
});

export const draftPreviewSchema = z.object({
  engine: z.enum(["remotion", "modal-lowres"]).default("remotion"),
  status: z.enum(["ready", "planned"]).default("ready"),
  width: z.number().positive(),
  height: z.number().positive(),
  fps: z.number().positive(),
  durationSec: z.number().positive(),
  /** Low-res MP4 only when a worker exported one; never a fabricated URL. */
  previewMp4Url: z.string().url().optional(),
  modalJob: z
    .object({
      preset: z.literal("house_draft_v1"),
      width: z.number().positive(),
      height: z.number().positive(),
      fps: z.number().positive(),
      crf: z.number().min(18).max(32).default(28),
      sampleTimesSec: z.array(z.number().min(0)),
    })
    .optional(),
});

export const houseReelProjectSchema = z
  .object({
    schemaVersion: z.literal("1.0.0"),
    id: z.string().optional(),
    styleFlavor: z.string().optional(),
    styleFlavorSource: z
      .enum(["xai-vision", "heuristic-placeholder", "user-brand-kit"])
      .optional(),
    /** One-line vision/heuristic summary for Studio. */
    styleFlavorNotes: z.string().max(240).optional(),
    brand: houseBrandSchema,
    sources: z.object({
      voice: z.array(voiceSourceSchema).min(1),
      clips: z.array(clipSourceSchema).default([]),
      stills: z
        .array(
          z.object({
            id: z.string(),
            file: z.string(),
            boxes: z.record(z.array(z.tuple([z.number(), z.number(), z.number(), z.number()]))).optional(),
          }),
        )
        .default([]),
    }),
    phrases: z.array(phraseEdlSchema).min(1),
    shots: z.array(shotSchema).default([]),
    captions: z.array(captionBlockSchema).default([]),
    whooshEnabled: z.boolean().default(true),
    audioAssembly: houseAudioAssemblySchema.optional(),
    hook: hookConfigSchema.optional(),
    sfx: z
      .object({
        whoosh: z.boolean().default(true),
        cuts: z.array(z.number()).default([]),
      })
      .optional(),
    endCard: z
      .object({
        start: z.number().min(0),
        hold: z.number().positive(),
      })
      .optional(),
    contactSheet: contactSheetSchema.optional(),
    draftPreview: draftPreviewSchema.optional(),
    exportProfile: z
      .object({
        tier: z.enum(["master", "chat", "small"]).default("master"),
      })
      .optional(),
    cutListApproved: z.boolean().default(false),
  })
  .superRefine((project, ctx) => {
    for (const phrase of project.phrases) {
      if (phrase.e <= phrase.s) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Phrase ${phrase.id} has invalid source range`,
          path: ["phrases"],
        });
      }
    }
  });

export type HouseReelProject = z.infer<typeof houseReelProjectSchema>;
export type PhraseEdl = z.infer<typeof phraseEdlSchema>;
export type HouseGrade = z.infer<typeof houseGradeSchema>;
export type ContactSheet = z.infer<typeof contactSheetSchema>;
export type ContactSheetTile = z.infer<typeof contactSheetTileSchema>;
export type DraftPreview = z.infer<typeof draftPreviewSchema>;

export const RENDER_PRESETS = ["default", "soshl-house"] as const;
export type RenderPreset = (typeof RENDER_PRESETS)[number];

/** Default B-roll grade from reference §5; hook uses stronger grade in hook.grade. */
export const SOSHL_HOUSE_BROLL_GRADE: HouseGrade = {
  contrast: 1.08,
  saturation: 1.1,
  gamma: 0.97,
};

export const SOSHL_HOUSE_HOOK_GRADE: HouseGrade = {
  contrast: 1.14,
  saturation: 1.12,
  gamma: 0.92,
  brightness: -0.03,
};

export function parseHouseReelProject(input: unknown): HouseReelProject {
  return houseReelProjectSchema.parse(input);
}

export function safeParseHouseReelProject(input: unknown) {
  return houseReelProjectSchema.safeParse(input);
}

/** Output timeline seconds for each phrase (reference §7.1). */
export interface HouseSectionRange {
  section: HouseRenderSection;
  startSec: number;
  endSec: number;
}

/** Output-timeline hook / body / end for partial re-render (reference §12). */
export function resolveHouseSectionRanges(
  project: HouseReelProject,
  durationSec: number,
): HouseSectionRange[] {
  const spans = phraseOutputSpans(project.phrases);

  let hookEnd = project.hook?.hookEnd;
  if (hookEnd == null) {
    const hookShot = project.shots.find((s) => s.type === "hook");
    if (hookShot) {
      hookEnd = hookShot.t1;
    } else {
      const hookPhrases = project.phrases.filter((p) => p.kind === "hook");
      if (hookPhrases.length > 0) {
        const last = hookPhrases[hookPhrases.length - 1]!;
        const idx = project.phrases.indexOf(last);
        hookEnd = spans[idx]!.outEnd + last.gapAfter;
      }
    }
  }
  hookEnd = Math.min(Math.max(hookEnd ?? 4.9, 0.05), durationSec);

  const endHold = project.endCard?.hold ?? 2;
  let endStart = project.endCard?.start;
  if (endStart == null) {
    const outroPhrases = project.phrases.filter((p) => p.kind === "outro");
    if (outroPhrases.length > 0) {
      const first = outroPhrases[0]!;
      const idx = project.phrases.indexOf(first);
      endStart = spans[idx]!.outStart;
    } else {
      endStart = Math.max(durationSec - endHold, hookEnd);
    }
  }
  endStart = Math.min(Math.max(endStart, hookEnd), durationSec);
  const endEnd = Math.min(durationSec, endStart + endHold);
  const bodyEnd = Math.max(endStart, hookEnd);

  return [
    { section: "hook", startSec: 0, endSec: hookEnd },
    { section: "body", startSec: hookEnd, endSec: bodyEnd },
    { section: "end", startSec: endStart, endSec: endEnd },
  ];
}

export function phraseOutputSpans(
  phrases: PhraseEdl[],
): Array<{ id: string; outStart: number; outEnd: number }> {
  let t = 0;
  const spans: Array<{ id: string; outStart: number; outEnd: number }> = [];
  for (const p of phrases) {
    const dur = p.e - p.s;
    const outStart = t;
    const outEnd = t + dur;
    spans.push({ id: p.id, outStart, outEnd });
    t = outEnd + p.gapAfter;
  }
  return spans;
}

export function houseFfmpegEqFilter(grade: HouseGrade, extra?: string): string {
  let filter = `eq=contrast=${grade.contrast}:saturation=${grade.saturation}:gamma=${grade.gamma}`;
  if (grade.brightness != null) {
    filter += `:brightness=${grade.brightness}`;
  }
  if (extra) filter += `,${extra}`;
  return filter;
}