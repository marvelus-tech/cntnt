import { STUDIO_STEP_LABELS } from "./studioStepUtils";
import styles from "./StudioProgress.module.css";

export type StudioStep = 1 | 2 | 3 | 4;
export type ReelStepState = "locked" | "available" | "done";

export type StudioProgressMode = "drafting" | "results";

interface StudioProgressProps {
  mode: StudioProgressMode;
  /** Mobile wizard step (can differ while user navigates back) */
  mobileStep: StudioStep;
  onMobileStepChange: (step: StudioStep) => void;
  canAdvanceFromStep1: boolean;
  canAdvanceFromPreview: boolean;
}

export function StudioProgress({
  mode,
  mobileStep,
  onMobileStepChange,
  canAdvanceFromStep1,
  canAdvanceFromPreview,
}: StudioProgressProps) {
  const drafting = mode === "drafting";
  const totalSteps = drafting ? 2 : 4;
  const minStep = drafting ? 1 : 3;
  const maxStep = drafting ? 2 : 4;
  const mobileLabel = STUDIO_STEP_LABELS[mobileStep] ?? "Studio";

  function canGoNext(): boolean {
    if (drafting) {
      if (mobileStep === 1) return canAdvanceFromStep1;
      return false;
    }
    if (mobileStep === 3) return canAdvanceFromPreview;
    return false;
  }

  function onNext() {
    if (drafting) {
      if (mobileStep === 1 && canAdvanceFromStep1) {
        onMobileStepChange(2);
      }
      return;
    }
    if (mobileStep === 3 && canAdvanceFromPreview) {
      onMobileStepChange(4);
    }
  }

  function onBack() {
    if (mobileStep > minStep) {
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
          disabled={mobileStep <= minStep}
        >
          Back
        </button>
        <span className={styles.mobileStepLabel}>
          Step {mobileStep} of {totalSteps}
          <span className={styles.mobileStepName}> · {mobileLabel}</span>
        </span>
        <button
          type="button"
          className={styles.navBtn}
          onClick={onNext}
          disabled={!canGoNext() || mobileStep >= maxStep}
        >
          Next
        </button>
      </div>
    </nav>
  );
}