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
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import { useMediaJob } from "../hooks/useMediaJob";
import styles from "./VideoStudioPage.module.css";

const FIXTURES = [
  { id: "soshl-house", label: `${PRODUCT_DISPLAY_NAME} house (default)` },
  { id: "karen-style", label: "Karen-style layered hook" },
  { id: "typewriter-warm", label: "Typewriter warm hook" },
  { id: "bottom-caption", label: "Bottom caption" },
] as const;

export function VideoStudioPage() {
  const [fixtureId, setFixtureId] =
    useState<(typeof FIXTURES)[number]["id"]>("soshl-house");
  const [recipe, setRecipe] = useState<EditRecipe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { job, error: jobError, exporting, startExport } = useMediaJob();

  const loadFixture = useCallback(async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/recipe-fixtures/${id}.json`);
      const json = (await res.json()) as unknown;
      setRecipe(parseEditRecipe(json));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load template");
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

  return (
    <StudioCanvas>
      <div className={styles.wrap}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Advanced tools</p>
            <h1 className={styles.title}>Template lab</h1>
            <p className={styles.sub}>
              Try sample reel layouts and test downloads. For everyday work,
              build and export from Studio.
            </p>
          </div>
          <Link className={styles.back} to="/generate">
            Back to Studio
          </Link>
        </header>

        <div className={styles.controls}>
          <label className={styles.label} htmlFor="fixture-select">
            Sample template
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
            disabled={!recipe || exporting}
            onClick={() => recipe && void startExport(recipe)}
          >
            {exporting ? "Exporting…" : "Download video"}
          </button>
        </div>

        {(error || jobError) && (
          <p className={styles.error} role="alert">
            {error ?? jobError}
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
            <p className={styles.sub}>Loading template…</p>
          )}
        </div>

        {job ? (
          <div className={styles.jobCard}>
            {job.outputMp4Url ? (
              <>
                <p>Your export is ready.</p>
                <a className={styles.download} href={job.outputMp4Url}>
                  Download MP4
                </a>
              </>
            ) : job.status === "failed" ? (
              <p className={styles.error} role="alert">
                Export did not finish. Try again from the controls above.
              </p>
            ) : (
              <p className={styles.sub}>Usually 1 to 3 min while exporting.</p>
            )}
          </div>
        ) : null}
      </div>
    </StudioCanvas>
  );
}