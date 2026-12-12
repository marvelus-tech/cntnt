import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { houseColors, houseTypography } from "./tokens.js";

export type EndCardProps = {
  brandName: string;
  handle: string;
  logoUrl?: string;
  textColor?: string;
  accentColor?: string;
  inkColor?: string;
};

export function EndCard({
  brandName,
  handle,
  logoUrl,
  textColor = houseColors.cream,
  accentColor = houseColors.accent,
  inkColor = houseColors.ink,
}: EndCardProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const popFrames = Math.round(0.18 * fps);

  const logoOpacity = interpolate(frame, [0, popFrames], [0, 1], {
    extrapolateRight: "clamp",
  });
  const nameOpacity = interpolate(frame, [popFrames * 0.2, popFrames * 1.2], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const handleOpacity = interpolate(frame, [popFrames * 0.8, popFrames * 1.8], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const normalizedHandle = handle.startsWith("@") ? handle : `@${handle}`;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: inkColor,
        justifyContent: "center",
        alignItems: "center",
        padding: 72,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 28,
          textAlign: "center",
        }}
      >
        <div
          style={{
            opacity: logoOpacity,
            width: 160,
            height: 160,
            borderRadius: 36,
            border: `2px solid ${accentColor}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            background: logoUrl ? "transparent" : `color-mix(in srgb, ${accentColor} 18%, ${inkColor})`,
          }}
        >
          {logoUrl ? (
            <img
              src={logoUrl}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <span
              style={{
                fontFamily: houseTypography.sansFamily,
                fontWeight: 900,
                fontSize: 56,
                color: accentColor,
              }}
            >
              {brandName.slice(0, 1).toUpperCase()}
            </span>
          )}
        </div>
        <p
          style={{
            opacity: nameOpacity,
            margin: 0,
            fontFamily: houseTypography.sansFamily,
            fontWeight: 900,
            fontSize: 64,
            color: textColor,
            textTransform: "uppercase",
            letterSpacing: "-0.02em",
          }}
        >
          {brandName}
        </p>
        <p
          style={{
            opacity: handleOpacity,
            margin: 0,
            fontFamily: houseTypography.serifFamily,
            fontStyle: "italic",
            fontSize: 44,
            color: accentColor,
          }}
        >
          {normalizedHandle}
        </p>
      </div>
    </AbsoluteFill>
  );
}