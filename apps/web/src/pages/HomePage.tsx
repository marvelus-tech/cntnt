import { Link } from "react-router-dom";
import styles from "./HomePage.module.css";

export function HomePage() {
  return (
    <section className={styles.hero}>
      <p className={styles.eyebrow}>Source in, caption out</p>
      <h1 className={styles.title}>Turn briefs and docs into Instagram-ready copy</h1>
      <p className={styles.lead}>
        Upload text sources, add a short brief, and generate a caption grounded in your
        material. Magic-link sign-in and Dropbox linking are stubbed for deploy.
      </p>
      <div className={styles.actions}>
        <Link className={styles.primary} to="/generate">
          Open workspace
        </Link>
        <a className={styles.secondary} href="/api/auth/magic-link">
          Request sign-in link (API stub)
        </a>
      </div>
    </section>
  );
}
