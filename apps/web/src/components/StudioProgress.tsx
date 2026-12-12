import styles from "./StudioProgress.module.css";

export type StudioStep = 1 | 2 | 3 | 4;
export type ReelStepState = "locked" | "available" | "done";

const STEPS: Array<{ n: StudioStep; label: string; optional?: boolean }> = [
  { n: 1, label: "Media" },
  { n: 2, label: "Brief" },
  { n: 3, label: "Preview" },
  { n: 4, label: "Export", optional: true },
];

interface StudioProgressProps {
  activeStep: StudioStep;
  reelState: ReelStepState;
  /** Mobile wizard step (can differ while user navigates back) */
  mobileStep: StudioStep;
  onMobileStepChange: (step: StudioStep) => void;
  onDesktopStepSelect?: (step: StudioStep) => void;
  canAdvanceFromStep1: boolean;
  hasResult: boolean;
  hideEyebrow?: boolean;
}

export function StudioProgress({
  activeStep,
  reelState,
  mobileStep,
  onMobileStepChange,
  onDesktopStepSelect,
  canAdvanceFromStep1,
  hasResult,
  hideEyebrow,
}: StudioProgressProps) {
  const mobileLabel =
    STEPS.find((s) => s.n === mobileStep)?.label ?? "Studio";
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

  function canSelectStep(n: StudioStep): boolean {
    if (n === 1) return true;
    if (n === 2) return canAdvanceFromStep1;
    if (n === 3) return hasResult || activeStep >= 3;
    if (n === 4) return reelState !== "locked";
    return false;
  }

  function onDesktopStepClick(n: StudioStep) {
    if (!canSelectStep(n)) return;
    onDesktopStepSelect?.(n);
    onMobileStepChange(n);
  }

  return (
    <nav className={styles.wrap} aria-label="Studio workflow">
      {hideEyebrow ? null : (
        <p className={styles.label}>Media to postable reel</p>
      )}
      <ol className={styles.list}>
        {STEPS.map(({ n, label, optional }) => {
          const status = stepStatus(n);
          const isActiveDesktop = n === activeStep;
          const clickable = Boolean(onDesktopStepSelect) && canSelectStep(n);
          return (
            <li key={n}>
              {clickable ? (
                <button
                  type="button"
                  className={[
                    styles.step,
                    styles.stepButton,
                    status === "active" || isActiveDesktop ? styles.stepActive : "",
                    status === "done" ? styles.stepDone : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-current={isActiveDesktop ? "step" : undefined}
                  onClick={() => onDesktopStepClick(n)}
                >
                  <span className={styles.num}>{n}</span>
                  {label}
                </button>
              ) : (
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
                      ? "Generate your edit first"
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
              )}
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