import type { EditRecipe, TextLayer } from "@cntnt/edit-recipe";
import { AbsoluteFill, Sequence, useVideoConfig } from "remotion";
import { BottomCaption } from "./BottomCaption.js";
import { HookTypography } from "./HookTypography.js";
import { TypewriterLine } from "./TypewriterLine.js";

export type ReelCompositionProps = {
  recipe: EditRecipe;
  /** When true, layers with behindSubject render under a placeholder matte */
  showMaskPreview?: boolean;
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
  } else {
    inner = <BottomCaption {...layer.props} />;
  }

  return (
    <Sequence from={from} durationInFrames={duration} name={layer.id}>
      {inner}
    </Sequence>
  );
}

export function ReelComposition({ recipe, showMaskPreview = true }: ReelCompositionProps) {
  const sorted = [...recipe.textLayers].sort((a, b) => a.zIndex - b.zIndex);
  const behind = sorted.filter((l) => l.behindSubject);
  const front = sorted.filter((l) => !l.behindSubject);
  const hasMask = Boolean(recipe.maskTrack) && showMaskPreview;

  return (
    <AbsoluteFill style={{ backgroundColor: "#121212" }}>
      {recipe.videoSource ? (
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
    </AbsoluteFill>
  );
}

export function recipeDurationInFrames(recipe: EditRecipe): number {
  return Math.max(1, Math.round(recipe.durationSec * recipe.fps));
}