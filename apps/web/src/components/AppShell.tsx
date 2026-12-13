import { Link, Outlet, useLocation } from "react-router-dom";
import { useAppSession } from "../hooks/useAppSession";
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import styles from "./AppShell.module.css";
import { ProfileMenu } from "./ProfileMenu";
import { SiteFooter } from "./SiteFooter";

type NavVariant = "home" | "default";

interface AccountNavProps {
  variant: NavVariant;
  email?: string;
  loading: boolean;
  authenticated: boolean;
  onSignOut: () => void;
}

/** Single auth-aware block: never show Your work and Sign in together. */
function AccountNav({
  variant,
  email,
  loading,
  authenticated,
  onSignOut,
}: AccountNavProps) {
  const isHome = variant === "home";
  const linkClass = isHome ? styles.linkHome : styles.navLink;

  if (loading) {
    return <span className={linkClass}>…</span>;
  }

  if (authenticated && email) {
    return (
      <>
        <Link className={linkClass} to="/runs">
          Your work
        </Link>
        <ProfileMenu email={email} onSignOut={onSignOut} variant={variant} />
      </>
    );
  }

  if (authenticated) {
    return (
      <ProfileMenu
        email="Signed in"
        onSignOut={onSignOut}
        variant={variant}
      />
    );
  }

  return (
    <Link className={linkClass} to="/sign-in">
      Sign in
    </Link>
  );
}

export function AppShell() {
  const location = useLocation();
  const isHomeHero = location.pathname === "/";
  const { session, signOut } = useAppSession();

  const handleSignOut = () => {
    void signOut();
  };

  return (
    <div className={styles.shell}>
      {isHomeHero ? (
        <header className={`${styles.header} ${styles.headerHome}`}>
          <div className={styles.navHomeStart} aria-hidden="true" />
          <Link to="/" className={styles.wordmarkHome}>
            {PRODUCT_DISPLAY_NAME}
          </Link>
          <nav className={styles.navHomeEnd} aria-label="Account">
            <AccountNav
              variant="home"
              email={session.email}
              loading={session.loading}
              authenticated={session.authenticated}
              onSignOut={handleSignOut}
            />
          </nav>
        </header>
      ) : (
        <header className={styles.header}>
          <Link to="/" className={styles.wordmark}>
            {PRODUCT_DISPLAY_NAME}
          </Link>
          <nav className={styles.nav} aria-label="Account">
            <AccountNav
              variant="default"
              email={session.email}
              loading={session.loading}
              authenticated={session.authenticated}
              onSignOut={handleSignOut}
            />
          </nav>
        </header>
      )}
      <main className={styles.main}>
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}