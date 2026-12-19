import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { houseColors, houseTypography } from "./tokens.js";

export type EndCardProps = {
  brandName: string;
  /** Reserved for future creator handles; not shown in UI yet. */
  handle?: string;
  logoUrl?: string;
  textColor?: string;
  accentColor?: string;
  inkColor?: string;
};

export function EndCard({
  brandName,
  logoUrl,
  textColor = houseColors.cream,
  accentColor = houseColors.accent,
  inkColor = houseColors.ink,
}: EndCardProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const popFrames = Math.round(0.18 * fps);
  const showLogo = Boolean(logoUrl);

  const logoOpacity = showLogo
    ? interpolate(frame, [0, popFrames], [0, 1], {
        extrapolateRight: "clamp",
      })
    : 0;
  const nameOpacity = interpolate(
    frame,
    showLogo ? [popFrames * 0.2, popFrames * 1.2] : [0, popFrames],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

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
          gap: showLogo ? 28 : 0,
          textAlign: "center",
        }}
      >
        {showLogo ? (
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
              background: "transparent",
            }}
          >
            <img
              src={logoUrl}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
        ) : null}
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
      </div>
    </AbsoluteFill>
  );
}