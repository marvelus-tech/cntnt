import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAppSession } from "../hooks/useAppSession";
import { safeReturnPath } from "../lib/safeReturnPath";
import styles from "./SignInPage.module.css";

type SubmitState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "sent"; previewLink?: string }
  | { kind: "error"; message: string };

export function SignInPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<SubmitState>({ kind: "idle" });
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { session } = useAppSession();
  const nextPath = useMemo(
    () => safeReturnPath(searchParams.get("next")),
    [searchParams],
  );

  useEffect(() => {
    if (session.loading || !session.authenticated) return;
    navigate(nextPath ?? "/generate", { replace: true });
  }, [navigate, nextPath, session.authenticated, session.loading]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed.includes("@")) {
      setState({ kind: "error", message: "Enter a valid email address." });
      return;
    }

    setState({ kind: "submitting" });
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmed,
          ...(nextPath ? { returnTo: nextPath } : {}),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        previewLink?: string;
      };
      if (!res.ok) {
        setState({
          kind: "error",
          message: data.error ?? "Could not send magic link.",
        });
        return;
      }
      setState({
        kind: "sent",
        previewLink:
          typeof data.previewLink === "string" ? data.previewLink : undefined,
      });
    } catch {
      setState({
        kind: "error",
        message: "Network error. Try again in a moment.",
      });
    }
  }

  return (
    <section className={styles.card}>
      <h1 className={styles.title}>Sign in</h1>
      <p className={styles.lead}>
        We email you a one-time link. No password to remember.
      </p>

      {state.kind === "sent" ? (
        <div className={styles.success} aria-live="polite">
          <p>Check your inbox for the sign-in link.</p>
          {state.previewLink ? (
            <p className={styles.devHint}>
              Development preview:{" "}
              <a className={styles.previewLink} href={state.previewLink}>
                open magic link
              </a>
            </p>
          ) : null}
        </div>
      ) : (
        <form className={styles.form} onSubmit={(e) => void onSubmit(e)}>
          <label className={styles.label} htmlFor="sign-in-email">
            Email
          </label>
          <input
            id="sign-in-email"
            className={styles.input}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={state.kind === "submitting"}
          />
          {state.kind === "error" ? (
            <p className={styles.error} role="alert">
              {state.message}
            </p>
          ) : null}
          <button
            type="submit"
            className={styles.submit}
            disabled={state.kind === "submitting"}
          >
            {state.kind === "submitting" ? "Sending…" : "Email me a link"}
          </button>
        </form>
      )}

      <Link to="/" className={styles.back}>
        Back to home
      </Link>
    </section>
  );
}