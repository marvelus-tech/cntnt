import { useState } from "react";
import styles from "./StudioCoachMark.module.css";

const STORAGE_KEY = "cntnt-studio-coach-dismissed";

export function StudioCoachMark() {
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== "1";
    } catch {
      return true;
    }
  });

  if (!visible) return null;

  function dismiss() {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
    setVisible(false);
  }

  return (
    <aside className={styles.card} aria-labelledby="coach-heading">
      <p id="coach-heading" className={styles.title}>
        Media to reel
      </p>
      <p className={styles.body}>
        Add clips, stills, or audio on the left, set your brief below, then
        generate. Tweak captions, preview the edit, and export a postable reel.
      </p>
      <button type="button" className={styles.dismiss} onClick={dismiss}>
        Got it
      </button>
    </aside>
  );
}