import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  ReelComposition,
  recipeDurationInFrames,
} from "@cntnt/remotion-templates";
import { Player, type PlayerRef } from "@remotion/player";
import { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { useMediaJob } from "../hooks/useMediaJob";
import { HouseReelStubBanner } from "./HouseReelStubBanner";
import type { HouseTranscribeStubRow } from "@cntnt/pipeline";
import { StudioStepChip } from "./StudioStepChip";
import type { StepChipStatus } from "./studioStepUtils";
import styles from "./ReelExportCard.module.css";

/** Studio uses a single export profile; quality tiers are not exposed in the UI. */
const DEFAULT_EXPORT_TIER = "master" as const;

interface ReelExportCardProps {
  recipe?: EditRecipe;
  locked: boolean;
  className?: string;
  canAnalyzeReel?: boolean;
  analyzingReel?: boolean;
  reelTrimNotice?: string | null;
  reelStubPipeline?: boolean;
  reelTranscribe?: HouseTranscribeStubRow[];
  onAnalyzeReel?: () => void;
  exportStepStatus?: StepChipStatus;
}

export function ReelExportCard({
  recipe,
  locked,
  className,
  canAnalyzeReel,
  analyzingReel,
  reelTrimNotice,
  reelStubPipeline,
  reelTranscribe,
  onAnalyzeReel,
  exportStepStatus = "active",
}: ReelExportCardProps) {
  const { job, error, exporting, statusLabel, startExport } = useMediaJob();
  const playerRef = useRef<PlayerRef>(null);

  const durationInFrames = useMemo(
    () => (recipe ? recipeDurationInFrames(recipe) : 30),
    [recipe],
  );

  if (locked || (!recipe && !canAnalyzeReel)) {
    return null;
  }

  if (!recipe && canAnalyzeReel && onAnalyzeReel) {
    return (
      <section
        className={[styles.card, className].filter(Boolean).join(" ")}
        aria-labelledby="reel-analyze-heading"
      >
        <h2 id="reel-analyze-heading" className={styles.title}>
          <StudioStepChip
            step={4}
            label="Export"
            status={exportStepStatus}
            mono
          />
          <span className={styles.titleSub}>Reel draft</span>
        </h2>
        <p className={styles.muted}>
          Run analysis on your uploads to build a preview before you download.
        </p>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.analyzeBtn}
            disabled={analyzingReel}
            onClick={() => void onAnalyzeReel()}
            aria-busy={analyzingReel}
          >
            {analyzingReel ? "Making reel…" : "Analyze reel"}
          </button>
        </div>
      </section>
    );
  }

  if (!recipe) {
    return null;
  }

  return (
    <section
      className={[styles.card, className].filter(Boolean).join(" ")}
      aria-labelledby="reel-heading"
    >
      <header className={styles.head}>
        <div>
          <h2 id="reel-heading" className={styles.title}>
            <StudioStepChip
              step={4}
              label="Export"
              status={exportStepStatus}
              mono
            />
          </h2>
          <p className={styles.muted}>
            Preview timed captions on a black matte. Uploaded clips are used on
            export; in-browser video layers are not wired yet.
          </p>
        </div>
        <Link className={styles.advanced} to="/studio/video">
          Advanced tools
        </Link>
      </header>

      <HouseReelStubBanner
        stubPipeline={reelStubPipeline}
        transcribe={reelTranscribe}
      />

      <div className={styles.playerWrap}>
        <Player
          ref={playerRef}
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
          disabled={exporting || analyzingReel || !recipe.houseProject}
          onClick={() =>
            void startExport(recipe, { exportTier: DEFAULT_EXPORT_TIER })
          }
          aria-busy={exporting}
        >
          {exporting ? (statusLabel ?? "Exporting…") : "Export"}
        </button>
        {exporting && statusLabel ? (
          <p className={styles.muted} aria-live="polite">
            {statusLabel}
          </p>
        ) : null}
        {job?.outputMp4Url ? (
          <a className={styles.download} href={job.outputMp4Url}>
            Download your video
          </a>
        ) : null}
      </div>

      {reelTrimNotice && recipe.houseProject ? (
        <p className={styles.trimNotice} role="status" aria-live="polite">
          {reelTrimNotice}
        </p>
      ) : null}

      {(error || job?.error) && (
        <p className={styles.error} role="alert">
          {error ?? job?.error ?? "Export failed. Try again."}
        </p>
      )}
    </section>
  );
}