import {
  COLOR_GRADE_CSS,
  resolveVisualLook,
  type EditRecipe,
} from "@cntnt/edit-recipe";
import {
  ReelComposition,
  recipeDurationInFrames,
} from "@cntnt/remotion-templates";
import { Player } from "@remotion/player";
import { useEffect, useMemo, useState } from "react";
import { useStudioPreviewVideo } from "../hooks/useStudioPreviewVideo";
import reelStyles from "./CaptionStack.module.css";
import { LookPreviewOverlay } from "./LookPreviewOverlay";
import styles from "./StudioReelPreview.module.css";

function ReelPrepareAurora() {
  return (
    <div className={reelStyles.reelAurora} aria-hidden>
      <span className={reelStyles.auroraOrb} />
      <span className={reelStyles.auroraOrb} />
      <span className={reelStyles.auroraOrb} />
      <span className={reelStyles.auroraOrb} />
    </div>
  );
}

interface StudioReelPreviewProps {
  recipe?: EditRecipe;
  mediaFiles: File[];
  blobUrlsByFileName?: Record<string, string>;
  preparingReel?: boolean;
  /** Hide inline aurora when the page-level generating backdrop is active. */
  suppressPrepareOverlay?: boolean;
  /** Fade and scale the player when the reel is ready. */
  reelReady?: boolean;
  className?: string;
}

/**
 * Style-pack specimen labels (HOOK / BOLD clean, etc.) belong on Look picker tiles only.
 * Timed captions come from Remotion once a preview video URL is available.
 */
export function shouldShowLookSpecimenOverlay(
  recipe: EditRecipe | undefined,
  showAurora: boolean,
  previewVideoUrl: string | null | undefined,
): boolean {
  return Boolean(recipe && !showAurora && !previewVideoUrl);
}

export function StudioReelPreview({
  recipe,
  mediaFiles,
  blobUrlsByFileName,
  preparingReel = false,
  suppressPrepareOverlay = false,
  reelReady = false,
  className,
}: StudioReelPreviewProps) {
  const { previewVideoUrl } = useStudioPreviewVideo({
    recipe,
    mediaFiles,
    blobUrlsByFileName,
  });
  const [frameReady, setFrameReady] = useState(false);

  useEffect(() => {
    setFrameReady(false);
  }, [previewVideoUrl, recipe?.houseProject?.id, recipe?.durationSec]);

  useEffect(() => {
    if (!previewVideoUrl) {
      setFrameReady(false);
      return;
    }
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      setFrameReady(true);
    };
    const failSafe = window.setTimeout(finish, 8_000);
    video.addEventListener("loadeddata", () => {
      window.clearTimeout(failSafe);
      finish();
    });
    video.addEventListener("error", () => {
      window.clearTimeout(failSafe);
      finish();
    });
    video.src = previewVideoUrl;
    return () => {
      window.clearTimeout(failSafe);
      video.src = "";
    };
  }, [previewVideoUrl]);

  const showAurora =
    !suppressPrepareOverlay &&
    (preparingReel || (Boolean(previewVideoUrl || recipe) && !frameReady));

  const durationInFrames = useMemo(
    () => (recipe ? recipeDurationInFrames(recipe) : 30),
    [recipe],
  );

  const canPlay = Boolean(recipe && previewVideoUrl && frameReady && !preparingReel);
  const gradeFilter = recipe
    ? COLOR_GRADE_CSS[resolveVisualLook(recipe.visual).colorGrade]
    : undefined;

  return (
    <div
      className={[
        reelStyles.reelFrame,
        showAurora ? reelStyles.reelFrameAurora : "",
        styles.frame,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-busy={showAurora || undefined}
    >
      {showAurora ? (
        <>
          <ReelPrepareAurora />
          <div className={reelStyles.reelAuroraScrim} aria-hidden />
          <div className={reelStyles.reelPrepare}>
            <span className={reelStyles.status}>Loading preview…</span>
          </div>
        </>
      ) : null}

      {recipe && previewVideoUrl ? (
        <div
          className={[
            styles.playerLayer,
            canPlay ? styles.playerVisible : "",
            reelReady && canPlay ? styles.playerReveal : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <Player
            component={ReelComposition}
            durationInFrames={durationInFrames}
            compositionWidth={recipe.width}
            compositionHeight={recipe.height}
            fps={recipe.fps}
            style={{
              width: "100%",
              height: "100%",
              filter: gradeFilter,
            }}
            controls
            inputProps={{
              recipe,
              showMaskPreview: false,
              previewVideoUrl,
            }}
          />
        </div>
      ) : null}

      {shouldShowLookSpecimenOverlay(recipe, showAurora, previewVideoUrl) ? (
        <LookPreviewOverlay recipe={recipe} />
      ) : null}

      {!recipe && !preparingReel ? (
        <p className={reelStyles.empty}>
          Your clip preview appears here after analysis.
        </p>
      ) : null}
    </div>
  );
}
