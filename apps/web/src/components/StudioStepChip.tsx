import type { StepChipStatus } from "./studioStepUtils";
import styles from "./StudioStepChip.module.css";
import type { StudioStep } from "./StudioProgress";

interface StudioStepChipProps {
  step: StudioStep;
  label: string;
  status: StepChipStatus;
  /** Step 4 only: show "locked" hint next to label */
  showLockedHint?: boolean;
  /** Match Preview column uppercase mono section labels */
  mono?: boolean;
  className?: string;
}

export function StudioStepChip({
  step,
  label,
  status,
  showLockedHint,
  mono,
  className,
}: StudioStepChipProps) {
  const isCurrent = status === "active";
  return (
    <span
      className={[
        styles.chip,
        status === "active" ? styles.active : "",
        status === "done" ? styles.done : "",
        status === "locked" ? styles.locked : "",
        mono ? styles.monoHeading : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-current={isCurrent ? "step" : undefined}
    >
      <span className={styles.num} aria-hidden>
        {step}
      </span>
      <span>{label}</span>
      {showLockedHint && status === "locked" ? (
        <span className={styles.lockHint}>· locked</span>
      ) : null}
    </span>
  );
}