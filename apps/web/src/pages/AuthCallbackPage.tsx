import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import styles from "./AuthCallbackPage.module.css";

/**
 * Placeholder for magic-link callback (?token=…).
 * TODO: exchange token via /api/auth/callback and set HttpOnly session cookie.
 */
export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<"pending" | "stub" | "missing">("pending");

  useEffect(() => {
    if (!token) {
      setStatus("missing");
      return;
    }
    setStatus("stub");
  }, [token]);

  return (
    <section className={styles.card} aria-live="polite">
      <h1 className={styles.title}>Signing you in</h1>
      {status === "pending" && <p>Checking your link…</p>}
      {status === "missing" && (
        <p className={styles.warn}>
          No token on this URL. Use the link from your email once the auth provider is
          wired.
        </p>
      )}
      {status === "stub" && (
        <p>
          Received token <code className={styles.code}>{token?.slice(0, 8)}…</code>.
          Session exchange is not implemented in this scaffold; see{" "}
          <code>DEPLOY.md</code>.
        </p>
      )}
      <Link to="/generate" className={styles.link}>
        Continue to workspace
      </Link>
    </section>
  );
}