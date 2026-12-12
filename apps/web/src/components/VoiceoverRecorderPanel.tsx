import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { UseVoiceoverRecorderResult } from "../hooks/useVoiceoverRecorder";
import { formatVoiceoverElapsed } from "../hooks/useVoiceoverRecorder";
import chrome from "./studioChrome.module.css";
import styles from "./VoiceoverRecorderPanel.module.css";

interface VoiceoverRecorderPanelProps {
  recorder: UseVoiceoverRecorderResult;
  disabled?: boolean;
  onUseTake: (file: File) => void;
  onUploadAudio: () => void;
}

const WAVEFORM_SAMPLES = 72;

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function formatScrubTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const min = Math.floor(total / 60);
  const s = total % 60;
  return `${min}:${s.toString().padStart(2, "0")}`;
}

async function decodeWaveformPeaks(
  url: string,
  samples: number,
): Promise<number[] | null> {
  if (typeof AudioContext === "undefined") return null;
  try {
    const res = await fetch(url);
    const buf = await res.arrayBuffer();
    const ctx = new AudioContext();
    try {
      const audio = await ctx.decodeAudioData(buf.slice(0));
      const channel = audio.getChannelData(0);
      const block = Math.floor(channel.length / samples) || 1;
      const peaks: number[] = [];
      for (let i = 0; i < samples; i += 1) {
        const start = i * block;
        let peak = 0;
        for (let j = 0; j < block; j += 1) {
          peak = Math.max(peak, Math.abs(channel[start + j] ?? 0));
        }
        peaks.push(peak);
      }
      const max = Math.max(...peaks, 0.001);
      return peaks.map((p) => p / max);
    } finally {
      void ctx.close();
    }
  } catch {
    return null;
  }
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 7.5v9l8-4.5-8-4.5z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M8 7h3v10H8V7zm5 0h3v10h-3V7z" fill="currentColor" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />
    </svg>
  );
}

function LevelMeter({ level }: { level: number }) {
  const bars = 12;
  const energized = clamp01(level * 1.4);

  return (
    <div
      className={styles.levelMeter}
      role="meter"
      aria-label="Microphone input level"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(energized * 100)}
    >
      {Array.from({ length: bars }, (_, i) => {
        const threshold = (i + 1) / bars;
        const on = energized >= threshold - 0.08;
        const heightPct = on
          ? 20 + (i / Math.max(bars - 1, 1)) * 80 * Math.max(energized, 0.25)
          : 16;
        return (
          <span
            key={i}
            className={`${styles.levelBar} ${on ? styles.levelBarOn : ""}`}
            style={{ height: `${heightPct}%` }}
          />
        );
      })}
    </div>
  );
}

function VoiceoverTakeScrubber({ previewUrl }: { previewUrl: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const trackRef = useRef<HTMLButtonElement>(null);
  const scrubId = useId();
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [loadingWave, setLoadingWave] = useState(true);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setLoadingWave(true);
    let cancelled = false;
    void decodeWaveformPeaks(previewUrl, WAVEFORM_SAMPLES).then((result) => {
      if (!cancelled) {
        setPeaks(result);
        setLoadingWave(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [previewUrl]);

  const progress = duration > 0 ? currentTime / duration : 0;

  const seekToClientX = useCallback(
    (clientX: number) => {
      const el = audioRef.current;
      const track = trackRef.current;
      if (!el || !track || duration <= 0) return;
      const rect = track.getBoundingClientRect();
      const ratio = clamp01((clientX - rect.left) / rect.width);
      el.currentTime = ratio * duration;
      setCurrentTime(el.currentTime);
    },
    [duration],
  );

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) el.pause();
    else void el.play();
  }, [playing]);

  return (
    <div className={styles.scrubber}>
      <audio
        ref={audioRef}
        className={styles.hiddenAudio}
        src={previewUrl}
        preload="metadata"
        onLoadedMetadata={() => {
          const el = audioRef.current;
          if (el && Number.isFinite(el.duration)) setDuration(el.duration);
        }}
        onDurationChange={() => {
          const el = audioRef.current;
          if (el && Number.isFinite(el.duration)) setDuration(el.duration);
        }}
        onTimeUpdate={() => {
          const el = audioRef.current;
          if (el) setCurrentTime(el.currentTime);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />

      <button
        type="button"
        className={styles.playBtn}
        onClick={togglePlay}
        aria-label={playing ? "Pause preview" : "Play preview"}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>

      <div className={styles.scrubberMain}>
        <button
          type="button"
          ref={trackRef}
          id={scrubId}
          className={styles.scrubTrack}
          role="slider"
          aria-label="Seek voiceover preview"
          aria-valuemin={0}
          aria-valuemax={duration || 0}
          aria-valuenow={currentTime}
          onClick={(e) => seekToClientX(e.clientX)}
          onKeyDown={(e) => {
            const el = audioRef.current;
            if (!el || duration <= 0) return;
            const step = e.shiftKey ? 5 : 1;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              el.currentTime = Math.min(duration, el.currentTime + step);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              el.currentTime = Math.max(0, el.currentTime - step);
            }
          }}
        >
          <span className={styles.waveWrap} aria-hidden>
            {peaks ? (
              <span className={styles.waveBars}>
                {peaks.map((h, i) => (
                  <span
                    key={i}
                    className={styles.waveBar}
                    style={{ "--h": h } as CSSProperties}
                  />
                ))}
              </span>
            ) : (
              <span
                className={`${styles.wavePlaceholder} ${loadingWave ? styles.wavePlaceholderPulse : ""}`}
              />
            )}
            <span className={styles.scrubPlayhead} style={{ left: `${progress * 100}%` }} />
            <span className={styles.scrubProgress} style={{ width: `${progress * 100}%` }} />
          </span>
        </button>
        <div className={styles.scrubTimes} aria-hidden>
          <span className={styles.scrubTime}>{formatScrubTime(currentTime)}</span>
          <span className={styles.scrubTime}>{formatScrubTime(duration)}</span>
        </div>
      </div>
    </div>
  );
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
    inputLevel,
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
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  const showRecording = phase === "recording";
  const showReview = phase === "review" && previewUrl && recordedFile;

  return (
    <div
      className={`${styles.panel} ${showRecording ? styles.panelRecording : ""} ${showReview ? styles.panelReview : ""}`}
      aria-labelledby={titleId}
    >
      <div className={styles.panelHead}>
        <span className={chrome.label} id={titleId}>
          Voiceover
        </span>
        {phase === "idle" ? (
          <button
            type="button"
            className={styles.recordCta}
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

      {showRecording ? (
        <div className={styles.recordingBlock}>
          <div className={styles.recordingHero}>
            <span
              className={`${styles.recIndicator} ${reducedMotion ? styles.recIndicatorStatic : ""}`}
              aria-hidden
            >
              <span className={styles.recCore} />
            </span>
            <h3 className={styles.recordingHeading}>
              <span className={styles.recordingLabel}>Recording</span>
              <span className={styles.heroTimer} id={timerLiveId} aria-live="polite">
                {formatVoiceoverElapsed(elapsedMs)}
              </span>
            </h3>
          </div>
          <LevelMeter level={inputLevel} />
          <button
            type="button"
            className={styles.stopBtn}
            onClick={stopRecording}
            disabled={disabled}
          >
            <StopIcon />
            Stop
          </button>
        </div>
      ) : null}

      {showReview ? (
        <div className={styles.reviewBlock}>
          <VoiceoverTakeScrubber previewUrl={previewUrl} />
          <button
            type="button"
            className={styles.addBtn}
            onClick={() => onUseTake(recordedFile)}
            disabled={disabled}
          >
            Add to media
          </button>
          <div className={styles.reviewSecondary}>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={() => void reRecord()}
              disabled={disabled}
            >
              Re-record
            </button>
            <span className={styles.secondaryDivider} aria-hidden>
              ·
            </span>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={discardTake}
              disabled={disabled}
            >
              Discard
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