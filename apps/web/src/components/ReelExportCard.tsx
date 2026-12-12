import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  ReelComposition,
  recipeDurationInFrames,
} from "@cntnt/remotion-templates";
import { Player } from "@remotion/player";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useMediaJob } from "../hooks/useMediaJob";
import { HouseReelReview } from "./HouseReelReview";
import styles from "./ReelExportCard.module.css";

interface ReelExportCardProps {
  recipe?: EditRecipe;
  locked: boolean;
  className?: string;
}

export function ReelExportCard({ recipe, locked, className }: ReelExportCardProps) {
  const { job, error, exporting, statusLabel, startExport } = useMediaJob();

  const durationInFrames = useMemo(
    () => (recipe ? recipeDurationInFrames(recipe) : 30),
    [recipe],
  );

  if (locked || !recipe) {
    return (
      <section
        className={[styles.card, className].filter(Boolean).join(" ")}
        aria-labelledby="reel-locked-heading"
      >
        <h2 id="reel-locked-heading" className={styles.title}>
          Export Reel
        </h2>
        <p className={styles.muted}>Generate your edit first</p>
      </section>
    );
  }

  return (
    <section
      className={[styles.card, className].filter(Boolean).join(" ")}
      id="reel"
      aria-labelledby="reel-heading"
    >
      <header className={styles.head}>
        <div>
          <h2 id="reel-heading" className={styles.title}>
            Reel export
          </h2>
          <p className={styles.muted}>
            Preview in place, then export MP4. Usually 1 to 3 min. Preview
            timing may differ slightly from the exported file.
          </p>
        </div>
        <Link className={styles.advanced} to="/studio/video">
          Developer preview
        </Link>
      </header>

      <div className={styles.playerWrap}>
        <Player
          component={ReelComposition}
          durationInFrames={durationInFrames}
          compositionWidth={recipe.width}
          compositionHeight={recipe.height}
          fps={recipe.fps}
          style={{ width: "100%", maxWidth: 280, borderRadius: 12 }}
          controls
          inputProps={{ recipe, showMaskPreview: false }}
        />
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.exportBtn}
          disabled={exporting}
          onClick={() => void startExport(recipe)}
        >
          {exporting ? (statusLabel ?? "Exporting…") : "Export MP4"}
        </button>
        {exporting && statusLabel ? (
          <p className={styles.muted} aria-live="polite">
            {statusLabel}
          </p>
        ) : null}
        {job?.outputMp4Url ? (
          <a className={styles.download} href={job.outputMp4Url}>
            Download MP4
          </a>
        ) : null}
      </div>

      {recipe.houseProject ? (
        <HouseReelReview project={recipe.houseProject} />
      ) : null}

      {(error || job?.error) && (
        <p className={styles.error} role="alert">
          {error ?? job?.error ?? "Export failed. Try again."}
        </p>
      )}

      <details className={styles.jsonDisclosure}>
        <summary>View recipe JSON</summary>
        <pre className={styles.json}>{JSON.stringify(recipe, null, 2)}</pre>
      </details>
    </section>
  );
}