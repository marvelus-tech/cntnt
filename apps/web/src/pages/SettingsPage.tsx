import { Navigate } from "react-router-dom";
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
          message="Sign in to manage your reels and billing."
          returnPath="/settings"
        />
      </div>
    );
  }

  return <Navigate to="/settings/billing" replace />;
}