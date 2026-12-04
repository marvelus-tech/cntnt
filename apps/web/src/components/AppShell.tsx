import { Link, Outlet } from "react-router-dom";
import styles from "./AppShell.module.css";

export function AppShell() {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link to="/" className={styles.wordmark}>
          cntnt
        </Link>
        <a className={styles.signIn} href="/api/auth/magic-link">
          Sign in
        </a>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}