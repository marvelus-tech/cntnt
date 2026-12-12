/** Default editorial visual preset until a brand kit overrides it. */
export const HOUSE_VISUAL_PRESET = "soshl-house" as const;

export const houseBrandColors = {
  text: "#EFEAD8",
  accent: "#C8F55A",
  ink: "#10110E",
} as const;

/** Grade hints for ffmpeg `eq=` in the render worker (Modal). */
export const houseGradeHints = {
  contrast: 1.08,
  saturation: 1.1,
  gamma: 0.97,
} as const;

export const houseCaptionRules = {
  appearSec: 0.16,
  punchKind: "punch" as const,
  connectorKind: "serif" as const,
  sansKind: "sans" as const,
} as const;