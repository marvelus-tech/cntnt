import { StudioStepChip } from "./StudioStepChip";
import styles from "./StudioExportLocked.module.css";
import type { StepChipStatus } from "./studioStepUtils";

interface StudioExportLockedProps {
  status: StepChipStatus;
}

export function StudioExportLocked({ status }: StudioExportLockedProps) {
  return (
    <section
      className={styles.wrap}
      aria-labelledby="studio-export-locked-label"
      aria-describedby="studio-export-locked-hint"
    >
      <h2 id="studio-export-locked-label" className="sr-only">
        Export
      </h2>
      <StudioStepChip
        step={4}
        label="Export"
        status={status}
        showLockedHint
        mono
      />
      <p id="studio-export-locked-hint" className={styles.hint} role="status">
        Generate a preview first. Export unlocks after captions or reel analysis.
      </p>
    </section>
  );
}