import { useCallback, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import styles from "./AppShell.module.css";

interface SessionState {
  email?: string;
  loading: boolean;
}

async function fetchSession(): Promise<Pick<SessionState, "email">> {
  const res = await fetch("/api/auth/session", { credentials: "include" });
  const data = (await res.json()) as {
    authenticated?: boolean;
    email?: string;
  };
  const email =
    res.ok && data.authenticated && data.email ? data.email : undefined;
  return { email };
}

function useAppSession() {
  const [session, setSession] = useState<SessionState>({ loading: true });

  const reload = useCallback(async () => {
    setSession({ loading: true });
    try {
      const { email } = await fetchSession();
      setSession({ loading: false, email });
    } catch {
      setSession({ loading: false });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/session", {
      method: "DELETE",
      credentials: "include",
    });
    setSession({ loading: false, email: undefined });
    window.location.assign("/");
  }, []);

  return { session, signOut };
}

type NavVariant = "home" | "default";

interface AccountNavProps {
  variant: NavVariant;
  session: SessionState;
  onSignOut: () => void;
}

/** Single auth-aware block: never show Your work and Sign in together. */
function AccountNav({ variant, session, onSignOut }: AccountNavProps) {
  const isHome = variant === "home";
  const linkClass = isHome ? styles.linkHome : styles.navLink;
  const signedInClass = isHome ? styles.signedInHome : styles.signedIn;
  const signOutClass = isHome ? styles.linkHome : styles.signOut;

  if (session.loading) {
    return <span className={linkClass}>…</span>;
  }

  if (session.email) {
    return (
      <>
        <Link className={linkClass} to="/runs">
          Your work
        </Link>
        <span className={signedInClass} title={session.email}>
          {session.email}
        </span>
        <button type="button" className={signOutClass} onClick={onSignOut}>
          Sign out
        </button>
      </>
    );
  }

  return (
    <a className={linkClass} href="/api/auth/magic-link">
      Sign in
    </a>
  );
}

export function AppShell() {
  const location = useLocation();
  const isHomeHero = location.pathname === "/";
  const { session, signOut } = useAppSession();

  const handleSignOut = () => {
    void signOut();
  };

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
            <AccountNav
              variant="home"
              session={session}
              onSignOut={handleSignOut}
            />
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
          <AccountNav
            variant="default"
            session={session}
            onSignOut={handleSignOut}
          />
        </nav>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}