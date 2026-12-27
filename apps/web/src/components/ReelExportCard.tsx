import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  buildStubPipelineNotice,
  stubPipelineTechnicalDetail,
  type HouseTranscribeStubRow,
} from "@cntnt/pipeline";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { MediaJob } from "../hooks/useMediaJob";
import { isExportDownloadReady } from "../lib/mediaJobState";
import {
  BILLING_SETTINGS_PATH,
  exportButtonCostLabel,
  formatExportMp4ButtonLabel,
  exportDurationSecondsFromRecipe,
  EXPORT_MAX_SECONDS,
} from "../lib/creditsConfig";
import {
  BILLING_SKU_REEL_PACK,
  STATIC_BILLING_CATALOG,
} from "../lib/billingCatalog";
import { canAffordReelExport } from "../lib/reelExportAffordance";
import type { InsufficientCreditsError } from "../lib/api/insufficientCredits";
import { useMobileBilling } from "../hooks/useMobileBilling";
import { canShowInAppCheckout } from "../lib/mobileBilling";
import { downloadExportMp4 } from "../lib/downloadExportMp4";
import { exportReadyPosterStyle } from "../lib/runPoster";
import { ReelExportInsufficientCredits } from "./ReelExportInsufficientCredits";
import { ReelReviewDrawer } from "./ReelReviewDrawer";
import { StudioReelPreview } from "./StudioReelPreview";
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
  mediaFiles?: File[];
  previewBlobUrlsByFileName?: Record<string, string>;
  showInlinePreview?: boolean;
  onBackToEdit?: () => void;
  onBackToPreview?: () => void;
  onMakeAnother?: () => void;
  onRegenerate?: () => void;
  regenerating?: boolean;
  canRegenerate?: boolean;
  runId?: string;
  /** Parent page owns the generating overlay; skip duplicate prepare UI in preview. */
  pageGenerating?: boolean;
  /** Results-page error card owns retry; hide duplicate Try again here. */
  hideRetry?: boolean;
  job: MediaJob | null;
  exportError: string | null;
  exportInsufficientCredits?: InsufficientCreditsError | null;
  reelBalance?: number | null;
  billingAdmin?: boolean;
  freeWatermarkedTrialAvailable?: boolean;
  exporting: boolean;
  startExport: (
    recipe: EditRecipe,
    options?: { exportTier?: typeof DEFAULT_EXPORT_TIER },
  ) => Promise<void>;
  resetExport: () => void;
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
  mediaFiles = [],
  previewBlobUrlsByFileName,
  showInlinePreview = true,
  onBackToEdit,
  onBackToPreview,
  onMakeAnother,
  onRegenerate,
  regenerating = false,
  canRegenerate = false,
  pageGenerating = false,
  hideRetry = false,
  job,
  exportError,
  exportInsufficientCredits = null,
  reelBalance = null,
  billingAdmin = false,
  freeWatermarkedTrialAvailable = false,
  exporting,
  startExport,
  resetExport,
}: ReelExportCardProps) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const { policy: mobileCheckoutPolicy } = useMobileBilling();
  const showInAppCheckout = canShowInAppCheckout(mobileCheckoutPolicy);

  useEffect(() => {
    const technical = stubPipelineTechnicalDetail({
      stubPipeline: reelStubPipeline,
      transcribe: reelTranscribe,
    });
    if (technical && import.meta.env.DEV) {
      console.info("[studio] reel pipeline:", technical);
    }
  }, [reelStubPipeline, reelTranscribe]);

  if (locked || (!recipe && !canAnalyzeReel)) {
    return null;
  }

  const houseProject = recipe?.houseProject;

  if (!recipe && canAnalyzeReel) {
    return (
      <section
        className={[styles.card, className].filter(Boolean).join(" ")}
        aria-labelledby="reel-analyze-heading"
        aria-busy={analyzingReel}
      >
        <header className={styles.toolbar}>
          <h2 id="reel-analyze-heading" className={styles.toolbarTitle}>
            Export
          </h2>
          {onBackToEdit ? (
            <button type="button" className={styles.textBtn} onClick={onBackToEdit}>
              Edit
            </button>
          ) : null}
        </header>

        {showInlinePreview ? (
          <StudioReelPreview
            recipe={undefined}
            mediaFiles={mediaFiles}
            blobUrlsByFileName={previewBlobUrlsByFileName}
            preparingReel={analyzingReel}
            suppressPrepareOverlay={pageGenerating}
            className={styles.previewFrame}
          />
        ) : null}

        {reelAnalyzeBlockedMessage ? (
          <p className={styles.errorBanner} role="alert">
            {reelAnalyzeBlockedMessage}
          </p>
        ) : null}

        {onAnalyzeReel && !analyzingReel && !hideRetry ? (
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
    Boolean(reelTranscribe?.length && reelTranscribe.every((r) => r.stub));

  const exportReady = isExportDownloadReady(job);
  const poster = exportReadyPosterStyle();
  const exportDurationSec = exportDurationSecondsFromRecipe(recipe);
  const exportCostLabel = exportButtonCostLabel({
    durationSec: exportDurationSec,
    freeWatermarkedTrialAvailable,
  });
  const reelsNeeded =
    exportCostLabel.kind === "reels" ? exportCostLabel.reels : 0;
  const balanceKnown = typeof reelBalance === "number";
  const cannotAffordExport =
    exportCostLabel.kind === "reels" &&
    balanceKnown &&
    !canAffordReelExport(reelBalance, reelsNeeded, billingAdmin);
  const reelPackPrice =
    STATIC_BILLING_CATALOG.packs.find((p) => p.sku === BILLING_SKU_REEL_PACK)
      ?.priceLabel ?? "$5";
  const needsReelsPurchaseCta =
    showInAppCheckout &&
    cannotAffordExport &&
    !billingAdmin &&
    Boolean(houseProject) &&
    !exportReady &&
    !exportInsufficientCredits;
  const durationForCap = exportDurationSec;
  const overExportCap = durationForCap > EXPORT_MAX_SECONDS;
  const showExportShortfall =
    Boolean(exportInsufficientCredits) || cannotAffordExport;

  return (
    <>
      <section
        className={[styles.card, className].filter(Boolean).join(" ")}
        aria-labelledby="reel-heading"
      >
        <header className={styles.toolbar}>
          <h2 id="reel-heading" className={styles.toolbarTitle}>
            Export
          </h2>
          {!exportReady ? (
            <div className={styles.toolbarActions}>
              {onBackToEdit ? (
                <button
                  type="button"
                  className={styles.textBtn}
                  onClick={() =>
                    handleEditClick(Boolean(houseProject), setReviewOpen, onBackToEdit)
                  }
                >
                  Edit
                </button>
              ) : null}
              {onRegenerate ? (
                <button
                  type="button"
                  className={styles.textBtn}
                  onClick={() => void onRegenerate()}
                  disabled={!canRegenerate || regenerating}
                >
                  {regenerating ? "Refreshing…" : "Refresh captions"}
                </button>
              ) : null}
            </div>
          ) : null}
        </header>

        {exportReady ? (
          <div className={styles.doneCard}>
            <div
              className={styles.donePoster}
              style={{
                background: poster.background,
                color: poster.foreground,
              }}
              aria-hidden
            >
              <span className={styles.donePosterLabel}>Ready</span>
            </div>
            <DoneBody className={styles.doneBody}>
              <p className={styles.doneLead}>Your reel is ready to download.</p>
              {downloadError ? (
                <p className={styles.errorBanner} role="alert">
                  {downloadError}
                </p>
              ) : null}
              <div className={styles.doneActions}>
                <button
                  type="button"
                  className={styles.exportBtn}
                  disabled={downloadBusy || !job?.id}
                  onClick={() => {
                    if (!job?.id) return;
                    setDownloadError(null);
                    setDownloadBusy(true);
                    void downloadExportMp4(job.id)
                      .catch((e: unknown) => {
                        setDownloadError(
                          e instanceof Error ? e.message : "Download failed",
                        );
                      })
                      .finally(() => setDownloadBusy(false));
                  }}
                >
                  {downloadBusy ? "Preparing download…" : "Download MP4"}
                </button>
                {onMakeAnother ? (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => {
                      resetExport();
                      onMakeAnother();
                    }}
                  >
                    Make another
                  </button>
                ) : null}
                {onBackToPreview ? (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={onBackToPreview}
                  >
                    Back to preview
                  </button>
                ) : null}
              </div>
            </DoneBody>
          </div>
        ) : (
          <>
            {showInlinePreview ? (
              <StudioReelPreview
                recipe={recipe}
                mediaFiles={mediaFiles}
                blobUrlsByFileName={previewBlobUrlsByFileName}
                preparingReel={analyzingReel}
                suppressPrepareOverlay={pageGenerating}
                reelReady={Boolean(houseProject) && !analyzingReel}
                className={styles.previewFrame}
              />
            ) : null}

            <p className={styles.muted}>
              {hasPreviewFootage
                ? "Preview timed captions on your clip, then export when timing looks right."
                : "Preview timed captions. Export renders your full reel with clips and audio."}
            </p>

            {exportBlocked ? (
              <p className={styles.errorBanner} role="alert">
                {reelAnalyzeBlockedMessage ??
                  buildStubPipelineNotice({
                    stubPipeline: reelStubPipeline,
                    transcribe: reelTranscribe,
                  }) ??
                  "Could not transcribe your voice. Try re-recording or upload again."}
              </p>
            ) : null}

            <div className={styles.actions}>
              {needsReelsPurchaseCta ? (
                <Link
                  className={styles.exportBtn}
                  to={BILLING_SETTINGS_PATH}
                  aria-describedby="reel-export-cost"
                >
                  Get reels to export · {reelPackPrice}
                </Link>
              ) : (
                <button
                  type="button"
                  className={styles.exportBtn}
                  disabled={
                    exporting ||
                    analyzingReel ||
                    !recipe.houseProject ||
                    exportBlocked ||
                    cannotAffordExport ||
                    overExportCap
                  }
                  onClick={() =>
                    void startExport(recipe, { exportTier: DEFAULT_EXPORT_TIER })
                  }
                  aria-busy={exporting}
                  aria-describedby={
                    showExportCostBadge(
                      exportCostLabel,
                      reelsNeeded,
                      billingAdmin,
                      cannotAffordExport,
                    )
                      ? "reel-export-cost"
                      : undefined
                  }
                >
                  {exporting
                    ? "Exporting…"
                    : formatExportMp4ButtonLabel(exportCostLabel)}
                </button>
              )}
              {showExportCostBadge(exportCostLabel, reelsNeeded, billingAdmin, cannotAffordExport) ? (
                <span id="reel-export-cost" className={styles.costBadge}>
                  {billingAdmin && cannotAffordExport && exportCostLabel.kind === "reels"
                    ? "Owner export"
                    : exportCostLabel.kind === "reels"
                      ? `${reelsNeeded} reel${reelsNeeded === 1 ? "" : "s"}`
                      : exportCostLabel.kind === "free_trial"
                        ? "Watermarked"
                        : "Included"}
                </span>
              ) : null}
            </div>

            {overExportCap ? (
              <p className={styles.errorBanner} role="alert">
                Export is capped at {EXPORT_MAX_SECONDS} seconds. Shorten your reel
                and try again.
              </p>
            ) : null}

            {showExportShortfall &&
            balanceKnown &&
            !needsReelsPurchaseCta ? (
              <ReelExportInsufficientCredits
                balanceReels={reelBalance ?? 0}
                requiredReels={
                  exportInsufficientCredits?.required ?? reelsNeeded
                }
                error={exportInsufficientCredits}
                previewReady={Boolean(houseProject)}
              />
            ) : null}

            {needsReelsPurchaseCta ? (
              <ReelExportInsufficientCredits
                balanceReels={reelBalance ?? 0}
                requiredReels={reelsNeeded}
                previewReady
                variant="ready"
              />
            ) : null}

            {reelTrimNotice && recipe.houseProject ? (
              <p className={styles.trimNotice} role="status" aria-live="polite">
                {reelTrimNotice}
              </p>
            ) : null}

            {(exportError || job?.error) && !exportInsufficientCredits ? (
              <p className={styles.errorBanner} role="alert">
                {exportError ?? job?.error ?? "Export failed. Try again."}
              </p>
            ) : null}
          </>
        )}

        {import.meta.env.DEV ? (
          <details className={styles.devTools}>
            <summary>Developer</summary>
            <Link className={styles.advanced} to="/studio/video">
              Template lab
            </Link>
          </details>
        ) : null}
      </section>

      {houseProject ? (
        <ReelReviewDrawer
          open={reviewOpen}
          onClose={() => setReviewOpen(false)}
          onEditSources={onBackToEdit}
          project={houseProject}
          stubPipeline={reelStubPipeline}
          transcribe={reelTranscribe}
        />
      ) : null}
    </>
  );
}

function showExportCostBadge(
  exportCostLabel: ReturnType<typeof exportButtonCostLabel>,
  reelsNeeded: number,
  billingAdmin: boolean,
  cannotAffordExport: boolean,
): boolean {
  if (exportCostLabel.kind === "reels") return false;
  if (exportCostLabel.kind === "free_trial" || exportCostLabel.kind === "repeat") {
    return true;
  }
  if (billingAdmin && cannotAffordExport) return true;
  return false;
}

function handleEditClick(
  houseProject: boolean,
  openReview: (open: boolean) => void,
  onBackToEdit?: () => void,
) {
  if (houseProject) {
    openReview(true);
    return;
  }
  onBackToEdit?.();
}

/** Lightweight enter wrapper for motion without pulling a motion library. */
function DoneBody({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={className}>{children}</div>;
}