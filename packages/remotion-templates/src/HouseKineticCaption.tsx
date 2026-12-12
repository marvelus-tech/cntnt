import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { AbsoluteFill } from "remotion";
import { houseColors, houseTypography } from "./tokens.js";

export type HouseKineticWord = {
  text: string;
  kind?: "sans" | "serif" | "punch";
};

export type HouseKineticCaptionProps = {
  words: HouseKineticWord[];
  color?: string;
  accentColor?: string;
  baseFontSize?: number;
  appearSec?: number;
};

export function HouseKineticCaption({
  words,
  color = houseColors.cream,
  accentColor = houseColors.accent,
  baseFontSize = 120,
  appearSec = houseTypography.appearSec,
}: HouseKineticCaptionProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const appearFrames = Math.max(1, Math.round(appearSec * fps));

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        padding: "0 56px",
      }}
    >
      <p
        style={{
          margin: 0,
          textAlign: "center",
          lineHeight: 1.05,
          maxWidth: 960,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "0.12em 0.22em",
        }}
      >
        {words.map((word, index) => {
          const wordStartFrame = Math.round(index * appearSec * fps);
          const localFrame = frame - wordStartFrame;
          const opacity = interpolate(localFrame, [0, appearFrames], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          const rise = interpolate(localFrame, [0, appearFrames], [14, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          const kind = word.kind ?? "sans";
          const isPunch = kind === "punch";
          const isSerif = kind === "serif";
          const size = isPunch ? baseFontSize : isSerif ? baseFontSize * 0.72 : baseFontSize * 0.88;

          return (
            <span
              key={`${word.text}-${index}`}
              style={{
                opacity,
                transform: `translateY(${rise}px)`,
                display: "inline-block",
                fontFamily: isSerif
                  ? houseTypography.serifFamily
                  : houseTypography.sansFamily,
                fontStyle: isSerif ? "italic" : "normal",
                fontWeight: isPunch ? 900 : isSerif ? 400 : 800,
                fontSize: size,
                color: isPunch ? accentColor : color,
                textTransform: isPunch || kind === "sans" ? "uppercase" : "none",
                letterSpacing: isPunch ? "-0.03em" : "-0.02em",
              }}
            >
              {word.text}
            </span>
          );
        })}
      </p>
    </AbsoluteFill>
  );
}