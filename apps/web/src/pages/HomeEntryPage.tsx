import { Navigate } from "react-router-dom";
import { useAppSession } from "../hooks/useAppSession";
import { isNativeAppShell } from "../lib/native";
import { HomePage } from "./HomePage";
import { NativeWelcomePage } from "./NativeWelcomePage";
import styles from "./NativeWelcomePage.module.css";

/**
 * Web browsers get the full marketing landing. Native shells get a short welcome
 * when signed out, and skip straight to Studio when signed in.
 */
export function HomeEntryPage() {
  const { session } = useAppSession();

  if (!isNativeAppShell()) {
    return <HomePage />;
  }

  if (session.loading) {
    return (
      <div className={styles.boot} role="status" aria-live="polite">
        Loading…
      </div>
    );
  }

  if (session.authenticated) {
    return <Navigate to="/generate" replace />;
  }

  return <NativeWelcomePage />;
}