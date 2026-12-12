import styles from "./StudioCoachMark.module.css";

interface StudioCoachMarkProps {
  onDismiss: () => void;
}

export function StudioCoachMark({ onDismiss }: StudioCoachMarkProps) {
  return (
    <div
      className={styles.strip}
      role="status"
      aria-live="polite"
      aria-labelledby="coach-heading"
    >
      <span className={styles.icon} aria-hidden>
        i
      </span>
      <div className={styles.copy}>
        <p id="coach-heading" className={styles.title}>
          Quick tip
        </p>
        <p className={styles.body}>
          Start with <strong>Media</strong>, then your <strong>Brief</strong>. Preview and
          export when the edit looks right.
        </p>
      </div>
      <button type="button" className={styles.gotIt} onClick={onDismiss}>
        Got it
      </button>
      <button
        type="button"
        className={styles.close}
        onClick={onDismiss}
        aria-label="Dismiss tip"
      >
        ×
      </button>
    </div>
  );
}