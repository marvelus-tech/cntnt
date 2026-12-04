import { useCallback, useState } from "react";
import type { GenerateResult, StylePack } from "@cntnt/pipeline";
import { DropboxPlaceholder } from "../components/DropboxPlaceholder";
import { InstagramOutputCard } from "../components/InstagramOutputCard";
import { UploadZone } from "../components/UploadZone";
import { runClientPipeline } from "../lib/runPipeline";
import styles from "./GeneratePage.module.css";

export function GeneratePage() {
  const [files, setFiles] = useState<File[]>([]);
  const [brief, setBrief] = useState("");
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stylePack, setStylePack] = useState<StylePack | null>(null);

  const loadStylePack = useCallback(async () => {
    if (stylePack) return stylePack;
    const res = await fetch("/style-packs/marvelus-instagram-default.json");
    const pack = (await res.json()) as StylePack;
    setStylePack(pack);
    return pack;
  }, [stylePack]);

  async function onGenerate() {
    setError(null);
    setBusy(true);
    setResult(null);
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
    <div className={styles.layout}>
      <header className={styles.header}>
        <h1 className={styles.title}>Generate Instagram caption</h1>
        <p className={styles.sub}>
          MVP runs the pipeline stub in your browser. Production will call Vercel API +
          Grok.
        </p>
      </header>

      <div className={styles.grid}>
        <section className={styles.panel} aria-labelledby="sources-heading">
          <h2 id="sources-heading" className={styles.panelTitle}>
            Sources
          </h2>
          <UploadZone files={files} onFilesChange={setFiles} />
          <DropboxPlaceholder />
        </section>

        <section className={styles.panel} aria-labelledby="brief-heading">
          <h2 id="brief-heading" className={styles.panelTitle}>
            Brief
          </h2>
          <label className={styles.label} htmlFor="brief">
            Angle, audience, or CTA (optional)
          </label>
          <textarea
            id="brief"
            className={styles.textarea}
            rows={5}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="e.g. Teaser for Thursday launch. Speak to solo founders. CTA: link in bio."
          />
          <button
            type="button"
            className={styles.generate}
            onClick={onGenerate}
            disabled={busy}
          >
            {busy ? "Generating…" : "Generate Instagram caption"}
          </button>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </section>
      </div>

      {result && (
        <section className={styles.output} aria-labelledby="output-heading">
          <h2 id="output-heading" className={styles.panelTitle}>
            Output
          </h2>
          {result.outputs.map((out) => (
            <InstagramOutputCard key={out.platform} output={out} stub={result.stub} />
          ))}
        </section>
      )}
    </div>
  );
}
