import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { SignInGate } from "../components/SignInGate";
import { useAppSession } from "../hooks/useAppSession";
import {
  fetchBillingBalance,
  startBillingCheckout,
  type BillingSku,
  type LedgerRow,
} from "../lib/api/billingClient";
import {
  STATIC_BILLING_CATALOG,
  type BillingPackCard,
} from "../lib/billingCatalog";
import { ApiResponseError } from "../lib/fetchJson";
import {
  EXPORT_MAX_SECONDS,
  LEGACY_CREDITS_PER_REEL,
  walletReelsFromCredits,
} from "../lib/creditsConfig";
import { useMobileBilling } from "../hooks/useMobileBilling";
import { openExternalUrl } from "../lib/native";
import {
  canShowInAppCheckout,
  canShowManageOnWebAccount,
  MANAGE_ACCOUNT_WEB_URL,
} from "../lib/mobileBilling";
import styles from "./BillingPage.module.css";

const MENU_ROWS = [
  { action: "Browser preview + caption edits", reels: "0" },
  { action: "Reel export up to 30s", reels: "1 reel" },
  { action: `Reel export 31 to ${EXPORT_MAX_SECONDS}s`, reels: "2 reels" },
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

function skuDisplayName(sku: string): string {
  const pack = STATIC_BILLING_CATALOG.packs.find((p) => p.sku === sku);
  if (pack) return pack.name;
  if (sku === "topup_mini") return "Top-up Mini (legacy)";
  if (sku === "topup_boost") return "Top-up Boost (legacy)";
  return sku;
}

function ledgerNote(row: LedgerRow): string | null {
  const meta = row.metadata;
  if (!meta) return null;
  const sku = typeof meta.sku === "string" ? meta.sku : null;
  if (sku) {
    const reels =
      typeof meta.reelsGranted === "number" ? meta.reelsGranted : null;
    const label = skuDisplayName(sku);
    return reels ? `${label} (+${reels} reels)` : label;
  }
  const runId = typeof meta.runId === "string" ? meta.runId : null;
  if (runId) return `Studio project ${runId.slice(0, 8)}…`;
  return null;
}

function ledgerDeltaLabel(row: LedgerRow): string {
  const reels =
    typeof row.metadata?.reelsGranted === "number"
      ? row.metadata.reelsGranted
      : null;
  if (reels && row.deltaCredits > 0) {
  return `+${reels} reel${reels === 1 ? "" : "s"}`;
  }
  const prefix = row.deltaCredits > 0 ? "+" : "";
  return `${prefix}${row.deltaCredits}`;
}

function packButtonLabel(pack: BillingPackCard): string {
  if (pack.checkoutMode === "subscription") {
    return `Subscribe ${pack.priceLabel}`;
  }
  return `Buy ${pack.priceLabel}`;
}

export function BillingPage() {
  const { session } = useAppSession();
  const location = useLocation();
  const navigate = useNavigate();
  const billingReturnPath = `${location.pathname}${location.search}`;
  const [searchParams, setSearchParams] = useSearchParams();
  const checkoutState = searchParams.get("checkout");

  const [balanceReels, setBalanceReels] = useState<number | null>(null);
  const [freeTrialAvailable, setFreeTrialAvailable] = useState(false);
  const [creatorMonthlyActive, setCreatorMonthlyActive] = useState(false);
  const [packs, setPacks] = useState<BillingPackCard[]>(
    STATIC_BILLING_CATALOG.packs,
  );
  const [freeBlurb, setFreeBlurb] = useState(STATIC_BILLING_CATALOG.free.blurb);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState<BillingSku | null>(null);
  const [manageBusy, setManageBusy] = useState(false);
  const { policy: mobileCheckoutPolicy, loading: mobileBillingLoading } =
    useMobileBilling();
  const showStripeCheckout = canShowInAppCheckout(mobileCheckoutPolicy);
  const showManageOnWeb = canShowManageOnWebAccount(mobileCheckoutPolicy);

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
      setBalanceReels(
        typeof data.balanceReels === "number"
          ? data.balanceReels
          : walletReelsFromCredits(data.balance),
      );
      setFreeTrialAvailable(Boolean(data.freeWatermarkedTrialAvailable));
      setCreatorMonthlyActive(Boolean(data.creatorMonthlyActive));
      if (data.catalog?.packs?.length) {
        setPacks(data.catalog.packs as BillingPackCard[]);
        setFreeBlurb(data.catalog.free.blurb);
      }
      setLedger(data.ledger);
    } catch (e) {
      const message =
        e instanceof ApiResponseError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Could not load billing";
      if (message === "Sign in required") {
        setBalanceReels(null);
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

  async function onManageAccountOnWeb() {
    setManageBusy(true);
    setError(null);
    try {
      await openExternalUrl(MANAGE_ACCOUNT_WEB_URL);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not open your account on the web.",
      );
    } finally {
      setManageBusy(false);
    }
  }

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

  const reelsForUi = balanceReels ?? 0;
  const visiblePacks = useMemo(
    () =>
      packs.filter(
        (pack) =>
          !pack.requiresActiveCreatorMonthly || creatorMonthlyActive,
      ),
    [packs, creatorMonthlyActive],
  );

  if (
    auth === "loading" ||
    mobileBillingLoading ||
    (auth === "in" && loading && balanceReels === null && !error)
  ) {
    return (
      <div className={styles.page}>
        <p className={styles.muted}>Loading billing…</p>
      </div>
    );
  }

  if (auth === "out") {
    return (
      <div className={styles.page}>
        <SignInGate
          title="Billing"
          message="Sign in to manage your reels and billing."
          returnPath={billingReturnPath}
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Billing</h1>
        <p className={styles.sub}>
          Reels power clean MP4 exports. Browser previews and caption tweaks stay
          free.{" "}
          <Link to="/settings" className={styles.settingsLink}>
            Account settings
          </Link>{" "}
          includes delete account.
        </p>
      </header>

      {checkoutState === "success" ? (
        <p className={styles.bannerSuccess} role="status">
          Payment received. Your reel balance updates in a moment if it is not visible
          yet.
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

      <section className={styles.balanceCard} aria-labelledby="balance-heading">
        <p id="balance-heading" className={styles.balanceLabel}>
          Reel balance
        </p>
        <p className={styles.balanceValue}>
          {balanceReels !== null ? reelsForUi.toLocaleString("en-AU") : "n/a"}
        </p>
        {showManageOnWeb ? (
          <button
            type="button"
            className={styles.buyBtn}
            disabled={manageBusy}
            onClick={() => void onManageAccountOnWeb()}
          >
            {manageBusy ? "Opening Safari…" : "Manage account on r33l.si"}
          </button>
        ) : null}
        {freeTrialAvailable ? (
          <p className={styles.muted}>{freeBlurb}</p>
        ) : null}
        {creatorMonthlyActive ? (
          <p className={styles.muted}>
            Creator Monthly is active: caption presets and free re-exports apply while
            your subscription stays current.
          </p>
        ) : null}
      </section>

      {showStripeCheckout ? (
        <>
          <section aria-labelledby="free-heading">
            <h2 id="free-heading" className={styles.sectionTitle}>
              Free
            </h2>
            <article className={styles.packCard}>
              <h3 className={styles.packName}>Starter</h3>
              <p className={styles.packMeta}>$0</p>
              <p className={styles.muted}>{freeBlurb}</p>
            </article>
          </section>

          <section aria-labelledby="packs-heading">
            <h2 id="packs-heading" className={styles.sectionTitle}>
              Reel packs
            </h2>
            <div className={styles.packGrid}>
              {visiblePacks.map((pack) => {
                const disabled =
                  checkoutBusy !== null ||
                  (pack.requiresActiveCreatorMonthly && !creatorMonthlyActive);
                return (
                  <article key={pack.sku} className={styles.packCard}>
                    <h3 className={styles.packName}>{pack.name}</h3>
                    <p className={styles.packMeta}>
                      {pack.priceLabel}
                      {pack.reelsGranted > 0
                        ? ` · ${pack.reelsGranted} reels`
                        : ""}
                      {pack.maxCleanExportSec
                        ? ` · up to ${pack.maxCleanExportSec}s`
                        : ""}
                    </p>
                    <p className={styles.muted}>{pack.blurb}</p>
                    <button
                      type="button"
                      className={styles.buyBtn}
                      disabled={disabled}
                      onClick={() => void onBuy(pack.sku)}
                    >
                      {checkoutBusy === pack.sku
                        ? "Opening checkout…"
                        : packButtonLabel(pack)}
                    </button>
                  </article>
                );
              })}
            </div>
            {!creatorMonthlyActive ? (
              <p className={styles.muted}>
                Creator Top-Up unlocks after you subscribe to Creator Monthly.
              </p>
            ) : null}
          </section>
        </>
      ) : null}

      <section aria-labelledby="menu-heading">
        <h2 id="menu-heading" className={styles.sectionTitle}>
          What uses reels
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
          <p className={styles.muted}>
            No purchases or exports recorded yet.
          </p>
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
                    row.deltaCredits >= 0
                      ? styles.deltaPositive
                      : styles.deltaNegative;
                  const balanceReelsAfter =
                    row.deltaCredits !== 0
                      ? Math.floor(row.balanceAfter / LEGACY_CREDITS_PER_REEL)
                      : null;
                  return (
                    <tr key={row.id}>
                      <td>{formatWhen(row.createdAt)}</td>
                      <td>{kindLabel(row.kind)}</td>
                      <td className={deltaClass}>{ledgerDeltaLabel(row)}</td>
                      <td>
                        {balanceReelsAfter !== null
                          ? `${balanceReelsAfter} reels`
                          : row.balanceAfter}
                      </td>
                      <td className={styles.muted}>
                        {note}
                        {row.kind === "spend" && note?.startsWith("Studio project") ? (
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