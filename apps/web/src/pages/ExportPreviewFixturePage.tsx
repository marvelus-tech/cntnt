import {
  mergeVisualLook,
  parseEditRecipe,
  type EditRecipe,
  type VisualLook,
} from "@cntnt/edit-recipe";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { StudioReelPreview } from "../components/StudioReelPreview";
import styles from "./ExportPreviewFixturePage.module.css";

/** Dev-only QA: export preview with preview footage and timed captions. */
const PREVIEW_CLIP =
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

export function ExportPreviewFixturePage() {
  const [recipe, setRecipe] = useState<EditRecipe | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetch("/recipe-fixtures/soshl-house.json");
      const json = (await res.json()) as unknown;
      const parsed = parseEditRecipe(json);
      if (cancelled) return;
      const look: VisualLook = {
        stylePack: "bold_clean",
        colorGrade: "natural",
        accentColor: "lime",
      };
      setRecipe(
        mergeVisualLook(
          {
            ...parsed,
            durationSec: 7,
            videoSource: { url: PREVIEW_CLIP, inPointSec: 0 },
          },
          look,
        ),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <h1 className={styles.title}>Export preview</h1>
        <Link className={styles.back} to="/generate">
          Studio
        </Link>
      </header>
      <StudioReelPreview
        recipe={recipe ?? undefined}
        mediaFiles={[]}
        reelReady={Boolean(recipe)}
        className={styles.frame}
      />
    </div>
  );
}