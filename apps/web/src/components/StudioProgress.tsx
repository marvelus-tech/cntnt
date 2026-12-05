import styles from "./StudioProgress.module.css";

export type StudioStep = 1 | 2 | 3 | 4;
export type ReelStepState = "locked" | "available" | "done";

const STEPS: Array<{ n: StudioStep; label: string; optional?: boolean }> = [
  { n: 1, label: "Sources" },
  { n: 2, label: "Angle" },
  { n: 3, label: "Caption" },
  { n: 4, label: "Export Reel", optional: true },
];

interface StudioProgressProps {
  activeStep: StudioStep;
  reelState: ReelStepState;
  /** Mobile wizard step (can differ while user navigates back) */
  mobileStep: StudioStep;
  onMobileStepChange: (step: StudioStep) => void;
  canAdvanceFromStep1: boolean;
  hasResult: boolean;
}

export function StudioProgress({
  activeStep,
  reelState,
  mobileStep,
  onMobileStepChange,
  canAdvanceFromStep1,
  hasResult,
}: StudioProgressProps) {
  function stepStatus(n: StudioStep): "locked" | "active" | "done" {
    if (n === 4) {
      if (reelState === "done") return "done";
      if (reelState === "available" && activeStep === 4) return "active";
      if (reelState === "available") return "done";
      return "locked";
    }
    if (n < activeStep) return "done";
    if (n === activeStep) return "active";
    return "locked";
  }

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
      <p className={styles.label}>4 steps · Reel optional</p>
      <ol className={styles.list}>
        {STEPS.map(({ n, label, optional }) => {
          const status = stepStatus(n);
          const isActiveDesktop = n === activeStep;
          return (
            <li key={n}>
              <span
                className={[
                  styles.step,
                  status === "active" || isActiveDesktop ? styles.stepActive : "",
                  status === "done" ? styles.stepDone : "",
                  status === "locked" ? styles.stepLocked : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-current={isActiveDesktop ? "step" : undefined}
                title={
                  n === 4 && status === "locked"
                    ? "Generate a caption first"
                    : undefined
                }
              >
                <span className={styles.num}>{n}</span>
                {label}
                {optional && status === "locked" ? (
                  <span className={styles.lockHint} aria-hidden>
                    · locked
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>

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