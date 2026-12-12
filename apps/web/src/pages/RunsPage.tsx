import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import styles from "./RunsPage.module.css";

interface RunListItem {
  runId: string;
  createdAt: string;
  briefPreview: string;
  captionPreview: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  revokedAt: string | null;
}

export function RunsPage() {
  const [runs, setRuns] = useState<RunListItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [keysError, setKeysError] = useState<string | null>(null);
  const [newKeySecret, setNewKeySecret] = useState<string | null>(null);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/runs", { credentials: "include" });
      const data = (await res.json()) as {
        runs?: RunListItem[];
        error?: string;
      };
      if (res.status === 401) {
        setError("Sign in to see saved Studio runs and API keys.");
        setRuns([]);
        return;
      }
      if (!res.ok) {
        throw new Error(data.error ?? "Could not load runs");
      }
      setRuns(data.runs ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load runs");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadKeys = useCallback(async () => {
    setKeysError(null);
    try {
      const res = await fetch("/api/auth/keys", { credentials: "include" });
      const data = (await res.json()) as {
        keys?: ApiKeyItem[];
        error?: string;
        hint?: string;
      };
      if (res.status === 401) return;
      if (res.status === 503) {
        setKeys([]);
        setKeysError(data.hint ?? data.error ?? "API keys unavailable");
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "Could not load keys");
      setKeys((data.keys ?? []).filter((k) => !k.revokedAt));
    } catch (e) {
      setKeysError(e instanceof Error ? e.message : "Could not load keys");
    }
  }, []);

  useEffect(() => {
    void load();
    void loadKeys();
  }, [load, loadKeys]);

  async function createKey() {
    setNewKeySecret(null);
    const res = await fetch("/api/auth/keys", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "agent" }),
    });
    const data = (await res.json()) as { secret?: string; error?: string };
    if (!res.ok) {
      setKeysError(data.error ?? "Could not create key");
      return;
    }
    setNewKeySecret(data.secret ?? null);
    void loadKeys();
  }

  async function revokeKey(keyId: string) {
    await fetch(`/api/auth/keys/${encodeURIComponent(keyId)}`, {
      method: "DELETE",
      credentials: "include",
    });
    void loadKeys();
  }

  async function openRun(runId: string) {
    const res = await fetch(`/api/runs/${runId}`, { credentials: "include" });
    const data = (await res.json()) as { run?: { runId: string } };
    if (!res.ok) return;
    navigate(`/generate?runId=${encodeURIComponent(data.run?.runId ?? runId)}`);
  }

  return (
    <section className={styles.page} aria-labelledby="runs-heading">
      <header className={styles.head}>
        <h1 id="runs-heading" className={styles.title}>
          Your work
        </h1>
        <p className={styles.sub}>
          Saved Studio runs on your account. Open one to continue in Studio, or
          manage API keys for automation below.
        </p>
      </header>
      {loading ? <p className={styles.muted}>Loading…</p> : null}
      {error ? (
        <p className={styles.error} role="alert">
          {error}{" "}
          <a className={styles.link} href="/api/auth/magic-link">
            Sign in
          </a>
        </p>
      ) : null}
      {!loading && !error && runs.length === 0 ? (
        <p className={styles.muted}>
          No saved runs yet.{" "}
          <Link className={styles.link} to="/generate">
            Open Studio
          </Link>
        </p>
      ) : null}
      <section className={styles.keys} aria-labelledby="api-keys-heading">
        <h2 id="api-keys-heading" className={styles.keysTitle}>
          Agent API keys
        </h2>
        <p className={styles.muted}>
          Bearer keys for POST /api/generate (see docs/agent-api.md). Platform
          holds model keys; you only use Soshl API keys (soshl_ prefix).
        </p>
        {keysError ? (
          <p className={styles.muted}>{keysError}</p>
        ) : (
          <button type="button" className={styles.keyBtn} onClick={() => void createKey()}>
            Create key
          </button>
        )}
        {newKeySecret ? (
          <p className={styles.secret} role="status">
            Copy now: <code>{newKeySecret}</code>
          </p>
        ) : null}
        <ul className={styles.keyList}>
          {keys.map((k) => (
            <li key={k.id} className={styles.keyRow}>
              <span>
                {k.name} · …{k.keyPrefix}
              </span>
              <button
                type="button"
                className={styles.revoke}
                onClick={() => void revokeKey(k.id)}
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      </section>

      <ul className={styles.list}>
        {runs.map((run) => (
          <li key={run.runId}>
            <button
              type="button"
              className={styles.row}
              onClick={() => void openRun(run.runId)}
            >
              <span className={styles.when}>
                {new Date(run.createdAt).toLocaleString("en-AU", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
              <span className={styles.brief}>{run.briefPreview}</span>
              <span className={styles.preview}>{run.captionPreview}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}