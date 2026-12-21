import { HOUSE_VISUAL_PRESET } from "./houseDefaults.js";

/**
 * Studio Look tokens.
 *
 * Vite loads the same families from Google Fonts in apps/web/index.html
 * (Inter, Instrument Serif, Lora, JetBrains Mono). This repo is not Next.js,
 * so that stylesheet is the stand-in for next/font/google.
 *
 * FFmpeg strings must match apps/render-worker/visual_look.py exactly.
 * CSS filters are the in-browser preview of those grades.
 */

export const STYLE_PACK_IDS = [
  "bold_clean",
  "editorial",
  "indie_film",
  "tech",
] as const;
export const COLOR_GRADE_IDS = [
  "natural",
  "warm_film",
  "moody_tungsten",
] as const;
export const ACCENT_COLOR_IDS = [
  "white",
  "butter",
  "amber",
  "lime",
  "blush",
  "ink",
] as const;

export type StylePackId = (typeof STYLE_PACK_IDS)[number];
export type ColorGradeId = (typeof COLOR_GRADE_IDS)[number];
export type AccentColorId = (typeof ACCENT_COLOR_IDS)[number];

export const DEFAULT_STYLE_PACK: StylePackId = "bold_clean";
export const DEFAULT_COLOR_GRADE: ColorGradeId = "natural";
export const DEFAULT_ACCENT: AccentColorId = "lime";

export interface VisualLook {
  stylePack: StylePackId;
  colorGrade: ColorGradeId;
  accentColor: AccentColorId;
}

export const DEFAULT_VISUAL_LOOK: VisualLook = {
  stylePack: DEFAULT_STYLE_PACK,
  colorGrade: DEFAULT_COLOR_GRADE,
  accentColor: DEFAULT_ACCENT,
};

export interface LookOverrides {
  grade: boolean;
  accent: boolean;
}

export const ACCENT_SWATCHES: Record<
  AccentColorId,
  { label: string; hex: string }
> = {
  white: { label: "White", hex: "#FFFFFF" },
  butter: { label: "Butter", hex: "#F6ED7E" },
  amber: { label: "Amber", hex: "#F2C94C" },
  lime: { label: "Lime", hex: "#C8F55A" },
  blush: { label: "Blush", hex: "#F4A7B9" },
  ink: { label: "Ink", hex: "#10110E" },
};

/** Cream chip behind ink type on styles that do not already draw a dark pill. */
export const INK_PILL_GUARD = "rgba(247,243,233,0.90)";
export const INK_HEX = "#10110E";
export const EDITORIAL_CREAM = "#F7F3E9";
export const TECH_LINE_PILL = "rgba(16,18,20,0.72)";

export const COLOR_GRADE_CSS: Record<ColorGradeId, string> = {
  natural: "contrast(1.06) saturate(1.08)",
  warm_film: "contrast(1.04) saturate(0.95) sepia(0.08)",
  moody_tungsten:
    "contrast(1.15) brightness(0.94) saturate(0.94) sepia(0.14)",
};

export const COLOR_GRADE_FFMPEG: Record<ColorGradeId, string> = {
  natural: "eq=contrast=1.08:saturation=1.1:gamma=0.97",
  warm_film:
    "curves=r='0/0 0.35/0.42 0.7/0.78 1/1':g='0/0 0.45/0.48 1/0.96':b='0/0.05 0.5/0.4 1/0.84',colorbalance=rs=0.06:gs=0.02:bs=-0.08:rm=0.04:bm=-0.05,eq=contrast=1.04:saturation=0.95:gamma=1.02",
  moody_tungsten:
    "eq=contrast=1.15:saturation=0.9:gamma=0.92:brightness=-0.04,colorbalance=rs=0.08:gs=-0.02:bs=-0.1:rm=0.04:bm=-0.06:rh=0.05:bh=-0.08,vignette=angle=PI/4",
};

export const COLOR_GRADE_LABELS: Record<ColorGradeId, string> = {
  natural: "Natural",
  warm_film: "Warm film",
  moody_tungsten: "Moody",
};

type Align = "center" | "left";

export interface StylePackMeta {
  id: StylePackId;
  label: string;
  colorGrade: ColorGradeId;
  accentColor: AccentColorId;
  /** Body caption anchor, 1080x1920. */
  bodyY: number;
  hookY: number;
  bodyX: number;
  hookX: number;
  bodyAlign: Align;
  hookAlign: Align;
  maxWidth: number;
  primaryFamily: string;
  primaryWeight: number;
  contrastFamily: string;
  contrastWeight: number;
  contrastStyle: "normal" | "italic";
  baseHex: string;
  treatment: "shadow" | "editorial" | "stroke" | "pill";
  specimen: string;
  specimenAccent: string;
}

export const STYLE_PACK_META: Record<StylePackId, StylePackMeta> = {
  bold_clean: {
    id: "bold_clean",
    label: "Bold clean",
    colorGrade: "natural",
    accentColor: "lime",
    bodyY: 1120,
    hookY: 320,
    bodyX: 60,
    hookX: 60,
    bodyAlign: "center",
    hookAlign: "center",
    maxWidth: 960,
    primaryFamily: '"Inter", system-ui, sans-serif',
    primaryWeight: 900,
    contrastFamily: '"Instrument Serif", Georgia, serif',
    contrastWeight: 400,
    contrastStyle: "italic",
    baseHex: "#EFEAD8",
    treatment: "shadow",
    specimen: "BOLD",
    specimenAccent: "clean",
  },
  editorial: {
    id: "editorial",
    label: "Editorial",
    colorGrade: "warm_film",
    accentColor: "blush",
    bodyY: 1260,
    hookY: 1260,
    bodyX: 76,
    hookX: 76,
    bodyAlign: "left",
    hookAlign: "left",
    maxWidth: 760,
    primaryFamily: '"Instrument Serif", Georgia, serif',
    primaryWeight: 400,
    contrastFamily: '"Instrument Serif", Georgia, serif',
    contrastWeight: 400,
    contrastStyle: "italic",
    baseHex: EDITORIAL_CREAM,
    treatment: "editorial",
    specimen: "The cut",
    specimenAccent: "holds",
  },
  indie_film: {
    id: "indie_film",
    label: "Indie film",
    colorGrade: "warm_film",
    accentColor: "butter",
    bodyY: 1150,
    hookY: 1150,
    bodyX: 110,
    hookX: 110,
    bodyAlign: "center",
    hookAlign: "center",
    maxWidth: 860,
    primaryFamily: '"Lora", Georgia, serif',
    primaryWeight: 700,
    contrastFamily: '"Lora", Georgia, serif',
    contrastWeight: 700,
    contrastStyle: "normal",
    baseHex: "#F6ED7E",
    treatment: "stroke",
    specimen: "one take",
    specimenAccent: "",
  },
  tech: {
    id: "tech",
    label: "Tech",
    colorGrade: "moody_tungsten",
    accentColor: "amber",
    bodyY: 940,
    hookY: 420,
    bodyX: 84,
    hookX: 84,
    bodyAlign: "center",
    hookAlign: "left",
    maxWidth: 900,
    primaryFamily: '"JetBrains Mono", ui-monospace, monospace',
    primaryWeight: 500,
    contrastFamily: '"JetBrains Mono", ui-monospace, monospace',
    contrastWeight: 500,
    contrastStyle: "normal",
    baseHex: "#FFFFFF",
    treatment: "pill",
    specimen: "ship()",
    specimenAccent: "ok",
  },
};

const STYLE_PACK_SET = new Set<string>(STYLE_PACK_IDS);
const COLOR_GRADE_SET = new Set<string>(COLOR_GRADE_IDS);
const ACCENT_SET = new Set<string>(ACCENT_COLOR_IDS);

export function isStylePackId(value: unknown): value is StylePackId {
  return typeof value === "string" && STYLE_PACK_SET.has(value);
}

export function isColorGradeId(value: unknown): value is ColorGradeId {
  return typeof value === "string" && COLOR_GRADE_SET.has(value);
}

export function isAccentColorId(value: unknown): value is AccentColorId {
  return typeof value === "string" && ACCENT_SET.has(value);
}

/** Missing or unknown fields resolve to bold_clean / natural / lime. */
export function resolveVisualLook(visual: unknown): VisualLook {
  const row =
    visual && typeof visual === "object"
      ? (visual as Record<string, unknown>)
      : {};
  return {
    stylePack: isStylePackId(row.stylePack) ? row.stylePack : DEFAULT_STYLE_PACK,
    colorGrade: isColorGradeId(row.colorGrade)
      ? row.colorGrade
      : DEFAULT_COLOR_GRADE,
    accentColor: isAccentColorId(row.accentColor)
      ? row.accentColor
      : DEFAULT_ACCENT,
  };
}

/** Fields written onto recipe.visual. Old recipes omit these and still parse. */
export function serializeVisualLook(look: VisualLook): VisualLook {
  return {
    stylePack: look.stylePack,
    colorGrade: look.colorGrade,
    accentColor: look.accentColor,
  };
}

/**
 * A saved grade or accent counts as an override only when the field was
 * actually stored and it differs from the pack recommendation. Omitted
 * fields stay free so the next pack tap can fill its defaults.
 */
export function overridesFromVisual(visual: unknown): LookOverrides {
  const row =
    visual && typeof visual === "object"
      ? (visual as Record<string, unknown>)
      : {};
  const look = resolveVisualLook(visual);
  const pack = STYLE_PACK_META[look.stylePack];
  return {
    grade: isColorGradeId(row.colorGrade) && row.colorGrade !== pack.colorGrade,
    accent:
      isAccentColorId(row.accentColor) && row.accentColor !== pack.accentColor,
  };
}

/** Pack tap applies that pack's grade and accent unless the user overrode them. */
export function lookAfterPackChange(
  current: VisualLook,
  stylePack: StylePackId,
  overrides: LookOverrides,
): VisualLook {
  const pack = STYLE_PACK_META[stylePack];
  return {
    stylePack,
    colorGrade: overrides.grade ? current.colorGrade : pack.colorGrade,
    accentColor: overrides.accent ? current.accentColor : pack.accentColor,
  };
}

export function colorGradeFfmpegFilter(grade: ColorGradeId): string {
  return COLOR_GRADE_FFMPEG[grade];
}

type LookRecipe = {
  visual?: {
    preset?: string;
    grade?: unknown;
    stylePack?: StylePackId;
    colorGrade?: ColorGradeId;
    accentColor?: AccentColorId;
  };
};

/** Keep the legacy eq grade dict. The named colorGrade wins at render time. */
export function mergeVisualLook<T extends LookRecipe>(
  recipe: T,
  look: VisualLook,
): T {
  const prev = recipe.visual;
  const visual = {
    preset: prev?.preset ?? HOUSE_VISUAL_PRESET,
    ...(prev?.grade ? { grade: prev.grade } : {}),
    ...serializeVisualLook(look),
  };
  return { ...recipe, visual } as T;
}
