import type { EditRecipe, TextLayer } from "@cntnt/edit-recipe";
import { HOUSE_VISUAL_PRESET } from "@cntnt/edit-recipe";
import { AbsoluteFill, Sequence, useVideoConfig, Video } from "remotion";
import { BottomCaption } from "./BottomCaption.js";
import { EndCard } from "./EndCard.js";
import { HookTypography } from "./HookTypography.js";
import { HouseKineticCaption } from "./HouseKineticCaption.js";
import { TypewriterLine } from "./TypewriterLine.js";
import { houseColors } from "./tokens.js";

export type ReelCompositionProps = {
  recipe: EditRecipe;
  /** When true, layers with behindSubject render under a placeholder matte */
  showMaskPreview?: boolean;
  /**
   * Browser preview URL (`blob:` or HTTPS). Overrides `recipe.videoSource.url`
   * without mutating the recipe (e.g. local File object URLs).
   */
  previewVideoUrl?: string;
};

function LayerView({ layer }: { layer: TextLayer }) {
  const { fps } = useVideoConfig();
  const from = Math.round(layer.startSec * fps);
  const duration = Math.max(1, Math.round((layer.endSec - layer.startSec) * fps));

  let inner = null;
  if (layer.composition === "HookTypography") {
    inner = <HookTypography {...layer.props} />;
  } else if (layer.composition === "TypewriterLine") {
    inner = (
      <TypewriterLine {...layer.props} layerStartSec={layer.startSec} />
    );
  } else if (layer.composition === "HouseKineticCaption") {
    inner = <HouseKineticCaption {...layer.props} />;
  } else if (layer.composition === "EndCard") {
    inner = <EndCard {...layer.props} />;
  } else {
    inner = <BottomCaption {...layer.props} />;
  }

  return (
    <Sequence from={from} durationInFrames={duration} name={layer.id}>
      {inner}
    </Sequence>
  );
}

function HouseFinishOverlay() {
  return (
    <>
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgb(16 17 14 / 55%) 0%, transparent 32%)",
          pointerEvents: "none",
        }}
      />
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse 90% 85% at 50% 45%, transparent 30%, rgb(0 0 0 / 48%) 100%)",
          pointerEvents: "none",
        }}
      />
      <AbsoluteFill
        style={{
          opacity: 0.12,
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")",
          mixBlendMode: "overlay",
          pointerEvents: "none",
        }}
      />
    </>
  );
}

export function ReelComposition({
  recipe,
  showMaskPreview = true,
  previewVideoUrl,
}: ReelCompositionProps) {
  const { fps } = useVideoConfig();
  const sorted = [...recipe.textLayers].sort((a, b) => a.zIndex - b.zIndex);
  const behind = sorted.filter((l) => l.behindSubject);
  const front = sorted.filter((l) => !l.behindSubject);
  const hasMask = Boolean(recipe.maskTrack) && showMaskPreview;
  const visualPreset = recipe.visual?.preset ?? HOUSE_VISUAL_PRESET;
  const useHouseFinish = visualPreset === HOUSE_VISUAL_PRESET;
  const resolvedVideoUrl = previewVideoUrl ?? recipe.videoSource?.url;
  const crossOrigin =
    resolvedVideoUrl?.startsWith("https://") ? ("anonymous" as const) : undefined;
  const inPointSec = recipe.videoSource?.inPointSec ?? 0;
  const startFromFrame = Math.max(0, Math.round(inPointSec * fps));

  return (
    <AbsoluteFill style={{ backgroundColor: houseColors.ink }}>
      {resolvedVideoUrl ? (
        <AbsoluteFill>
          <Video
            src={resolvedVideoUrl}
            crossOrigin={crossOrigin}
            startFrom={startFromFrame}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        </AbsoluteFill>
      ) : recipe.videoSource ? (
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(160deg, #2a2a2a 0%, #0d0d0d 55%, #1f1a14 100%)",
          }}
        />
      ) : null}
      {hasMask ? (
        <AbsoluteFill
          style={{
            boxShadow: "inset 0 0 0 2px rgba(255,229,102,0.25)",
          }}
        />
      ) : null}
      {behind.map((layer) => (
        <LayerView key={layer.id} layer={layer} />
      ))}
      {hasMask ? (
        <AbsoluteFill
          style={{
            background:
              "radial-gradient(ellipse 55% 70% at 50% 42%, transparent 0%, rgba(0,0,0,0.55) 100%)",
            pointerEvents: "none",
          }}
        />
      ) : null}
      {front.map((layer) => (
        <LayerView key={layer.id} layer={layer} />
      ))}
      {useHouseFinish ? <HouseFinishOverlay /> : null}
    </AbsoluteFill>
  );
}

export function recipeDurationInFrames(recipe: EditRecipe): number {
  return Math.max(1, Math.round(recipe.durationSec * recipe.fps));
}