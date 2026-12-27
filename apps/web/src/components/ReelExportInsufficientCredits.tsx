import { Link } from "react-router-dom";
import { useMobileBilling } from "../hooks/useMobileBilling";
import { canShowInAppCheckout } from "../lib/mobileBilling";
import { BILLING_SETTINGS_PATH, reelShortfallMessage } from "../lib/creditsConfig";
import type { InsufficientCreditsError } from "../lib/api/insufficientCredits";
import styles from "./ReelExportInsufficientCredits.module.css";

interface ReelExportInsufficientCreditsProps {
  balanceReels: number;
  requiredReels?: number;
  error?: InsufficientCreditsError | null;
  previewReady?: boolean;
  variant?: "default" | "ready";
}

function billingHref(buyUrl: string | undefined): string {
  if (buyUrl?.startsWith("/")) return buyUrl;
  return BILLING_SETTINGS_PATH;
}

export function ReelExportInsufficientCredits({
  balanceReels,
  requiredReels = 1,
  error,
  previewReady = false,
  variant = "default",
}: ReelExportInsufficientCreditsProps) {
  const { policy } = useMobileBilling();
  const showPurchaseCta = canShowInAppCheckout(policy);
  const href = billingHref(error?.buyUrl);
  const isReady = variant === "ready" || (previewReady && !error);
  const panelClass = isReady ? styles.panelReady : styles.panel;

  const heading = isReady
    ? "Your reel is ready"
    : "Need more reels to export";

  const message = isReady
    ? "Add a reel to download your 1080p MP4. You stay on this page."
    : (error?.apiMessage ??
      reelShortfallMessage(balanceReels, requiredReels));

  return (
    <div className={panelClass} role="status" aria-live="polite">
      <p className={styles.heading}>{heading}</p>
      <p className={styles.message}>{message}</p>
      {variant !== "ready" && showPurchaseCta ? (
        <Link className={styles.primaryCta} to={href}>
          Reel packs on Billing
        </Link>
      ) : null}
    </div>
  );
}