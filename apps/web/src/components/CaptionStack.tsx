import type { GenerateResult, PlatformOutput } from "@cntnt/pipeline";
import { InstagramOutputCard } from "./InstagramOutputCard";
import { SourcesUsed } from "./SourcesUsed";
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
}: CaptionStackProps) {
  const rootClass = [styles.stack, compact ? styles.stackCompact : "", className]
    .filter(Boolean)
    .join(" ");

  if (busy && !result) {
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

  if (!result) {
    return (
      <section
        className={[rootClass, styles.stackFill].filter(Boolean).join(" ")}
        aria-labelledby="output-placeholder"
      >
        <div className={styles.reelFrame}>
          <p id="output-placeholder" className={styles.empty}>
            Captions and reel preview show here after you generate.
          </p>
        </div>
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
      aria-busy={busy || regenerating}
    >
      <h2 id="output-heading" className="sr-only">
        Output
      </h2>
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