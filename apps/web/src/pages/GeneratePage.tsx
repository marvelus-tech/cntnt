import type { EditRecipe } from "@cntnt/edit-recipe";
import { houseWhooshCutTimes, parseEditRecipe } from "@cntnt/edit-recipe";
import {
  mergeHouseProjectIntoRecipe,
  movePhraseInOrder,
  type GenerateResult,
  type HouseTranscribeStubRow,
  type PlatformOutput,
  type StylePack,
} from "@cntnt/pipeline";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CaptionStack } from "../components/CaptionStack";
import { DropboxConnect } from "../components/DropboxConnect";
import { ReelExportCard } from "../components/ReelExportCard";
import { StudioExportLocked } from "../components/StudioExportLocked";
import {
  StudioProgress,
  type ReelStepState,
  type StudioStep,
} from "../components/StudioProgress";
import { getStepChipStatus } from "../components/studioStepUtils";
import { StudioCanvas } from "../components/StudioCanvas";
import { StudioCoachMark } from "../components/StudioCoachMark";
import { useStudioCoach } from "../hooks/useStudioCoach";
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
  persistHouseProjectViaApi,
  prepareHouseReelViaApi,
} from "../lib/api/housePrepareClient";
import {
  clearStudioDraft,
  loadStudioDraft,
  saveStudioDraft,
} from "../lib/studioDraft";
import styles from "./GeneratePage.module.css";

const BRIEF_EXAMPLES = [
  "Teaser for Thursday launch. Solo founders. CTA: link in bio.",
  "Behind-the-scenes of how we ship. Warm, direct tone.",
  "Carousel hook: three mistakes we stopped making.",
];

const MAX_CAPTION_VARIANTS = 3;

type StudioPhase = "drafting" | "results";

function computeActiveStep(
  files: File[],
  brief: string,
  busy: boolean,
  result: GenerateResult | null,
): StudioStep {
  if (result?.recipe) return 4;
  if (busy || result) return 3;
  if (brief.trim() || files.length > 0) return 2;
  return 1;
}

export function GeneratePage() {
  const { coachVisible, dismiss: dismissCoach } = useStudioCoach();
  const [searchParams, setSearchParams] = useSearchParams();
  const [files, setFiles] = useState<File[]>([]);
  const [brief, setBrief] = useState("");
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [captionVariants, setCaptionVariants] = useState<PlatformOutput[]>([]);
  const [variantIndex, setVariantIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [insufficientCredits, setInsufficientCredits] =
    useState<InsufficientCreditsError | null>(null);
  const [busy, setBusy] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [stylePack, setStylePack] = useState<StylePack | null>(null);
  const [studioPhase, setStudioPhase] = useState<StudioPhase>("drafting");
  const [mobileStep, setMobileStep] = useState<StudioStep>(1);
  const [exampleIdx, setExampleIdx] = useState(0);
  const [draftBanner, setDraftBanner] = useState<{
    savedAt: string;
  } | null>(null);
  const [preparingReel, setPreparingReel] = useState(false);
  const [reelUploadPercent, setReelUploadPercent] = useState<number | null>(
    null,
  );
  const [reelTrimNotice, setReelTrimNotice] = useState<string | null>(null);
  const [reelStubPipeline, setReelStubPipeline] = useState<boolean | undefined>(
    undefined,
  );
  const [reelTranscribe, setReelTranscribe] = useState<
    HouseTranscribeStubRow[] | undefined
  >(undefined);
  const [persistingReel, setPersistingReel] = useState(false);
  const copyFocusRef = useRef<(() => void) | null>(null);
  const runLoadedRef = useRef(false);
  const persistTimerRef = useRef<number | null>(null);

  const loadStylePack = useCallback(async () => {
    if (stylePack) return stylePack;
    const res = await fetch("/style-packs/soshl-house-default.json");
    const pack = (await res.json()) as StylePack;
    setStylePack(pack);
    return pack;
  }, [stylePack]);

  const activeStep = computeActiveStep(files, brief, busy, result);
  const reelState: ReelStepState = result?.recipe ? "available" : "locked";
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
      const draft = await loadStudioDraft();
      if (!draft) return;
      if (result || files.length || brief.trim()) return;
      setDraftBanner({ savedAt: draft.meta.savedAt });
    })();
  }, [brief, files.length, result]);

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
      void saveStudioDraft({ brief, files, stylePack, result });
    }, 600);
    return () => window.clearTimeout(t);
  }, [brief, files, stylePack, result]);

  useEffect(() => {
    if (!error) return;
    document
      .querySelector("[data-studio-error]")
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [error]);

  const mergeRecipe = useCallback((nextRecipe: EditRecipe) => {
    setResult((prev) =>
      prev
        ? { ...prev, recipe: nextRecipe }
        : {
            runId: `local_${Date.now()}`,
            model: "house-prepare",
            outputs: [],
            retrievalIds: [],
            stub: true,
            recipe: nextRecipe,
          },
    );
  }, []);

  const runAnalyzeReel = useCallback(
    async (opts?: { runId?: string; recipe?: EditRecipe }) => {
      if (!hasReelMediaSources(files)) {
        setError("Upload video or audio to analyze the reel");
        return;
      }
      setStudioPhase("results");
      setMobileStep(4);
      setPreparingReel(true);
      setReelUploadPercent(0);
      setReelTrimNotice(null);
      setReelStubPipeline(undefined);
      setReelTranscribe(undefined);
      setError(null);
      try {
        const prepared = await prepareHouseReelViaApi(files, {
          runId: opts?.runId ?? result?.runId,
          recipe: opts?.recipe ?? result?.recipe,
          brief,
          onUploadProgress: (p) => setReelUploadPercent(p.percentage),
          onUploadsComplete: () => setReelUploadPercent(null),
        });
        mergeRecipe(prepared.recipe);
        setReelStubPipeline(prepared.stubPipeline);
        setReelTranscribe(prepared.transcribe);
        if (prepared.reelTrimmedToTarget) {
          setReelTrimNotice(
            "Your reel is trimmed to about 60 seconds for a tight house cut.",
          );
        }
        setMobileStep(4);
        document.getElementById("reel")?.scrollIntoView({ behavior: "smooth" });
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Reel analysis failed. Try again.",
        );
      } finally {
        setPreparingReel(false);
        setReelUploadPercent(null);
      }
    },
    [brief, files, mergeRecipe, result?.recipe, result?.runId],
  );

  const queuePersistHouseProject = useCallback(
    (
      recipe: EditRecipe,
      extra?: {
        endCard?: NonNullable<EditRecipe["houseProject"]>["endCard"];
        exportTier?: "master" | "chat" | "small";
      },
    ) => {
      const runId = result?.runId;
      if (!runId || runId.startsWith("local_")) return;
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
      }
      persistTimerRef.current = window.setTimeout(() => {
        void (async () => {
          setPersistingReel(true);
          try {
            const saved = await persistHouseProjectViaApi(runId, recipe, {
              phrases: recipe.houseProject?.phrases,
              whooshEnabled: recipe.houseProject?.whooshEnabled,
              endCard: extra?.endCard ?? recipe.houseProject?.endCard,
              exportTier:
                extra?.exportTier ??
                recipe.houseExportTier ??
                recipe.houseProject?.exportProfile?.tier,
            });
            mergeRecipe(saved.recipe);
          } catch (e) {
            setError(
              e instanceof Error ? e.message : "Could not save reel edits",
            );
          } finally {
            setPersistingReel(false);
          }
        })();
      }, 500);
    },
    [mergeRecipe, result?.runId],
  );

  const onTogglePhraseApproved = useCallback(
    (phraseId: string, approved: boolean) => {
      const recipe = result?.recipe;
      const project = recipe?.houseProject;
      if (!recipe || !project) return;
      const phrases = project.phrases.map((p) =>
        p.id === phraseId ? { ...p, approved } : p,
      );
      const next = parseEditRecipe({
        ...recipe,
        houseProject: { ...project, phrases },
      });
      mergeRecipe(next);
      queuePersistHouseProject(next);
    },
    [mergeRecipe, queuePersistHouseProject, result?.recipe],
  );

  const onWhooshEnabledChange = useCallback(
    (enabled: boolean) => {
      const recipe = result?.recipe;
      const project = recipe?.houseProject;
      if (!recipe || !project) return;
      const next = parseEditRecipe({
        ...recipe,
        houseProject: {
          ...project,
          whooshEnabled: enabled,
          sfx: {
            whoosh: enabled,
            cuts: houseWhooshCutTimes(project.phrases),
          },
        },
      });
      mergeRecipe(next);
      queuePersistHouseProject(next);
    },
    [mergeRecipe, queuePersistHouseProject, result?.recipe],
  );

  const onExportTierChange = useCallback(
    (tier: "master" | "chat" | "small") => {
      const recipe = result?.recipe;
      const project = recipe?.houseProject;
      if (!recipe || !project) return;
      const next = parseEditRecipe({
        ...recipe,
        houseExportTier: tier,
        houseProject: {
          ...project,
          exportProfile: { tier },
        },
      });
      mergeRecipe(next);
      queuePersistHouseProject(next, { exportTier: tier });
    },
    [mergeRecipe, queuePersistHouseProject, result?.recipe],
  );

  const onBrandColorsChange = useCallback(
    (patch: { textColor: string; accent: string }) => {
      const recipe = result?.recipe;
      const project = recipe?.houseProject;
      if (!recipe || !project) return;
      const houseProject = {
        ...project,
        brand: {
          ...project.brand,
          textColor: patch.textColor,
          accent: patch.accent,
        },
      };
      const next = mergeHouseProjectIntoRecipe(recipe, houseProject);
      mergeRecipe(next);
      queuePersistHouseProject(next);
    },
    [mergeRecipe, queuePersistHouseProject, result?.recipe],
  );

  const onEndCardChange = useCallback(
    (patch: { hold: number }) => {
      const recipe = result?.recipe;
      const project = recipe?.houseProject;
      if (!recipe || !project) return;
      const start =
        project.endCard?.start ??
        Math.max((recipe.durationSec ?? 0) - patch.hold, 0);
      const houseProject = {
        ...project,
        endCard: { start, hold: patch.hold },
      };
      const next = mergeHouseProjectIntoRecipe(recipe, houseProject);
      mergeRecipe(next);
      queuePersistHouseProject(next, { endCard: houseProject.endCard });
    },
    [mergeRecipe, queuePersistHouseProject, result?.recipe],
  );

  const onMovePhrase = useCallback(
    (phraseId: string, direction: "up" | "down") => {
      const recipe = result?.recipe;
      const project = recipe?.houseProject;
      if (!recipe || !project) return;
      const phrases = movePhraseInOrder(project.phrases, phraseId, direction);
      const next = parseEditRecipe({
        ...recipe,
        houseProject: { ...project, phrases },
      });
      mergeRecipe(next);
      queuePersistHouseProject(next);
    },
    [mergeRecipe, queuePersistHouseProject, result?.recipe],
  );

  const runGenerate = useCallback(
    async (isRegenerate: boolean) => {
      setError(null);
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
          throw new Error("Add at least one text document (.txt, .md, .pdf, or .docx)");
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
        if (reelMediaReady && out.recipe) {
          await runAnalyzeReel({ runId: out.runId, recipe: out.recipe });
        } else if (out.recipe) {
          document.getElementById("reel")?.scrollIntoView({ behavior: "smooth" });
        }
      } catch (e) {
        if (isInsufficientCreditsError(e)) {
          setInsufficientCredits(e);
          setError(null);
        } else {
          setInsufficientCredits(null);
          setError(
            e instanceof Error ? e.message : "Generation failed. Check connection.",
          );
        }
      } finally {
        setBusy(false);
        setRegenerating(false);
      }
    },
    [brief, files, loadStylePack, reelMediaReady, runAnalyzeReel],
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
    if (!draft) return;
    setBrief(draft.meta.brief);
    if (draft.files.length) setFiles(draft.files);
    if (draft.meta.result) {
      setResult(draft.meta.result);
      setCaptionVariants(draft.meta.result.outputs);
      setStudioPhase("results");
      setMobileStep(draft.meta.result.recipe ? 4 : 3);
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

  const displayResult =
    result && captionVariants.length
      ? {
          ...result,
          outputs: [
            captionVariants[variantIndex] ?? captionVariants[0]!,
          ],
        }
      : result;

  const recipeForExport = displayResult?.recipe ?? result?.recipe;
  const houseProjectReady = Boolean(recipeForExport?.houseProject);
  const showReelExportCard =
    (reelMediaReady || result?.recipe) &&
    (houseProjectReady || !preparingReel);

  return (
    <StudioCanvas>
      <div className={styles.studio}>
        <div className={styles.ephemeralStack}>
          {draftBanner ? (
            <div
              className={styles.draftBanner}
              role="status"
              aria-live="polite"
            >
              <span className={styles.draftIcon} aria-hidden>
                ↺
              </span>
              <p className={styles.draftText}>
                Saved draft ·{" "}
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
                  ? "Turn your media into a house-style reel."
                  : "Add clips, stills, or audio, set your brief, preview the edit, and download your video when you approve."}
              </p>
            </>
          )}
        </header>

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
            className={`${styles.panelCompose} ${styles.columnSources} ${inResults ? styles.composeHidden : ""}`}
            aria-hidden={inResults}
          >
            <h2 id="sources-heading" className="sr-only">
              Sources
            </h2>
            <StudioComposerCard
              files={files}
              onFilesChange={setFiles}
              brief={brief}
              onBriefChange={setBrief}
              onSubmit={() => void onGenerate()}
              onAnalyzeReel={() => void runAnalyzeReel()}
              busy={busy || regenerating || preparingReel}
              preparingReel={preparingReel}
              reelUploadPercent={reelUploadPercent}
              alertMessage={studioPhase === "drafting" ? error : null}
              placeholder={`e.g. ${BRIEF_EXAMPLES[exampleIdx]}`}
              hasDraft={Boolean(draftBanner)}
              onDraftsAction={resumeDraft}
              activeStep={activeStep}
              reelState={reelState}
            />
            <DropboxConnect
              onImport={mergeFiles}
              disabled={busy || regenerating}
            />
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
                className={`${styles.previewBody} ${styles.previewBodyResults} ${styles.resultsReelCard}`}
              >
                <div
                  className={styles.resultsPanelToolbar}
                  role="toolbar"
                  aria-label="Reel actions"
                >
                  <button
                    type="button"
                    className={styles.editBtn}
                    onClick={backToEdit}
                  >
                    Edit
                  </button>
                  <p className={styles.resultsReelTitle} aria-hidden>
                    Your reel
                  </p>
                  <button
                    type="button"
                    className={styles.resultsRegenBtn}
                    disabled={!result || busy || regenerating}
                    onClick={() => void onRegenerate()}
                  >
                    {regenerating ? "Regenerating…" : "Regenerate"}
                  </button>
                </div>
                <div className={styles.previewMain}>
                  <CaptionStack
                    busy={busy}
                    regenerating={regenerating}
                    result={displayResult}
                    captionVariants={captionVariants}
                    activeVariantIndex={variantIndex}
                    onSelectVariant={setVariantIndex}
                    onCopyReady={(focusCopy) => {
                      copyFocusRef.current = focusCopy;
                    }}
                    className={captionMobileHidden}
                    compact
                    hideRegenerate
                    preparingReel={preparingReel}
                    reelUploadPercent={reelUploadPercent}
                  />
                </div>

                <div
                  id="reel"
                  className={[styles.exportDock, exportMobileHidden]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {showReelExportCard ? (
                    <ReelExportCard
                      locked={reelMediaReady ? false : !result?.recipe}
                      recipe={recipeForExport}
                      className={`${reelMobileClass ?? ""} ${styles.exportDockCard} ${activeStep < 4 ? styles.exportSubordinate : ""}`.trim()}
                      canAnalyzeReel={reelMediaReady}
                      analyzingReel={preparingReel}
                      reelTrimNotice={reelTrimNotice}
                      reelStubPipeline={reelStubPipeline}
                      reelTranscribe={reelTranscribe}
                      onAnalyzeReel={() => void runAnalyzeReel()}
                      onBrandColorsChange={onBrandColorsChange}
                      onTogglePhraseApproved={onTogglePhraseApproved}
                      onMovePhrase={onMovePhrase}
                      onWhooshEnabledChange={onWhooshEnabledChange}
                      onEndCardChange={onEndCardChange}
                      onExportTierChange={onExportTierChange}
                      reelReviewBusy={persistingReel}
                      exportStepStatus={getStepChipStatus(4, activeStep, reelState)}
                    />
                  ) : (
                    <StudioExportLocked
                      status={getStepChipStatus(4, activeStep, reelState)}
                      hint={
                        preparingReel
                          ? "Upload and analysis run in preview. Export unlocks when your reel is ready."
                          : undefined
                      }
                    />
                  )}
                </div>
              </div>
            </section>
          ) : null}
        </div>

        {insufficientCredits ? (
          <InsufficientCreditsPanel error={insufficientCredits} />
        ) : null}
        {error && !insufficientCredits ? (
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