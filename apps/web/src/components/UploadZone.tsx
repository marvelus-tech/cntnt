import { useRef, useState } from "react";
import { MAX_INGEST_BYTES } from "@cntnt/pipeline";
import styles from "./UploadZone.module.css";

const ACCEPT =
  ".txt,.md,.pdf,.docx,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

interface UploadZoneProps {
  files: File[];
  onFilesChange: (files: File[]) => void;
}

function isAllowed(file: File): boolean {
  return (
    /\.(txt|md|pdf|docx)$/i.test(file.name) ||
    file.type.startsWith("text/") ||
    file.type === "application/pdf" ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}

export function UploadZone({ files, onFilesChange }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const maxMb = Math.round(MAX_INGEST_BYTES / (1024 * 1024));

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const next = [...files];
    let rejected = false;
    for (const file of Array.from(list)) {
      if (!isAllowed(file)) {
        rejected = true;
        continue;
      }
      if (file.size > MAX_INGEST_BYTES) {
        setHint(`Each file must be ${maxMb} MB or less.`);
        continue;
      }
      next.push(file);
    }
    if (rejected) {
      setHint("Use .txt, .md, .pdf, or .docx files.");
    } else if (!hint?.includes("MB")) {
      setHint(null);
    }
    onFilesChange(next);
  }

  return (
    <div>
      <div
        className={`${styles.zone} ${dragOver ? styles.zoneActive : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Upload sources"
      >
        <p className={styles.prompt}>Drop sources here</p>
        <p className={styles.hint}>
          Plain text, Markdown, PDF, or Word (.docx). Max {maxMb} MB each.
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        className={styles.hidden}
        accept={ACCEPT}
        multiple
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {hint ? (
        <p className={styles.hint} role="status">
          {hint}
        </p>
      ) : null}
      {files.length > 0 && (
        <ul className={styles.list}>
          {files.map((f) => (
            <li key={`${f.name}-${f.size}`}>
              <span>{f.name}</span>
              <button
                type="button"
                className={styles.remove}
                onClick={() => onFilesChange(files.filter((x) => x !== f))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}