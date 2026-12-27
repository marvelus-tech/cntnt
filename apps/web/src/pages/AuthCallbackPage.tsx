import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { safeReturnPath } from "../lib/safeReturnPath";
import styles from "./AuthCallbackPage.module.css";

/** Legacy SPA path: forwards token exchange to the API cookie handler. */
export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<"pending" | "missing" | "redirecting">(
    "pending",
  );

  useEffect(() => {
    if (!token) {
      setStatus("missing");
      return;
    }
    setStatus("redirecting");
    const apiParams = new URLSearchParams({ token });
    const next = safeReturnPath(params.get("next"));
    if (next) apiParams.set("next", next);
    window.location.replace(`/api/auth/callback?${apiParams.toString()}`);
  }, [params, token]);

  return (
    <section className={styles.card} aria-live="polite">
      <h1 className={styles.title}>Signing you in</h1>
      {status === "pending" || status === "redirecting" ? (
        <p>Checking your link…</p>
      ) : null}
      {status === "missing" ? (
        <p className={styles.warn}>
          This sign-in link is invalid or expired.{" "}
          <Link to="/sign-in">Request a new magic link</Link>.
        </p>
      ) : null}
      <Link to="/generate" className={styles.link}>
        Continue to workspace
      </Link>
    </section>
  );
}