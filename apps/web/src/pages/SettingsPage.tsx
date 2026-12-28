import { Link } from "react-router-dom";
import { DeleteAccountPanel } from "../components/DeleteAccountPanel";
import { SignInGate } from "../components/SignInGate";
import { useAppSession } from "../hooks/useAppSession";
import styles from "./SettingsPage.module.css";

export function SettingsPage() {
  const { session } = useAppSession();

  if (session.loading) {
    return (
      <div className={styles.page}>
        <p className={styles.muted}>Loading…</p>
      </div>
    );
  }

  if (!session.authenticated) {
    return (
      <div className={styles.page}>
        <SignInGate
          title="Settings"
          message="Sign in to manage billing and your account."
          returnPath="/settings"
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Settings</h1>
        <p className={styles.sub}>
          Billing, subscriptions, and account options. The iOS and Android apps
          use this same page on r33l.si.
        </p>
      </header>
      <nav className={styles.nav} aria-label="Settings sections">
        <Link className={styles.card} to="/settings/billing">
          <span className={styles.cardTitle}>Billing and reels</span>
          <span className={styles.cardDesc}>
            Buy packs, manage Creator Monthly, and see your reel balance.
          </span>
        </Link>
      </nav>
      <DeleteAccountPanel />
    </div>
  );
}