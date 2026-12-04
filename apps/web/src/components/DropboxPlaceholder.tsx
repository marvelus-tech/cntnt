import styles from "./DropboxPlaceholder.module.css";

export function DropboxPlaceholder() {
  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.btn} disabled title="Coming soon">
        Connect Dropbox
      </button>
      <p className={styles.note}>Coming soon. OAuth stubs documented in DEPLOY.md.</p>
    </div>
  );
}