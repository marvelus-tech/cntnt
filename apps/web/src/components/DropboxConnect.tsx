import { useCallback, useEffect, useState } from "react";
import styles from "./DropboxConnect.module.css";

interface DropboxFile {
  name: string;
  path: string;
}

interface DropboxConnectProps {
  onImport: (files: File[]) => void;
  disabled?: boolean;
}

export function DropboxConnect({ onImport, disabled }: DropboxConnectProps) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [connected, setConnected] = useState(false);
  const [files, setFiles] = useState<DropboxFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/oauth/dropbox/files", {
        credentials: "include",
      });
      const data = (await res.json()) as {
        configured?: boolean;
        connected?: boolean;
        files?: DropboxFile[];
        error?: string;
      };
      if (data.configured === false) {
        setConfigured(false);
        return;
      }
      setConfigured(true);
      setConnected(Boolean(data.connected));
      setFiles(data.files ?? []);
    } catch {
      setConfigured(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function importFile(path: string, name: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/oauth/dropbox/download", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
      });
      const data = (await res.json()) as {
        text?: string;
        error?: string;
      };
      if (!res.ok || !data.text) {
        throw new Error(data.error ?? "Import failed");
      }
      onImport([new File([data.text], name, { type: "text/plain" })]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  if (configured === false) {
    return (
      <p className={styles.note}>
        Cloud import: set Dropbox env vars to enable Connect Dropbox.
      </p>
    );
  }

  if (configured === null) {
    return <p className={styles.note}>Checking cloud import…</p>;
  }

  return (
    <div className={styles.wrap}>
      {!connected ? (
        <a
          className={styles.btn}
          href="/api/oauth/dropbox/start"
          aria-disabled={disabled}
        >
          Connect Dropbox
        </a>
      ) : (
        <>
          <p className={styles.connected}>Dropbox connected</p>
          {files.length === 0 ? (
            <p className={styles.note}>No .txt or .md files found at root.</p>
          ) : (
            <ul className={styles.list}>
              {files.slice(0, 8).map((f) => (
                <li key={f.path}>
                  <button
                    type="button"
                    className={styles.fileBtn}
                    disabled={busy || disabled}
                    onClick={() => void importFile(f.path, f.name)}
                  >
                    Import {f.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}