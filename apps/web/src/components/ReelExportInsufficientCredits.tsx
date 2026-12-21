import { Link } from "react-router-dom";
import { BILLING_SETTINGS_PATH, reelShortfallMessage } from "../lib/creditsConfig";
import type { InsufficientCreditsError } from "../lib/api/insufficientCredits";
import styles from "./ReelExportInsufficientCredits.module.css";

interface ReelExportInsufficientCreditsProps {
  balanceReels: number;
  requiredReels?: number;
  error?: InsufficientCreditsError | null;
}

function billingHref(buyUrl: string | undefined): string {
  if (buyUrl?.startsWith("/")) return buyUrl;
  return BILLING_SETTINGS_PATH;
}

export function ReelExportInsufficientCredits({
  balanceReels,
  requiredReels = 1,
  error,
}: ReelExportInsufficientCreditsProps) {
  const href = billingHref(error?.buyUrl);

  const message =
    error?.apiMessage ?? reelShortfallMessage(balanceReels, requiredReels);

  return (
    <div className={styles.panel} role="status" aria-live="polite">
      <p className={styles.heading}>Need more reels to export</p>
      <p className={styles.message}>{message}</p>
      <Link className={styles.primaryCta} to={href}>
        Reel packs on Billing
      </Link>
    </div>
  );
}