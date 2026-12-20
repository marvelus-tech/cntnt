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
          Studio flow
        </p>
        <p className={styles.body}>
          Add media, write a brief, then preview and export when it looks right.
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