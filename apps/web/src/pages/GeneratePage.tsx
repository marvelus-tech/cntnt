import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  DEFAULT_VISUAL_LOOK,
  lookAfterPackChange,
  mergeVisualLook,
  overridesFromVisual,
  resolveVisualLook,
  type AccentColorId,
  type ColorGradeId,
  type LookOverrides,
  type StylePackId,
  type VisualLook,
} from "@cntnt/edit-recipe";
import {
  type GenerateResult,
  type HouseTranscribeStubRow,
  type PlatformOutput,
  type StylePack,
} from "@cntnt/pipeline";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CaptionStack } from "../components/CaptionStack";
import { DropboxConnect } from "../components/DropboxConnect";
import { GeneratingBackdrop } from "../components/GeneratingBackdrop";
import { ReelExportCard } from "../components/ReelExportCard";
import { ResultsSourcesSummary } from "../components/ResultsSourcesSummary";
import { StudioExportLocked } from "../components/StudioExportLocked";
import {
  StudioProgress,
  type StudioStep,
} from "../components/StudioProgress";
import { StudioCanvas } from "../components/StudioCanvas";
import { StudioCoachMark } from "../components/StudioCoachMark";
import { useStudioCoach } from "../hooks/useStudioCoach";
import { LookControl } from "../components/LookControl";
import { StudioComposerCard } from "../components/StudioComposerCard";
import {
  hasDocumentSources,
  hasReelMediaSources,
  inferComposerOutputMode,
} from "../lib/studioSourceFiles";
import {
  generateViaApi,
  isInsufficientCreditsError,
} from "../lib/api/generateClient";
import { InsufficientCreditsPanel } from "../components/InsufficientCreditsPanel";
import type { InsufficientCreditsError } from "../lib/api/insufficientCredits";
import {
  prepareHouseReelViaApi,
  type PrepareError,
} from "../lib/api/housePrepareClient";
import {
  clearStudioDraft,
  loadStudioDraft,
  saveStudioDraft,
} from "../lib/studioDraft";
import { isStudioDraftRestorable } from "../lib/studioDraftRestorable";
import { useMediaJob } from "../hooks/useMediaJob";
import {
  generateResultFromExportJob,
  isExportJobRestoreActive,
  shouldEnterResultsForJobId,
  shouldShowExportDockForResumedJob,
} from "../lib/studioJobHydration";
import { isExportDownloadReady } from "../lib/mediaJobState";
import {
  resolveGeneratingStatus,
  type ReelPrepareProgress,
} from "../lib/generatingStatus";
import { useAppSession } from "../hooks/useAppSession";
import { signInHref } from "../lib/safeReturnPath";
import { useCreditBalance } from "../hooks/useCreditBalance";
import styles from "./GeneratePage.module.css";

const BRIEF_EXAMPLES = [
  "Quick product demo: what it does in 20 seconds. Upbeat, clear CTA: link in bio.",
  "Day in the life at the cafe. Show the morning rush and one regular.",
  "Tip: one habit that made editing faster. Friendly, conversational tone.",
];

const MAX_CAPTION_VARIANTS = 3;

type StudioPhase = "drafting" | "results";

export function GeneratePage() {
  const { coachVisible, dismiss: dismissCoach } = useStudioCoach();
  const [searchParams, setSearchParams] = useSearchParams();
  const [files, setFiles] = useState<File[]>([]);
  const [brief, setBrief] = useState("");
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [captionVariants, setCaptionVariants] = useState<PlatformOutput[]>([]);
  const [variantIndex, setVariantIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const clearPageError = useCallback(() => {
    setError(null);
    setErrorStatus(undefined);
  }, []);

  const reportPageError = useCallback((message: string, status?: number) => {
    setError(message);
    setErrorStatus(status);
  }, []);
  const [insufficientCredits, setInsufficientCredits] =
    useState<InsufficientCreditsError | null>(null);
  const [busy, setBusy] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [stylePack, setStylePack] = useState<StylePack | null>(null);
  const [look, setLook] = useState<VisualLook>(DEFAULT_VISUAL_LOOK);
  const [lookOverrides, setLookOverrides] = useState<LookOverrides>({
    grade: false,
    accent: false,
  });
  const lookRef = useRef(look);
  lookRef.current = look;
  const lookTouchedRef = useRef(false);
  const hydratedJobRef = useRef<string | null>(null);
  const [studioPhase, setStudioPhase] = useState<StudioPhase>(() => {
    if (typeof window === "undefined") return "drafting";
    const jobId = new URLSearchParams(window.location.search).get("jobId");
    return shouldEnterResultsForJobId(jobId) ? "results" : "drafting";
  });
  const [mobileStep, setMobileStep] = useState<StudioStep>(() => {
    if (typeof window === "undefined") return 1;
    const params = new URLSearchParams(window.location.search);
    if (shouldEnterResultsForJobId(params.get("jobId"))) return 4;
    return params.get("step") === "4" ? 4 : 1;
  });
  const [draftMobileStep, setDraftMobileStep] = useState<1 | 2>(1);
  const [exampleIdx, setExampleIdx] = useState(0);
  const [draftBanner, setDraftBanner] = useState<{
    savedAt: string;
  } | null>(null);
  const [preparingReel, setPreparingReel] = useState(false);
  const [reelPrepareProgress, setReelPrepareProgress] =
    useState<ReelPrepareProgress | null>(null);
  const [reelTrimNotice, setReelTrimNotice] = useState<string | null>(null);
  const [reelStubPipeline, setReelStubPipeline] = useState<boolean | undefined>(
    undefined,
  );
  const [reelTranscribe, setReelTranscribe] = useState<
    HouseTranscribeStubRow[] | undefined
  >(undefined);
  const [reelAnalyzeBlockedMessage, setReelAnalyzeBlockedMessage] = useState<
    string | null
  >(null);
  const [reelPreviewBlobUrls, setReelPreviewBlobUrls] = useState<
    Record<string, string>
  >({});
  const copyFocusRef = useRef<(() => void) | null>(null);
  const runLoadedRef = useRef(false);
  const jobStudioHydratedRef = useRef(false);
  const jobIdParam = searchParams.get("jobId");
  const reelAnalyzeKickoffRef = useRef<string | null>(null);
  const mediaJob = useMediaJob();
  const { session } = useAppSession();
  const {
    balanceReels,
    billingAdmin,
    freeWatermarkedTrialAvailable,
    reloadBalance,
  } = useCreditBalance(
    session.authenticated,
    session.loading,
  );

  const loadStylePack = useCallback(async () => {
    if (stylePack) return stylePack;
    const res = await fetch("/style-packs/soshl-house-default.json");
    const pack = (await res.json()) as StylePack;
    setStylePack(pack);
    return pack;
  }, [stylePack]);

  const outputMode = useMemo(() => inferComposerOutputMode(files), [files]);
  const reelMediaReady = outputMode === "video" && hasReelMediaSources(files);

  useEffect(() => {
    const t = window.setInterval(() => {
      setExampleIdx((i) => (i + 1) % BRIEF_EXAMPLES.length);
    }, 8000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (studioPhase === "results" && mobileStep < 3) {
      setMobileStep(3);
    }
  }, [mobileStep, studioPhase]);

  useEffect(() => {
    const stepParam = searchParams.get("step");
    if (stepParam === "4") {
      setMobileStep(4);
      setStudioPhase("results");
    }
    if (window.location.hash === "#reel") {
      window.setTimeout(() => {
        document.getElementById("reel")?.scrollIntoView({ behavior: "smooth" });
      }, 200);
    }
  }, [searchParams]);

  useEffect(() => {
    void (async () => {
      if (shouldEnterResultsForJobId(jobIdParam)) return;
      const draft = await loadStudioDraft();
      if (!draft) return;
      if (result || files.length || brief.trim()) return;
      if (!isStudioDraftRestorable(draft.meta, draft.files)) {
        clearStudioDraft();
        return;
      }
      setDraftBanner({ savedAt: draft.meta.savedAt });
    })();
  }, [brief, files.length, jobIdParam, result]);

  useEffect(() => {
    if (!shouldEnterResultsForJobId(jobIdParam)) return;
    setStudioPhase("results");
    setMobileStep(4);
    setDraftBanner(null);
  }, [jobIdParam]);

  useEffect(() => {
    if (!jobIdParam || jobStudioHydratedRef.current) return;
    const job = mediaJob.job;
    if (!job || job.id !== jobIdParam) return;
    if (!shouldShowExportDockForResumedJob(job)) return;

    const recipe = mediaJob.jobRecipe;
    if (!recipe && !isExportDownloadReady(job) && job.status !== "failed") {
      return;
    }

    jobStudioHydratedRef.current = true;
    if (recipe) {
      const restored = generateResultFromExportJob(jobIdParam, recipe);
      setResult(restored);
      setCaptionVariants(restored.outputs);
      setVariantIndex(0);
    }
    setStudioPhase("results");
    setMobileStep(4);
    setDraftBanner(null);

    const next = new URLSearchParams(searchParams);
    next.set("jobId", jobIdParam);
    next.set("step", "4");
    setSearchParams(next, { replace: true });
  }, [
    jobIdParam,
    mediaJob.job,
    mediaJob.jobRecipe,
    searchParams,
    setSearchParams,
  ]);

  useEffect(() => {
    const runId = searchParams.get("runId");
    if (!runId || runLoadedRef.current) return;
    runLoadedRef.current = true;
    void (async () => {
      try {
        const res = await fetch(`/api/runs/${runId}`, { credentials: "include" });
        const data = (await res.json()) as {
          run?: {
            caption?: PlatformOutput;
            recipe?: GenerateResult["recipe"];
            runId: string;
            model: string;
            stub?: boolean;
          };
        };
        if (!res.ok || !data.run?.caption) return;
        const restored: GenerateResult = {
          runId: data.run.runId,
          model: data.run.model,
          outputs: [data.run.caption],
          retrievalIds: [],
          stub: data.run.stub ?? false,
          recipe: data.run.recipe,
        };
        setResult(restored);
        setCaptionVariants([data.run.caption]);
        setVariantIndex(0);
        setMobileStep(data.run.recipe ? 4 : 3);
        setStudioPhase("results");
      } catch {
        /* ignore */
      }
    })();
  }, [searchParams]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void saveStudioDraft({
        brief,
        files,
        stylePack,
        result,
        previewBlobUrlsByFileName: reelPreviewBlobUrls,
        jobId: mediaJob.job?.id ?? jobIdParam,
        studioPhase,
      });
    }, 600);
    return () => window.clearTimeout(t);
  }, [
    brief,
    files,
    stylePack,
    result,
    reelPreviewBlobUrls,
    mediaJob.job?.id,
    jobIdParam,
    studioPhase,
  ]);

  useEffect(() => {
    if (!error) return;
    document
      .querySelector("[data-studio-error]")
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [error]);

  const mergeRecipe = useCallback((nextRecipe: EditRecipe) => {
    const withLook = mergeVisualLook(nextRecipe, lookRef.current);
    setResult((prev) =>
      prev
        ? { ...prev, recipe: withLook }
        : {
            runId: `local_${Date.now()}`,
            model: "house-prepare",
            outputs: [],
            retrievalIds: [],
            stub: true,
            recipe: withLook,
          },
    );
  }, []);

  const runAnalyzeReel = useCallback(
    async (opts?: { runId?: string; recipe?: EditRecipe }) => {
      if (!hasReelMediaSources(files)) {
        reportPageError("Upload video or audio to analyze the reel");
        return;
      }
      reelAnalyzeKickoffRef.current = files
        .map((f) => `${f.name}:${f.size}:${f.lastModified}`)
        .sort()
        .join("|");
      setStudioPhase("results");
      setMobileStep(4);
      setPreparingReel(true);
      setReelPrepareProgress(null);
      setReelTrimNotice(null);
      setReelStubPipeline(undefined);
      setReelTranscribe(undefined);
      setReelAnalyzeBlockedMessage(null);
      clearPageError();
      try {
        const prepared = await prepareHouseReelViaApi(files, {
          runId: opts?.runId ?? result?.runId,
          recipe: opts?.recipe ?? result?.recipe,
          brief,
          onUploadUi: (info) => {
            setReelPrepareProgress({
              percent: info.percent,
              statusLine: info.statusLine,
            });
          },
        });
        mergeRecipe(prepared.recipe);
        setReelPreviewBlobUrls(prepared.previewBlobUrlsByFileName ?? {});
        setReelStubPipeline(prepared.stubPipeline);
        setReelTranscribe(prepared.transcribe);
        if (prepared.reelTrimmedToTarget) {
          setReelTrimNotice(
            "Your reel is trimmed to about 60 seconds to fit the short-form limit.",
          );
        }
        setMobileStep(4);
        document.getElementById("reel")?.scrollIntoView({ behavior: "smooth" });
      } catch (e) {
        // Keep kickoff set so the auto-analyze effect does not retry in a tight loop.
        const message =
          e instanceof Error ? e.message : "Reel analysis failed. Try again.";
        const blocked = Boolean(
          e && typeof e === "object" && "analyzeBlocked" in e && e.analyzeBlocked,
        );
        const status = (e as PrepareError).status;
        if (blocked) {
          setReelAnalyzeBlockedMessage(message);
          clearPageError();
        } else {
          setReelAnalyzeBlockedMessage(null);
          reportPageError(message, status);
        }
      } finally {
        setPreparingReel(false);
        setReelPrepareProgress(null);
      }
    },
    [brief, clearPageError, files, mergeRecipe, reportPageError, result?.recipe, result?.runId],
  );

  const runGenerate = useCallback(
    async (isRegenerate: boolean) => {
      clearPageError();
      setInsufficientCredits(null);
      if (isRegenerate) {
        setRegenerating(true);
      } else {
        setBusy(true);
        setStudioPhase("results");
        setMobileStep(3);
      }
      try {
        const pack = await loadStylePack();
        if (!hasDocumentSources(files)) {
          throw new Error(
            "Add at least one brief document (PDF, Word, or plain text).",
          );
        }
        const out = await generateViaApi(files, brief, pack);
        setResult(out);
        if (isRegenerate) {
          setCaptionVariants((prev) => {
            const next = [...prev, ...out.outputs].slice(-MAX_CAPTION_VARIANTS);
            setVariantIndex(next.length - 1);
            return next;
          });
        } else {
          setCaptionVariants(out.outputs);
          setVariantIndex(0);
        }
        window.setTimeout(() => copyFocusRef.current?.(), 100);
        if (reelMediaReady) {
          await runAnalyzeReel({ runId: out.runId, recipe: out.recipe });
        } else if (out.recipe) {
          document.getElementById("reel")?.scrollIntoView({ behavior: "smooth" });
        }
      } catch (e) {
        if (isInsufficientCreditsError(e)) {
          setInsufficientCredits(e);
          clearPageError();
        } else {
          setInsufficientCredits(null);
          reportPageError(
            e instanceof Error ? e.message : "Generation failed. Check connection.",
          );
        }
      } finally {
        setBusy(false);
        setRegenerating(false);
      }
    },
    [brief, clearPageError, files, loadStylePack, reelMediaReady, reportPageError, runAnalyzeReel],
  );

  async function onGenerate() {
    await runGenerate(false);
  }

  async function onRegenerate() {
    await runGenerate(true);
  }

  function backToEdit() {
    setStudioPhase("drafting");
    setMobileStep(1);
    setDraftMobileStep(1);
    const next = new URLSearchParams(searchParams);
    next.delete("step");
    setSearchParams(next, { replace: true });
  }

  function goToStep(step: StudioStep) {
    if (studioPhase === "drafting" && step > 2) {
      return;
    }
    if (step >= 3) {
      setStudioPhase("results");
    }
    setMobileStep(step);
    const next = new URLSearchParams(searchParams);
    if (step === 4) {
      next.set("step", "4");
    } else {
      next.delete("step");
    }
    setSearchParams(next, { replace: true });
    if (step === 4) {
      window.location.hash = "reel";
      document.getElementById("reel")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  async function resumeDraft() {
    const draft = await loadStudioDraft();
    if (!draft || !isStudioDraftRestorable(draft.meta, draft.files)) {
      clearStudioDraft();
      setDraftBanner(null);
      return;
    }
    setBrief(draft.meta.brief);
    if (draft.files.length) setFiles(draft.files);
    if (draft.meta.previewBlobUrlsByFileName) {
      setReelPreviewBlobUrls(draft.meta.previewBlobUrlsByFileName);
    }
    if (draft.meta.result) {
      setResult(draft.meta.result);
      setCaptionVariants(draft.meta.result.outputs);
      const phase = draft.meta.studioPhase ?? "results";
      setStudioPhase(phase === "drafting" ? "drafting" : "results");
      const step =
        phase === "results"
          ? draft.meta.result.recipe?.houseProject
            ? 4
            : draft.meta.result.recipe
              ? 4
              : 3
          : 1;
      setMobileStep(step);
      const saved = resolveVisualLook(draft.meta.result.recipe?.visual);
      setLook(saved);
      setLookOverrides(overridesFromVisual(draft.meta.result.recipe?.visual));
      lookTouchedRef.current = false;
    } else if (draft.meta.studioPhase === "drafting") {
      setStudioPhase("drafting");
      setMobileStep(1);
    }
    if (draft.meta.jobId) {
      const next = new URLSearchParams(searchParams);
      next.set("jobId", draft.meta.jobId);
      if (draft.meta.result?.recipe?.houseProject) {
        next.set("step", "4");
      }
      setSearchParams(next, { replace: true });
    }
    setDraftBanner(null);
  }

  function dismissDraft() {
    clearStudioDraft();
    setDraftBanner(null);
  }

  function mergeFiles(incoming: File[]) {
    setFiles((prev) => {
      const names = new Set(prev.map((f) => f.name));
      const next = [...prev];
      for (const f of incoming) {
        if (!names.has(f.name)) next.push(f);
      }
      return next;
    });
  }

  const inResults = studioPhase === "results";

  const reelMobileClass =
    inResults || mobileStep === 4
      ? styles.reelShowMobile
      : styles.reelHideMobile;

  const captionMobileHidden =
    inResults && mobileStep === 4 ? styles.captionHideMobile : undefined;

  const exportMobileHidden =
    inResults && mobileStep === 3 ? styles.reelHideMobile : undefined;

  const previewInCaptionStack = Boolean(inResults && exportMobileHidden);

  const displayResult =
    result && captionVariants.length
      ? {
          ...result,
          outputs: [
            captionVariants[variantIndex] ?? captionVariants[0]!,
          ],
        }
      : result;

  const recipeBase =
    displayResult?.recipe ??
    result?.recipe ??
    (jobIdParam && mediaJob.job?.id === jobIdParam
      ? mediaJob.jobRecipe ?? undefined
      : undefined);
  const recipeVisualKey = JSON.stringify(recipeBase?.visual ?? null);
  const recipeBaseRef = useRef(recipeBase);
  recipeBaseRef.current = recipeBase;

  useEffect(() => {
    // /generate?jobId= restores the saved look. A local pack change after that sticks.
    if (!jobIdParam) return;
    if (hydratedJobRef.current === jobIdParam && lookTouchedRef.current) return;
    if (hydratedJobRef.current !== jobIdParam) {
      hydratedJobRef.current = jobIdParam;
      lookTouchedRef.current = false;
    }
    if (lookTouchedRef.current || !recipeBaseRef.current) return;
    const visual = recipeBaseRef.current.visual;
    setLook(resolveVisualLook(visual));
    setLookOverrides(overridesFromVisual(visual));
  }, [jobIdParam, recipeVisualKey]);

  const recipeForExport = useMemo(
    () => (recipeBase ? mergeVisualLook(recipeBase, look) : undefined),
    [look, recipeBase],
  );

  function commitLook(next: VisualLook, overrides: LookOverrides) {
    lookTouchedRef.current = true;
    setLook(next);
    setLookOverrides(overrides);
    setResult((prev) =>
      prev?.recipe
        ? { ...prev, recipe: mergeVisualLook(prev.recipe, next) }
        : prev,
    );
  }

  function onStylePack(id: StylePackId) {
    commitLook(lookAfterPackChange(look, id, lookOverrides), lookOverrides);
  }

  function onColorGrade(id: ColorGradeId) {
    commitLook(
      { ...look, colorGrade: id },
      { ...lookOverrides, grade: true },
    );
  }

  function onAccent(id: AccentColorId) {
    commitLook(
      { ...look, accentColor: id },
      { ...lookOverrides, accent: true },
    );
  }
  const houseProjectReady = Boolean(recipeForExport?.houseProject);
  const blockEmptyResultsUi = Boolean(inResults && error && !recipeForExport);
  const needsSignInForError =
    errorStatus === 401 ||
    Boolean(error && /sign in/i.test(error));
  const exportJobRestoreActive = isExportJobRestoreActive(jobIdParam, {
    resumePending: mediaJob.jobResumePending,
    job: mediaJob.job,
    loadError: mediaJob.error,
    hasRecipeInUi: Boolean(recipeForExport),
  });
  const resumingExportJob = Boolean(jobIdParam && mediaJob.job);
  const showReelExportCard =
    inResults &&
    !blockEmptyResultsUi &&
    (exportJobRestoreActive ||
      preparingReel ||
      houseProjectReady ||
      reelMediaReady ||
      resumingExportJob ||
      Boolean(result?.recipe));
  const exportOwnsReelPreview = Boolean(
    showReelExportCard && !previewInCaptionStack,
  );

  const generating = resolveGeneratingStatus({
    busy,
    regenerating,
    preparingReel,
    exporting: mediaJob.exporting,
    reelPrepareProgress,
    exportStatusLabel: mediaJob.statusLabel,
  });

  const pageGenerating = generating.active && inResults;
  const restoreBackdropActive =
    exportJobRestoreActive &&
    inResults &&
    !isExportDownloadReady(mediaJob.job) &&
    (mediaJob.jobResumePending ||
      mediaJob.job?.status === "draft" ||
      mediaJob.job?.status === "queued" ||
      mediaJob.job?.status === "rendering");

  function makeAnother() {
    mediaJob.reset();
    setResult(null);
    setCaptionVariants([]);
    setVariantIndex(0);
    setReelPreviewBlobUrls({});
    setReelStubPipeline(undefined);
    setReelTranscribe(undefined);
    setReelTrimNotice(null);
    setReelAnalyzeBlockedMessage(null);
    setStudioPhase("drafting");
    setDraftMobileStep(1);
    setMobileStep(1);
    reelAnalyzeKickoffRef.current = null;
    const next = new URLSearchParams(searchParams);
    next.delete("step");
    next.delete("jobId");
    setSearchParams(next, { replace: true });
  }

  const reelAnalyzeFilesKey = useMemo(
    () =>
      files
        .map((f) => `${f.name}:${f.size}:${f.lastModified}`)
        .sort()
        .join("|"),
    [files],
  );

  useEffect(() => {
    reelAnalyzeKickoffRef.current = null;
  }, [reelAnalyzeFilesKey]);

  useEffect(() => {
    if (jobIdParam) return;
    if (!inResults || !reelMediaReady || preparingReel || houseProjectReady) {
      return;
    }
    if (reelAnalyzeKickoffRef.current === reelAnalyzeFilesKey) {
      return;
    }
    reelAnalyzeKickoffRef.current = reelAnalyzeFilesKey;
    void runAnalyzeReel();
  }, [
    jobIdParam,
    inResults,
    reelMediaReady,
    preparingReel,
    houseProjectReady,
    reelAnalyzeFilesKey,
    runAnalyzeReel,
  ]);

  return (
    <StudioCanvas>
      <GeneratingBackdrop
        active={pageGenerating || restoreBackdropActive}
        statusLine={
          restoreBackdropActive
            ? "Restoring your export…"
            : generating.statusLine
        }
        uploadPercent={restoreBackdropActive ? null : generating.uploadPercent}
        coverViewport
      />
      <div className={styles.studio}>
        <div className={styles.ephemeralStack}>
          {draftBanner ? (
            <div
              className={styles.draftBanner}
              role="status"
              aria-live="polite"
            >
              <p className={styles.draftText}>
                Draft saved ·{" "}
                {new Date(draftBanner.savedAt).toLocaleString("en-AU", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
              <button type="button" className={styles.draftBtn} onClick={resumeDraft}>
                Resume
              </button>
              <button
                type="button"
                className={styles.draftDismiss}
                onClick={dismissDraft}
                aria-label="Dismiss draft banner"
              >
                ×
              </button>
            </div>
          ) : null}
        </div>

        <header className={styles.pageHead}>
          {inResults ? (
            <h1 className="sr-only">Studio</h1>
          ) : (
            <>
              <h1 className={styles.title}>Studio</h1>
              <p className={styles.sub}>
                {coachVisible
                  ? "Turn your clips into a polished short video."
                  : "Add clips, stills, or audio, set your brief, preview the edit, and download your video when you approve."}
              </p>
            </>
          )}
        </header>

        {!inResults ? (
          <div className={styles.mobileWorkflowNav}>
            <StudioProgress
              mode="drafting"
              mobileStep={draftMobileStep as StudioStep}
              onMobileStepChange={(step) => {
                if (step === 1 || step === 2) setDraftMobileStep(step);
              }}
              canAdvanceFromStep1={files.length > 0}
              canAdvanceFromPreview={false}
            />
          </div>
        ) : null}

        {inResults ? (
          <div className={styles.mobileWorkflowNav}>
            <StudioProgress
              mode="results"
              mobileStep={mobileStep}
              onMobileStepChange={goToStep}
              canAdvanceFromStep1={files.length > 0}
              canAdvanceFromPreview={Boolean(result) || busy || regenerating}
            />
          </div>
        ) : null}

        {coachVisible ? (
          <StudioCoachMark onDismiss={dismissCoach} />
        ) : null}

        <div
          className={[
            styles.workspace,
            inResults ? styles.workspaceResults : styles.workspaceDrafting,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <section
            className={`${styles.panelCompose} ${styles.columnSources}`}
            aria-labelledby="sources-heading"
          >
            <h2 id="sources-heading" className="sr-only">
              Sources
            </h2>
            <div className={styles.sourcesSwap}>
              <div
                className={[
                  styles.sourcesLayer,
                  inResults ? styles.sourcesLayerHidden : styles.sourcesLayerVisible,
                ].join(" ")}
                aria-hidden={inResults}
              >
                <StudioComposerCard
                  files={files}
                  onFilesChange={setFiles}
                  brief={brief}
                  onBriefChange={setBrief}
                  onSubmit={() => void onGenerate()}
                  onAnalyzeReel={() => void runAnalyzeReel()}
                  busy={busy || regenerating || preparingReel || mediaJob.exporting}
                  preparingReel={preparingReel}
                  hidePrepareStatus={pageGenerating}
                  alertMessage={studioPhase === "drafting" ? error : null}
                  placeholder={`e.g. ${BRIEF_EXAMPLES[exampleIdx]}`}
                  hasDraft={Boolean(draftBanner)}
                  onDraftsAction={resumeDraft}
                  mobileDraftStep={draftMobileStep}
                />
                {!inResults ? (
                  <LookControl
                    look={look}
                    onStylePack={onStylePack}
                    onColorGrade={onColorGrade}
                    onAccent={onAccent}
                  />
                ) : null}
                {!shouldEnterResultsForJobId(jobIdParam) ? (
                  <DropboxConnect
                    onImport={mergeFiles}
                    disabled={busy || regenerating}
                  />
                ) : null}
              </div>
              <div
                className={[
                  styles.sourcesLayer,
                  inResults ? styles.sourcesLayerVisible : styles.sourcesLayerHidden,
                ].join(" ")}
                aria-hidden={!inResults}
              >
                <ResultsSourcesSummary
                  brief={brief}
                  fileCount={files.length}
                  onEdit={backToEdit}
                />
              </div>
            </div>
          </section>

          {inResults ? (
            <section
              className={`${styles.panelPreview} ${styles.columnOutput} ${styles.panelResults}`}
              aria-labelledby="studio-preview-heading"
            >
              <h2 className="sr-only" id="studio-preview-heading">
                Your reel
              </h2>
              <div
                className={`${styles.previewBody} ${styles.previewBodyResults} ${styles.previewShell}`}
              >
                <LookControl
                  look={look}
                  onStylePack={onStylePack}
                  onColorGrade={onColorGrade}
                  onAccent={onAccent}
                />
                {error && !insufficientCredits ? (
                  <div
                    className={styles.error}
                    role="alert"
                    aria-live="assertive"
                    data-studio-error
                  >
                    <p className={styles.errorText}>{error}</p>
                    {reelMediaReady ? (
                      <div className={styles.errorActions}>
                        {needsSignInForError ? (
                          <Link
                            className={styles.errorPrimary}
                            to={signInHref("/generate")}
                          >
                            Sign in
                          </Link>
                        ) : (
                          <button
                            type="button"
                            className={styles.errorPrimary}
                            onClick={() => void runAnalyzeReel()}
                            disabled={preparingReel || busy || regenerating}
                          >
                            Try again
                          </button>
                        )}
                        <button
                          type="button"
                          className={styles.errorSecondary}
                          onClick={backToEdit}
                        >
                          Edit brief
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {!blockEmptyResultsUi ? (
                <div className={styles.previewMain}>
                  <CaptionStack
                    busy={busy}
                    regenerating={regenerating}
                    result={displayResult}
                    captionVariants={captionVariants}
                    activeVariantIndex={variantIndex}
                    onSelectVariant={reelMediaReady ? undefined : setVariantIndex}
                    onCopyReady={(focusCopy) => {
                      copyFocusRef.current = focusCopy;
                    }}
                    className={captionMobileHidden}
                    compact
                    hideRegenerate
                    preparingReel={preparingReel}
                    pageGenerating={pageGenerating}
                    showReelPreview={previewInCaptionStack}
                    exportOwnsReelPreview={exportOwnsReelPreview}
                    recipe={recipeForExport}
                    mediaFiles={files}
                    previewBlobUrlsByFileName={reelPreviewBlobUrls}
                  />
                </div>
                ) : null}

                {!blockEmptyResultsUi ? (
                <div
                  id="reel"
                  className={[styles.exportDock, exportMobileHidden]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {showReelExportCard ? (
                    <ReelExportCard
                      locked={
                        exportJobRestoreActive || reelMediaReady
                          ? false
                          : !recipeForExport
                      }
                      recipe={recipeForExport}
                      className={reelMobileClass ?? undefined}
                      canAnalyzeReel={reelMediaReady}
                      analyzingReel={preparingReel}
                      reelTrimNotice={reelTrimNotice}
                      reelStubPipeline={reelStubPipeline}
                      reelTranscribe={reelTranscribe}
                      reelAnalyzeBlocked={Boolean(reelAnalyzeBlockedMessage)}
                      reelAnalyzeBlockedMessage={reelAnalyzeBlockedMessage}
                      onAnalyzeReel={() => void runAnalyzeReel()}
                      mediaFiles={files}
                      previewBlobUrlsByFileName={reelPreviewBlobUrls}
                      showInlinePreview={!previewInCaptionStack}
                      pageGenerating={pageGenerating}
                      hideRetry={Boolean(error)}
                      onBackToEdit={backToEdit}
                      onBackToPreview={() => goToStep(3)}
                      onMakeAnother={makeAnother}
                      onRegenerate={() => void onRegenerate()}
                      regenerating={regenerating}
                      canRegenerate={Boolean(result && !busy)}
                      runId={displayResult?.runId ?? result?.runId}
                      job={mediaJob.job}
                      exportError={mediaJob.error}
                      exportInsufficientCredits={mediaJob.insufficientCredits}
                      reelBalance={balanceReels}
                      billingAdmin={billingAdmin}
                      freeWatermarkedTrialAvailable={freeWatermarkedTrialAvailable}
                      exporting={mediaJob.exporting}
                      startExport={async (...args) => {
                        await mediaJob.startExport(...args);
                        void reloadBalance();
                      }}
                      resetExport={mediaJob.reset}
                    />
                  ) : (
                    <StudioExportLocked
                      hint={
                        preparingReel
                          ? "Upload and analysis run in preview. Export unlocks when your reel is ready."
                          : undefined
                      }
                    />
                  )}
                </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        {insufficientCredits ? (
          <InsufficientCreditsPanel error={insufficientCredits} />
        ) : null}
        {error && !insufficientCredits && !inResults ? (
          <div
            className={styles.error}
            role="alert"
            aria-live="assertive"
            data-studio-error
          >
            <p className={styles.errorText}>{error}</p>
          </div>
        ) : null}

      </div>
    </StudioCanvas>
  );
}