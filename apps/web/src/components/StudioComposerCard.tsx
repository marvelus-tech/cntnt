import { MAX_INGEST_BYTES } from "@cntnt/pipeline";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  hasDocumentSources,
  isAllowedSource,
  isDocumentSource,
  isImageSource,
  isVideoSource,
  MAX_SOURCE_FILES,
  maxIngestMb,
  SOURCE_ACCEPT,
} from "../lib/studioSourceFiles";
import styles from "./StudioComposerCard.module.css";

export type ComposerMediaMode = "image" | "video";

interface StudioComposerCardProps {
  files: File[];
  onFilesChange: (files: File[]) => void;
  brief: string;
  onBriefChange: (value: string) => void;
  onSubmit: () => void;
  busy: boolean;
  placeholder?: string;
  mediaMode: ComposerMediaMode;
  onMediaModeChange: (mode: ComposerMediaMode) => void;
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
  busy,
  placeholder = "Describe the angle, audience, or what to make from your sources.",
  mediaMode,
  onMediaModeChange,
  onDraftsAction,
  hasDraft,
}: StudioComposerCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const promptId = useId();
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
    if (files.length > 0 && !docsReady) {
      setStatusHint(
        "Caption generation still needs at least one text document. Add .txt, .md, .pdf, or .docx; your images and video are saved for later.",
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

  const submitDisabled = busy || !docsReady;

  return (
    <article className={styles.card} aria-labelledby={`${promptId}-label`}>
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

      {files.length > 0 ? (
        <ul className={styles.thumbStrip} aria-label="Uploaded sources">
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

      <label id={`${promptId}-label`} className="sr-only" htmlFor={promptId}>
        Creative brief
      </label>
      <textarea
        id={promptId}
        className={styles.prompt}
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
          {mediaMode === "video"
            ? "Add a text document to generate a caption, or switch to the reel column and use Analyze reel on your uploads."
            : "Add a text document (.txt, .md, .pdf, or .docx) to generate a caption."}
        </p>
      ) : null}

      {statusHint ? (
        <p className={styles.statusHint} role="status">
          {statusHint}
        </p>
      ) : null}

      <ComposerDropZone
        busy={busy}
        onDropFiles={addFiles}
        onPickFiles={() => inputRef.current?.click()}
      />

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

        <div className={styles.segmentWrap}>
          <span className={styles.segmentLabel} id={`${promptId}-export-format`}>
            Export format
          </span>
          <div
            className={styles.segment}
            role="group"
            aria-labelledby={`${promptId}-export-format`}
          >
          <button
            type="button"
            className={styles.segmentBtn}
            aria-pressed={mediaMode === "image"}
            onClick={() => onMediaModeChange("image")}
            disabled={busy}
          >
            <ImageIcon />
            Image
          </button>
          <button
            type="button"
            className={styles.segmentBtn}
            aria-pressed={mediaMode === "video"}
            onClick={() => onMediaModeChange("video")}
            disabled={busy}
          >
            <VideoIcon />
            Reel
          </button>
          </div>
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
            className={styles.submitBtn}
            onClick={onComposerSubmit}
            disabled={submitDisabled}
            aria-label={busy ? "Working" : mediaMode === "video" ? "Make reel" : "Make caption"}
          >
            {mediaMode === "video" ? (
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
      aria-label="Drop files or click to add sources"
    >
      Drop images, video, or documents (max {MAX_SOURCE_FILES} files)
    </div>
  );
}

function ImageIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="5" width="16" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="9" cy="10" r="1.5" fill="currentColor" />
      <path
        d="M6 17l4.5-4.5 3 3L18 11"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="6" width="13" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M16 10l5-3v10l-5-3v-4z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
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