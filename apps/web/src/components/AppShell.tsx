import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import styles from "./AppShell.module.css";

interface SessionState {
  email?: string;
  loading: boolean;
}

export function AppShell() {
  const location = useLocation();
  const isHomeHero = location.pathname === "/";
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

  if (isHomeHero) {
    return (
      <div className={styles.shell}>
        <header className={`${styles.header} ${styles.headerHome}`}>
          <nav className={styles.navHomeStart} aria-label="Primary">
            <a className={styles.linkHome} href="/#faq">
              FAQ
            </a>
          </nav>
          <Link to="/" className={styles.wordmarkHome}>
            soshl
          </Link>
          <nav className={styles.navHomeEnd} aria-label="Account">
            {!session.loading && session.email ? (
              <Link className={styles.linkHome} to="/runs">
                Your work
              </Link>
            ) : null}
            {session.loading ? (
              <span className={styles.linkHome}>…</span>
            ) : session.email ? (
              <span className={styles.signedInHome} title={session.email}>
                {session.email}
              </span>
            ) : (
              <a className={styles.linkHome} href="/api/auth/magic-link">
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

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link to="/" className={styles.wordmark}>
          Soshl
        </Link>
        <nav className={styles.nav} aria-label="Account">
          <a className={styles.navLink} href="/#faq">
            FAQ
          </a>
          {!session.loading && session.email ? (
            <Link className={styles.navLink} to="/runs">
              Your work
            </Link>
          ) : null}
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