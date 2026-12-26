import type {
  EditRecipe,
  HouseExportTier,
  HouseRenderSection,
} from "@cntnt/edit-recipe";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  exportDurationSecondsFromRecipe,
  reelsRequiredForDuration,
} from "../lib/creditsConfig";
import {
  InsufficientCreditsError,
  isInsufficientCreditsError,
} from "../lib/api/insufficientCredits";
import { insufficientCreditsFromResponse } from "../lib/api/parseInsufficientCredits";
import {
  isExportDownloadReady,
  mergeMediaJobs,
  type MediaJob,
  type MediaJobStatus,
} from "../lib/mediaJobState";

export type { MediaJob, MediaJobStatus };

const POLL_MS = 2500;
const JOB_QUERY_KEY = "jobId";

function parseRecipeForExport(
  recipe: EditRecipe,
  exportTier: HouseExportTier,
): EditRecipe {
  const houseProject = recipe.houseProject;
  return {
    ...recipe,
    houseExportTier: exportTier,
    ...(houseProject
      ? {
          houseProject: {
            ...houseProject,
            exportProfile: { tier: exportTier },
          },
        }
      : {}),
  };
}

function formatElapsed(ms: number): string {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${min}m ${rem}s`;
}

/** Server may put the message on `error` or on a failed `job`. */
export function exportFailureMessage(
  rendered: { job?: MediaJob; error?: string; hint?: string },
): string | null {
  if (rendered.job?.status === "failed") {
    return (
      rendered.error ??
      rendered.job.error ??
      rendered.hint ??
      "Export failed"
    );
  }
  if (!rendered.job && (rendered.error || rendered.hint)) {
    return rendered.error ?? rendered.hint ?? null;
  }
  return null;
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
      return `Queued for export${elapsed}`;
    case "rendering":
      return `Creating your video${elapsed}`;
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

type MediaJobApiPayload = MediaJob & { recipe?: EditRecipe };

export function useMediaJob() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [job, setJob] = useState<MediaJob | null>(null);
  const [jobRecipe, setJobRecipe] = useState<EditRecipe | null>(null);
  const [jobResumePending, setJobResumePending] = useState(() =>
    Boolean(searchParams.get(JOB_QUERY_KEY)?.trim()),
  );
  const [error, setError] = useState<string | null>(null);
  const [insufficientCredits, setInsufficientCredits] =
    useState<InsufficientCreditsError | null>(null);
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

  const applyJob = useCallback(
    (next: MediaJob, terminal?: boolean, recipe?: EditRecipe) => {
      setJob((prev) => mergeMediaJobs(prev, next));
      if (recipe) setJobRecipe(recipe);
      if (
        terminal ||
        isExportDownloadReady(next) ||
        next.status === "failed" ||
        next.status === "succeeded"
      ) {
        setExporting(false);
      }
    },
    [],
  );

  const pollJob = useCallback(
    (id: string) => {
      stopPoll();
      pollRef.current = setInterval(() => {
        void (async () => {
          try {
            const res = await fetch(`/api/media/jobs/${id}`);
            const data = (await res.json()) as { job?: MediaJobApiPayload };
            if (!data.job) return;
            applyJob(data.job, undefined, data.job.recipe);
            if (data.job.status === "failed") {
              setError(data.job.error ?? "Export failed");
              stopPoll();
              return;
            }
            if (isExportDownloadReady(data.job)) {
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
      setJobResumePending(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/media/jobs/${id}?consistent=1`,
        );
        const data = (await res.json()) as {
          job?: MediaJobApiPayload;
          error?: string;
        };
        if (!res.ok || !data.job) {
          throw new Error(data.error ?? "Job not found");
        }
        applyJob(data.job, undefined, data.job.recipe);
        if (
          isExportDownloadReady(data.job) ||
          (data.job.status === "succeeded" && data.job.outputMp4Url)
        ) {
          setExporting(false);
          return;
        }
        if (
          data.job.status === "queued" ||
          data.job.status === "rendering" ||
          data.job.status === "draft"
        ) {
          setExporting(true);
          setExportStartedAt(Date.now());
          pollJob(id);
        } else {
          setExporting(false);
        }
      } catch (e) {
        setExporting(false);
        setError(e instanceof Error ? e.message : "Could not resume export");
      } finally {
        setJobResumePending(false);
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

  const triggerRender = useCallback(
    async (
      jobId: string,
      options?: {
        renderSections?: HouseRenderSection[];
        exportTier?: HouseExportTier;
        fallbackReels?: number;
      },
    ) => {
      setExporting(true);
      setError(null);
      setInsufficientCredits(null);
      setExportStartedAt(Date.now());
      const renderRes = await fetch(`/api/media/jobs/${jobId}/render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options ?? {}),
      });
      const rendered = (await renderRes.json()) as {
        job?: MediaJobApiPayload;
        error?: string;
        hint?: string;
        code?: string;
        balance?: number;
        required?: number;
        buyUrl?: string;
      };
      const renderShortfall = insufficientCreditsFromResponse(
        renderRes.status,
        rendered,
        options?.fallbackReels ?? 1,
      );
      if (renderShortfall) throw renderShortfall;
      const failureMsg = exportFailureMessage(rendered);
      if (failureMsg) {
        if (rendered.job) {
          setJobIdInUrl(jobId);
          applyJob(rendered.job, undefined, rendered.job.recipe);
        }
        setError(failureMsg);
        return;
      }
      if (rendered.job) {
        setJobIdInUrl(jobId);
        applyJob(rendered.job, undefined, rendered.job.recipe);
        if (
          rendered.job.status === "queued" ||
          rendered.job.status === "rendering"
        ) {
          pollJob(jobId);
        }
        return;
      }
      throw new Error(rendered.error ?? rendered.hint ?? "Export failed");
    },
    [applyJob, pollJob, setJobIdInUrl],
  );

  const startExport = useCallback(
    async (
      recipe: EditRecipe,
      options?: { exportTier?: HouseExportTier },
    ) => {
      setExporting(true);
      setError(null);
      setInsufficientCredits(null);
      setJob(null);
      setExportStartedAt(Date.now());
      stopPoll();
      try {
        const exportTier =
          options?.exportTier ??
          recipe.houseExportTier ??
          recipe.houseProject?.exportProfile?.tier ??
          "master";
        const recipeForJob = parseRecipeForExport(recipe, exportTier);
        const fallbackReels = reelsRequiredForDuration(
          exportDurationSecondsFromRecipe(recipeForJob),
        );
        const createRes = await fetch("/api/media/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipe: recipeForJob }),
        });
        const created = (await createRes.json()) as {
          job?: MediaJobApiPayload;
          error?: string;
          code?: string;
          balance?: number;
          required?: number;
          buyUrl?: string;
        };
        const createShortfall = insufficientCreditsFromResponse(
          createRes.status,
          created,
          fallbackReels,
        );
        if (createShortfall) throw createShortfall;
        if (!createRes.ok || !created.job) {
          throw new Error(created.error ?? "Could not start export");
        }

        setJobIdInUrl(created.job.id);
        applyJob(
          { ...created.job, status: "queued" },
          undefined,
          created.job.recipe,
        );

        await triggerRender(created.job.id, { exportTier, fallbackReels });
        return;
      } catch (e) {
        setExporting(false);
        if (isInsufficientCreditsError(e)) {
          setInsufficientCredits(e);
          setError(null);
        } else {
          setInsufficientCredits(null);
          setError(e instanceof Error ? e.message : "Export failed. Try again.");
        }
      }
    },
    [applyJob, setJobIdInUrl, stopPoll, triggerRender],
  );

  const partialRerender = useCallback(
    async (sections: HouseRenderSection[]) => {
      if (!job?.id) {
        setError("Download the full reel once before updating a section.");
        return;
      }
      setError(null);
      try {
        await triggerRender(job.id, { renderSections: sections });
      } catch (e) {
        setExporting(false);
        setError(e instanceof Error ? e.message : "Update failed");
      }
    },
    [job?.id, triggerRender],
  );

  const reset = useCallback(() => {
    stopPoll();
    setJob(null);
    setJobRecipe(null);
    setError(null);
    setInsufficientCredits(null);
    setExporting(false);
    setExportStartedAt(null);
    const next = new URLSearchParams(searchParams);
    next.delete(JOB_QUERY_KEY);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, stopPoll]);

  const statusLabel = exportStatusLabel(job, exporting, elapsedMs);

  return {
    job,
    jobRecipe,
    jobResumePending,
    error,
    insufficientCredits,
    exporting,
    elapsedMs,
    statusLabel,
    startExport,
    partialRerender,
    reset,
  };
}