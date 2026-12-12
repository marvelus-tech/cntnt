import { useEffect, useId, useRef, useState } from "react";
import type { UseVoiceoverRecorderResult } from "../hooks/useVoiceoverRecorder";
import { formatVoiceoverElapsed } from "../hooks/useVoiceoverRecorder";
import styles from "./VoiceoverRecorderPanel.module.css";

interface VoiceoverRecorderPanelProps {
  recorder: UseVoiceoverRecorderResult;
  disabled?: boolean;
  onUseTake: (file: File) => void;
  onUploadAudio: () => void;
}

export function VoiceoverRecorderPanel({
  recorder,
  disabled,
  onUseTake,
  onUploadAudio,
}: VoiceoverRecorderPanelProps) {
  const {
    phase,
    errorMessage,
    elapsedMs,
    previewUrl,
    recordedFile,
    isSupported,
    unsupportedReason,
    startRecording,
    stopRecording,
    discardTake,
    reRecord,
  } = recorder;

  const titleId = useId();
  const timerLiveId = useId();
  const previewRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    setPlaying(false);
  }, [previewUrl, phase]);

  if (!isSupported && phase === "idle") {
    return (
      <p className={styles.fallback} role="status">
        {unsupportedReason ?? "Voice recording is not available."}{" "}
        <button type="button" className={styles.linkBtn} onClick={onUploadAudio} disabled={disabled}>
          Upload audio instead
        </button>
      </p>
    );
  }

  return (
    <div className={styles.panel} aria-labelledby={titleId}>
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle} id={titleId}>
          Voiceover
        </h3>
        {phase === "idle" ? (
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => void startRecording()}
            disabled={disabled}
          >
            Record
          </button>
        ) : null}
      </div>

      {phase === "arming" ? (
        <p className={styles.hint} role="status">
          Allow microphone access when your browser asks.
        </p>
      ) : null}

      {phase === "recording" ? (
        <div className={styles.recordingRow}>
          <span
            className={`${styles.recDot} ${reducedMotion ? styles.recDotStatic : ""}`}
            aria-hidden
          />
          <span className={styles.recLabel}>Recording</span>
          <span className={styles.timer} id={timerLiveId} aria-live="polite">
            {formatVoiceoverElapsed(elapsedMs)}
          </span>
          <button
            type="button"
            className={styles.stopBtn}
            onClick={stopRecording}
            disabled={disabled}
          >
            Stop
          </button>
        </div>
      ) : null}

      {phase === "review" && previewUrl && recordedFile ? (
        <div className={styles.review}>
          <audio
            ref={previewRef}
            className={styles.audio}
            src={previewUrl}
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
          />
          <div className={styles.reviewActions}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                const el = previewRef.current;
                if (!el) return;
                if (playing) el.pause();
                else void el.play();
              }}
            >
              {playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => onUseTake(recordedFile)}
              disabled={disabled}
            >
              Use take
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={discardTake}
              disabled={disabled}
            >
              Discard
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => void reRecord()}
              disabled={disabled}
            >
              Re-record
            </button>
          </div>
        </div>
      ) : null}

      {phase === "denied" ? (
        <p className={styles.fallback} role="status">
          Microphone blocked in browser settings.{" "}
          <button type="button" className={styles.linkBtn} onClick={onUploadAudio} disabled={disabled}>
            Upload audio instead
          </button>
        </p>
      ) : null}

      {errorMessage && phase !== "denied" ? (
        <p className={styles.error} role="status">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}