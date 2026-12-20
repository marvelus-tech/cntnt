import styles from "./StudioExportLocked.module.css";

interface StudioExportLockedProps {
  hint?: string;
}

export function StudioExportLocked({
  hint = "Generate a preview first. Export unlocks after captions or reel analysis.",
}: StudioExportLockedProps) {
  return (
    <section
      className={styles.wrap}
      aria-labelledby="studio-export-locked-label"
      aria-describedby="studio-export-locked-hint"
    >
      <h2 id="studio-export-locked-label" className={styles.title}>
        Export
      </h2>
      <p id="studio-export-locked-hint" className={styles.hint} role="status">
        {hint}
      </p>
    </section>
  );
}