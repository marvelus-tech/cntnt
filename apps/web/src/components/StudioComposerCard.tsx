import { MAX_INGEST_BYTES } from "@cntnt/pipeline";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  hasDocumentSources,
  hasReelMediaSources,
  inferComposerOutputMode,
  isAllowedSource,
  isDocumentSource,
  isImageSource,
  isVideoSource,
  MAX_SOURCE_FILES,
  maxIngestMb,
  SOURCE_ACCEPT,
} from "../lib/studioSourceFiles";
import styles from "./StudioComposerCard.module.css";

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
      {isDocumentSource(file) ? "DOC" : "FILE"}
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

  function addFiles(list: FileList | null) {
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
  const submitIsReelCta = outputMode === "video" && (docsReady || canSubmitReel);

  return (
    <article className={styles.card}>
      <header className={styles.header}>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={() => onFilesChange([])}
          disabled={busy || files.length === 0}
          aria-label="Clear all sources"
        >
          <span aria-hidden>×</span>
        </button>
        {hasDraft && onDraftsAction ? (
          <button type="button" className={styles.draftsLink} onClick={onDraftsAction}>
            Drafts
          </button>
        ) : (
          <Link className={styles.draftsLink} to="/runs">
            Your work
          </Link>
        )}
      </header>

      <section
        className={`${styles.section} ${styles.mediaSection}`}
        aria-labelledby={mediaSectionId}
      >
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle} id={mediaSectionId}>
            Media
          </h2>
          <button
            type="button"
            className={styles.sectionAction}
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            Add files
          </button>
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
        className={`${styles.section} ${styles.briefSection}`}
        aria-labelledby={briefLabelId}
      >
        <label className={styles.sectionTitle} id={briefLabelId} htmlFor={briefFieldId}>
          Brief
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

      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            aria-label="Add files"
          >
            +
          </button>
          <button
            type="button"
            className={styles.toolBtn}
            disabled={busy}
            title="Brief assist coming soon"
            aria-label="AI brief assist (coming soon)"
          >
            <span className={styles.aiGlyph} aria-hidden>
              A⁺
            </span>
          </button>
        </div>

        <div className={styles.toolbarRight}>
          <button
            type="button"
            className={styles.micBtn}
            disabled
            aria-label="Voice input (coming soon)"
            title="Coming soon"
          >
            <MicIcon />
          </button>
          <button
            type="button"
            className={
              submitIsReelCta
                ? `${styles.submitBtn} ${styles.submitBtnReel}`
                : `${styles.submitBtn} ${styles.submitBtnIcon}`
            }
            onClick={onComposerSubmit}
            disabled={submitDisabled}
            aria-label={
              busy
                ? "Working"
                : submitIsReelCta
                  ? "Make reel"
                  : "Make caption"
            }
          >
            {submitIsReelCta ? (
              <span className={styles.submitLabel}>Make reel</span>
            ) : (
              <span className={styles.submitArrow} aria-hidden>
                ↑
              </span>
            )}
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
      aria-label="Add media: clips, stills, audio, or documents"
    >
      <span className={styles.dropTitle}>Drop media here</span>
      <span className={styles.dropDetail}>
        Clips, stills, and audio (MP3, M4A, WAV). Up to {MAX_SOURCE_FILES} files.
        Documents add brief context.
      </span>
    </div>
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