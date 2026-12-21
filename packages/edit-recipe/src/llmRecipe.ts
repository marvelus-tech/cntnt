import {
  AUDIO_PRESETS,
  EXPORT_PRESETS,
  VISUAL_PRESETS,
  safeParseEditRecipe,
  type EditRecipe,
} from "./schema.js";
import { HOUSE_VISUAL_PRESET } from "./houseDefaults.js";
import {
  isAccentColorId,
  isColorGradeId,
  isStylePackId,
} from "./visualLook.js";

export interface ParseLlmRecipeDefaults {
  stylePackId?: string;
  durationSec?: number;
}

/** Unwrap common Grok wrappers before schema validation. */
export function unwrapLlmRecipePayload(parsed: unknown): unknown {
  if (!parsed || typeof parsed !== "object") return parsed;
  const obj = parsed as Record<string, unknown>;
  for (const key of ["editRecipe", "recipe", "EditRecipe"]) {
    const nested = obj[key];
    if (nested && typeof nested === "object") return nested;
  }
  return parsed;
}

const NAMED_COLORS: Record<string, string> = {
  white: "#FFFFFF",
  black: "#000000",
  cream: "#EFEAD8",
  lime: "#C8F55A",
  ink: "#10110E",
};

function coerceHexColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const raw = value.trim();
  const six = /^#([0-9A-Fa-f]{6})$/;
  if (six.test(raw)) return raw;
  const three = /^#([0-9A-Fa-f])([0-9A-Fa-f])([0-9A-Fa-f])$/;
  const m3 = raw.match(three);
  if (m3) {
    return `#${m3[1]}${m3[1]}${m3[2]}${m3[2]}${m3[3]}${m3[3]}`;
  }
  const named = NAMED_COLORS[raw.toLowerCase()];
  if (named) return named;
  return fallback;
}

function coerceUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol === "http:" || u.protocol === "https:") return trimmed;
  } catch {
    /* invalid */
  }
  return undefined;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function coerceCompositionId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  const aliases: Record<string, string> = {
    HouseKinetic: "HouseKineticCaption",
    KineticCaption: "HouseKineticCaption",
    house_kinetic: "HouseKineticCaption",
    BottomCaptionBar: "BottomCaption",
    Hook: "HookTypography",
    Endcard: "EndCard",
  };
  return aliases[normalized] ?? normalized;
}

function coerceAudioPreset(value: unknown): (typeof AUDIO_PRESETS)[number] {
  if (typeof value === "string") {
    const v = value.trim();
    if ((AUDIO_PRESETS as readonly string[]).includes(v)) {
      return v as (typeof AUDIO_PRESETS)[number];
    }
    if (v.includes("house") || v.includes("soshl")) {
      return "soshl_house_voice_v2";
    }
    if (v.includes("podcast")) return "podcast_v1";
  }
  return "reel_hook_v1";
}

function coerceExportPreset(value: unknown): (typeof EXPORT_PRESETS)[number] {
  if (
    typeof value === "string" &&
    (EXPORT_PRESETS as readonly string[]).includes(value)
  ) {
    return value as (typeof EXPORT_PRESETS)[number];
  }
  return "instagram_reel_1080x1920";
}

function coerceVisualPreset(value: unknown): (typeof VISUAL_PRESETS)[number] {
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v.includes("house") || v === HOUSE_VISUAL_PRESET) {
      return HOUSE_VISUAL_PRESET;
    }
    if (v === "legacy") return "legacy";
  }
  return HOUSE_VISUAL_PRESET;
}

function coerceTextLayer(
  layer: Record<string, unknown>,
  durationSec: number,
): Record<string, unknown> {
  const composition = coerceCompositionId(layer.composition);
  let startSec =
    typeof layer.startSec === "number" ? layer.startSec : Number(layer.startSec) || 0;
  let endSec =
    typeof layer.endSec === "number"
      ? layer.endSec
      : Number(layer.endSec) || durationSec;
  startSec = clamp(startSec, 0, Math.max(0, durationSec - 0.1));
  endSec = clamp(endSec, startSec + 0.1, durationSec);
  const props =
    layer.props && typeof layer.props === "object"
      ? { ...(layer.props as Record<string, unknown>) }
      : {};

  if (composition === "HookTypography" && typeof props.text === "string") {
    props.text = props.text.slice(0, 120);
    props.color = coerceHexColor(props.color, "#F5F0E6");
    props.tiltDeg = clamp(Number(props.tiltDeg) || 0, -30, 30);
    props.fontSize = clamp(Number(props.fontSize) || 88, 24, 200);
  }
  if (composition === "TypewriterLine" && typeof props.text === "string") {
    props.text = props.text.slice(0, 200);
    props.color = coerceHexColor(props.color, "#FFE566");
    props.charsPerSec = clamp(Number(props.charsPerSec) || 14, 4, 40);
  }
  if (composition === "BottomCaption" && typeof props.text === "string") {
    props.text = props.text.slice(0, 300);
    props.color = coerceHexColor(props.color, "#EFEAD8");
    props.highlightColor = coerceHexColor(props.highlightColor, "#C8F55A");
    if (typeof props.highlightWord === "string") {
      props.highlightWord = props.highlightWord.slice(0, 40);
    }
  }
  if (composition === "HouseKineticCaption" && Array.isArray(props.words)) {
    props.words = props.words
      .slice(0, 32)
      .map((w) => {
        const row =
          w && typeof w === "object" ? (w as Record<string, unknown>) : {};
        const text =
          typeof row.text === "string" ? row.text.slice(0, 40) : "word";
        const kind = ["sans", "serif", "punch"].includes(String(row.kind))
          ? row.kind
          : "sans";
        return { text, kind };
      })
      .filter((w) => w.text.length > 0);
    if ((props.words as unknown[]).length === 0) {
      props.words = [{ text: "hook", kind: "punch" }];
    }
    props.color = coerceHexColor(props.color, "#EFEAD8");
    props.accentColor = coerceHexColor(props.accentColor, "#C8F55A");
    props.baseFontSize = clamp(Number(props.baseFontSize) || 120, 48, 260);
    props.appearSec = clamp(Number(props.appearSec) || 0.16, 0.08, 0.4);
  }
  if (composition === "EndCard") {
    if (typeof props.brandName === "string") {
      props.brandName = props.brandName.slice(0, 80) || "Your brand";
    } else {
      props.brandName = "Your brand";
    }
    if (typeof props.handle === "string") {
      const h = props.handle.trim().slice(0, 40);
      if (h) {
        props.handle = h.startsWith("@") ? h : `@${h}`;
      } else {
        delete props.handle;
      }
    }
    const logoUrl = coerceUrl(props.logoUrl);
    if (logoUrl) props.logoUrl = logoUrl;
    else delete props.logoUrl;
    props.textColor = coerceHexColor(props.textColor, "#EFEAD8");
    props.accentColor = coerceHexColor(props.accentColor, "#C8F55A");
    props.inkColor = coerceHexColor(props.inkColor, "#10110E");
  }

  return {
    ...layer,
    id: typeof layer.id === "string" && layer.id.trim() ? layer.id : "layer-1",
    composition,
    zIndex: Number.isFinite(Number(layer.zIndex)) ? Number(layer.zIndex) : 10,
    startSec,
    endSec,
    behindSubject: Boolean(layer.behindSubject),
    props,
  };
}

/**
 * Normalize Grok JSON (colors, timings, enums) then validate; throws if still invalid.
 */
export function coerceLlmEditRecipe(
  input: unknown,
  defaults: ParseLlmRecipeDefaults = {},
): unknown {
  if (!input || typeof input !== "object") return input;
  const raw = { ...(input as Record<string, unknown>) };
  const durationSec = clamp(
    Number(raw.durationSec) || defaults.durationSec || 12,
    1,
    90,
  );

  raw.schemaVersion =
    typeof raw.schemaVersion === "string" && /^\d+\.\d+\.\d+$/.test(raw.schemaVersion)
      ? raw.schemaVersion
      : "1.0.0";
  raw.exportPreset = coerceExportPreset(raw.exportPreset);
  raw.fps = clamp(Number(raw.fps) || 30, 24, 60);
  raw.durationSec = durationSec;
  raw.width = 1080;
  raw.height = 1920;
  if (!raw.stylePackId && defaults.stylePackId) {
    raw.stylePackId = defaults.stylePackId;
  }

  if (raw.visual && typeof raw.visual === "object") {
    const visual = { ...(raw.visual as Record<string, unknown>) };
    visual.preset = coerceVisualPreset(visual.preset);
    // Drop unknown look ids so an old model response still validates.
    if (!isStylePackId(visual.stylePack)) delete visual.stylePack;
    if (!isColorGradeId(visual.colorGrade)) delete visual.colorGrade;
    if (!isAccentColorId(visual.accentColor)) delete visual.accentColor;
    raw.visual = visual;
  }

  let textLayers: Array<Record<string, unknown>> | undefined;
  if (Array.isArray(raw.textLayers)) {
    textLayers = raw.textLayers
      .filter((l) => l && typeof l === "object")
      .map((l) => coerceTextLayer(l as Record<string, unknown>, durationSec));
    if (textLayers.length > 0) {
      raw.textLayers = textLayers;
    } else {
      delete raw.textLayers;
      textLayers = undefined;
    }
  }

  const behindLayers = textLayers?.some((l) => Boolean(l.behindSubject)) ?? false;
  if (behindLayers && textLayers) {
    for (const layer of textLayers) {
      layer.behindSubject = false;
    }
  }
  if (raw.maskTrack) {
    delete raw.maskTrack;
  }

  const audio =
    raw.audio && typeof raw.audio === "object"
      ? { ...(raw.audio as Record<string, unknown>) }
      : {};
  audio.preset = coerceAudioPreset(audio.preset);
  const sourceUrl = coerceUrl(audio.sourceUrl);
  if (sourceUrl) audio.sourceUrl = sourceUrl;
  else delete audio.sourceUrl;
  raw.audio = audio;

  return raw;
}

export function parseEditRecipeFromLlm(
  input: unknown,
  defaults: ParseLlmRecipeDefaults = {},
): EditRecipe {
  const unwrapped = unwrapLlmRecipePayload(input);
  const coerced = coerceLlmEditRecipe(unwrapped, defaults);
  const result = safeParseEditRecipe(coerced);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new Error(issue?.message ?? "Invalid LLM recipe JSON");
}