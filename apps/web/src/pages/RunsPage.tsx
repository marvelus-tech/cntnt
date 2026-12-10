import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import styles from "./RunsPage.module.css";

interface RunListItem {
  runId: string;
  createdAt: string;
  briefPreview: string;
  captionPreview: string;
}

export function RunsPage() {
  const [runs, setRuns] = useState<RunListItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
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
        setError("Sign in to see your recent runs.");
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

  useEffect(() => {
    void load();
  }, [load]);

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
          Recent runs
        </h1>
        <p className={styles.sub}>
          Signed-in captions you generated on this account.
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
          No runs yet.{" "}
          <Link className={styles.link} to="/generate">
            Generate a caption
          </Link>
        </p>
      ) : null}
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