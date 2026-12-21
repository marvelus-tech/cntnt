import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAppSession } from "../hooks/useAppSession";
import {
  fetchBillingBalance,
  startBillingCheckout,
  type BillingSku,
  type LedgerRow,
} from "../lib/api/billingClient";
import { ApiResponseError } from "../lib/fetchJson";
import {
  CREDITS_PER_STUDIO_GENERATE,
  EXPORT_MAX_SECONDS,
  reelBalanceState,
  walletReelsFromCredits,
} from "../lib/creditsConfig";
import styles from "./BillingPage.module.css";

const PACKS: { sku: BillingSku; name: string; price: string; credits: number }[] = [
  { sku: "topup_mini", name: "Top-up Mini", price: "$5", credits: 100 },
  { sku: "topup_boost", name: "Top-up Boost", price: "$15", credits: 350 },
];

const MENU_ROWS = [
  { action: "Browser preview + caption edits", reels: "0" },
  { action: `Reel export up to 30s`, reels: "1 reel" },
  { action: `Reel export 31–${EXPORT_MAX_SECONDS}s`, reels: "2 reels" },
  { action: "First export (watermarked, up to 30s)", reels: "Free trial" },
];

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-AU", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Australia/Melbourne",
    });
  } catch {
    return iso;
  }
}

function kindLabel(kind: string): string {
  switch (kind) {
    case "purchase":
      return "Purchase";
    case "grant":
      return "Grant";
    case "spend":
      return "Spend";
    case "refund":
      return "Refund";
    case "adjustment":
      return "Adjustment";
    default:
      return kind;
  }
}

function ledgerNote(row: LedgerRow): string | null {
  const meta = row.metadata;
  if (!meta) return null;
  const sku = typeof meta.sku === "string" ? meta.sku : null;
  if (sku === "topup_mini") return "Top-up Mini";
  if (sku === "topup_boost") return "Top-up Boost";
  const runId = typeof meta.runId === "string" ? meta.runId : null;
  if (runId) return `Run ${runId.slice(0, 8)}…`;
  return null;
}

export function BillingPage() {
  const { session } = useAppSession();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const checkoutState = searchParams.get("checkout");

  const [balance, setBalance] = useState<number | null>(null);
  const [balanceReels, setBalanceReels] = useState<number | null>(null);
  const [freeTrialAvailable, setFreeTrialAvailable] = useState(false);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState<BillingSku | null>(null);

  const auth: "loading" | "in" | "out" = session.loading
    ? "loading"
    : session.authenticated
      ? "in"
      : "out";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBillingBalance();
      setBalance(data.balance);
      setBalanceReels(
        typeof data.balanceReels === "number"
          ? data.balanceReels
          : walletReelsFromCredits(data.balance),
      );
      setFreeTrialAvailable(Boolean(data.freeWatermarkedTrialAvailable));
      setLedger(data.ledger);
    } catch (e) {
      const message =
        e instanceof ApiResponseError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Could not load billing";
      if (message === "Sign in required") {
        setBalance(null);
        setLedger([]);
        return;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (auth !== "in") {
      setLoading(false);
      return;
    }
    void load();
  }, [auth, load]);

  useEffect(() => {
    if (checkoutState !== "success" || auth !== "in") return;
    void load();
    const next = new URLSearchParams(searchParams);
    next.delete("checkout");
    setSearchParams(next, { replace: true });
  }, [checkoutState, auth, load, searchParams, setSearchParams]);

  async function onBuy(sku: BillingSku) {
    setCheckoutBusy(sku);
    setError(null);
    try {
      const url = await startBillingCheckout(sku);
      window.location.assign(url);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Checkout did not start. Try again.",
      );
      setCheckoutBusy(null);
    }
  }

  if (auth === "loading" || (auth === "in" && loading && balance === null && !error)) {
    return (
      <div className={styles.page}>
        <p className={styles.muted}>Loading billing…</p>
      </div>
    );
  }

  const reelsForUi =
    balanceReels ??
    (balance !== null ? walletReelsFromCredits(balance) : 0);
  const balanceUiState =
    balanceReels !== null || balance !== null
      ? reelBalanceState(reelsForUi)
      : "ok";
  const needsTopUp =
    balance !== null &&
    (balanceUiState === "empty" || balanceUiState === "low");

  if (auth === "out") {
    return (
      <div className={styles.page}>
        <div className={styles.signInCard}>
          <h1 className={styles.title}>Billing</h1>
          <p className={styles.sub}>Sign in to view credits and buy top-ups.</p>
          <Link className={styles.signInLink} to="/sign-in">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Billing</h1>
        <p className={styles.sub}>
          Credits power Studio runs and reel exports. Top-ups last 12 months; subscription
          grants (coming soon) reset each month.
        </p>
      </header>

      {checkoutState === "success" ? (
        <p className={styles.bannerSuccess} role="status">
          Payment received. Your balance updates in a moment if credits are not visible yet.
        </p>
      ) : null}
      {checkoutState === "cancel" ? (
        <p className={styles.bannerCancel} role="status">
          Checkout canceled. No charge was made.
        </p>
      ) : null}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {needsTopUp ? (
        <section className={styles.emptyState} aria-labelledby="topup-heading">
          <h2 id="topup-heading" className={styles.emptyTitle}>
            {balanceUiState === "empty"
              ? "You are out of reels"
              : "Balance is too low to export"}
          </h2>
          <p className={styles.emptyLead}>
            {balanceUiState === "empty"
              ? "Add a reel pack to export clean MP4s from Studio. Browser previews stay free."
              : `You have ${reelsForUi.toLocaleString("en-AU")} reels. Most exports need 1 or 2 reels.`}
          </p>
          <button
            type="button"
            className={styles.emptyPrimaryBtn}
            disabled={checkoutBusy !== null}
            onClick={() => void onBuy("topup_mini")}
          >
            {checkoutBusy === "topup_mini" ? "Opening checkout…" : "Add credits ($5 pack)"}
          </button>
          <p className={styles.emptySecondary}>
            Caption + reel plan costs {CREDITS_PER_STUDIO_GENERATE} credits per run. Reel
            exports cost more; see the menu below.
          </p>
        </section>
      ) : null}

      <section className={styles.balanceCard} aria-labelledby="balance-heading">
        <p id="balance-heading" className={styles.balanceLabel}>
          Reel balance
        </p>
        <p className={styles.balanceValue}>
          {balanceReels !== null || balance !== null
            ? reelsForUi.toLocaleString("en-AU")
            : "—"}
        </p>
        {freeTrialAvailable ? (
          <p className={styles.muted}>
            Free trial: one watermarked export up to 30s (previews unlimited).
          </p>
        ) : null}
        {balance !== null ? (
          <p className={styles.muted}>
            Studio captions still use {CREDITS_PER_STUDIO_GENERATE} credits per run until
            hybrid packs land in PR2.
          </p>
        ) : null}
      </section>

      <section aria-labelledby="packs-heading">
        <h2 id="packs-heading" className={styles.sectionTitle}>
          Buy credits
        </h2>
        <div className={styles.packGrid}>
          {PACKS.map((pack) => (
            <article key={pack.sku} className={styles.packCard}>
              <h3 className={styles.packName}>{pack.name}</h3>
              <p className={styles.packMeta}>
                {pack.price} · {pack.credits} credits
              </p>
              <button
                type="button"
                className={styles.buyBtn}
                disabled={checkoutBusy !== null}
                onClick={() => void onBuy(pack.sku)}
              >
                {checkoutBusy === pack.sku ? "Opening checkout…" : `Buy ${pack.credits} credits`}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="menu-heading">
        <h2 id="menu-heading" className={styles.sectionTitle}>
          Export metering (Studio)
        </h2>
        <table className={styles.menuTable}>
          <thead>
            <tr>
              <th scope="col">Action</th>
              <th scope="col">Reels</th>
            </tr>
          </thead>
          <tbody>
            {MENU_ROWS.map((row) => (
              <tr key={row.action}>
                <td>{row.action}</td>
                <td>{row.reels}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="ledger-heading">
        <h2 id="ledger-heading" className={styles.sectionTitle}>
          Recent activity
        </h2>
        {ledger.length === 0 ? (
          <p className={styles.muted}>No ledger entries yet.</p>
        ) : (
          <div className={styles.ledgerWrap}>
            <table className={styles.ledgerTable}>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Type</th>
                  <th scope="col">Change</th>
                  <th scope="col">Balance</th>
                  <th scope="col">Detail</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) => {
                  const note = ledgerNote(row);
                  const deltaClass =
                    row.deltaCredits >= 0 ? styles.deltaPositive : styles.deltaNegative;
                  const deltaPrefix = row.deltaCredits > 0 ? "+" : "";
                  return (
                    <tr key={row.id}>
                      <td>{formatWhen(row.createdAt)}</td>
                      <td>{kindLabel(row.kind)}</td>
                      <td className={deltaClass}>
                        {deltaPrefix}
                        {row.deltaCredits}
                      </td>
                      <td>{row.balanceAfter}</td>
                      <td className={styles.muted}>
                        {note}
                        {row.kind === "spend" && note?.startsWith("Run") ? (
                          <>
                            {" · "}
                            <Link to="/runs">Your work</Link>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className={styles.muted}>
        <button
          type="button"
          className={styles.buyBtn}
          style={{ marginTop: "1.5rem" }}
          onClick={() => navigate("/generate")}
        >
          Back to Studio
        </button>
      </p>
    </div>
  );
}