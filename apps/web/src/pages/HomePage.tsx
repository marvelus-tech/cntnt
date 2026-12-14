import { useEffect, useState, type CSSProperties } from "react";
import { Link, useLocation } from "react-router-dom";
import { FaqAccordion } from "../components/FaqAccordion";
import { FAQ_INTRO, FAQ_ITEMS } from "../content/faqItems";
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import styles from "./HomePage.module.css";

const PHONE_BEAT_MS = 4_500;

type PhoneBeat = {
  id: string;
  topLabel: string;
  liveRecording: boolean;
  centerLabel: string;
  kicker: string;
  title: string;
  meta: string;
};

const PHONE_BEATS: PhoneBeat[] = [
  {
    id: "recording",
    topLabel: "Recording",
    liveRecording: true,
    centerLabel: "Your take",
    kicker: "Scene 1 · Hook",
    title: "Talk to camera",
    meta: "Or capture a quick voice note",
  },
  {
    id: "upload",
    topLabel: "Upload",
    liveRecording: false,
    centerLabel: "Clips + stills",
    kicker: "Sources",
    title: "B-roll and images",
    meta: "Add voiceover or a soundtrack",
  },
  {
    id: "styling",
    topLabel: "Editing",
    liveRecording: false,
    centerLabel: "Your brief",
    kicker: "Auto edit",
    title: "Cuts and pacing",
    meta: "Captions match your voice",
  },
  {
    id: "ready",
    topLabel: "Preview",
    liveRecording: false,
    centerLabel: "Your take",
    kicker: "Scene 2 · Hook",
    title: "Styled reel ready",
    meta: "Captions on · Export when you are happy",
  },
  {
    id: "export",
    topLabel: "Export",
    liveRecording: false,
    centerLabel: "Instagram Reels",
    kicker: "Ship it",
    title: "Video ready",
    meta: "Post or schedule from your camera roll",
  },
];

/** Random hero pool (client-picked on mount to avoid hydration mismatch). */
const HERO_IMAGE_POOL = ["coral", "b", "emerald"] as const;

type HeroPoolId = (typeof HERO_IMAGE_POOL)[number];

function heroSrcFor(id: HeroPoolId): string {
  return `/hero/soshl-hero-${id}.webp`;
}

function formatRecordingTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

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

function usePhoneBeatIndex(beatCount: number, intervalMs: number, paused: boolean) {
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

function useRecordingTimer(active: boolean, reducedMotion: boolean): number {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!active) {
      setSeconds(0);
      return;
    }
    if (reducedMotion) {
      setSeconds(0);
      return;
    }
    const timerId = window.setInterval(() => {
      setSeconds((current) => current + 1);
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [active, reducedMotion]);

  return seconds;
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

export function HomePage() {
  const location = useLocation();
  const [heroSrc, setHeroSrc] = useState<string | null>(null);
  const [heroVariant, setHeroVariant] = useState<HeroPoolId | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const phoneBeatIndex = usePhoneBeatIndex(
    PHONE_BEATS.length,
    PHONE_BEAT_MS,
    prefersReducedMotion,
  );
  const phoneBeat: PhoneBeat = PHONE_BEATS[phoneBeatIndex] ?? PHONE_BEATS[0]!;
  const recordingSeconds = useRecordingTimer(
    phoneBeat.liveRecording,
    prefersReducedMotion,
  );
  useFaqJsonLd();

  useEffect(() => {
    const variant =
      HERO_IMAGE_POOL[Math.floor(Math.random() * HERO_IMAGE_POOL.length)] ??
      HERO_IMAGE_POOL[0];
    setHeroVariant(variant);
    setHeroSrc(heroSrcFor(variant));
  }, []);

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

  return (
    <>
      <section
        className={styles.hero}
        data-hero={heroVariant ?? undefined}
        aria-labelledby="home-headline"
      >
        <div className={styles.heroBackdrop}>
          {heroSrc ? (
            <img
              className={styles.heroPhoto}
              src={heroSrc}
              alt="Creator filming a short video on her phone against a vivid blue sky"
              width={1280}
              height={720}
              fetchPriority="high"
              decoding="async"
            />
          ) : (
            <div className={styles.heroPhotoPlaceholder} />
          )}
          <div className={styles.heroScrim} aria-hidden="true" />
        </div>

        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <h1 id="home-headline" className={styles.heroTitle}>
              Drop your media. Get a postable social video.
            </h1>
            <p className={styles.heroLead}>
              Bring clips, stills, voiceover, or soundtrack, plus a short brief.
              {PRODUCT_DISPLAY_NAME} edits and captions a reel you can preview and export.
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.heroCta} to="/generate">
                Open workspace
              </Link>
            </div>
          </div>

          <div className={styles.heroStage} aria-hidden="true">
            <div className={styles.heroPhoneScene}>
              <div className={styles.phoneFrame}>
                <div className={styles.phoneScreen} aria-hidden="true">
                  {heroSrc ? (
                    <img
                      className={styles.heroPhoneScreenPhoto}
                      src={heroSrc}
                      alt=""
                      width={1280}
                      height={720}
                      decoding="async"
                    />
                  ) : (
                    <div className={styles.heroPhoneScreenPlaceholder} />
                  )}
                </div>
                <div className={styles.phoneInner}>
                  <div className={styles.phoneTopBar}>
                  {phoneBeat.liveRecording ? (
                    <>
                      <span
                        className={`${styles.recordingDot} ${
                          prefersReducedMotion ? "" : styles.recordingDotLive
                        }`}
                      />
                      <span
                        className={`${styles.recordingLabel} ${
                          prefersReducedMotion ? "" : styles.recordingLabelShimmer
                        }`}
                      >
                        {phoneBeat.topLabel}
                      </span>
                      <span className={styles.recordingTime}>
                        {formatRecordingTime(recordingSeconds)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className={styles.statusDot} />
                      <span className={styles.statusLabel}>{phoneBeat.topLabel}</span>
                    </>
                  )}
                </div>
                <p
                  key={`center-${phoneBeat.id}`}
                  className={styles.phoneCreatorName}
                >
                  {phoneBeat.centerLabel}
                </p>
                <div className={styles.phoneTimeline}>
                  {PHONE_BEATS.map((beat, segmentIndex) => {
                    let segmentClass = styles.timelineClipMuted;
                    if (segmentIndex < phoneBeatIndex) {
                      segmentClass = styles.timelineClip;
                    } else if (segmentIndex === phoneBeatIndex) {
                      segmentClass = prefersReducedMotion
                        ? styles.timelineClip
                        : styles.timelineClipActive;
                    }
                    return (
                      <span
                        key={beat.id}
                        className={segmentClass}
                        style={
                          segmentIndex === phoneBeatIndex && !prefersReducedMotion
                            ? ({ "--beat-ms": `${PHONE_BEAT_MS}ms` } as CSSProperties)
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
                <div
                  key={`glass-${phoneBeat.id}`}
                  className={`${styles.phoneGlass} ${
                    prefersReducedMotion ? "" : styles.phoneGlassEnter
                  }`}
                >
                  <p className={styles.glassKicker}>{phoneBeat.kicker}</p>
                  <p className={styles.glassTitle}>{phoneBeat.title}</p>
                  <p className={styles.glassMeta}>{phoneBeat.meta}</p>
                </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <footer className={styles.heroFoot}>
          <div className={styles.heroProof}>
            <div className={styles.proofRow}>
              <span className={styles.stars} aria-hidden="true">
                ★★★★★
              </span>
              <span className={styles.proofLine}>5.0 · Product Hunt</span>
            </div>
            <div className={styles.proofRow}>
              <span className={styles.stars} aria-hidden="true">
                ★★★★★
              </span>
              <span className={styles.proofLine}>4.9 · Early access</span>
            </div>
          </div>
          <p className={styles.heroSocial}>
            10k+ creators ship Reels weekly with {PRODUCT_DISPLAY_NAME}
          </p>
        </footer>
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
              {heroSrc ? (
                <img
                  className={styles.workflowImage}
                  src={heroSrc}
                  alt="Creator reviewing a styled reel preview on her phone"
                  width={320}
                  height={420}
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <div className={styles.workflowImagePlaceholder} />
              )}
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