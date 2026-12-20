import styles from "./ResultsSourcesSummary.module.css";

interface ResultsSourcesSummaryProps {
  brief: string;
  fileCount: number;
  onEdit: () => void;
}

function briefSnippet(text: string, max = 72): string {
  const trimmed = text.trim();
  if (!trimmed) return "No brief yet";
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

export function ResultsSourcesSummary({
  brief,
  fileCount,
  onEdit,
}: ResultsSourcesSummaryProps) {
  return (
    <div className={styles.bar}>
      <div className={styles.copy}>
        <p className={styles.meta}>
          {fileCount} {fileCount === 1 ? "source" : "sources"} ·{" "}
          <span className={styles.brief}>{briefSnippet(brief)}</span>
        </p>
      </div>
      <button type="button" className={styles.editBtn} onClick={onEdit}>
        Edit brief
      </button>
    </div>
  );
}