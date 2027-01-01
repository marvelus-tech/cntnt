import { type FormEvent, useId, useState } from "react";
import { ACCOUNT_DELETE_CONFIRMATION, deleteAccount } from "../lib/api/accountClient";
import { useAppSession } from "../hooks/useAppSession";
import styles from "./DeleteAccountPanel.module.css";

export function DeleteAccountPanel() {
  const { session, signOut } = useAppSession();
  const emailId = useId();
  const phraseId = useId();
  const [email, setEmail] = useState("");
  const [phrase, setPhrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  if (!session.authenticated || session.loading) {
    return null;
  }

  const accountEmail = session.email ?? "";

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await deleteAccount({
        confirmEmail: email.trim(),
        confirmPhrase: phrase.trim(),
      });
      await signOut();
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : "Could not delete account";
      const retry =
        e instanceof Error &&
        "retryable" in e &&
        (e as Error & { retryable?: boolean }).retryable;
      setError(
        retry
          ? `${msg} You can try again in a moment; your account is still here until deletion completes.`
          : msg,
      );
      setBusy(false);
    }
  }

  const phraseOk = phrase.trim() === ACCOUNT_DELETE_CONFIRMATION;
  const emailOk =
    email.trim().toLowerCase() === accountEmail.trim().toLowerCase();
  const canSubmit = phraseOk && emailOk && !busy;

  return (
    <section className={styles.panel} aria-labelledby="delete-account-heading">
      <h2 id="delete-account-heading" className={styles.title}>
        Delete account
      </h2>
      <p className={styles.lead}>
        Permanently delete your {accountEmail ? "R33L" : ""} account, saved
        projects, uploads, and exports. Active Creator Monthly subscriptions are
        canceled. This cannot be undone.
      </p>
      {!open ? (
        <button
          type="button"
          className={styles.revealBtn}
          onClick={() => {
            setOpen(true);
            setEmail(accountEmail);
          }}
        >
          Delete my account…
        </button>
      ) : (
        <form className={styles.form} onSubmit={(e) => void onSubmit(e)}>
          <label className={styles.label} htmlFor={emailId}>
            Confirm your email
          </label>
          <input
            id={emailId}
            className={styles.input}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <label className={styles.label} htmlFor={phraseId}>
            Type{" "}
            <span className={styles.phrase}>{ACCOUNT_DELETE_CONFIRMATION}</span>
          </label>
          <input
            id={phraseId}
            className={styles.input}
            type="text"
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            required
          />
          {error ? <p className={styles.error}>{error}</p> : null}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={() => {
                setOpen(false);
                setPhrase("");
                setError(null);
              }}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={styles.deleteBtn}
              disabled={!canSubmit}
            >
              {busy ? "Deleting…" : "Delete account permanently"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}