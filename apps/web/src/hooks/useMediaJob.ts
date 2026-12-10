import type { EditRecipe } from "@cntnt/edit-recipe";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

export type MediaJobStatus =
  | "draft"
  | "queued"
  | "rendering"
  | "succeeded"
  | "failed";

export interface MediaJob {
  id: string;
  status: MediaJobStatus;
  createdAt?: string;
  outputMp4Url?: string;
  error?: string;
}

const POLL_MS = 2500;
const JOB_QUERY_KEY = "jobId";

function formatElapsed(ms: number): string {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${min}m ${rem}s`;
}

export function exportStatusLabel(
  job: MediaJob | null,
  exporting: boolean,
  elapsedMs: number | null,
): string | null {
  if (!exporting && !job) return null;
  const elapsed =
    elapsedMs != null && elapsedMs > 0
      ? ` · ${formatElapsed(elapsedMs)}`
      : "";
  if (!job) return `Starting export…${elapsed}`;
  switch (job.status) {
    case "queued":
      return `Queued for render${elapsed}`;
    case "rendering":
      return `Rendering MP4${elapsed}`;
    case "succeeded":
      return "Export complete";
    case "failed":
      return "Export failed";
    case "draft":
      return `Preparing export${elapsed}`;
    default:
      return exporting ? `Exporting…${elapsed}` : null;
  }
}

export function useMediaJob() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [job, setJob] = useState<MediaJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportStartedAt, setExportStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resumedRef = useRef(false);

  const setJobIdInUrl = useCallback(
    (id: string) => {
      const next = new URLSearchParams(searchParams);
      next.set(JOB_QUERY_KEY, id);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const applyJob = useCallback((next: MediaJob, terminal?: boolean) => {
    setJob(next);
    if (terminal || next.status === "succeeded" || next.status === "failed") {
      setExporting(false);
    }
  }, []);

  const pollJob = useCallback(
    (id: string) => {
      stopPoll();
      pollRef.current = setInterval(() => {
        void (async () => {
          try {
            const res = await fetch(`/api/media/jobs/${id}`);
            const data = (await res.json()) as { job?: MediaJob };
            if (!data.job) return;
            applyJob(data.job);
            if (
              data.job.status === "succeeded" ||
              data.job.status === "failed"
            ) {
              stopPoll();
            }
          } catch {
            /* keep polling */
          }
        })();
      }, POLL_MS);
    },
    [applyJob, stopPoll],
  );

  const resumeJob = useCallback(
    async (id: string) => {
      setExporting(true);
      setError(null);
      setExportStartedAt(Date.now());
      try {
        const res = await fetch(`/api/media/jobs/${id}`);
        const data = (await res.json()) as { job?: MediaJob; error?: string };
        if (!res.ok || !data.job) {
          throw new Error(data.error ?? "Job not found");
        }
        applyJob(data.job);
        if (
          data.job.status === "queued" ||
          data.job.status === "rendering" ||
          data.job.status === "draft"
        ) {
          pollJob(id);
        } else {
          setExporting(false);
        }
      } catch (e) {
        setExporting(false);
        setError(e instanceof Error ? e.message : "Could not resume export");
      }
    },
    [applyJob, pollJob],
  );

  useEffect(() => () => stopPoll(), [stopPoll]);

  useEffect(() => {
    if (resumedRef.current) return;
    const id = searchParams.get(JOB_QUERY_KEY);
    if (!id) return;
    resumedRef.current = true;
    void resumeJob(id);
  }, [resumeJob, searchParams]);

  useEffect(() => {
    if (!exporting || !exportStartedAt) {
      setElapsedMs(null);
      return;
    }
    const tick = () => setElapsedMs(Date.now() - exportStartedAt);
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [exportStartedAt, exporting]);

  const startExport = useCallback(
    async (recipe: EditRecipe) => {
      setExporting(true);
      setError(null);
      setJob(null);
      setExportStartedAt(Date.now());
      stopPoll();
      try {
        const createRes = await fetch("/api/media/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipe }),
        });
        const created = (await createRes.json()) as {
          job?: MediaJob;
          error?: string;
        };
        if (!createRes.ok || !created.job) {
          throw new Error(created.error ?? "Could not start export");
        }

        setJobIdInUrl(created.job.id);
        applyJob({ ...created.job, status: "queued" });

        const renderRes = await fetch(
          `/api/media/jobs/${created.job.id}/render`,
          { method: "POST" },
        );
        const rendered = (await renderRes.json()) as {
          job?: MediaJob;
          error?: string;
        };
        if (rendered.job) {
          applyJob(rendered.job);
          if (
            rendered.job.status === "queued" ||
            rendered.job.status === "rendering"
          ) {
            pollJob(rendered.job.id);
          }
          return;
        }
        throw new Error(rendered.error ?? "Export failed. Try again.");
      } catch (e) {
        setExporting(false);
        setError(e instanceof Error ? e.message : "Export failed. Try again.");
      }
    },
    [applyJob, pollJob, setJobIdInUrl, stopPoll],
  );

  const reset = useCallback(() => {
    stopPoll();
    setJob(null);
    setError(null);
    setExporting(false);
    setExportStartedAt(null);
    const next = new URLSearchParams(searchParams);
    next.delete(JOB_QUERY_KEY);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, stopPoll]);

  const statusLabel = exportStatusLabel(job, exporting, elapsedMs);

  return {
    job,
    error,
    exporting,
    elapsedMs,
    statusLabel,
    startExport,
    reset,
  };
}