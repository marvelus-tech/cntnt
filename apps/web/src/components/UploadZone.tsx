import { useRef, useState } from "react";
import styles from "./UploadZone.module.css";

const ACCEPT = ".txt,.md,text/plain,text/markdown";

interface UploadZoneProps {
  files: File[];
  onFilesChange: (files: File[]) => void;
}

export function UploadZone({ files, onFilesChange }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      if (!/\.(txt|md)$/i.test(file.name) && !file.type.startsWith("text/")) {
        continue;
      }
      next.push(file);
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
        aria-label="Upload text sources"
      >
        <p className={styles.prompt}>Drop .txt or .md files here</p>
        <p className={styles.hint}>PDF and DOCX parsing lands in the pipeline PR.</p>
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
