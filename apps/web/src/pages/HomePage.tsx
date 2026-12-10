import { Link } from "react-router-dom";
import { ContentFan } from "../components/ContentFan";
import styles from "./HomePage.module.css";

export function HomePage() {
  return (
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
  );
}