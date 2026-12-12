/**
 * Soshl house reel preset (`soshl-house`). See docs/soshl-house-style-reel-spec.md.
 * Reference grade hints map to ffmpeg `eq=` in the Modal worker later.
 */
export const SOSHL_HOUSE_PRESET = "soshl-house" as const;

export const houseColors = {
  cream: "#EFEAD8",
  accent: "#C8F55A",
  ink: "#10110E",
} as const;

export const houseGradeDefault = {
  contrast: 1.08,
  saturation: 1.1,
  gamma: 0.97,
} as const;

export const houseTypography = {
  sansFamily:
    'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  serifFamily: '"Instrument Serif", Georgia, "Times New Roman", serif',
  appearSec: 0.16,
  captionSizeRangePx: [95, 260] as const,
} as const;