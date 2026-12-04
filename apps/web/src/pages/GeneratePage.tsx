import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import type { GenerateResult, StylePack } from "@cntnt/pipeline";
import { CaptionStack } from "../components/CaptionStack";
import { DropboxPlaceholder } from "../components/DropboxPlaceholder";
import { PromptBar } from "../components/PromptBar";
import { StepStrip } from "../components/StepStrip";
import { StudioCanvas } from "../components/StudioCanvas";
import { UploadZone } from "../components/UploadZone";
import { runClientPipeline } from "../lib/runPipeline";
import styles from "./GeneratePage.module.css";

type StudioPanel = "sources" | "brief" | "output" | "video";

const PANELS: { id: StudioPanel; label: string }[] = [
  { id: "sources", label: "Sources" },
  { id: "brief", label: "Brief" },
  { id: "output", label: "Output" },
  { id: "video", label: "Video" },
];

export function GeneratePage() {
  const [files, setFiles] = useState<File[]>([]);
  const [brief, setBrief] = useState("");
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stylePack, setStylePack] = useState<StylePack | null>(null);
  const [panel, setPanel] = useState<StudioPanel>("sources");

  const loadStylePack = useCallback(async () => {
    if (stylePack) return stylePack;
    const res = await fetch("/style-packs/marvelus-instagram-default.json");
    const pack = (await res.json()) as StylePack;
    setStylePack(pack);
    return pack;
  }, [stylePack]);

  const activeStep: 1 | 2 | 3 = busy || result ? 3 : brief.trim() ? 2 : 1;

  async function onGenerate() {
    setError(null);
    setBusy(true);
    setResult(null);
    setPanel("output");
    try {
      const pack = await loadStylePack();
      if (files.length === 0) {
        throw new Error("Add at least one .txt or .md source file.");
      }
      const out = await runClientPipeline(files, brief, pack);
      setResult(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <StudioCanvas>
      <div className={styles.studio}>
        <header className={styles.top}>
          <div>
            <h1 className={styles.title}>Studio</h1>
            <p className={styles.sub}>
              Add sources, set your angle, and copy an on-brand Instagram caption.
              {" "}
              <Link to="/studio/video">Open video recipe preview</Link>.
            </p>
          </div>
          <StepStrip activeStep={activeStep} />
        </header>

        <div className={styles.segments} role="tablist" aria-label="Workspace panels">
          {PANELS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={panel === id}
              aria-controls={`panel-${id}`}
              className={panel === id ? `${styles.tab} ${styles.tabActive}` : styles.tab}
              onClick={() => setPanel(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={styles.workspace}>
          <section
            className={`${styles.column} ${panel !== "sources" ? styles.columnHiddenMobile : ""}`}
            role="tabpanel"
            id="panel-sources"
            aria-labelledby="tab-sources"
          >
            <div className={styles.floatCard}>
              <h2 className={styles.cardTitle}>Sources</h2>
              <UploadZone files={files} onFilesChange={setFiles} />
              <DropboxPlaceholder />
            </div>
          </section>

          <section
            className={`${styles.column} ${styles.columnBrief} ${panel !== "brief" ? styles.columnHiddenMobile : ""}`}
            role="tabpanel"
            id="panel-brief"
            aria-labelledby="tab-brief"
          >
            <div className={styles.floatCard}>
              <h2 className={styles.cardTitle}>Brief</h2>
              <p className={styles.briefHint}>
                Use the prompt bar below to set your angle. Enter generates; Shift+Enter adds a line.
              </p>
            </div>
          </section>

          <section
            className={`${styles.column} ${panel !== "output" ? styles.columnHiddenMobile : ""}`}
            role="tabpanel"
            id="panel-output"
            aria-labelledby="tab-output"
          >
            <CaptionStack busy={busy} result={result} />
          </section>

          <section
            className={`${styles.column} ${panel !== "video" ? styles.columnHiddenMobile : ""}`}
            role="tabpanel"
            id="panel-video"
            aria-labelledby="tab-video"
          >
            <div className={styles.floatCard}>
              <h2 className={styles.cardTitle}>Video recipe</h2>
              <p className={styles.briefHint}>
                Generate a caption to build a matching EditRecipe stub, or open the
                full preview player.
              </p>
              {result?.recipe ? (
                <pre className={styles.recipeJson}>
                  {JSON.stringify(result.recipe, null, 2)}
                </pre>
              ) : (
                <p className={styles.briefHint}>Run generate to see recipe JSON.</p>
              )}
              <Link className={styles.videoLink} to="/studio/video">
                Open Remotion preview
              </Link>
            </div>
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
          />
        </footer>
      </div>
    </StudioCanvas>
  );
}