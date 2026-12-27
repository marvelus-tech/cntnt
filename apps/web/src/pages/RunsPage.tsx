import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAppSession } from "../hooks/useAppSession";
import { ApiResponseError, fetchJson } from "../lib/fetchJson";
import { mediaJobDownloadUrl } from "../lib/mediaJobDownload";
import {
  posterStyleFromRunId,
  runCardBlurb,
  runCardTitle,
} from "../lib/runPoster";
import { RunCardOverflowMenu } from "../components/RunCardOverflowMenu";
import { signInHref } from "../lib/safeReturnPath";
import styles from "./RunsPage.module.css";

interface RunListItem {
  runId: string;
  createdAt: string;
  briefPreview: string;
  captionPreview: string;
}

interface StudioExportListItem {
  jobId: string;
  createdAt: string;
  labelPreview: string;
  outputMp4Url: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  revokedAt: string | null;
}

const SIGN_IN_HREF = signInHref("/runs");

/** List URL hits the catch-all segment; bare `/api/runs` is not routed on Vercel. */
const RUNS_LIST_API = "/api/runs/_index";

/** Never surface deploy/SQL hints from the API on a user-facing page. */
function userFacingKeysError(message: string | undefined): string {
  if (!message?.trim()) return "API keys are temporarily unavailable.";
  if (/postgres|001_agent_api|neon|vercel postgres/i.test(message)) {
    return "API keys are temporarily unavailable.";
  }
  return message;
}

export function RunsPage() {
  const { session } = useAppSession();
  const auth: "loading" | "in" | "out" = session.loading
    ? "loading"
    : session.authenticated
      ? "in"
      : "out";
  const [runs, setRuns] = useState<RunListItem[]>([]);
  const [studioExports, setStudioExports] = useState<StudioExportListItem[]>(
    [],
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [keysError, setKeysError] = useState<string | null>(null);
  /** Hide the keys panel until Postgres-backed keys are available (no infra empty state). */
  const [keysPanelReady, setKeysPanelReady] = useState(false);
  const [newKeySecret, setNewKeySecret] = useState<string | null>(null);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { response, data } = await fetchJson<{
        runs?: RunListItem[];
        studioExports?: StudioExportListItem[];
        error?: string;
      }>(RUNS_LIST_API, { credentials: "include" });

      if (response.status === 401) {
        setRuns([]);
        setStudioExports([]);
        return;
      }
      if (!response.ok) {
        throw new Error(data.error ?? "Could not load your work");
      }
      setRuns(data.runs ?? []);
      setStudioExports(data.studioExports ?? []);
    } catch (e) {
      let message = "Couldn't load past work. Try again.";
      if (e instanceof ApiResponseError) {
        message =
          e.status === 404 || e.status === 502 || e.status === 503
            ? "Couldn't load past work. Try again."
            : e.message;
      } else if (e instanceof Error && e.message) {
        message = e.message.includes("Couldn't complete the request")
          ? "Couldn't load past work. Try again."
          : e.message;
      }
      setError(message);
      setRuns([]);
      setStudioExports([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadKeys = useCallback(async () => {
    setKeysError(null);
    try {
      const { response, data } = await fetchJson<{
        keys?: ApiKeyItem[];
        error?: string;
        hint?: string;
      }>("/api/auth/keys", { credentials: "include" });
      if (response.status === 401) return;
      if (response.status === 503) {
        setKeys([]);
        setKeysPanelReady(false);
        return;
      }
      if (!response.ok) throw new Error(data.error ?? "Could not load keys");
      setKeysPanelReady(true);
      setKeys((data.keys ?? []).filter((k) => !k.revokedAt));
    } catch (e) {
      const raw =
        e instanceof ApiResponseError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Could not load keys";
      setKeysPanelReady(false);
      setKeysError(userFacingKeysError(raw));
    }
  }, []);

  useEffect(() => {
    if (auth !== "in") return;
    void load();
    void loadKeys();
  }, [auth, load, loadKeys]);

  async function createKey() {
    setNewKeySecret(null);
    try {
      const { response, data } = await fetchJson<{ secret?: string; error?: string }>(
        "/api/auth/keys",
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "agent" }),
        },
      );
      if (!response.ok) {
        if (response.status === 503) {
          setKeysPanelReady(false);
          setKeysError(null);
          return;
        }
        setKeysError(userFacingKeysError(data.error ?? "Could not create key"));
        return;
      }
      setNewKeySecret(data.secret ?? null);
      void loadKeys();
    } catch (e) {
      setKeysError(
        userFacingKeysError(
          e instanceof Error ? e.message : "Could not create key",
        ),
      );
    }
  }

  async function revokeKey(keyId: string) {
    await fetch(`/api/auth/keys/${encodeURIComponent(keyId)}`, {
      method: "DELETE",
      credentials: "include",
    });
    void loadKeys();
  }

  async function openRun(runId: string) {
    try {
      const { response, data } = await fetchJson<{ run?: { runId: string } }>(
        `/api/runs/${encodeURIComponent(runId)}`,
        { credentials: "include" },
      );
      if (!response.ok) return;
      navigate(`/generate?runId=${encodeURIComponent(data.run?.runId ?? runId)}`);
    } catch {
      return;
    }
  }

  function formatWhen(iso: string): string {
    return new Date(iso).toLocaleString("en-AU", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  if (auth === "loading") {
    return (
      <section className={styles.page} aria-busy="true">
        <p className={styles.muted}>Loading…</p>
      </section>
    );
  }

  if (auth === "out") {
    return (
      <section className={styles.page} aria-labelledby="work-signin-heading">
        <div className={styles.signInGate}>
          <h1 id="work-signin-heading" className={styles.title}>
            Your work
          </h1>
          <p className={styles.sub}>
            Sign in to see saved projects and pick up where you left off.
          </p>
          <Link className={styles.primaryBtn} to={SIGN_IN_HREF}>
            Sign in with magic link
          </Link>
          <p className={styles.muted}>
            New here?{" "}
            <Link className={styles.textLink} to="/generate">
              Start a project
            </Link>{" "}
            without an account.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.page} aria-labelledby="work-heading">
      <header className={styles.head}>
        <h1 id="work-heading" className={styles.title}>
          Your work
        </h1>
        <p className={styles.sub}>
          Saved projects on your account. Open any card to keep editing in Studio.
        </p>
      </header>

      <section className={styles.startSection} aria-labelledby="start-new-heading">
        <h2 id="start-new-heading" className={styles.sectionTitle}>
          Start new
        </h2>
        <ul className={styles.startRow}>
          <li>
            <Link className={styles.startCard} to="/generate">
              <span className={styles.startIcon} data-tone="ink" aria-hidden>
                <StartStudioIcon />
              </span>
              <span className={styles.startCopy}>
                <span className={styles.startLabel}>Studio</span>
                <span className={styles.startHint}>
                  Reels, captions, and export in one flow
                </span>
              </span>
            </Link>
          </li>
          <li>
            <Link className={styles.startCard} to="/studio/video">
              <span className={styles.startIcon} data-tone="coral" aria-hidden>
                <StartLabIcon />
              </span>
              <span className={styles.startCopy}>
                <span className={styles.startLabel}>Layout previews</span>
                <span className={styles.startHint}>
                  Sample caption layouts and test exports
                </span>
              </span>
            </Link>
          </li>
        </ul>
      </section>

      <section className={styles.gallerySection} aria-labelledby="past-work-heading">
        <h2 id="past-work-heading" className={styles.sectionTitle}>
          Past work
        </h2>
        {loading ? <p className={styles.muted}>Loading your projects…</p> : null}
        {error ? (
          <div className={styles.error} role="alert">
            <p>{error}</p>
            <button type="button" className={styles.keyBtn} onClick={() => void load()}>
              Retry
            </button>
          </div>
        ) : null}
        {!loading && !error && runs.length === 0 && studioExports.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyLead}>No saved projects yet.</p>
            <p className={styles.muted}>
              Generate once while signed in and it will show up here.
            </p>
            <Link className={styles.primaryBtn} to="/generate">
              Create your first project
            </Link>
          </div>
        ) : null}
        <ul className={styles.grid}>
          {studioExports.map((exp) => {
            const title = runCardTitle(exp.labelPreview);
            const poster = posterStyleFromRunId(exp.jobId);
            return (
              <li key={exp.jobId}>
                <div className={styles.workCardWrap}>
                  <div className={styles.workCard}>
                    <Link
                      className={styles.exportOpen}
                      to={`/generate?jobId=${encodeURIComponent(exp.jobId)}&step=4`}
                    >
                      <div
                        className={styles.poster}
                        style={{
                          background: poster.background,
                          color: poster.foreground,
                        }}
                      >
                        <span className={styles.posterTitle}>{title}</span>
                      </div>
                      <div className={styles.meta}>
                        <h3 className={styles.cardTitle}>{title}</h3>
                        <p className={styles.statusRow}>
                          <span
                            className={styles.statusDot}
                            data-ready
                            aria-hidden
                          />
                          <span className={styles.statusText}>Export ready</span>
                          <span className={styles.when}>
                            {formatWhen(exp.createdAt)}
                          </span>
                        </p>
                        <p className={styles.blurb}>
                          Open in Studio or download your MP4.
                        </p>
                      </div>
                    </Link>
                    <a
                      className={styles.exportDownload}
                      href={mediaJobDownloadUrl(exp.jobId)}
                    >
                      Download MP4
                    </a>
                  </div>
                </div>
              </li>
            );
          })}
          {runs.map((run) => {
            const title = runCardTitle(run.briefPreview);
            const blurb = runCardBlurb(run.captionPreview);
            const poster = posterStyleFromRunId(run.runId);
            return (
              <li key={run.runId}>
                <div className={styles.workCardWrap}>
                  <button
                    type="button"
                    className={styles.workCard}
                    onClick={() => void openRun(run.runId)}
                  >
                    <div
                      className={styles.poster}
                      style={{
                        background: poster.background,
                        color: poster.foreground,
                      }}
                    >
                      <span className={styles.posterTitle}>{title}</span>
                    </div>
                    <div className={styles.meta}>
                      <h3 className={styles.cardTitle}>{title}</h3>
                      <p className={styles.statusRow}>
                        <span className={styles.statusDot} aria-hidden />
                        <span className={styles.statusText}>Saved</span>
                        <span className={styles.when}>{formatWhen(run.createdAt)}</span>
                      </p>
                      <p className={styles.blurb}>{blurb}</p>
                    </div>
                  </button>
                  <RunCardOverflowMenu
                    runId={run.runId}
                    displayTitle={title}
                    onRenamed={(briefPreview) => {
                      setRuns((prev) =>
                        prev.map((row) =>
                          row.runId === run.runId ? { ...row, briefPreview } : row,
                        ),
                      );
                    }}
                    onDeleted={() => {
                      setRuns((prev) => prev.filter((row) => row.runId !== run.runId));
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {import.meta.env.DEV || keysPanelReady ? (
        <details className={styles.keys}>
          <summary className={styles.keysSummary}>Developer: agent API keys</summary>
          <p className={styles.muted}>
            Bearer keys for POST /api/generate. Platform holds model keys. Create
            a key below and copy it once; the full secret is only shown at
            creation.
          </p>
          {keysError ? (
            <p className={styles.muted} role="alert">
              {keysError}
            </p>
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
        </details>
      ) : null}
    </section>
  );
}

function StartStudioIcon() {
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
      <path
        d="M9 14l2.5 2.5L16 11"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StartLabIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 4h6l1 4H8l1-4Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M8 8h8l-2 13H10L8 8Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}