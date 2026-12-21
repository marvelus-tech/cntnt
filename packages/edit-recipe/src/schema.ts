import { z } from "zod";
import { HOUSE_VISUAL_PRESET } from "./houseDefaults.js";
import {
  ACCENT_COLOR_IDS,
  COLOR_GRADE_IDS,
  STYLE_PACK_IDS,
} from "./visualLook.js";
import {
  houseReelProjectSchema,
  RENDER_PRESETS,
  type HouseRenderSection,
} from "./houseReel.js";
import { HOUSE_EXPORT_TIERS } from "./houseExport.js";
import { pipelineRunManifestSchema } from "./pipelineRunManifest.js";

export { HOUSE_RENDER_SECTIONS } from "./houseReel.js";
export type { HouseRenderSection };
export {
  HOUSE_EXPORT_TIERS,
  HOUSE_WORKER_SECTIONS,
  houseWorkerSectionKey,
  houseWorkerSectionKeys,
  houseStudioSectionFromWorker,
  resolveHouseExportEncode,
  type HouseExportTier,
  type HouseExportEncode,
  type HouseWorkerSection,
} from "./houseExport.js";

export const EXPORT_PRESETS = ["instagram_reel_1080x1920"] as const;
export const VISUAL_PRESETS = [HOUSE_VISUAL_PRESET, "legacy"] as const;
export const COMPOSITION_IDS = [
  "HookTypography",
  "TypewriterLine",
  "BottomCaption",
  "HouseKineticCaption",
  "EndCard",
] as const;
export const AUDIO_PRESETS = [
  "reel_hook_v1",
  "podcast_v1",
  "soshl_house_voice_v1",
  "soshl_house_voice_v2",
] as const;
export const MASK_MODES = ["rembg_keyframes", "none"] as const;

const hookProps = z.object({
  text: z.string().min(1).max(120),
  tiltDeg: z.number().min(-30).max(30).default(0),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#F5F0E6"),
  fontSize: z.number().min(24).max(200).default(88),
});

const typewriterProps = z.object({
  text: z.string().min(1).max(200),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#FFE566"),
  charsPerSec: z.number().min(4).max(40).default(14),
  showCursor: z.boolean().default(true),
});

const bottomCaptionProps = z.object({
  text: z.string().min(1).max(300),
  highlightWord: z.string().max(40).optional(),
  highlightColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#C8F55A"),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#EFEAD8"),
});

const kineticWordProps = z.object({
  text: z.string().min(1).max(40),
  kind: z.enum(["sans", "serif", "punch"]).default("sans"),
});

const houseKineticProps = z.object({
  words: z.array(kineticWordProps).min(1).max(32),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#EFEAD8"),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#C8F55A"),
  baseFontSize: z.number().min(48).max(260).default(120),
  appearSec: z.number().min(0.08).max(0.4).default(0.16),
});

const endCardProps = z.object({
  brandName: z.string().min(1).max(80),
  handle: z.string().min(1).max(40).optional(),
  logoUrl: z.string().url().optional(),
  textColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#EFEAD8"),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#C8F55A"),
  inkColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#10110E"),
});

export const gradeHintsSchema = z.object({
  contrast: z.number().min(0.5).max(2).default(1.08),
  saturation: z.number().min(0).max(2).default(1.1),
  gamma: z.number().min(0.5).max(2).default(0.97),
  brightness: z.number().min(-0.2).max(0.2).optional(),
});

export const visualStyleSchema = z.object({
  preset: z.enum(VISUAL_PRESETS).default(HOUSE_VISUAL_PRESET),
  grade: gradeHintsSchema.optional(),
  /**
   * Look fields are optional so recipes written before style packs still parse.
   * resolveVisualLook() fills bold_clean / natural / lime when a field is omitted.
   */
  stylePack: z.enum(STYLE_PACK_IDS).optional(),
  colorGrade: z.enum(COLOR_GRADE_IDS).optional(),
  accentColor: z.enum(ACCENT_COLOR_IDS).optional(),
});

const textLayerBase = z.object({
  id: z.string().min(1),
  zIndex: z.number().int(),
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  behindSubject: z.boolean().default(false),
});

export const textLayerSchema = z.discriminatedUnion("composition", [
  textLayerBase.extend({
    composition: z.literal("HookTypography"),
    props: hookProps,
  }),
  textLayerBase.extend({
    composition: z.literal("TypewriterLine"),
    props: typewriterProps,
  }),
  textLayerBase.extend({
    composition: z.literal("BottomCaption"),
    props: bottomCaptionProps,
  }),
  textLayerBase.extend({
    composition: z.literal("HouseKineticCaption"),
    props: houseKineticProps,
  }),
  textLayerBase.extend({
    composition: z.literal("EndCard"),
    props: endCardProps,
  }),
]);

export const maskKeyframeSchema = z.object({
  timeSec: z.number().min(0),
  assetUrl: z.string().url().optional(),
  /** Inline stub for tests */
  placeholder: z.boolean().optional(),
});

export const maskTrackSchema = z.object({
  mode: z.enum(MASK_MODES).default("rembg_keyframes"),
  keyframes: z.array(maskKeyframeSchema).min(1),
  interpolate: z.boolean().default(true),
});

export const editRecipeSchema = z
  .object({
    schemaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    id: z.string().optional(),
    title: z.string().max(120).optional(),
    exportPreset: z.enum(EXPORT_PRESETS),
    fps: z.number().int().min(24).max(60).default(30),
    durationSec: z.number().positive().max(90),
    width: z.literal(1080),
    height: z.literal(1920),
    stylePackId: z.string().optional(),
    visual: visualStyleSchema.optional(),
    renderPreset: z.enum(RENDER_PRESETS).default("default"),
    /** House-style full reel project (reference docs/reel-house-reference.md §11). */
    houseProject: houseReelProjectSchema.optional(),
    /** Partial re-render request; worker concatenates sections (stub until segment mux ships). */
    renderSections: z
      .array(z.enum(["hook", "body", "end"]))
      .optional(),
    /** House deliverable tier for Modal/ffmpeg (reference §12 export ladder). */
    houseExportTier: z.enum(HOUSE_EXPORT_TIERS).optional(),
    /** Free-trial / house export: burn subtle R33L watermark into the MP4. */
    exportWatermarked: z.boolean().optional(),
    videoSource: z
      .object({
        url: z.string().url(),
        inPointSec: z.number().min(0).default(0),
      })
      .optional(),
    /** Logical asset path → trusted HTTPS blob URL for Modal export ingest. */
    houseSourceUrls: z.record(z.string().url()).optional(),
    /** Prepare + render contract (probe, STT, cuts, QA gates). */
    pipelineRunManifest: pipelineRunManifestSchema.optional(),
    textLayers: z.array(textLayerSchema).min(1),
    maskTrack: maskTrackSchema.optional(),
    audio: z.object({
      preset: z.enum(AUDIO_PRESETS),
      sourceUrl: z.string().url().optional(),
      duckMusicDb: z.number().min(0).max(24).optional(),
    }),
  })
  .superRefine((recipe, ctx) => {
    for (const layer of recipe.textLayers) {
      if (layer.endSec > recipe.durationSec) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Layer ${layer.id} endSec exceeds durationSec`,
          path: ["textLayers"],
        });
      }
      if (layer.startSec >= layer.endSec) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Layer ${layer.id} has invalid time range`,
          path: ["textLayers"],
        });
      }
    }
    const behind = recipe.textLayers.filter((l) => l.behindSubject);
    if (behind.length > 0 && !recipe.maskTrack) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "maskTrack required when text layers use behindSubject",
        path: ["maskTrack"],
      });
    }
  });

export type EditRecipe = z.infer<typeof editRecipeSchema>;
export type TextLayer = z.infer<typeof textLayerSchema>;

export function parseEditRecipe(input: unknown): EditRecipe {
  return editRecipeSchema.parse(input);
}

export function safeParseEditRecipe(input: unknown) {
  return editRecipeSchema.safeParse(input);
}