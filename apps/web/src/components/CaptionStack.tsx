import type { EditRecipe } from "@cntnt/edit-recipe";
import type { GenerateResult, PlatformOutput } from "@cntnt/pipeline";
import { InstagramOutputCard } from "./InstagramOutputCard";
import { SourcesUsed } from "./SourcesUsed";
import { StudioReelPreview } from "./StudioReelPreview";
import styles from "./CaptionStack.module.css";

interface CaptionStackProps {
  busy: boolean;
  result: GenerateResult | null;
  captionVariants?: PlatformOutput[];
  activeVariantIndex?: number;
  onSelectVariant?: (index: number) => void;
  regenerating?: boolean;
  onRegenerate?: () => void;
  onCopyReady?: (focusCopy: () => void) => void;
  className?: string;
  compact?: boolean;
  hideRegenerate?: boolean;
  /** House reel upload / analysis while preview is still empty or captions are shown. */
  preparingReel?: boolean;
  pageGenerating?: boolean;
  /** Mobile step 3: show 9:16 preview here when export pane is hidden. */
  showReelPreview?: boolean;
  /** Step 4 / export column owns upload+analyze preview; skip duplicate prepare UI here. */
  exportOwnsReelPreview?: boolean;
  recipe?: EditRecipe;
  mediaFiles?: File[];
  previewBlobUrlsByFileName?: Record<string, string>;
}

function ReelPreparePreview({
  reelUploadPercent,
}: {
  reelUploadPercent: number | null;
}) {
  const label =
    typeof reelUploadPercent === "number"
      ? `Uploading clips… ${Math.round(reelUploadPercent)}%`
      : "Analyzing your clips. This usually takes a few seconds.";

  return (
    <div
      className={`${styles.reelFrame} ${styles.reelFrameAurora}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-labelledby="reel-prepare-status"
    >
      <div className={styles.reelAurora} aria-hidden>
        <span className={styles.auroraOrb} />
        <span className={styles.auroraOrb} />
        <span className={styles.auroraOrb} />
        <span className={styles.auroraOrb} />
      </div>
      <div className={styles.reelAuroraScrim} aria-hidden />
      <div className={styles.reelPrepare}>
        <p id="reel-prepare-status" className={styles.status}>
          {label}
        </p>
        {typeof reelUploadPercent === "number" ? (
          <progress
            className={styles.uploadProgress}
            max={100}
            value={Math.round(reelUploadPercent)}
            aria-label="Upload progress"
          />
        ) : null}
      </div>
    </div>
  );
}

export function CaptionStack({
  busy,
  result,
  captionVariants,
  activeVariantIndex = 0,
  onSelectVariant,
  regenerating,
  onRegenerate,
  onCopyReady,
  className,
  compact,
  hideRegenerate,
  preparingReel = false,
  pageGenerating = false,
  showReelPreview = false,
  exportOwnsReelPreview = false,
  recipe,
  mediaFiles = [],
  previewBlobUrlsByFileName,
}: CaptionStackProps) {
  const rootClass = [styles.stack, compact ? styles.stackCompact : "", className]
    .filter(Boolean)
    .join(" ");

  if (busy && !result && !pageGenerating) {
    return (
      <section
        className={[rootClass, styles.stackFill].filter(Boolean).join(" ")}
        aria-live="polite"
        aria-busy="true"
      >
        <div className={styles.generating}>
          <span className={styles.sparkle} aria-hidden>
            ✦
          </span>
          <p className={styles.status}>Building your edit…</p>
        </div>
      </section>
    );
  }

  if (busy && !result && pageGenerating) {
    return (
      <section
        className={[rootClass, styles.stackFill, styles.stackGhost].filter(Boolean).join(" ")}
        aria-hidden
      />
    );
  }

  if (!result) {
    return (
      <section
        className={[rootClass, styles.stackFill].filter(Boolean).join(" ")}
        aria-labelledby={
          preparingReel ? "reel-prepare-status" : "output-placeholder"
        }
      >
        {preparingReel || showReelPreview ? (
          <StudioReelPreview
            recipe={recipe}
            mediaFiles={mediaFiles}
            blobUrlsByFileName={previewBlobUrlsByFileName}
            preparingReel={preparingReel}
            suppressPrepareOverlay={pageGenerating}
            reelReady={Boolean(recipe?.houseProject) && !preparingReel}
          />
        ) : (
          <div className={styles.reelFrame}>
            <p id="output-placeholder" className={styles.empty}>
              Captions and reel preview show here after you generate.
            </p>
          </div>
        )}
      </section>
    );
  }

  const variants = captionVariants?.length
    ? captionVariants
    : result.outputs;
  const active = variants[activeVariantIndex] ?? variants[0];

  return (
    <section
      className={[rootClass, busy ? styles.busyOverlay : ""].filter(Boolean).join(" ")}
      aria-labelledby="output-heading"
      aria-busy={busy || regenerating || preparingReel}
    >
      <h2 id="output-heading" className="sr-only">
        Output
      </h2>
      {showReelPreview ? (
        <StudioReelPreview
          recipe={recipe ?? result.recipe}
          mediaFiles={mediaFiles}
          blobUrlsByFileName={previewBlobUrlsByFileName}
          preparingReel={preparingReel}
          suppressPrepareOverlay={pageGenerating}
          reelReady={Boolean((recipe ?? result.recipe)?.houseProject) && !preparingReel}
        />
      ) : preparingReel && !exportOwnsReelPreview && !pageGenerating ? (
        <ReelPreparePreview reelUploadPercent={null} />
      ) : null}
      {(busy || regenerating) && (
        <p className={styles.regenStatus} aria-live="polite">
          {regenerating ? "Regenerating caption…" : "Updating…"}
        </p>
      )}
      {variants.length > 1 && onSelectVariant ? (
        <div className={styles.variantTabs} role="tablist" aria-label="Caption variants">
          {variants.slice(0, 3).map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === activeVariantIndex}
              className={
                i === activeVariantIndex ? styles.variantActive : styles.variantTab
              }
              onClick={() => onSelectVariant(i)}
            >
              Variant {i + 1}
            </button>
          ))}
        </div>
      ) : null}
      <div className={styles.cards}>
        {active ? (
          <InstagramOutputCard
            key={`${active.platform}-${activeVariantIndex}`}
            output={active}
            stub={result.stub}
            onCopyReady={onCopyReady}
            successPulse
            compact={compact}
          />
        ) : null}
      </div>
      {onRegenerate && !hideRegenerate ? (
        <button
          type="button"
          className={styles.regenBtn}
          disabled={busy || regenerating}
          onClick={onRegenerate}
        >
          Regenerate
        </button>
      ) : null}
      {result.retrievalSnippets?.length ? (
        <SourcesUsed snippets={result.retrievalSnippets} />
      ) : null}
    </section>
  );
}