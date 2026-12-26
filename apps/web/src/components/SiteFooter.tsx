import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import { useFeedback } from "../context/FeedbackContext";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  const year = new Date().getFullYear();
  const { openFeedback } = useFeedback();

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <nav className={styles.nav} aria-label="Footer">
          <a className={styles.link} href="/#faq">
            FAQ
          </a>
          <button
            type="button"
            className={styles.feedbackLink}
            onClick={openFeedback}
          >
            Feedback
          </button>
        </nav>
        <p className={styles.copy}>
          © {year} {PRODUCT_DISPLAY_NAME}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}