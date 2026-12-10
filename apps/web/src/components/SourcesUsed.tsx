import type { RetrievalSnippet } from "@cntnt/pipeline";
import styles from "./SourcesUsed.module.css";

interface SourcesUsedProps {
  snippets: RetrievalSnippet[];
}

export function SourcesUsed({ snippets }: SourcesUsedProps) {
  if (!snippets.length) return null;

  return (
    <details className={styles.wrap}>
      <summary className={styles.summary}>Sources used</summary>
      <ul className={styles.list}>
        {snippets.map((s) => (
          <li key={s.chunkId} className={styles.item}>
            <span className={styles.doc}>{s.sourceName}</span>
            <p className={styles.excerpt}>{s.text}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}