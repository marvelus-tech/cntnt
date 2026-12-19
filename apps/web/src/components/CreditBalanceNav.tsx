import { Coins } from "lucide-react";
import { Link } from "react-router-dom";
import {
  CREDITS_PER_STUDIO_GENERATE,
  creditBalanceState,
} from "../lib/creditsConfig";
import styles from "./CreditBalanceNav.module.css";

type NavVariant = "home" | "default";

interface CreditBalanceNavProps {
  balance: number;
  variant: NavVariant;
}

export function CreditBalanceNav({ balance, variant }: CreditBalanceNavProps) {
  const state = creditBalanceState(balance);
  const formatted = balance.toLocaleString("en-AU");
  const isHome = variant === "home";

  const linkClass = [
    isHome ? styles.linkHome : styles.navLink,
    state === "low" ? styles.low : "",
    state === "empty" ? styles.empty : "",
  ]
    .filter(Boolean)
    .join(" ");

  const showCta = state === "low" || state === "empty";

  return (
    <Link
      className={linkClass}
      to="/settings/billing"
      aria-label={
        state === "empty"
          ? `No credits left. Add credits on Billing.`
          : state === "low"
            ? `${formatted} credits, below ${CREDITS_PER_STUDIO_GENERATE} needed for Studio. Add credits.`
            : `${formatted} credits. Open Billing.`
      }
    >
      <span className={styles.balance}>
        <span className={styles.amount}>{formatted}</span>
        <span className={styles.coinStack} aria-hidden="true">
          <Coins className={styles.coinRear} size={14} strokeWidth={2} />
          <Coins className={styles.coinFront} size={14} strokeWidth={2} />
        </span>
      </span>
      {showCta ? (
        <span className={styles.cta}> · Add credits</span>
      ) : null}
    </Link>
  );
}