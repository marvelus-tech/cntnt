import { useEffect, useRef, useState } from "react";
import type { InstagramOutput } from "@cntnt/pipeline";
import styles from "./InstagramOutputCard.module.css";

interface InstagramOutputCardProps {
  output: InstagramOutput;
  stub: boolean;
  onCopyReady?: (focusCopy: () => void) => void;
  successPulse?: boolean;
  /** Tighter layout for Studio results mode */
  compact?: boolean;
}

export function InstagramOutputCard({
  output,
  stub,
  onCopyReady,
  successPulse,
  compact,
}: InstagramOutputCardProps) {
  const [copied, setCopied] = useState(false);
  const copyBtnRef = useRef<HTMLButtonElement>(null);
  const fullText = output.hashtagsBlock
    ? `${output.caption}\n\n${output.hashtagsBlock}`
    : output.caption;

  useEffect(() => {
    onCopyReady?.(() => copyBtnRef.current?.focus());
  }, [onCopyReady]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <article
      className={[
        styles.card,
        compact ? styles.cardCompact : "",
        successPulse ? styles.cardSuccess : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <header className={styles.head}>
        <div>
          <p className={styles.platform}>Instagram caption</p>
          <p className={styles.meta}>{output.charCount} characters</p>
        </div>
        <button
          ref={copyBtnRef}
          type="button"
          className={styles.copy}
          onClick={copy}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </header>
      {stub && (
        <p
          className={styles.offlineNote}
          role="status"
          title="Sample output when the live model is unavailable"
        >
          Using offline sample. Sign in or try again.
        </p>
      )}
      <p className={styles.caption}>{output.caption}</p>
      {output.hashtagsBlock && (
        <p className={styles.tags}>{output.hashtagsBlock}</p>
      )}
    </article>
  );
}