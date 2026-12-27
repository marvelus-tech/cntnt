import { Film } from "lucide-react";
import { Link } from "react-router-dom";
import { useMobileBilling } from "../hooks/useMobileBilling";
import { canShowInAppCheckout } from "../lib/mobileBilling";
import { reelBalanceState } from "../lib/creditsConfig";
import styles from "./CreditBalanceNav.module.css";

type NavVariant = "home" | "default";

interface CreditBalanceNavProps {
  balance: number;
  balanceReels?: number | null;
  variant: NavVariant;
  billingAdmin?: boolean;
}

export function CreditBalanceNav({
  balance,
  balanceReels,
  variant,
  billingAdmin = false,
}: CreditBalanceNavProps) {
  const reels =
    typeof balanceReels === "number"
      ? balanceReels
      : Math.floor(balance / 35);
  const state = reelBalanceState(reels);
  const formatted = reels.toLocaleString("en-AU");
  const isHome = variant === "home";

  const linkClass = [
    isHome ? styles.linkHome : styles.navLink,
    state === "low" ? styles.low : "",
    state === "empty" ? styles.empty : "",
  ]
    .filter(Boolean)
    .join(" ");

  const { policy } = useMobileBilling();
  const showCta =
    canShowInAppCheckout(policy) &&
    !billingAdmin &&
    (state === "low" || state === "empty");

  return (
    <Link
      className={linkClass}
      to="/settings/billing"
      aria-label={
        state === "empty"
          ? `No reels left. Open Billing.`
          : state === "low"
            ? `${formatted} reels remaining. Open Billing.`
            : `${formatted} reels. Open Billing.`
      }
    >
      <span className={styles.balance}>
        <span className={styles.amount}>{formatted}</span>
        <span className={styles.coinStack} aria-hidden="true">
          <Film className={styles.coinRear} size={14} strokeWidth={2} />
          <Film className={styles.coinFront} size={14} strokeWidth={2} />
        </span>
      </span>
      {showCta ? <span className={styles.cta}> · Get reels</span> : null}
    </Link>
  );
}