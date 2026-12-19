import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  ReelComposition,
  recipeDurationInFrames,
} from "@cntnt/remotion-templates";
import { Player } from "@remotion/player";
import { useEffect, useMemo, useState } from "react";
import { useStudioPreviewVideo } from "../hooks/useStudioPreviewVideo";
import reelStyles from "./CaptionStack.module.css";
import styles from "./StudioReelPreview.module.css";

function ReelPrepareAurora({
  reelUploadPercent,
}: {
  reelUploadPercent: number | null;
}) {
  const label =
    typeof reelUploadPercent === "number"
      ? `Uploading clips… ${Math.round(reelUploadPercent)}%`
      : "Analyzing your clips. This usually takes a few seconds.";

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
  reelUploadPercent?: number | null;
  className?: string;
}

export function StudioReelPreview({
  recipe,
  mediaFiles,
  blobUrlsByFileName,
  preparingReel = false,
  reelUploadPercent = null,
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
    preparingReel || (Boolean(previewVideoUrl || recipe) && !frameReady);

  const durationInFrames = useMemo(
    () => (recipe ? recipeDurationInFrames(recipe) : 30),
    [recipe],
  );

  const canPlay = Boolean(recipe && previewVideoUrl && frameReady && !preparingReel);

  const statusLabel =
    typeof reelUploadPercent === "number"
      ? `Uploading clips… ${Math.round(reelUploadPercent)}%`
      : preparingReel
        ? "Analyzing your clips. This usually takes a few seconds."
        : null;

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
          <ReelPrepareAurora reelUploadPercent={reelUploadPercent} />
          <div className={reelStyles.reelAuroraScrim} aria-hidden />
          {statusLabel ? (
            <div className={reelStyles.reelPrepare}>
              <p className={reelStyles.status}>{statusLabel}</p>
              {typeof reelUploadPercent === "number" ? (
                <progress
                  className={reelStyles.uploadProgress}
                  max={100}
                  value={Math.round(reelUploadPercent)}
                  aria-label="Upload progress"
                />
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}

      {recipe && previewVideoUrl ? (
        <div
          className={[
            styles.playerLayer,
            canPlay ? styles.playerVisible : "",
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
            style={{ width: "100%", height: "100%" }}
            controls
            inputProps={{
              recipe,
              showMaskPreview: false,
              previewVideoUrl,
            }}
          />
        </div>
      ) : !preparingReel && !recipe ? (
        <p className={reelStyles.empty}>
          Your clip preview appears here after analysis.
        </p>
      ) : null}
    </div>
  );
}