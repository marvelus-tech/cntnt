import { STUDIO_STEP_LABELS } from "./studioStepUtils";
import styles from "./StudioProgress.module.css";

export type StudioStep = 1 | 2 | 3 | 4;
export type ReelStepState = "locked" | "available" | "done";

interface StudioProgressProps {
  /** Mobile wizard step (can differ while user navigates back) */
  mobileStep: StudioStep;
  onMobileStepChange: (step: StudioStep) => void;
  canAdvanceFromStep1: boolean;
  hasResult: boolean;
}

export function StudioProgress({
  mobileStep,
  onMobileStepChange,
  canAdvanceFromStep1,
  hasResult,
}: StudioProgressProps) {
  const mobileLabel = STUDIO_STEP_LABELS[mobileStep] ?? "Studio";

  function canGoNext(): boolean {
    if (mobileStep === 1) return canAdvanceFromStep1;
    if (mobileStep === 2) return true;
    if (mobileStep === 3) return hasResult;
    return false;
  }

  function onNext() {
    if (mobileStep === 1 && canAdvanceFromStep1) {
      onMobileStepChange(2);
      return;
    }
    if (mobileStep === 2) {
      onMobileStepChange(3);
      return;
    }
    if (mobileStep === 3 && hasResult) {
      onMobileStepChange(4);
    }
  }

  function onBack() {
    if (mobileStep > 1) {
      onMobileStepChange((mobileStep - 1) as StudioStep);
    }
  }

  return (
    <nav className={styles.wrap} aria-label="Studio workflow">
      <div className={styles.mobileNav}>
        <button
          type="button"
          className={styles.navBtn}
          onClick={onBack}
          disabled={mobileStep <= 1}
        >
          Back
        </button>
        <span className={styles.mobileStepLabel}>
          Step {mobileStep} of {hasResult ? 4 : 3}
          <span className={styles.mobileStepName}> · {mobileLabel}</span>
        </span>
        <button
          type="button"
          className={styles.navBtn}
          onClick={onNext}
          disabled={!canGoNext() || mobileStep >= 4}
        >
          Next
        </button>
      </div>
    </nav>
  );
}