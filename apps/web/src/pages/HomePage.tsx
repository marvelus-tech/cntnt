import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ContentFan } from "../components/ContentFan";
import { FaqAccordion } from "../components/FaqAccordion";
import { FAQ_INTRO, FAQ_ITEMS } from "../content/faqItems";
import styles from "./HomePage.module.css";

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
  useFaqJsonLd();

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
      <div className={styles.split}>
      <section className={styles.copy} aria-labelledby="home-headline">
        <p className={styles.eyebrow}>Repeatable voice. Less rewrite.</p>
        <h1 id="home-headline" className={styles.title}>
          Consistent Instagram copy from the sources you already have.
        </h1>
        <p className={styles.lead}>
          Drop in notes, briefs, or docs. Set the angle once. Copy the caption,
          then export a Reel when you are ready.
        </p>
        <div className={styles.actions}>
          <Link className={styles.primary} to="/generate">
            Open workspace
          </Link>
          <a className={styles.secondary} href="/api/auth/magic-link">
            Sign in
          </a>
        </div>
      </section>
      <aside className={styles.visual}>
        <ContentFan />
        <blockquote className={styles.proof}>
          <p className={styles.proofCaption}>
            We shipped the bit that actually saves you time: upload a doc, get a
            caption that sounds like you wrote it after reading the doc. No fluff.
          </p>
          <footer className={styles.proofMeta}>
            Sample from Marvelus style pack (offline fixture)
          </footer>
        </blockquote>
      </aside>
      </div>

      <section id="faq" className={styles.faqSection} aria-labelledby="faq-heading">
        <h2 id="faq-heading" className={styles.visuallyHidden}>
          Frequently asked questions
        </h2>
        <p className={styles.faqIntro}>{FAQ_INTRO}</p>
        <FaqAccordion items={FAQ_ITEMS} />
      </section>
    </>
  );
}