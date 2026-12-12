import type { CSSProperties } from "react";
import { AbsoluteFill } from "remotion";
import { HOOK_FONT_FAMILY } from "./fonts.js";

export type HookTypographyProps = {
  text: string;
  tiltDeg?: number;
  color?: string;
  fontSize?: number;
};

export function HookTypography({
  text,
  tiltDeg = 0,
  color = "#EFEAD8",
  fontSize = 88,
}: HookTypographyProps) {
  const style: CSSProperties = {
    fontFamily: HOOK_FONT_FAMILY,
    fontWeight: 900,
    fontSize,
    color,
    transform: `rotate(${tiltDeg}deg)`,
    textAlign: "center",
    lineHeight: 1.05,
    padding: "0 48px",
    textTransform: "uppercase",
    letterSpacing: "-0.02em",
  };

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <span style={style}>{text}</span>
    </AbsoluteFill>
  );
}