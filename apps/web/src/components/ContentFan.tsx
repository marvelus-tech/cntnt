import { type CSSProperties, useMemo } from "react";
import styles from "./ContentFan.module.css";

const FAN_ITEMS = [
  {
    caption: "Thursday drop: one habit that saved our launch week.",
    source: "launch-notes.md",
    rotate: -5,
  },
  {
    caption: "Founders: you do not need a bigger funnel. You need a clearer story.",
    source: "brand-voice.txt",
    rotate: 3,
  },
  {
    caption: "Behind the reel: three lines we cut from the script (and why).",
    source: "script-v2.md",
    rotate: -2,
  },
  {
    caption: "Save this for onboarding day. Pin the checklist in our bio.",
    source: "onboarding-brief.txt",
    rotate: 6,
  },
  {
    caption: "Warm paper, sharp hook. Same voice every post.",
    source: "style-guide.md",
    rotate: -4,
  },
  {
    caption: "Link in bio goes live at 9am. Set a reminder.",
    source: "campaign-brief.md",
    rotate: 2,
  },
];

export function ContentFan() {
  const reducedMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  return (
    <div className={styles.fanWrap} aria-hidden>
      <div className={styles.fanMask}>
        {FAN_ITEMS.map((item, i) => (
          <article
            key={item.source}
            className={styles.card}
            style={
              {
                "--rotate": `${item.rotate}deg`,
                "--delay": reducedMotion ? "0ms" : `${i * 50}ms`,
              } as CSSProperties
            }
          >
            <p className={styles.caption}>{item.caption}</p>
            <span className={styles.chip}>{item.source}</span>
          </article>
        ))}
      </div>
    </div>
  );
}