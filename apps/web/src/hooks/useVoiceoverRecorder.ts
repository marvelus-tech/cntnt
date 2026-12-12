import { MAX_INGEST_BYTES } from "@cntnt/pipeline";
import { useCallback, useEffect, useRef, useState } from "react";
import { voiceoverFileName } from "../lib/studioSourceFiles";

/** Soft cap for a single voiceover take (v1). */
export const MAX_VOICEOVER_DURATION_MS = 10 * 60 * 1000;

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
  "audio/wav",
] as const;

export type VoiceoverRecorderPhase =
  | "idle"
  | "arming"
  | "recording"
  | "review"
  | "denied"
  | "unsupported";

export function isVoiceoverRecordingSupported(): boolean {
  if (typeof window === "undefined") return false;
  if (!window.isSecureContext) return false;
  if (typeof MediaRecorder === "undefined") return false;
  if (!navigator.mediaDevices?.getUserMedia) return false;
  return true;
}

export function pickVoiceoverMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const mime of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return undefined;
}

export function formatVoiceoverElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}

export interface UseVoiceoverRecorderResult {
  phase: VoiceoverRecorderPhase;
  errorMessage: string | null;
  elapsedMs: number;
  /** Normalized mic level while recording (0–1). */
  inputLevel: number;
  previewUrl: string | null;
  recordedFile: File | null;
  isSupported: boolean;
  unsupportedReason: string | null;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  discardTake: () => void;
  reRecord: () => Promise<void>;
}

export function useVoiceoverRecorder(): UseVoiceoverRecorderResult {
  const [phase, setPhase] = useState<VoiceoverRecorderPhase>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const [inputLevel, setInputLevel] = useState(0);

  const isSupported = isVoiceoverRecordingSupported();
  const unsupportedReason = !isSupported
    ? typeof MediaRecorder === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ? "Voice recording is not supported in this browser."
      : !window.isSecureContext
        ? "Microphone recording needs HTTPS (or localhost)."
        : null
    : null;

  const clearTimers = useCallback(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (maxDurationTimerRef.current) {
      clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
  }, []);

  const stopLevelMeter = useCallback(() => {
    if (levelRafRef.current != null) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    void audioContextRef.current?.close();
    audioContextRef.current = null;
    setInputLevel(0);
  }, []);

  const startLevelMeter = useCallback((stream: MediaStream) => {
    stopLevelMeter();
    if (typeof AudioContext === "undefined") return;

    const ctx = new AudioContext();
    audioContextRef.current = ctx;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);

    const bins = new Uint8Array(analyser.frequencyBinCount);
    const sample = () => {
      analyser.getByteFrequencyData(bins);
      let sum = 0;
      for (let i = 0; i < bins.length; i += 1) sum += bins[i]!;
      const level = sum / bins.length / 255;
      setInputLevel(level);
      levelRafRef.current = requestAnimationFrame(sample);
    };
    levelRafRef.current = requestAnimationFrame(sample);
  }, [stopLevelMeter]);

  const releaseStream = useCallback(() => {
    stopLevelMeter();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
    startedAtRef.current = null;
  }, [stopLevelMeter]);

  const revokePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
  }, []);

  const resetTake = useCallback(() => {
    clearTimers();
    releaseStream();
    revokePreview();
    setRecordedFile(null);
    setElapsedMs(0);
    setErrorMessage(null);
    setPhase("idle");
  }, [clearTimers, releaseStream, revokePreview]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    recorder.stop();
    clearTimers();
  }, [clearTimers]);

  const finishBlob = useCallback((blob: Blob, mime: string) => {
    releaseStream();

    if (blob.size > MAX_INGEST_BYTES) {
      const maxMb = Math.round(MAX_INGEST_BYTES / (1024 * 1024));
      setErrorMessage(
        `Recording is too large (over ${maxMb} MB). Record a shorter take or upload audio from your device.`,
      );
      setPhase("idle");
      return;
    }

    const file = new File([blob], voiceoverFileName(mime), { type: mime || blob.type });
    const url = URL.createObjectURL(blob);
    previewUrlRef.current = url;
    setPreviewUrl(url);
    setRecordedFile(file);
    setPhase("review");
  }, [releaseStream]);

  const beginCapture = useCallback(async () => {
    if (!isVoiceoverRecordingSupported()) {
      setPhase("unsupported");
      return;
    }

    setErrorMessage(null);
    setPhase("arming");
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      startLevelMeter(stream);

      const mime = pickVoiceoverMimeType();
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onerror = () => {
        setErrorMessage("Recording failed. Try again or upload an audio file.");
        resetTake();
      };

      recorder.onstop = () => {
        const type =
          recorder.mimeType ||
          mime ||
          chunksRef.current[0]?.type ||
          "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        finishBlob(blob, type);
      };

      recorder.start(250);
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      setPhase("recording");

      tickRef.current = setInterval(() => {
        if (startedAtRef.current != null) {
          setElapsedMs(Date.now() - startedAtRef.current);
        }
      }, 200);

      maxDurationTimerRef.current = setTimeout(() => {
        setErrorMessage(
          "Reached the 10 minute limit. Stopped automatically. You can use this take or record again.",
        );
        stopRecording();
      }, MAX_VOICEOVER_DURATION_MS);
    } catch (err) {
      releaseStream();
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setPhase("denied");
        setErrorMessage("Microphone blocked in browser settings.");
      } else if (name === "NotFoundError") {
        setErrorMessage("No microphone found on this device.");
        setPhase("idle");
      } else {
        setErrorMessage("Could not access the microphone. Try again or upload audio.");
        setPhase("idle");
      }
    }
  }, [finishBlob, releaseStream, resetTake, startLevelMeter, stopRecording]);

  const startRecording = useCallback(async () => {
    if (phase === "recording" || phase === "arming") return;
    revokePreview();
    setRecordedFile(null);
    await beginCapture();
  }, [beginCapture, phase, revokePreview]);

  const discardTake = useCallback(() => {
    resetTake();
  }, [resetTake]);

  const reRecord = useCallback(async () => {
    resetTake();
    await beginCapture();
  }, [beginCapture, resetTake]);

  useEffect(() => {
    return () => {
      clearTimers();
      releaseStream();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, [clearTimers, releaseStream]);

  return {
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
  };
}