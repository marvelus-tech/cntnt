import type { EditRecipe } from "@cntnt/edit-recipe";
import { useCallback, useEffect, useRef, useState } from "react";

export type MediaJobStatus =
  | "draft"
  | "queued"
  | "rendering"
  | "succeeded"
  | "failed";

export interface MediaJob {
  id: string;
  status: MediaJobStatus;
  outputMp4Url?: string;
  error?: string;
}

const POLL_MS = 2500;

export function useMediaJob() {
  const [job, setJob] = useState<MediaJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const pollJob = useCallback(
    (id: string) => {
      stopPoll();
      pollRef.current = setInterval(() => {
        void (async () => {
          try {
            const res = await fetch(`/api/media/jobs/${id}`);
            const data = (await res.json()) as {
              job?: MediaJob;
            };
            if (!data.job) return;
            setJob(data.job);
            if (
              data.job.status === "succeeded" ||
              data.job.status === "failed"
            ) {
              stopPoll();
              setExporting(false);
            }
          } catch {
            /* keep polling */
          }
        })();
      }, POLL_MS);
    },
    [stopPoll],
  );

  useEffect(() => () => stopPoll(), [stopPoll]);

  const startExport = useCallback(
    async (recipe: EditRecipe) => {
      setExporting(true);
      setError(null);
      setJob(null);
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

        setJob({ ...created.job, status: "queued" });

        const renderRes = await fetch(
          `/api/media/jobs/${created.job.id}/render`,
          { method: "POST" },
        );
        const rendered = (await renderRes.json()) as {
          job?: MediaJob;
          error?: string;
        };
        if (rendered.job) {
          setJob(rendered.job);
          if (
            rendered.job.status === "queued" ||
            rendered.job.status === "rendering"
          ) {
            pollJob(rendered.job.id);
          } else {
            setExporting(false);
          }
          return;
        }
        throw new Error(rendered.error ?? "Export failed. Try again.");
      } catch (e) {
        setExporting(false);
        setError(e instanceof Error ? e.message : "Export failed. Try again.");
      }
    },
    [pollJob, stopPoll],
  );

  const reset = useCallback(() => {
    stopPoll();
    setJob(null);
    setError(null);
    setExporting(false);
  }, [stopPoll]);

  return { job, error, exporting, startExport, reset };
}