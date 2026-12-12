import { useEffect, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import styles from "./AppShell.module.css";

interface SessionState {
  email?: string;
  loading: boolean;
}

export function AppShell() {
  const [session, setSession] = useState<SessionState>({ loading: true });

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/auth/session", { credentials: "include" });
        const data = (await res.json()) as {
          authenticated?: boolean;
          email?: string;
        };
        setSession({
          loading: false,
          email: data.authenticated ? data.email : undefined,
        });
      } catch {
        setSession({ loading: false });
      }
    })();
  }, []);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link to="/" className={styles.wordmark}>
          Soshl
        </Link>
        <nav className={styles.nav} aria-label="Account">
          <a className={styles.runsLink} href="/#faq">
            FAQ
          </a>
          <Link className={styles.runsLink} to="/runs">
            Your work
          </Link>
          {session.loading ? (
            <span className={styles.signIn}>…</span>
          ) : session.email ? (
            <span className={styles.signedIn} title={session.email}>
              {session.email}
            </span>
          ) : (
            <a className={styles.signIn} href="/api/auth/magic-link">
              Sign in
            </a>
          )}
        </nav>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}