import {
  ACCENT_SWATCHES,
  INK_HEX,
  INK_PILL_GUARD,
  STYLE_PACK_META,
  TECH_LINE_PILL,
  resolveVisualLook,
  type EditRecipe,
} from "@cntnt/edit-recipe";
import styles from "./LookPreviewOverlay.module.css";

interface LookPreviewOverlayProps {
  recipe?: EditRecipe;
}

/** Caption specimen on the 9:16 frame. The video itself gets the grade filter. */
export function LookPreviewOverlay({ recipe }: LookPreviewOverlayProps) {
  const look = resolveVisualLook(recipe?.visual);
  const pack = STYLE_PACK_META[look.stylePack];
  const accent = ACCENT_SWATCHES[look.accentColor];
  const ink = look.accentColor === "ink" && pack.treatment !== "pill";
  const showHook = pack.hookY !== pack.bodyY;

  return (
    <div className={styles.overlay} aria-hidden>
      {showHook ? (
        <CaptionSpecimen
          pack={pack}
          slot="hook"
          accent={accent.hex}
          inkGuard={ink}
          text={pack.id === "tech" ? "hook_" : "HOOK"}
          accentText={pack.id === "tech" ? "" : pack.specimenAccent}
          cursor={pack.id === "tech"}
        />
      ) : null}
      <CaptionSpecimen
        pack={pack}
        slot="body"
        accent={accent.hex}
        inkGuard={ink}
        text={pack.specimen}
        accentText={pack.specimenAccent}
        cursor={false}
      />
    </div>
  );
}

function CaptionSpecimen({
  pack,
  slot,
  accent,
  inkGuard,
  text,
  accentText,
  cursor,
}: {
  pack: (typeof STYLE_PACK_META)[keyof typeof STYLE_PACK_META];
  slot: "hook" | "body";
  accent: string;
  inkGuard: boolean;
  text: string;
  accentText: string;
  cursor: boolean;
}) {
  const align = slot === "hook" ? pack.hookAlign : pack.bodyAlign;
  const x = slot === "hook" ? pack.hookX : pack.bodyX;
  const y = slot === "hook" ? pack.hookY : pack.bodyY;
  const pill = pack.treatment === "pill";
  const base = inkGuard ? INK_HEX : pack.baseHex;
  const position =
    align === "center"
      ? {
          left: "50%",
          width: `${(pack.maxWidth / 1080) * 100}%`,
          transform: "translateX(-50%)",
          textAlign: "center" as const,
        }
      : {
          left: `${(x / 1080) * 100}%`,
          width: `${(pack.maxWidth / 1080) * 100}%`,
          textAlign: "left" as const,
        };

  return (
    <p
      className={styles.line}
      style={{
        top: `${(y / 1920) * 100}%`,
        ...position,
        fontFamily: pack.primaryFamily,
        fontWeight: pack.primaryWeight,
        color: pack.treatment === "stroke" ? accent : base,
        background: pill ? TECH_LINE_PILL : inkGuard ? INK_PILL_GUARD : "transparent",
        borderRadius: pill ? 18 : inkGuard ? 12 : 0,
        padding: pill ? "0.28em 0.55em" : inkGuard ? "0.12em 0.4em" : 0,
        WebkitTextStroke: pack.treatment === "stroke" ? "1.5px rgba(14,14,14,0.94)" : undefined,
        textShadow:
          pack.treatment === "shadow" || pack.treatment === "stroke"
            ? "0 2px 0 rgba(0,0,0,0.45)"
            : undefined,
      }}
    >
      {text}
      {accentText ? (
        <span
          style={{
            fontFamily: pack.contrastFamily,
            fontWeight: pack.contrastWeight,
            fontStyle: pack.contrastStyle,
            color: accent,
          }}
        >
          {" "}
          {accentText}
        </span>
      ) : null}
      {cursor ? <span className={styles.cursor}>|</span> : null}
    </p>
  );
}
