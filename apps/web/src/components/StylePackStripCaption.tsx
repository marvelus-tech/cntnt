import {
  ACCENT_SWATCHES,
  INK_HEX,
  INK_PILL_GUARD,
  TECH_LINE_PILL,
  type AccentColorId,
  type ColorGradeId,
  type StylePackMeta,
} from "@cntnt/edit-recipe";

/** One hero from the landing pool; same crop on every pack card for comparison. */
export const LOOK_STYLE_PACK_HERO_SRC = "/hero/soshl-hero-coral.webp";

export function previewTokensForPack(
  pack: StylePackMeta,
  selected: boolean,
  liveGrade: ColorGradeId,
  liveAccent: AccentColorId,
): { grade: ColorGradeId; accent: AccentColorId } {
  if (!selected) {
    return { grade: pack.colorGrade, accent: pack.accentColor };
  }
  return { grade: liveGrade, accent: liveAccent };
}

interface StylePackStripCaptionProps {
  pack: StylePackMeta;
  accentId: AccentColorId;
}

/** Mini caption on the pack card photo strip; mirrors export readability guards. */
export function StylePackStripCaption({
  pack,
  accentId,
}: StylePackStripCaptionProps) {
  const accent = ACCENT_SWATCHES[accentId];
  const inkGuard = accentId === "ink" && pack.treatment !== "pill";
  const pill = pack.treatment === "pill";
  const base = inkGuard ? INK_HEX : pack.baseHex;
  const whiteAccent = accentId === "white";
  const accentShadow = whiteAccent
    ? "0 1px 2px rgba(0,0,0,0.55), 0 0 1px rgba(0,0,0,0.85)"
    : undefined;

  return (
    <p
      className="stylePackStripLine"
      style={{
        margin: 0,
        fontFamily: pack.primaryFamily,
        fontWeight: pack.primaryWeight,
        fontStyle:
          pack.contrastStyle === "italic" && !pack.specimenAccent
            ? "italic"
            : "normal",
        fontSize: "clamp(0.72rem, 2.8vw, 0.92rem)",
        lineHeight: 1.12,
        letterSpacing: pack.id === "tech" ? "-0.04em" : "-0.03em",
        textAlign: pack.bodyAlign,
        color: pack.treatment === "stroke" ? accent.hex : base,
        background: pill
          ? TECH_LINE_PILL
          : inkGuard
            ? INK_PILL_GUARD
            : "transparent",
        borderRadius: pill ? 10 : inkGuard ? 8 : 0,
        padding: pill ? "0.2em 0.45em" : inkGuard ? "0.1em 0.35em" : 0,
        WebkitTextStroke:
          pack.treatment === "stroke"
            ? "1px rgba(14,14,14,0.92)"
            : undefined,
        textShadow:
          pack.treatment === "stroke" && whiteAccent
            ? "0 1px 2px rgba(0,0,0,0.65), 0 0 1px rgba(0,0,0,0.9)"
            : pack.treatment === "shadow" || pack.treatment === "stroke"
              ? "0 1px 0 rgba(0,0,0,0.5)"
              : pack.treatment === "editorial"
                ? "0 1px 1px rgba(0,0,0,0.35)"
                : whiteAccent && !pack.specimenAccent
                  ? accentShadow
                  : undefined,
        maxWidth: "92%",
      }}
    >
      {pack.specimen}
      {pack.specimenAccent ? (
        <span
          style={{
            fontFamily: pack.contrastFamily,
            fontWeight: pack.contrastWeight,
            fontStyle: pack.contrastStyle,
            color: accent.hex,
            textShadow: accentShadow,
          }}
        >
          {" "}
          {pack.specimenAccent}
        </span>
      ) : null}
    </p>
  );
}