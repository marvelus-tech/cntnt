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

function CopyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="9"
        y="9"
        width="13"
        height="13"
        rx="2"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M20 6 9 17l-5-5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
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
        <div className={styles.titleRow}>
          <p className={styles.platform}>Caption</p>
          <p className={styles.meta}>{output.charCount} characters</p>
        </div>
        <button
          ref={copyBtnRef}
          type="button"
          className={styles.copy}
          onClick={copy}
          aria-label={copied ? "Copied" : "Copy caption"}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </button>
      </header>
      {stub && (
        <p
          className={styles.offlineNote}
          role="status"
          title="Shown when a live caption is unavailable"
        >
          Sample caption shown. Sign in or try again for a fresh one.
        </p>
      )}
      <p className={styles.caption}>{output.caption}</p>
      {output.hashtagsBlock && (
        <p className={styles.tags}>{output.hashtagsBlock}</p>
      )}
    </article>
  );
}