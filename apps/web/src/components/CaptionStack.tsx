import type { GenerateResult } from "@cntnt/pipeline";
import { InstagramOutputCard } from "./InstagramOutputCard";
import styles from "./CaptionStack.module.css";

interface CaptionStackProps {
  busy: boolean;
  result: GenerateResult | null;
  onCopyReady?: (focusCopy: () => void) => void;
  className?: string;
}

export function CaptionStack({
  busy,
  result,
  onCopyReady,
  className,
}: CaptionStackProps) {
  const rootClass = [styles.stack, className].filter(Boolean).join(" ");

  if (busy) {
    return (
      <section className={rootClass} aria-live="polite" aria-busy="true">
        <div className={styles.generating}>
          <span className={styles.sparkle} aria-hidden>
            ✦
          </span>
          <p className={styles.status}>Writing caption…</p>
        </div>
      </section>
    );
  }

  if (!result) {
    return (
      <section className={rootClass} aria-labelledby="output-placeholder">
        <p id="output-placeholder" className={styles.empty}>
          Your Instagram caption will appear here after you generate.
        </p>
      </section>
    );
  }

  return (
    <section className={rootClass} aria-labelledby="output-heading">
      <h2 id="output-heading" className="sr-only">
        Output
      </h2>
      <div className={styles.cards}>
        {result.outputs.map((out) => (
          <InstagramOutputCard
            key={out.platform}
            output={out}
            stub={result.stub}
            onCopyReady={onCopyReady}
          />
        ))}
      </div>
    </section>
  );
}