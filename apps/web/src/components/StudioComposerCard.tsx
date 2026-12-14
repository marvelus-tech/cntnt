import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  hasDocumentSources,
  hasReelMediaSources,
  inferComposerOutputMode,
  isDocumentSource,
  isAudioSource,
  isImageSource,
  isVideoSource,
  MAX_SOURCE_FILES,
  SOURCE_ACCEPT,
  studioFileRejectMessage,
  studioMediaLimitsSummary,
  validateStudioFileAdd,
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
  preparingReel?: boolean;
  reelUploadPercent?: number | null;
  alertMessage?: string | null;
  placeholder?: string;
  onDraftsAction?: () => void;
  hasDraft?: boolean;
  activeStep: StudioStep;
  reelState: ReelStepState;
  /** Mobile drafting wizard: show one compose section at a time */
  mobileDraftStep?: 1 | 2;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10_240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function mediaKindLabel(file: File): string {
  if (isAudioSource(file)) return "Audio";
  if (isVideoSource(file)) return "Video";
  if (isImageSource(file)) return "Image";
  if (isDocumentSource(file)) return "Document";
  return "File";
}

type VisualPreviewPhase = "loading" | "ready" | "fallback";

function MediaThumbnail({
  file,
  onPhaseChange,
}: {
  file: File;
  onPhaseChange?: (phase: VisualPreviewPhase) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const isImage = isImageSource(file);
  const isVideo = isVideoSource(file);
  const visual = isImage || isVideo;
  const [phase, setPhase] = useState<VisualPreviewPhase>(
    visual ? "loading" : "ready",
  );

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [onPhaseChange, phase]);

  useEffect(() => {
    if (!visual) {
      setUrl(null);
      setPhase("ready");
      return;
    }
    setPhase("loading");
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    const watchdog = window.setTimeout(() => {
      setPhase((p) => (p === "loading" ? "fallback" : p));
    }, 15_000);
    return () => {
      window.clearTimeout(watchdog);
      URL.revokeObjectURL(objectUrl);
    };
  }, [file, visual]);

  function markReady() {
    setPhase("ready");
  }

  function markFallback() {
    setPhase("fallback");
  }

  function onVideoLoadedMetadata(e: React.SyntheticEvent<HTMLVideoElement>) {
    const el = e.currentTarget;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      markReady();
    };
    const failSafe = window.setTimeout(finish, 2_500);
    el.addEventListener(
      "seeked",
      () => {
        window.clearTimeout(failSafe);
        finish();
      },
      { once: true },
    );
    try {
      const t =
        Number.isFinite(el.duration) && el.duration > 0
          ? Math.min(0.08, el.duration / 20)
          : 0;
      if (t > 0) {
        el.currentTime = t;
      } else {
        window.clearTimeout(failSafe);
        finish();
      }
    } catch {
      window.clearTimeout(failSafe);
      finish();
    }
  }

  const showSpinner = visual && phase === "loading";
  const Icon = isAudioSource(file)
    ? AudioTypeIcon
    : isVideo
      ? VideoTypeIcon
      : DocumentTypeIcon;

  return (
    <span className={styles.mediaPreviewFrame}>
      {showSpinner ? (
        <span className={styles.mediaPreviewPending} aria-hidden>
          <span className={styles.mediaPreviewSpinner} />
        </span>
      ) : null}
      {isImage && url && phase !== "fallback" ? (
        <img
          className={styles.mediaPreviewVisual}
          src={url}
          alt=""
          onLoad={markReady}
          onError={markFallback}
        />
      ) : null}
      {isVideo && url && phase !== "fallback" ? (
        <video
          className={styles.mediaPreviewVisual}
          src={url}
          muted
          playsInline
          preload="metadata"
          onLoadedMetadata={onVideoLoadedMetadata}
          onLoadedData={markReady}
          onError={markFallback}
        />
      ) : null}
      {!visual || phase === "fallback" ? (
        <span className={styles.mediaPreviewIcon} aria-hidden>
          <Icon />
          <span className={styles.mediaPreviewIconLabel}>
            {isAudioSource(file) ? "Audio" : isVideo ? "Video" : "Doc"}
          </span>
        </span>
      ) : null}
    </span>
  );
}

function previewBadgeLabel(phase: VisualPreviewPhase): string {
  if (phase === "loading") return "Loading";
  if (phase === "fallback") return "Attached";
  return "Ready";
}

function MediaPreviewCard({
  file,
  busy,
  onRemove,
}: {
  file: File;
  busy: boolean;
  onRemove: () => void;
}) {
  const kind = mediaKindLabel(file);
  const [thumbPhase, setThumbPhase] = useState<VisualPreviewPhase>(
    isImageSource(file) || isVideoSource(file) ? "loading" : "ready",
  );
  const badge = previewBadgeLabel(thumbPhase);
  return (
    <li className={styles.mediaCard} aria-label={`${kind}: ${file.name}`}>
      <div className={styles.mediaCardVisual}>
        <MediaThumbnail file={file} onPhaseChange={setThumbPhase} />
        <span
          className={[
            styles.mediaCardBadge,
            thumbPhase === "loading" ? styles.mediaCardBadgeLoading : "",
          ]
            .filter(Boolean)
            .join(" ")}
          title={thumbPhase === "loading" ? "Generating preview" : "Attached for this reel"}
        >
          {badge}
        </span>
        <button
          type="button"
          className={styles.mediaCardRemove}
          onClick={onRemove}
          disabled={busy}
          aria-label={`Remove ${file.name}`}
        >
          ×
        </button>
      </div>
      <p className={styles.mediaCardName} title={file.name}>
        {file.name}
      </p>
      <p className={styles.mediaCardMeta}>
        {kind} · {formatFileSize(file.size)}
      </p>
    </li>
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
  preparingReel = false,
  reelUploadPercent = null,
  alertMessage = null,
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
  const [mediaAlert, setMediaAlert] = useState<string | null>(null);
  const docsReady = hasDocumentSources(files);
  const onlyMedia =
    files.length > 0 &&
    !docsReady &&
    files.every((f) => isImageSource(f) || isVideoSource(f));
  const imageOnlyNoReel =
    files.length > 0 &&
    !docsReady &&
    files.every((f) => isImageSource(f)) &&
    !reelMediaReady;

  const voiceover = useVoiceoverRecorder();

  function addFiles(list: FileList | File[] | null) {
    if (!list?.length) return;
    let typeRejected = false;
    let hint: string | null = null;
    const next = [...files];
    for (const file of Array.from(list)) {
      if (next.length >= MAX_SOURCE_FILES) {
        hint = studioFileRejectMessage(file, "count");
        break;
      }
      const check = validateStudioFileAdd(file, next);
      if (!check.ok) {
        if (check.reason === "type") {
          typeRejected = true;
        } else {
          hint = studioFileRejectMessage(file, check.reason);
        }
        continue;
      }
      const dup = next.some((f) => f.name === file.name && f.size === file.size);
      if (!dup) next.push(file);
    }
    if (typeRejected && !hint) {
      hint = studioFileRejectMessage(Array.from(list)[0]!, "type");
    }
    if (hint) {
      setMediaAlert(hint);
    } else if (next.length > files.length) {
      setMediaAlert(null);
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
    if (busy || preparingReel) return;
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
  const submitCtaLabel = preparingReel
    ? typeof reelUploadPercent === "number"
      ? `Uploading ${Math.round(reelUploadPercent)}%…`
      : "Making reel…"
    : primaryActionIsReel
      ? "Make reel"
      : "Generate";
  const reelProgressLabel =
    typeof reelUploadPercent === "number"
      ? `Uploading clips… ${Math.round(reelUploadPercent)}%`
      : "Planning your house cut from uploads…";

  function clearAllMedia() {
    onFilesChange([]);
    setMediaAlert(null);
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
          Clips, stills, voiceover audio, and brief documents for this reel.
        </p>
        <p className={styles.mediaLimits}>{studioMediaLimitsSummary()}</p>

        {mediaAlert ? (
          <p className={styles.mediaAlert} role="alert" aria-live="assertive">
            {mediaAlert}
          </p>
        ) : null}

        {files.length > 0 ? (
          <div className={styles.mediaAttached} role="status" aria-live="polite">
            <p className={styles.mediaCount}>
              {files.length} {files.length === 1 ? "file" : "files"} attached
            </p>
            <ul className={styles.mediaGrid} aria-label="Selected media previews">
              {files.map((file) => (
                <MediaPreviewCard
                  key={`${file.name}-${file.size}-${file.lastModified}`}
                  file={file}
                  busy={busy}
                  onRemove={() => removeFile(file)}
                />
              ))}
            </ul>
          </div>
        ) : null}

        <ComposerDropZone
          busy={busy}
          compact={files.length > 0}
          attachedCount={files.length}
          onDropFiles={addFiles}
          onPickFiles={() => inputRef.current?.click()}
        />

        <VoiceoverRecorderPanel
          recorder={voiceover}
          disabled={busy || files.length >= MAX_SOURCE_FILES}
          onUseTake={addRecordedVoiceover}
          onUploadAudio={() => inputRef.current?.click()}
        />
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

        {imageOnlyNoReel ? (
          <p className={styles.inlineHint} role="status">
            Stills alone cannot drive a reel. Add video or audio, or record voiceover
            and tap Use on your take.
          </p>
        ) : null}

        {onlyMedia && !imageOnlyNoReel ? (
          <p className={styles.inlineHint} role="status">
            {outputMode === "video"
              ? "Add a text document to generate a caption, or use Make reel for uploads only."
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
            disabled={submitDisabled || preparingReel}
            aria-busy={preparingReel}
            aria-label={preparingReel || busy ? "Working" : submitCtaLabel}
          >
            <span className={styles.submitLabel}>{submitCtaLabel}</span>
          </button>
        </div>
        {alertMessage ? (
          <p className={styles.mediaAlert} role="alert" aria-live="assertive">
            {alertMessage}
          </p>
        ) : null}
        {preparingReel ? (
          <p className={styles.reelProgress} role="status" aria-live="assertive">
            {reelProgressLabel}
            {typeof reelUploadPercent === "number" ? (
              <progress
                className={styles.reelProgressBar}
                max={100}
                value={Math.round(reelUploadPercent)}
                aria-label="Upload progress"
              />
            ) : null}
          </p>
        ) : null}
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
  compact,
  attachedCount,
  onDropFiles,
  onPickFiles,
}: {
  busy: boolean;
  compact?: boolean;
  attachedCount: number;
  onDropFiles: (list: FileList | null) => void;
  onPickFiles: () => void;
}) {
  const [dragOver, setDragOver] = useState(false);
  const atLimit = attachedCount >= MAX_SOURCE_FILES;

  if (busy) return null;

  if (compact) {
    return (
      <div
        className={[
          styles.dropHintCompact,
          dragOver ? styles.dropHintActive : "",
          atLimit ? styles.dropHintCompactDisabled : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onDragOver={(e) => {
          if (atLimit) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          if (atLimit) return;
          e.preventDefault();
          setDragOver(false);
          onDropFiles(e.dataTransfer.files);
        }}
        onClick={() => {
          if (!atLimit) onPickFiles();
        }}
        onKeyDown={(e) => {
          if (atLimit) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onPickFiles();
          }
        }}
        role="button"
        tabIndex={atLimit ? -1 : 0}
        aria-disabled={atLimit}
        aria-label={
          atLimit
            ? `Maximum of ${MAX_SOURCE_FILES} files reached`
            : "Add more files or drop them here"
        }
      >
        <UploadIcon />
        <span className={styles.dropCompactLabel}>
          {atLimit ? "File limit reached" : "Add more files"}
        </span>
        <span className={styles.dropCompactMeta}>
          {attachedCount} of {MAX_SOURCE_FILES}
        </span>
      </div>
    );
  }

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
        {studioMediaLimitsSummary()}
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