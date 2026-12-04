import { NavLink, Outlet } from "react-router-dom";
import styles from "./AppShell.module.css";

export function AppShell() {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden>
            ◇
          </span>
          <div>
            <p className={styles.name}>cntnt</p>
            <p className={styles.tag}>Instagram captions from your sources</p>
          </div>
        </div>
        <nav className={styles.nav} aria-label="Primary">
          <NavLink
            to="/"
            className={({ isActive }) =>
              isActive ? `${styles.link} ${styles.linkActive}` : styles.link
            }
            end
          >
            Workspace
          </NavLink>
          <NavLink
            to="/generate"
            className={({ isActive }) =>
              isActive ? `${styles.link} ${styles.linkActive}` : styles.link
            }
          >
            Generate
          </NavLink>
        </nav>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
      <footer className={styles.footer}>
        <p>MVP: Instagram only. Other platforms land in v2.</p>
      </footer>
    </div>
  );
}