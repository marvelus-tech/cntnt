import type { EditRecipe, HouseRenderSection } from "@cntnt/edit-recipe";
import {
  ReelComposition,
  recipeDurationInFrames,
} from "@cntnt/remotion-templates";
import { Player } from "@remotion/player";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMediaJob } from "../hooks/useMediaJob";
import { HouseReelReview } from "./HouseReelReview";
import styles from "./ReelExportCard.module.css";

interface ReelExportCardProps {
  recipe?: EditRecipe;
  locked: boolean;
  className?: string;
  canAnalyzeReel?: boolean;
  analyzingReel?: boolean;
  onAnalyzeReel?: () => void;
  onTogglePhraseApproved?: (phraseId: string, approved: boolean) => void;
  onMovePhrase?: (phraseId: string, direction: "up" | "down") => void;
  onWhooshEnabledChange?: (enabled: boolean) => void;
  onEndCardChange?: (patch: { hold: number }) => void;
  reelReviewBusy?: boolean;
}

export function ReelExportCard({
  recipe,
  locked,
  className,
  canAnalyzeReel,
  analyzingReel,
  onAnalyzeReel,
  onTogglePhraseApproved,
  onMovePhrase,
  onWhooshEnabledChange,
  onEndCardChange,
  reelReviewBusy,
}: ReelExportCardProps) {
  const { job, error, exporting, statusLabel, startExport, partialRerender } =
    useMediaJob();
  const [partialSection, setPartialSection] =
    useState<HouseRenderSection | null>(null);

  const durationInFrames = useMemo(
    () => (recipe ? recipeDurationInFrames(recipe) : 30),
    [recipe],
  );

  if (locked || (!recipe && !canAnalyzeReel)) {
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

  if (!recipe && canAnalyzeReel && onAnalyzeReel) {
    return (
      <section
        className={[styles.card, className].filter(Boolean).join(" ")}
        id="reel"
        aria-labelledby="reel-analyze-heading"
      >
        <h2 id="reel-analyze-heading" className={styles.title}>
          House reel draft
        </h2>
        <p className={styles.muted}>
          Run analysis on your uploads to build a proposed cut list before export.
        </p>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.analyzeBtn}
            disabled={analyzingReel}
            onClick={() => void onAnalyzeReel()}
          >
            {analyzingReel ? "Analyzing reel…" : "Analyze reel"}
          </button>
        </div>
        {analyzingReel ? (
          <p className={styles.muted} role="status" aria-live="polite">
            Building cut list from your uploads. This usually takes a few seconds.
          </p>
        ) : null}
      </section>
    );
  }

  if (!recipe) {
    return null;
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
        {canAnalyzeReel && onAnalyzeReel ? (
          <button
            type="button"
            className={styles.analyzeBtn}
            disabled={analyzingReel || exporting}
            onClick={() => void onAnalyzeReel()}
          >
            {analyzingReel ? "Analyzing reel…" : "Analyze reel"}
          </button>
        ) : null}
        <button
          type="button"
          className={styles.exportBtn}
          disabled={exporting || analyzingReel || !recipe.houseProject}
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

      {analyzingReel && !recipe.houseProject ? (
        <p className={styles.muted} role="status" aria-live="polite">
          Building cut list from your uploads. This usually takes a few seconds.
        </p>
      ) : null}

      {recipe.houseProject ? (
        <>
          <HouseReelReview
            project={recipe.houseProject}
            onToggleApproved={onTogglePhraseApproved}
            onMovePhrase={onMovePhrase}
            onWhooshEnabledChange={onWhooshEnabledChange}
            onEndCardChange={onEndCardChange}
            busy={analyzingReel || reelReviewBusy || exporting}
            canPartialRerender={Boolean(job?.outputMp4Url || job?.status === "succeeded")}
            partialRerenderBusy={exporting}
            partialRerenderSection={partialSection}
            onPartialRerender={(section) => {
              setPartialSection(section);
              void partialRerender([section]).finally(() =>
                setPartialSection(null),
              );
            }}
          />
          {recipe.houseProject && !job?.outputMp4Url && job?.status !== "succeeded" ? (
            <p className={styles.muted}>
              Run a full export before section re-renders (hook, body, end).
            </p>
          ) : null}
        </>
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