import { useState } from "react";
import type { InstagramOutput } from "@cntnt/pipeline";
import styles from "./InstagramOutputCard.module.css";

interface InstagramOutputCardProps {
  output: InstagramOutput;
  stub: boolean;
}

export function InstagramOutputCard({ output, stub }: InstagramOutputCardProps) {
  const [copied, setCopied] = useState(false);
  const fullText = output.hashtagsBlock
    ? `${output.caption}\n\n${output.hashtagsBlock}`
    : output.caption;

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
    <article className={styles.card}>
      <header className={styles.head}>
        <div>
          <p className={styles.platform}>Instagram caption</p>
          <p className={styles.meta}>{output.charCount} characters</p>
        </div>
        <button type="button" className={styles.copy} onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </header>
      {stub && (
        <p className={styles.badge} role="status" title="Sample output until live model is connected">
          Preview mode
        </p>
      )}
      <p className={styles.caption}>{output.caption}</p>
      {output.hashtagsBlock && (
        <p className={styles.tags}>{output.hashtagsBlock}</p>
      )}
    </article>
  );
}