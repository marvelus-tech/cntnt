import { useId } from "react";
import styles from "./GeneratingBackdrop.module.css";

interface GeneratingBackdropProps {
  active: boolean;
  statusLine: string;
  uploadPercent: number | null;
  /** Fixed full-viewport overlay (Studio results generating/upload/export). */
  coverViewport?: boolean;
  className?: string;
}

function SlimUploadProgress({
  value,
  labelId,
}: {
  value: number;
  labelId: string;
}) {
  const pct = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div
      className={styles.progressTrack}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-labelledby={labelId}
    >
      <span className={styles.progressFill} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function GeneratingBackdrop({
  active,
  statusLine,
  uploadPercent,
  coverViewport = false,
  className,
}: GeneratingBackdropProps) {
  const statusId = useId();

  if (!active) return null;

  return (
    <div
      className={[
        styles.backdrop,
        coverViewport ? styles.backdropViewport : null,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-busy="true"
      aria-live="polite"
      aria-labelledby={statusId}
    >
      <div className={styles.orbs} aria-hidden>
        <span className={styles.orb} />
        <span className={styles.orb} />
        <span className={styles.orb} />
        <span className={styles.orb} />
        <span className={styles.orb} />
        <span className={styles.orb} />
      </div>
      <div className={styles.scrim} aria-hidden />
      <div className={styles.panel}>
        <p id={statusId} className={styles.statusLine} key={statusLine}>
          {statusLine}
        </p>
        {typeof uploadPercent === "number" ? (
          <SlimUploadProgress value={uploadPercent} labelId={statusId} />
        ) : (
          <span className={styles.progressPulse} aria-hidden />
        )}
      </div>
    </div>
  );
}