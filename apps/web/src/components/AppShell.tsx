import { Folder } from "lucide-react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useAppSession } from "../hooks/useAppSession";
import { isNativeAppShell } from "../lib/native";
import { useCreditBalance } from "../hooks/useCreditBalance";
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import styles from "./AppShell.module.css";
import { CreditBalanceNav } from "./CreditBalanceNav";
import { ProfileMenu } from "./ProfileMenu";
import { FeedbackProvider } from "../context/FeedbackContext";
import { SiteFooter } from "./SiteFooter";

type NavVariant = "home" | "default";

interface AccountNavProps {
  variant: NavVariant;
  email?: string;
  loading: boolean;
  authenticated: boolean;
  creditBalance: number | null;
  balanceReels: number | null;
  billingAdmin?: boolean;
  onSignOut: () => void;
}

/** Single auth-aware block: never show Your work and Sign in together. */
function AccountNav({
  variant,
  email,
  loading,
  authenticated,
  creditBalance,
  balanceReels,
  billingAdmin = false,
  onSignOut,
}: AccountNavProps) {
  const isHome = variant === "home";
  const linkClass = isHome ? styles.linkHome : styles.navLink;

  if (loading) {
    return <span className={linkClass}>…</span>;
  }

  if (authenticated && email) {
    return (
      <>
        <Link
          className={`${linkClass} ${styles.workLink}`}
          to="/runs"
          aria-label="Your work"
          title="Your work"
        >
          <Folder size={18} strokeWidth={2} aria-hidden />
        </Link>
        {creditBalance !== null ? (
          <CreditBalanceNav
            balance={creditBalance}
            balanceReels={balanceReels}
            variant={variant}
            billingAdmin={billingAdmin}
          />
        ) : null}
        <ProfileMenu email={email} onSignOut={onSignOut} variant={variant} />
      </>
    );
  }

  if (authenticated) {
    return (
      <ProfileMenu
        email="Signed in"
        onSignOut={onSignOut}
        variant={variant}
      />
    );
  }

  return (
    <Link className={linkClass} to="/sign-in">
      Sign in
    </Link>
  );
}

export function AppShell() {
  const location = useLocation();
  const { session, signOut } = useAppSession();
  const isHomeHero = location.pathname === "/";
  const isNativeWelcome =
    isHomeHero && isNativeAppShell() && !session.authenticated && !session.loading;
  const { balance: creditBalance, balanceReels, billingAdmin } = useCreditBalance(
    session.authenticated,
    session.loading,
  );

  const handleSignOut = () => {
    void signOut();
  };

  return (
    <FeedbackProvider>
    <div
      className={styles.shell}
      data-native-scroll-root={isNativeAppShell() ? "true" : undefined}
    >
      {isHomeHero ? (
        <header className={`${styles.header} ${styles.headerHome}`}>
          <div className={styles.navHomeStart} aria-hidden="true" />
          <Link to="/" className={styles.wordmarkHome}>
            {PRODUCT_DISPLAY_NAME}
          </Link>
          <nav className={styles.navHomeEnd} aria-label="Account">
            <AccountNav
              variant="home"
              email={session.email}
              loading={session.loading}
              authenticated={session.authenticated}
              creditBalance={creditBalance}
              balanceReels={balanceReels}
              billingAdmin={billingAdmin}
              onSignOut={handleSignOut}
            />
          </nav>
        </header>
      ) : (
        <header className={styles.header}>
          <Link to="/" className={styles.wordmark}>
            {PRODUCT_DISPLAY_NAME}
          </Link>
          <nav className={styles.nav} aria-label="Account">
            <AccountNav
              variant="default"
              email={session.email}
              loading={session.loading}
              authenticated={session.authenticated}
              creditBalance={creditBalance}
              balanceReels={balanceReels}
              billingAdmin={billingAdmin}
              onSignOut={handleSignOut}
            />
          </nav>
        </header>
      )}
      <main className={styles.main}>
        <Outlet />
      </main>
      {isNativeWelcome ? null : <SiteFooter />}
    </div>
    </FeedbackProvider>
  );
}