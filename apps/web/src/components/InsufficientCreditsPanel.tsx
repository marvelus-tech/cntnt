import { Link } from "react-router-dom";
import { useMobileBilling } from "../hooks/useMobileBilling";
import { canShowInAppCheckout } from "../lib/mobileBilling";
import type { InsufficientCreditsError } from "../lib/api/insufficientCredits";
import styles from "./InsufficientCreditsPanel.module.css";

interface InsufficientCreditsPanelProps {
  error: InsufficientCreditsError;
}

function billingHref(buyUrl: string | undefined): string {
  if (buyUrl?.startsWith("/")) return buyUrl;
  return "/settings/billing";
}

export function InsufficientCreditsPanel({ error }: InsufficientCreditsPanelProps) {
  const { policy } = useMobileBilling();
  const showPurchaseCta = canShowInAppCheckout(policy);
  const href = billingHref(error.buyUrl);

  return (
    <div className={styles.panel} role="alert">
      <p className={styles.heading}>Not enough balance</p>
      <p className={styles.message}>{error.apiMessage}</p>
      <dl className={styles.stats}>
        <div>
          <dt>Your balance</dt>
          <dd>{error.balance.toLocaleString("en-AU")}</dd>
        </div>
        <div>
          <dt>Required</dt>
          <dd>{error.required.toLocaleString("en-AU")}</dd>
        </div>
      </dl>
      <p className={styles.hint}>
        Reel packs on Billing cover MP4 exports. Caption-only runs from text files
        draw from the same balance shown in the header.
      </p>
      {showPurchaseCta ? (
        <Link className={styles.primaryCta} to={href}>
          Open Billing
        </Link>
      ) : null}
    </div>
  );
}