import styles from "./DropboxPlaceholder.module.css";

export function DropboxPlaceholder() {
  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.btn} disabled title="Dropbox linking is not available yet">
        Connect Dropbox
      </button>
      <p className={styles.note}>Pull files from Dropbox in a future release.</p>
    </div>
  );
}