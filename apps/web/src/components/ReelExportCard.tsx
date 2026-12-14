import type {
  EditRecipe,
  HouseExportTier,
  HouseRenderSection,
} from "@cntnt/edit-recipe";
import {
  HOUSE_EXPORT_TIERS,
  resolveHouseExportEncode,
} from "@cntnt/edit-recipe";
import {
  ReelComposition,
  recipeDurationInFrames,
} from "@cntnt/remotion-templates";
import { Player, type PlayerRef } from "@remotion/player";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMediaJob } from "../hooks/useMediaJob";
import { HouseReelReview } from "./HouseReelReview";
import { HouseReelStubBanner } from "./HouseReelStubBanner";
import type { HouseTranscribeStubRow } from "@cntnt/pipeline";
import { StudioStepChip } from "./StudioStepChip";
import type { StepChipStatus } from "./studioStepUtils";
import styles from "./ReelExportCard.module.css";

interface ReelExportCardProps {
  recipe?: EditRecipe;
  locked: boolean;
  className?: string;
  canAnalyzeReel?: boolean;
  analyzingReel?: boolean;
  /** 0–100 while large clips upload to storage before analysis. */
  reelUploadPercent?: number | null;
  reelTrimNotice?: string | null;
  reelStubPipeline?: boolean;
  reelTranscribe?: HouseTranscribeStubRow[];
  onAnalyzeReel?: () => void;
  onTogglePhraseApproved?: (phraseId: string, approved: boolean) => void;
  onMovePhrase?: (phraseId: string, direction: "up" | "down") => void;
  onWhooshEnabledChange?: (enabled: boolean) => void;
  onEndCardChange?: (patch: { hold: number }) => void;
  onExportTierChange?: (tier: HouseExportTier) => void;
  onBrandColorsChange?: (patch: { textColor: string; accent: string }) => void;
  reelReviewBusy?: boolean;
  exportStepStatus?: StepChipStatus;
}

export function ReelExportCard({
  recipe,
  locked,
  className,
  canAnalyzeReel,
  analyzingReel,
  reelUploadPercent,
  reelTrimNotice,
  reelStubPipeline,
  reelTranscribe,
  onAnalyzeReel,
  onTogglePhraseApproved,
  onMovePhrase,
  onWhooshEnabledChange,
  onEndCardChange,
  onExportTierChange,
  onBrandColorsChange,
  reelReviewBusy,
  exportStepStatus = "active",
}: ReelExportCardProps) {
  const { job, error, exporting, statusLabel, startExport, partialRerender } =
    useMediaJob();
  const [partialSection, setPartialSection] =
    useState<HouseRenderSection | null>(null);
  const [previewTimeSec, setPreviewTimeSec] = useState<number | null>(null);
  const [exportTier, setExportTier] = useState<HouseExportTier>("master");
  const playerRef = useRef<PlayerRef>(null);

  useEffect(() => {
    const tier =
      recipe?.houseExportTier ??
      recipe?.houseProject?.exportProfile?.tier ??
      "master";
    setExportTier(tier);
  }, [recipe?.houseExportTier, recipe?.houseProject?.exportProfile?.tier]);

  const durationInFrames = useMemo(
    () => (recipe ? recipeDurationInFrames(recipe) : 30),
    [recipe],
  );

  useEffect(() => {
    if (previewTimeSec == null || !recipe) return;
    const frame = Math.max(
      0,
      Math.min(
        durationInFrames - 1,
        Math.round(previewTimeSec * recipe.fps),
      ),
    );
    playerRef.current?.seekTo(frame);
  }, [previewTimeSec, recipe, durationInFrames]);

  if (locked || (!recipe && !canAnalyzeReel)) {
    return null;
  }

  if (!recipe && canAnalyzeReel && onAnalyzeReel) {
    return (
      <section
        className={[styles.card, className].filter(Boolean).join(" ")}
        id="reel"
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
          Run analysis on your uploads to suggest edits before you download.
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
            {typeof reelUploadPercent === "number"
              ? `Uploading clips… ${Math.round(reelUploadPercent)}%`
              : "Planning cuts from your uploads. This usually takes a few seconds."}
            {typeof reelUploadPercent === "number" ? (
              <progress
                className={styles.uploadProgress}
                max={100}
                value={Math.round(reelUploadPercent)}
              />
            ) : null}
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
            <StudioStepChip
              step={4}
              label="Export"
              status={exportStepStatus}
              mono
            />
          </h2>
          <p className={styles.muted}>
            Preview shows timed captions on a black matte. Your uploaded clips
            are used on export; in-browser video layers are not wired yet.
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

      {recipe.houseProject ? (
        <section
          className={styles.exportLadder}
          aria-labelledby="export-ladder-heading"
        >
          <h3 id="export-ladder-heading" className={styles.exportLadderTitle}>
            Video quality
          </h3>
          <p className={styles.muted}>
            Choose how sharp and large the download should be before you start.
          </p>
          <div
            className={styles.exportTierGrid}
            role="radiogroup"
            aria-label="Video quality"
          >
            {HOUSE_EXPORT_TIERS.map((tier) => {
              const encode = resolveHouseExportEncode(tier);
              const selected = exportTier === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={[
                    styles.exportTierCard,
                    selected ? styles.exportTierCardActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  disabled={exporting || analyzingReel}
                  onClick={() => {
                    setExportTier(tier);
                    onExportTierChange?.(tier);
                  }}
                >
                  <span className={styles.exportTierName}>{encode.label}</span>
                  <span className={styles.exportTierDesc}>
                    {encode.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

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
          onClick={() => void startExport(recipe, { exportTier })}
        >
          {exporting
            ? (statusLabel ?? "Exporting…")
            : `Export ${resolveHouseExportEncode(exportTier).label}`}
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

      {analyzingReel && !recipe.houseProject ? (
        <p className={styles.muted} role="status" aria-live="polite">
          {typeof reelUploadPercent === "number"
            ? `Uploading clips… ${Math.round(reelUploadPercent)}%`
            : "Planning cuts from your uploads. This usually takes a few seconds."}
          {typeof reelUploadPercent === "number" ? (
            <progress
              className={styles.uploadProgress}
              max={100}
              value={Math.round(reelUploadPercent)}
            />
          ) : null}
        </p>
      ) : null}

      {reelTrimNotice && recipe.houseProject ? (
        <p className={styles.trimNotice} role="status" aria-live="polite">
          {reelTrimNotice}
        </p>
      ) : null}

      {recipe.houseProject ? (
        <>
          <HouseReelReview
            project={recipe.houseProject}
            stubPipeline={reelStubPipeline}
            transcribe={reelTranscribe}
            onToggleApproved={onTogglePhraseApproved}
            onMovePhrase={onMovePhrase}
            onWhooshEnabledChange={onWhooshEnabledChange}
            onEndCardChange={onEndCardChange}
            onBrandColorsChange={onBrandColorsChange}
            previewTimeSec={previewTimeSec}
            onPreviewTimeSec={(timeSec) => setPreviewTimeSec(timeSec)}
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
              Download the full reel once before updating individual sections.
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
        <summary>View advanced edit data</summary>
        <pre className={styles.json}>{JSON.stringify(recipe, null, 2)}</pre>
      </details>
    </section>
  );
}