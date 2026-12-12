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

  return (
    <div
      className={`${styles.shell} ${isHomeHero ? styles.shellHome : ""}`}
    >
      <header
        className={`${styles.header} ${isHomeHero ? styles.headerHome : ""}`}
      >
        <Link
          to="/"
          className={`${styles.wordmark} ${isHomeHero ? styles.wordmarkHome : ""}`}
        >
          {isHomeHero ? "soshl" : "cntnt"}
        </Link>
        <nav className={styles.nav} aria-label="Account">
          <a
            className={`${styles.runsLink} ${isHomeHero ? styles.linkHome : ""}`}
            href="/#faq"
          >
            FAQ
          </a>
          <Link
            className={`${styles.runsLink} ${isHomeHero ? styles.linkHome : ""}`}
            to="/runs"
          >
            Runs
          </Link>
          {session.loading ? (
            <span className={`${styles.signIn} ${isHomeHero ? styles.linkHome : ""}`}>
              …
            </span>
          ) : session.email ? (
            <span
              className={`${styles.signedIn} ${isHomeHero ? styles.signedInHome : ""}`}
              title={session.email}
            >
              {session.email}
            </span>
          ) : (
            <a
              className={`${styles.signIn} ${isHomeHero ? styles.linkHome : ""}`}
              href="/api/auth/magic-link"
            >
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