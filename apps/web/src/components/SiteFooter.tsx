import { Link, useLocation } from "react-router-dom";
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import { useFeedback } from "../context/FeedbackContext";
import { StoreBadges } from "./StoreBadges";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  const year = new Date().getFullYear();
  const { openFeedback } = useFeedback();
  const { pathname } = useLocation();
  const showFooterBadges = pathname !== "/";

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        {showFooterBadges ? (
          <StoreBadges size="sm" className={styles.storeBadges} />
        ) : null}
        <nav className={styles.nav} aria-label="Footer">
          <Link className={styles.link} to="/privacy">
            Privacy
          </Link>
          <Link className={styles.link} to="/terms">
            Terms
          </Link>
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