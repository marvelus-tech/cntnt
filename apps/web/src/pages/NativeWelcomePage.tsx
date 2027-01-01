import { useEffect, useState } from "react";
import { Headphones, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { NativeFaqSheet } from "../components/NativeFaqSheet";
import heroStyles from "./HomePage.module.css";
import styles from "./NativeWelcomePage.module.css";

/** Fallback poster when the rotating hero pool has not resolved yet. */
const HERO_POSTER_SRC = "/hero/hero-poster.webp";

const HERO_IMAGE_POOL = ["coral", "b", "emerald"] as const;

type HeroPoolId = (typeof HERO_IMAGE_POOL)[number];

const HERO_LAST_INDEX_KEY = "r33l-landing-hero-last-index";

function heroSrcFor(id: HeroPoolId): string {
  return `/hero/soshl-hero-${id}.webp`;
}

function pickHeroPoolIndex(): number {
  const len = HERO_IMAGE_POOL.length;
  if (len <= 1) return 0;

  let last = -1;
  try {
    const raw = sessionStorage.getItem(HERO_LAST_INDEX_KEY);
    if (raw != null) {
      const parsed = Number.parseInt(raw, 10);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed < len) {
        last = parsed;
      }
    }
  } catch {
    /* private mode / storage blocked */
  }

  const choices: number[] = [];
  for (let i = 0; i < len; i++) {
    if (i !== last) choices.push(i);
  }
  const next = choices[Math.floor(Math.random() * choices.length)] ?? 0;
  try {
    sessionStorage.setItem(HERO_LAST_INDEX_KEY, String(next));
  } catch {
    /* storage blocked */
  }
  return next;
}

const CAPTION_BEAT_MS = 4_500;

const HERO_CAPTION_BEATS = [
  "Captions land where your voice hits hardest.",
  "Cuts and pacing follow your brief, not a template.",
  "Preview in place, then export MP4 for Reels.",
] as const;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  return reduced;
}

function useCaptionBeatIndex(beatCount: number, intervalMs: number, paused: boolean) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (paused || beatCount < 2) return;
    const timerId = window.setInterval(() => {
      setIndex((current) => (current + 1) % beatCount);
    }, intervalMs);
    return () => window.clearInterval(timerId);
  }, [beatCount, intervalMs, paused]);

  return index;
}

export function NativeWelcomePage() {
  const [heroVariant, setHeroVariant] = useState<HeroPoolId | null>(null);
  const [heroSrc, setHeroSrc] = useState<string | null>(null);
  const [faqOpen, setFaqOpen] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();
  const captionBeatIndex = useCaptionBeatIndex(
    HERO_CAPTION_BEATS.length,
    CAPTION_BEAT_MS,
    prefersReducedMotion,
  );
  const [captionsOn, setCaptionsOn] = useState(true);

  const captionText =
    HERO_CAPTION_BEATS[captionBeatIndex] ?? HERO_CAPTION_BEATS[0];

  const heroDisplaySrc = heroSrc ?? HERO_POSTER_SRC;

  useEffect(() => {
    const index = pickHeroPoolIndex();
    const variant = HERO_IMAGE_POOL[index] ?? HERO_IMAGE_POOL[0];
    setHeroVariant(variant);
    setHeroSrc(heroSrcFor(variant));
  }, []);

  return (
    <>
      <section
        className={styles.page}
        data-hero={heroVariant ?? undefined}
        aria-labelledby="native-welcome-headline"
      >
        <div className={styles.inner}>
          <p className={styles.kicker}>Welcome to the app</p>
          <h1 id="native-welcome-headline" className={styles.headline}>
            Clips in. Reel out.
          </h1>
          <p className={styles.lead}>
            Turn clips, stills, and audio into edited, captioned reels ready to
            post.
          </p>

          <figure
            className={`${heroStyles.heroPreview} ${styles.preview}`}
            aria-label="Sample reel preview"
          >
            <img
              className={heroStyles.heroPreviewPoster}
              src={heroDisplaySrc}
              alt=""
              width={720}
              height={1280}
              decoding="async"
              fetchPriority="high"
            />
            <div className={heroStyles.heroPreviewChrome}>
              <button
                type="button"
                className={`${heroStyles.heroPreviewCircle} ${
                  captionsOn ? heroStyles.heroPreviewCircleActive : ""
                }`}
                aria-pressed={captionsOn}
                aria-label={
                  captionsOn ? "Hide sample captions" : "Show sample captions"
                }
                onClick={() => setCaptionsOn((on) => !on)}
              >
                T
              </button>
              <span className={heroStyles.heroPreviewCircle} aria-hidden>
                <Headphones size={16} strokeWidth={2} />
              </span>
            </div>
            <span className={heroStyles.heroPreviewPlay} aria-hidden>
              <Play size={52} strokeWidth={1.5} fill="currentColor" />
            </span>
            {captionsOn ? (
              <p
                key={captionText}
                className={`${heroStyles.heroCaptionPill} ${
                  prefersReducedMotion ? "" : heroStyles.heroCaptionPillEnter
                }`}
              >
                {captionText}
              </p>
            ) : null}
          </figure>

          <div className={styles.actions}>
            <Link className={styles.primaryCta} to="/generate">
              Open Studio
            </Link>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setFaqOpen(true)}
            >
              FAQ
            </button>
          </div>

          <p className={styles.signInRow}>
            Already have an account?{" "}
            <Link className={styles.signInLink} to="/sign-in">
              Sign in
            </Link>
          </p>
        </div>
      </section>

      <NativeFaqSheet open={faqOpen} onClose={() => setFaqOpen(false)} />
    </>
  );
}