import { Link } from "react-router-dom";
import {
  BILLING_SETTINGS_PATH,
  MEDIA_RENDER_CREDITS,
  creditShortfallMessage,
} from "../lib/creditsConfig";
import type { InsufficientCreditsError } from "../lib/api/insufficientCredits";
import styles from "./ReelExportInsufficientCredits.module.css";

interface ReelExportInsufficientCreditsProps {
  balance: number;
  required?: number;
  error?: InsufficientCreditsError | null;
}

function billingHref(buyUrl: string | undefined): string {
  if (buyUrl?.startsWith("/")) return buyUrl;
  return BILLING_SETTINGS_PATH;
}

export function ReelExportInsufficientCredits({
  balance,
  required = MEDIA_RENDER_CREDITS,
  error,
}: ReelExportInsufficientCreditsProps) {
  const href = billingHref(error?.buyUrl);

  const message =
    error?.apiMessage ?? creditShortfallMessage(balance, required);

  return (
    <div className={styles.panel} role="status" aria-live="polite">
      <p className={styles.heading}>Need more credits to export</p>
      <p className={styles.message}>{message}</p>
      <Link className={styles.primaryCta} to={href}>
        Buy credits
      </Link>
    </div>
  );
}