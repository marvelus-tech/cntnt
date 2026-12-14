import { MAX_INGEST_BYTES } from "@cntnt/pipeline";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  hasDocumentSources,
  hasReelMediaSources,
  inferComposerOutputMode,
  isAllowedSource,
  isDocumentSource,
  isAudioSource,
  isImageSource,
  isVideoSource,
  MAX_SOURCE_FILES,
  maxIngestMb,
  SOURCE_ACCEPT,
} from "../lib/studioSourceFiles";
import { useVoiceoverRecorder } from "../hooks/useVoiceoverRecorder";
import { StudioStepChip } from "./StudioStepChip";
import type { ReelStepState, StudioStep } from "./StudioProgress";
import { getStepChipStatus } from "./studioStepUtils";
import chrome from "./studioChrome.module.css";
import styles from "./StudioComposerCard.module.css";
import { VoiceoverRecorderPanel } from "./VoiceoverRecorderPanel";

interface StudioComposerCardProps {
  files: File[];
  onFilesChange: (files: File[]) => void;
  brief: string;
  onBriefChange: (value: string) => void;
  onSubmit: () => void;
  onAnalyzeReel?: () => void;
  busy: boolean;
  placeholder?: string;
  onDraftsAction?: () => void;
  hasDraft?: boolean;
  activeStep: StudioStep;
  reelState: ReelStepState;
  /** Mobile drafting wizard: show one compose section at a time */
  mobileDraftStep?: 1 | 2;
}

function Thumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isImageSource(file) && !isVideoSource(file)) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (isImageSource(file) && url) {
    return <img className={styles.thumbMedia} src={url} alt="" />;
  }

  if (isVideoSource(file) && url) {
    return (
      <video className={styles.thumbMedia} src={url} muted playsInline preload="metadata" />
    );
  }

  return (
    <span className={styles.thumbDoc} aria-hidden>
      {isDocumentSource(file) ? "DOC" : isAudioSource(file) ? "AUDIO" : "FILE"}
    </span>
  );
}

export function StudioComposerCard({
  files,
  onFilesChange,
  brief,
  onBriefChange,
  onSubmit,
  onAnalyzeReel,
  busy,
  placeholder = "Describe the angle, audience, or what to make from your sources.",
  onDraftsAction,
  hasDraft,
  activeStep,
  reelState,
  mobileDraftStep,
}: StudioComposerCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mediaSectionId = useId();
  const briefLabelId = useId();
  const briefFieldId = useId();
  const outputMode = inferComposerOutputMode(files);
  const reelMediaReady = hasReelMediaSources(files);
  const [statusHint, setStatusHint] = useState<string | null>(null);
  const maxMb = maxIngestMb();
  const docsReady = hasDocumentSources(files);
  const onlyMedia =
    files.length > 0 &&
    !docsReady &&
    files.every((f) => isImageSource(f) || isVideoSource(f));

  const voiceover = useVoiceoverRecorder();

  function addFiles(list: FileList | File[] | null) {
    if (!list?.length) return;
    let rejected = false;
    const next = [...files];
    for (const file of Array.from(list)) {
      if (next.length >= MAX_SOURCE_FILES) break;
      if (!isAllowedSource(file)) {
        rejected = true;
        continue;
      }
      if (file.size > MAX_INGEST_BYTES) {
        setStatusHint(`Each file must be ${maxMb} MB or less.`);
        continue;
      }
      const dup = next.some((f) => f.name === file.name && f.size === file.size);
      if (!dup) next.push(file);
    }
    if (rejected) {
      setStatusHint("Use images, video, or text documents (.txt, .md, .pdf, .docx).");
    } else if (!statusHint?.includes("MB")) {
      setStatusHint(null);
    }
    onFilesChange(next);
  }

  function addRecordedVoiceover(file: File) {
    addFiles([file]);
    voiceover.discardTake();
  }

  function onMicClick() {
    if (busy) return;
    if (voiceover.phase === "recording") {
      voiceover.stopRecording();
      return;
    }
    if (
      voiceover.phase === "idle" ||
      voiceover.phase === "denied" ||
      voiceover.phase === "unsupported"
    ) {
      void voiceover.startRecording();
    }
  }

  const micDisabled =
    busy ||
    !voiceover.isSupported ||
    voiceover.phase === "arming" ||
    voiceover.phase === "review";

  const micPressed = voiceover.phase === "recording";
  const micLabel =
    voiceover.phase === "recording"
      ? "Stop voiceover recording"
      : "Record voiceover";

  function removeFile(target: File) {
    onFilesChange(files.filter((f) => f !== target));
  }

  function onComposerSubmit() {
    if (busy) return;
    if (outputMode === "video" && reelMediaReady && !docsReady) {
      if (onAnalyzeReel) {
        onAnalyzeReel();
        return;
      }
    }
    if (files.length > 0 && !docsReady) {
      setStatusHint(
        "Caption generation needs a text document (.txt, .md, .pdf, or .docx), or add video or audio and use Make reel.",
      );
      return;
    }
    if (!docsReady) return;
    onSubmit();
  }

  function onPromptKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onComposerSubmit();
    }
  }

  const canSubmitReel =
    outputMode === "video" && reelMediaReady && Boolean(onAnalyzeReel);
  const submitDisabled = busy || (!docsReady && !canSubmitReel);
  const primaryActionIsReel =
    outputMode === "video" && reelMediaReady && !docsReady && canSubmitReel;
  const submitCtaLabel = primaryActionIsReel ? "Make reel" : "Generate";

  function clearAllMedia() {
    onFilesChange([]);
    setStatusHint(null);
  }

  return (
    <article className={styles.card}>
      <header className={styles.header}>
        {hasDraft && onDraftsAction ? (
          <button type="button" className={chrome.labelNav} onClick={onDraftsAction}>
            Drafts
          </button>
        ) : (
          <Link className={chrome.labelNav} to="/runs">
            Your work
          </Link>
        )}
      </header>

      <section
        className={[
          styles.section,
          styles.mediaSection,
          mobileDraftStep === 2 ? styles.sectionHideMobile : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-labelledby={mediaSectionId}
      >
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle} id={mediaSectionId}>
            <StudioStepChip
              step={1}
              label="Media"
              status={getStepChipStatus(1, activeStep, reelState)}
              mono
            />
          </h2>
          {files.length > 0 ? (
            <button
              type="button"
              className={chrome.sectionUtility}
              onClick={clearAllMedia}
              disabled={busy}
              aria-label="Clear all uploaded media"
            >
              Clear media
            </button>
          ) : null}
        </div>
        <p className={styles.sectionHint}>
          Your assets for this reel: clips, stills, voiceover audio, and reference
          documents.
        </p>

        <ComposerDropZone
          busy={busy}
          onDropFiles={addFiles}
          onPickFiles={() => inputRef.current?.click()}
        />

        <VoiceoverRecorderPanel
          recorder={voiceover}
          disabled={busy || files.length >= MAX_SOURCE_FILES}
          onUseTake={addRecordedVoiceover}
          onUploadAudio={() => inputRef.current?.click()}
        />

        {files.length > 0 ? (
          <ul className={styles.thumbStrip} aria-label="Uploaded media">
            {files.map((file) => (
              <li key={`${file.name}-${file.size}-${file.lastModified}`}>
                <div className={styles.thumb}>
                  <Thumbnail file={file} />
                  <button
                    type="button"
                    className={styles.thumbRemove}
                    onClick={() => removeFile(file)}
                    disabled={busy}
                    aria-label={`Remove ${file.name}`}
                  >
                    ×
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section
        className={[
          styles.section,
          styles.briefSection,
          mobileDraftStep === 1 ? styles.sectionHideMobile : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-labelledby={briefLabelId}
      >
        <label className={styles.sectionTitle} id={briefLabelId} htmlFor={briefFieldId}>
          <StudioStepChip
            step={2}
            label="Brief"
            status={getStepChipStatus(2, activeStep, reelState)}
            mono
          />
        </label>
        <textarea
          id={briefFieldId}
          className={styles.briefInput}
          value={brief}
          onChange={(e) => onBriefChange(e.target.value)}
          onKeyDown={onPromptKeyDown}
          placeholder={placeholder}
          disabled={busy}
          rows={4}
          aria-busy={busy}
        />

        {onlyMedia ? (
          <p className={styles.inlineHint} role="status">
            {outputMode === "video"
              ? "Add a text document to generate a caption, or open Preview and use Analyze reel on your uploads."
              : "Add a text document (.txt, .md, .pdf, or .docx) to generate a caption."}
          </p>
        ) : null}

        {statusHint ? (
          <p className={styles.statusHint} role="status">
            {statusHint}
          </p>
        ) : null}
      </section>

      <div
        className={[
          styles.toolbar,
          mobileDraftStep === 1 ? styles.sectionHideMobile : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div className={styles.toolbarRight}>
          <button
            type="button"
            className={
              micPressed
                ? `${styles.micBtn} ${styles.micBtnActive}`
                : styles.micBtn
            }
            disabled={micDisabled}
            aria-label={micLabel}
            aria-pressed={micPressed}
            title={voiceover.isSupported ? micLabel : voiceover.unsupportedReason ?? undefined}
            onClick={onMicClick}
          >
            <MicIcon />
          </button>
          <button
            type="button"
            className={`${styles.submitBtn} ${styles.submitBtnPrimary}`}
            onClick={onComposerSubmit}
            disabled={submitDisabled}
            aria-label={busy ? "Working" : submitCtaLabel}
          >
            <span className={styles.submitLabel}>{submitCtaLabel}</span>
          </button>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        className={styles.hiddenInput}
        accept={SOURCE_ACCEPT}
        multiple
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </article>
  );
}

function ComposerDropZone({
  busy,
  onDropFiles,
  onPickFiles,
}: {
  busy: boolean;
  onDropFiles: (list: FileList | null) => void;
  onPickFiles: () => void;
}) {
  const [dragOver, setDragOver] = useState(false);

  if (busy) return null;

  return (
    <div
      className={`${styles.dropHint} ${dragOver ? styles.dropHintActive : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        onDropFiles(e.dataTransfer.files);
      }}
      onClick={onPickFiles}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPickFiles();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label="Add or drop media: video, images, audio, or documents"
    >
      <ul className={styles.dropTypeList} aria-label="Supported media types">
        <li className={styles.dropTypeItem}>
          <VideoTypeIcon />
          <span>Video</span>
        </li>
        <li className={styles.dropTypeItem}>
          <ImageTypeIcon />
          <span>Image</span>
        </li>
        <li className={styles.dropTypeItem}>
          <AudioTypeIcon />
          <span>Audio</span>
        </li>
        <li className={styles.dropTypeItem}>
          <DocumentTypeIcon />
          <span>Document</span>
        </li>
      </ul>
      <span className={styles.dropUploadAffordance}>
        <UploadIcon />
        <span className={styles.dropUploadLabel}>Add files</span>
      </span>
      <span className={styles.dropTitle}>or drop media here</span>
      <span className={styles.dropDetail}>
        Up to {MAX_SOURCE_FILES} files. Documents add brief context.
      </span>
    </div>
  );
}

function UploadIcon() {
  return (
    <svg
      className={styles.dropUploadIcon}
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <path
        d="M12 16V4m0 0l4 4m-4-4L8 8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function VideoTypeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="3"
        y="6"
        width="13"
        height="12"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M16 10l5-2.5v9L16 14v-4z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ImageTypeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="4"
        y="5"
        width="16"
        height="14"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="9" cy="10" r="1.5" fill="currentColor" />
      <path
        d="M6 17l4.5-4.5 3 3L18 11l2 2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AudioTypeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 18V6l10-2v12"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="7" cy="18" r="3" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="17" cy="16" r="3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function DocumentTypeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M8 4h7l5 5v11a2 2 0 01-2 2H8a2 2 0 01-2-2V6a2 2 0 012-2z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M15 4v5h5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path
        d="M9 13h6M9 17h4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 14a3 3 0 003-3V6a3 3 0 10-6 0v5a3 3 0 003 3z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M19 11a7 7 0 01-14 0M12 18v3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}