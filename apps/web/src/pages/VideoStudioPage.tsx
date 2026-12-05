import type { EditRecipe } from "@cntnt/edit-recipe";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import {
  ReelComposition,
  recipeDurationInFrames,
} from "@cntnt/remotion-templates";
import { Player } from "@remotion/player";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { StudioCanvas } from "../components/StudioCanvas";
import styles from "./VideoStudioPage.module.css";

const FIXTURES = [
  { id: "karen-style", label: "Karen-style layered hook" },
  { id: "typewriter-warm", label: "Typewriter warm hook" },
  { id: "bottom-caption", label: "Bottom caption" },
] as const;

type RenderJob = {
  id: string;
  status: string;
  outputMp4Url?: string;
};

export function VideoStudioPage() {
  const [fixtureId, setFixtureId] =
    useState<(typeof FIXTURES)[number]["id"]>("karen-style");
  const [recipe, setRecipe] = useState<EditRecipe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<RenderJob | null>(null);
  const [busy, setBusy] = useState(false);

  const loadFixture = useCallback(async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/recipe-fixtures/${id}.json`);
      const json = (await res.json()) as unknown;
      setRecipe(parseEditRecipe(json));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load fixture");
      setRecipe(null);
    }
  }, []);

  useEffect(() => {
    void loadFixture(fixtureId);
  }, [fixtureId, loadFixture]);

  const durationInFrames = useMemo(
    () => (recipe ? recipeDurationInFrames(recipe) : 30),
    [recipe],
  );

  async function onCreateAndRender() {
    if (!recipe) return;
    setBusy(true);
    setError(null);
    setJob(null);
    try {
      const createRes = await fetch("/api/media/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipe }),
      });
      const created = (await createRes.json()) as {
        job?: RenderJob;
        error?: string;
      };
      if (!createRes.ok || !created.job) {
        throw new Error(created.error ?? "Could not create job");
      }
      const renderRes = await fetch(
        `/api/media/jobs/${created.job.id}/render`,
        { method: "POST" },
      );
      const rendered = (await renderRes.json()) as {
        job?: RenderJob;
        error?: string;
        hint?: string;
      };
      if (!rendered.job) {
        throw new Error(rendered.error ?? "Render failed");
      }
      setJob(rendered.job);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Job failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <StudioCanvas>
      <div className={styles.wrap}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Video</p>
            <h1 className={styles.title}>Recipe preview</h1>
            <p className={styles.sub}>
              Scrub the composition in-browser, then queue an MP4 render on Modal
              when credentials are set.
            </p>
          </div>
          <Link className={styles.back} to="/generate">
            Back to captions
          </Link>
        </header>

        <div className={styles.controls}>
          <label className={styles.label} htmlFor="fixture-select">
            Golden fixture
          </label>
          <select
            id="fixture-select"
            className={styles.select}
            value={fixtureId}
            onChange={(e) =>
              setFixtureId(e.target.value as (typeof FIXTURES)[number]["id"])
            }
          >
            {FIXTURES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={styles.renderBtn}
            disabled={!recipe || busy}
            onClick={() => void onCreateAndRender()}
          >
            {busy ? "Rendering…" : "Create job + render"}
          </button>
        </div>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <div className={styles.stage}>
          {recipe ? (
            <Player
              component={ReelComposition}
              durationInFrames={durationInFrames}
              compositionWidth={recipe.width}
              compositionHeight={recipe.height}
              fps={recipe.fps}
              style={{ width: "100%", maxWidth: 360, borderRadius: 16 }}
              controls
              inputProps={{ recipe, showMaskPreview: true }}
            />
          ) : (
            <p className={styles.sub}>Loading recipe…</p>
          )}
        </div>

        {job && (
          <div className={styles.jobCard}>
            <p>
              Job <code>{job.id}</code> · {job.status}
            </p>
            {job.outputMp4Url ? (
              <a className={styles.download} href={job.outputMp4Url}>
                Download MP4 (mock until Blob wired)
              </a>
            ) : null}
          </div>
        )}
      </div>
    </StudioCanvas>
  );
}