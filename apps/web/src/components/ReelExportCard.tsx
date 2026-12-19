import type { EditRecipe } from "@cntnt/edit-recipe";
import { buildStubPipelineNotice, type HouseTranscribeStubRow } from "@cntnt/pipeline";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useMediaJob } from "../hooks/useMediaJob";
import { StudioReelPreview } from "./StudioReelPreview";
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
  reelAnalyzeBlocked?: boolean;
  reelAnalyzeBlockedMessage?: string | null;
  onAnalyzeReel?: () => void;
  exportStepStatus?: StepChipStatus;
  mediaFiles?: File[];
  previewBlobUrlsByFileName?: Record<string, string>;
  reelUploadPercent?: number | null;
  showInlinePreview?: boolean;
  onBackToEdit?: () => void;
  onRegenerate?: () => void;
  regenerating?: boolean;
  canRegenerate?: boolean;
}

function ToolbarIconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.iconBtn}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}

function EditIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0 0-3L16.5 4.5a2.1 2.1 0 0 0-3 0L3 15v5h1Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="m13.5 6.5 4 4" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

function RegenerateIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 4v6h6M20 20v-6h-6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 9.5A8.5 8.5 0 0 0 6.2 6.2L4 10M4 14.5A8.5 8.5 0 0 0 17.8 17.8L20 14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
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
  reelAnalyzeBlocked = false,
  reelAnalyzeBlockedMessage,
  onAnalyzeReel,
  exportStepStatus = "active",
  mediaFiles = [],
  previewBlobUrlsByFileName,
  reelUploadPercent = null,
  showInlinePreview = true,
  onBackToEdit,
  onRegenerate,
  regenerating = false,
  canRegenerate = false,
}: ReelExportCardProps) {
  const { job, error, exporting, statusLabel, startExport } = useMediaJob();

  useEffect(() => {
    const notice = buildStubPipelineNotice({
      stubPipeline: reelStubPipeline,
      transcribe: reelTranscribe,
    });
    if (notice && import.meta.env.DEV) {
      console.info("[studio] reel pipeline notice:", notice);
    }
  }, [reelStubPipeline, reelTranscribe]);

  if (locked || (!recipe && !canAnalyzeReel)) {
    return null;
  }

  const headerActions =
    onBackToEdit || onRegenerate ? (
      <div className={styles.toolbarActions}>
        {onBackToEdit ? (
          <ToolbarIconButton label="Back to edit" onClick={onBackToEdit}>
            <EditIcon />
          </ToolbarIconButton>
        ) : null}
        {onRegenerate ? (
          <ToolbarIconButton
            label={regenerating ? "Regenerating" : "Regenerate"}
            onClick={() => void onRegenerate()}
            disabled={!canRegenerate || regenerating}
          >
            <RegenerateIcon />
          </ToolbarIconButton>
        ) : null}
      </div>
    ) : null;

  if (!recipe && canAnalyzeReel) {
    const prepareLabel =
      typeof reelUploadPercent === "number"
        ? `Uploading clips… ${Math.round(reelUploadPercent)}%`
        : analyzingReel
          ? "Analyzing your clips…"
          : "Starting analysis…";

    return (
      <section
        className={[styles.card, className].filter(Boolean).join(" ")}
        aria-labelledby="reel-analyze-heading"
        aria-busy={analyzingReel}
      >
        <header className={styles.toolbar}>
          <StudioStepChip
            step={4}
            label="Export"
            status={exportStepStatus}
            mono
          />
        </header>

        {showInlinePreview ? (
          <StudioReelPreview
            recipe={undefined}
            mediaFiles={mediaFiles}
            blobUrlsByFileName={previewBlobUrlsByFileName}
            preparingReel={analyzingReel}
            reelUploadPercent={reelUploadPercent}
            className={styles.previewFrame}
          />
        ) : null}

        <p
          id="reel-analyze-heading"
          className={styles.muted}
          role="status"
          aria-live="polite"
        >
          {prepareLabel}
        </p>

        {onAnalyzeReel && !analyzingReel ? (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.exportBtn}
              onClick={() => void onAnalyzeReel()}
            >
              Try again
            </button>
          </div>
        ) : null}
      </section>
    );
  }

  if (!recipe) {
    return null;
  }

  const hasPreviewFootage = Boolean(
    recipe.videoSource?.url || mediaFiles.some((f) => f.type.startsWith("video/")),
  );
  const exportBlocked =
    reelAnalyzeBlocked ||
    reelStubPipeline === true ||
    Boolean(
      reelTranscribe?.length &&
        reelTranscribe.every((r) => r.stub),
    );

  return (
    <section
      className={[styles.card, className].filter(Boolean).join(" ")}
      aria-labelledby="reel-heading"
    >
      <header className={styles.toolbar}>
        <h2 id="reel-heading" className={styles.toolbarTitle}>
          <StudioStepChip
            step={4}
            label="Export"
            status={exportStepStatus}
            mono
          />
        </h2>
        {headerActions}
        <Link className={styles.advanced} to="/studio/video">
          Advanced
        </Link>
      </header>

      {showInlinePreview ? (
        <StudioReelPreview
          recipe={recipe}
          mediaFiles={mediaFiles}
          blobUrlsByFileName={previewBlobUrlsByFileName}
          preparingReel={analyzingReel}
          reelUploadPercent={reelUploadPercent}
          className={styles.previewFrame}
        />
      ) : null}

      <p className={styles.muted}>
        {hasPreviewFootage
          ? "Preview your clip with timed captions. Export when you are happy with timing."
          : "Preview timed captions. Export renders your full reel with clips and audio."}
      </p>

      {exportBlocked ? (
        <p className={styles.error} role="alert">
          {reelAnalyzeBlockedMessage ??
            buildStubPipelineNotice({
              stubPipeline: reelStubPipeline,
              transcribe: reelTranscribe,
            }) ??
            "Could not transcribe your voice. Try re-recording or upload again."}
        </p>
      ) : null}

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.exportBtn}
          disabled={
            exporting ||
            analyzingReel ||
            !recipe.houseProject ||
            exportBlocked
          }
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