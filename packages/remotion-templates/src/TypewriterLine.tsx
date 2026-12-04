import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { HOOK_FONT_FAMILY } from "./fonts.js";

export type TypewriterLineProps = {
  text: string;
  color?: string;
  charsPerSec?: number;
  showCursor?: boolean;
  layerStartSec?: number;
};

export function TypewriterLine({
  text,
  color = "#FFE566",
  charsPerSec = 14,
  showCursor = true,
  layerStartSec = 0,
}: TypewriterLineProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const elapsedSec = frame / fps - layerStartSec;
  const visibleChars = Math.max(
    0,
    Math.min(text.length, Math.floor(elapsedSec * charsPerSec)),
  );
  const visible = text.slice(0, visibleChars);
  const cursorOn = showCursor && Math.floor(frame / (fps / 2)) % 2 === 0;

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "flex-start",
        padding: "120px 64px",
      }}
    >
      <p
        style={{
          fontFamily: HOOK_FONT_FAMILY,
          fontWeight: 700,
          fontSize: 52,
          color,
          margin: 0,
          maxWidth: "100%",
        }}
      >
        {visible}
        {showCursor && cursorOn ? (
          <span style={{ opacity: 0.9 }}>|</span>
        ) : null}
      </p>
    </AbsoluteFill>
  );
}