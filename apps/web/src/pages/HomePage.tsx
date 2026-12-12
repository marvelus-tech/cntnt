import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FaqAccordion } from "../components/FaqAccordion";
import { FAQ_INTRO, FAQ_ITEMS } from "../content/faqItems";
import styles from "./HomePage.module.css";

/** Random hero pool (client-picked on mount to avoid hydration mismatch). */
const HERO_IMAGE_POOL = ["coral", "b", "emerald"] as const;

type HeroPoolId = (typeof HERO_IMAGE_POOL)[number];

function heroSrcFor(id: HeroPoolId): string {
  return `/hero/soshl-hero-${id}.webp`;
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
  useFaqJsonLd();

  useEffect(() => {
    const variant =
      HERO_IMAGE_POOL[Math.floor(Math.random() * HERO_IMAGE_POOL.length)] ??
      HERO_IMAGE_POOL[0];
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
      <section className={styles.hero} aria-labelledby="home-headline">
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
              Soshl edits and captions a reel you can preview and export.
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.heroCta} to="/generate">
                Open workspace
              </Link>
            </div>
          </div>

          <div className={styles.heroStage} aria-hidden="true">
            <div className={styles.phoneFrame}>
              <div className={styles.phoneInner}>
                <div className={styles.phoneTopBar}>
                  <span className={styles.recordingDot} />
                  <span className={styles.recordingLabel}>Recording</span>
                  <span className={styles.recordingTime}>00:12</span>
                </div>
                <p className={styles.phoneCreatorName}>Your take</p>
                <div className={styles.phoneTimeline}>
                  <span className={styles.timelineClip} />
                  <span className={styles.timelineClip} />
                  <span className={styles.timelineClip} />
                  <span className={styles.timelineClipMuted} />
                </div>
                <div className={styles.phoneGlass}>
                  <p className={styles.glassKicker}>Scene 2 · Hook</p>
                  <p className={styles.glassTitle}>Styled reel ready</p>
                  <p className={styles.glassMeta}>
                    Captions on · Export when you are happy
                  </p>
                </div>
              </div>
            </div>
          </div>

          <aside className={styles.heroAside}>
            <p className={styles.asideLead}>
              Drop launch-week b-roll and a voice track. Walk away with a
              captioned reel that still sounds like you, not a template farm.
            </p>
            <div className={styles.asideThumb}>
              {heroSrc ? (
                <img
                  className={styles.thumbImage}
                  src={heroSrc}
                  alt=""
                  width={88}
                  height={120}
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <div className={styles.thumbPlaceholder} />
              )}
            </div>
            <Link className={styles.asideLink} to="/generate">
              See the workflow
            </Link>
          </aside>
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
            10k+ creators ship Reels weekly with Soshl
          </p>
        </footer>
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