import { useCallback, useEffect, useRef, useState } from "react";
import type { GenerateResult, StylePack } from "@cntnt/pipeline";
import { CaptionStack } from "../components/CaptionStack";
import { PromptBar } from "../components/PromptBar";
import { ReelExportCard } from "../components/ReelExportCard";
import {
  StudioProgress,
  type ReelStepState,
  type StudioStep,
} from "../components/StudioProgress";
import { StudioCanvas } from "../components/StudioCanvas";
import { StudioCoachMark } from "../components/StudioCoachMark";
import { UploadZone } from "../components/UploadZone";
import { generateViaApi } from "../lib/api/generateClient";
import styles from "./GeneratePage.module.css";

const BRIEF_EXAMPLES = [
  "Teaser for Thursday launch. Solo founders. CTA: link in bio.",
  "Behind-the-scenes of how we ship. Warm, direct tone.",
  "Carousel hook: three mistakes we stopped making.",
];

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
  const [files, setFiles] = useState<File[]>([]);
  const [brief, setBrief] = useState("");
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stylePack, setStylePack] = useState<StylePack | null>(null);
  const [mobileStep, setMobileStep] = useState<StudioStep>(1);
  const [exampleIdx, setExampleIdx] = useState(0);
  const copyFocusRef = useRef<(() => void) | null>(null);

  const loadStylePack = useCallback(async () => {
    if (stylePack) return stylePack;
    const res = await fetch("/style-packs/marvelus-instagram-default.json");
    const pack = (await res.json()) as StylePack;
    setStylePack(pack);
    return pack;
  }, [stylePack]);

  const activeStep = computeActiveStep(files, brief, busy, result);
  const reelState: ReelStepState = result?.recipe ? "available" : "locked";

  useEffect(() => {
    const t = window.setInterval(() => {
      setExampleIdx((i) => (i + 1) % BRIEF_EXAMPLES.length);
    }, 8000);
    return () => window.clearInterval(t);
  }, []);

  async function onGenerate() {
    setError(null);
    setBusy(true);
    setResult(null);
    setMobileStep(3);
    try {
      const pack = await loadStylePack();
      if (files.length === 0) {
        throw new Error("Add at least one text file");
      }
      const out = await generateViaApi(files, brief, pack);
      setResult(out);
      window.setTimeout(() => copyFocusRef.current?.(), 100);
      if (out.recipe) {
        document.getElementById("reel")?.scrollIntoView({ behavior: "smooth" });
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Generation failed. Check connection.",
      );
    } finally {
      setBusy(false);
    }
  }

  const reelMobileClass =
    mobileStep === 4 ? styles.reelShowMobile : styles.reelHideMobile;

  return (
    <StudioCanvas>
      <div className={styles.studio}>
        <header className={styles.top}>
          <div>
            <h1 className={styles.title}>Studio</h1>
            <p className={styles.sub}>
              Add sources, set your angle, copy your caption. Export a Reel when
              it&apos;s ready.
            </p>
          </div>
          <StudioProgress
            activeStep={activeStep}
            reelState={reelState}
            mobileStep={mobileStep}
            onMobileStepChange={setMobileStep}
            canAdvanceFromStep1={files.length > 0}
            hasResult={Boolean(result)}
          />
        </header>

        <StudioCoachMark />

        <div className={styles.workspace}>
          <section
            className={`${styles.columnSources} ${mobileStep !== 1 ? styles.hideMobile : ""}`}
            aria-labelledby="sources-heading"
          >
            <div className={styles.floatCard}>
              <h2 id="sources-heading" className={styles.cardTitle}>
                Sources
              </h2>
              <UploadZone files={files} onFilesChange={setFiles} />
              {files.length === 0 ? (
                <p className={styles.fileMin}>1 file minimum</p>
              ) : null}
              <p className={styles.cloudSoon}>
                <span>Connect cloud (soon)</span>
              </p>
            </div>
          </section>

          <section
            className={`${styles.columnOutput} ${mobileStep === 1 ? styles.hideMobile : ""}`}
          >
            <div
              className={`${styles.floatCard} ${styles.angleCard} ${mobileStep === 2 ? styles.angleShowMobile : styles.angleHideMobile}`}
            >
              <h2 className={styles.cardTitle}>Angle</h2>
              <p className={styles.angleHint}>
                Use the prompt bar at the bottom. Enter generates; Shift+Enter
                adds a line.
              </p>
              <p className={styles.exampleChip} aria-live="polite">
                Example: {BRIEF_EXAMPLES[exampleIdx]}
              </p>
            </div>

            <CaptionStack
              busy={busy}
              result={result}
              onCopyReady={(focusCopy) => {
                copyFocusRef.current = focusCopy;
              }}
              className={
                mobileStep === 2 || mobileStep === 4
                  ? styles.captionHideMobile
                  : undefined
              }
            />

            <ReelExportCard
              locked={!result?.recipe}
              recipe={result?.recipe}
              className={reelMobileClass}
            />
          </section>
        </div>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <footer className={styles.footer}>
          <PromptBar
            id="studio-brief-footer"
            brief={brief}
            onBriefChange={setBrief}
            onSubmit={onGenerate}
            busy={busy}
            placeholder={BRIEF_EXAMPLES[exampleIdx]}
          />
        </footer>
      </div>
    </StudioCanvas>
  );
}