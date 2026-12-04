import styles from "./StepStrip.module.css";

const STEPS = ["Add sources", "Set angle", "Copy caption"] as const;

interface StepStripProps {
  activeStep?: 1 | 2 | 3;
}

export function StepStrip({ activeStep = 1 }: StepStripProps) {
  return (
    <nav className={styles.strip} aria-label="Workflow steps">
      <p className={styles.label}>3 steps</p>
      <ol className={styles.list}>
        {STEPS.map((label, i) => {
          const n = (i + 1) as 1 | 2 | 3;
          const isActive = n === activeStep;
          return (
            <li key={label}>
              <span
                className={isActive ? `${styles.step} ${styles.stepActive}` : styles.step}
                aria-current={isActive ? "step" : undefined}
              >
                <span className={styles.num}>{n}</span>
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}