import { useEffect, useState } from "react";
import { Download, Headphones, Play, Sparkles, Upload } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { FaqAccordion } from "../components/FaqAccordion";
import { FAQ_INTRO, FAQ_ITEMS } from "../content/faqItems";
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import styles from "./HomePage.module.css";

/** Single cohesive light-key warm neutral poster for frameless 9:16 preview. */
export const HERO_POSTER_SRC = "/hero/hero-poster.webp";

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

function useFaqJsonLd() {
  useEffect(() => {
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = "home-faq-jsonld";
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ_ITEMS.map((item) => ({
        "@type": "Question",
        name: item.title,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.body.join(" "),
        },
      })),
    });
    document.head.appendChild(script);
    return () => {
      document.getElementById("home-faq-jsonld")?.remove();
    };
  }, []);
}

function ClipStrip({ activeIndex }: { activeIndex: number }) {
  return (
    <div className={styles.clipStrip} aria-hidden>
      {[0, 1, 2, 3].map((segment) => (
        <span
          key={segment}
          className={
            segment <= activeIndex ? styles.clipSegmentOn : styles.clipSegment
          }
        />
      ))}
    </div>
  );
}

export function HomePage() {
  const location = useLocation();
  const prefersReducedMotion = usePrefersReducedMotion();
  const captionBeatIndex = useCaptionBeatIndex(
    HERO_CAPTION_BEATS.length,
    CAPTION_BEAT_MS,
    prefersReducedMotion,
  );
  const [captionsOn, setCaptionsOn] = useState(true);
  useFaqJsonLd();

  const captionText =
    HERO_CAPTION_BEATS[captionBeatIndex] ?? HERO_CAPTION_BEATS[0];

  useEffect(() => {
    if (location.hash !== "#faq") return;
    const target = document.getElementById("faq");
    if (!target) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
  }, [location.pathname, location.hash]);

  const previewCard = (
    <figure className={styles.heroPreview} aria-label="Sample reel preview">
      <img
        className={styles.heroPreviewPoster}
        src={HERO_POSTER_SRC}
        alt=""
        width={720}
        height={1280}
        decoding="async"
        fetchPriority="high"
      />
      <div className={styles.heroPreviewChrome}>
        <button
          type="button"
          className={`${styles.heroPreviewCircle} ${
            captionsOn ? styles.heroPreviewCircleActive : ""
          }`}
          aria-pressed={captionsOn}
          aria-label={
            captionsOn ? "Hide sample captions" : "Show sample captions"
          }
          onClick={() => setCaptionsOn((on) => !on)}
        >
          T
        </button>
        <span className={styles.heroPreviewCircle} aria-hidden>
          <Headphones size={16} strokeWidth={2} />
        </span>
      </div>
      <span className={styles.heroPreviewPlay} aria-hidden>
        <Play size={52} strokeWidth={1.5} fill="currentColor" />
      </span>
      {captionsOn ? (
        <p
          key={captionText}
          className={`${styles.heroCaptionPill} ${
            prefersReducedMotion ? "" : styles.heroCaptionPillEnter
          }`}
        >
          {captionText}
        </p>
      ) : null}
    </figure>
  );

  return (
    <>
      <section className={styles.hero} aria-labelledby="home-headline">
        <div className={styles.heroCanvas}>
          <p className={styles.heroBadge}>
            <Sparkles className={styles.heroBadgeIcon} size={14} strokeWidth={2} aria-hidden />
            Auto captions for short-form reels
          </p>

          <h1 id="home-headline" className={styles.visuallyHidden}>
            Clips in. Reel out.
          </h1>

          <div className={styles.heroMain}>
            <div className={styles.heroColLeft}>
              <aside className={styles.heroFloatLeft} aria-label="Clip ready">
                <ClipStrip activeIndex={captionBeatIndex} />
                <div className={styles.heroFloatRow}>
                  <span className={styles.heroFloatIconTile} aria-hidden>
                    <Upload size={20} strokeWidth={2} />
                  </span>
                  <div className={styles.heroFloatCopy}>
                    <p className={styles.heroFloatTitle}>
                      <span className={styles.heroFloatRatio}>9:16</span> Ready
                    </p>
                    <p className={styles.heroFloatMeta}>
                      Voice and clips on your timeline
                    </p>
                  </div>
                </div>
              </aside>

              <p className={styles.heroHeadlineLeft} aria-hidden="true">
                Clips in.
              </p>

              <p className={styles.heroLead}>
                Bring clips, stills, voiceover, or soundtrack with a short brief.
                {` ${PRODUCT_DISPLAY_NAME} `}
                edits, captions, and exports a reel you can post.
              </p>

              <div className={styles.heroActions}>
                <Link className={styles.heroCta} to="/generate">
                  Open workspace
                </Link>
              </div>
            </div>

            <div className={styles.heroColCenter}>{previewCard}</div>

            <div className={styles.heroColRight}>
              <aside className={styles.heroFloatRight} aria-label="Reel export">
                <div className={styles.heroFloatRow}>
                  <span
                    className={`${styles.heroFloatIconTile} ${styles.heroFloatIconTileLight}`}
                    aria-hidden
                  >
                    <Download size={20} strokeWidth={2} />
                  </span>
                  <div className={styles.heroFloatCopy}>
                    <p className={styles.heroFloatTitle}>Export MP4 / Preview</p>
                    <p className={styles.heroFloatMeta}>Instagram Reels ready</p>
                  </div>
                </div>
                <p className={styles.heroExportMicroPill} aria-hidden>
                  <span className={styles.heroMicroDot} />
                  Preview
                  <span className={styles.heroMicroSep} />
                  Export reel
                </p>
              </aside>

              <p className={styles.heroHeadlineRight} aria-hidden="true">
                Reel out.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section
        className={styles.workflowSection}
        aria-labelledby="workflow-heading"
      >
        <div className={styles.workflowInner}>
          <div className={styles.workflowCopy}>
            <p className={styles.workflowEyebrow}>Launch-week pipeline</p>
            <h2 id="workflow-heading" className={styles.workflowTitle}>
              Drop launch-week b-roll and a voice track. Walk away with a
              captioned reel that still sounds like you, not a template farm.
            </h2>
            <p className={styles.workflowDetail}>
              Upload clips and audio, add a short brief, then preview edits and
              captions before you export to Instagram.
            </p>
            <Link className={styles.workflowCta} to="/generate">
              See the workflow
            </Link>
          </div>
          <figure className={styles.workflowFigure}>
            <div className={styles.workflowFrame}>
              <img
                className={styles.workflowImage}
                src={HERO_POSTER_SRC}
                alt="Creator reviewing a styled reel preview on her phone"
                width={320}
                height={420}
                loading="lazy"
                decoding="async"
              />
            </div>
            <figcaption className={styles.workflowCaption}>
              <span className={styles.workflowChip}>B-roll + VO</span>
              <span className={styles.workflowChip}>Auto captions</span>
              <span className={styles.workflowChip}>Your voice</span>
            </figcaption>
          </figure>
        </div>
      </section>

      <section
        id="faq"
        className={styles.faqSection}
        aria-labelledby="faq-heading"
      >
        <h2 id="faq-heading" className={styles.visuallyHidden}>
          Frequently asked questions
        </h2>
        <p className={styles.faqIntro}>{FAQ_INTRO}</p>
        <FaqAccordion items={FAQ_ITEMS} />
      </section>
    </>
  );
}