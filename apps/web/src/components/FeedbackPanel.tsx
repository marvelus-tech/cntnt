import { useEffect, useId, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAppSession } from "../hooks/useAppSession";
import { submitFeedback } from "../lib/api/feedbackClient";
import styles from "./FeedbackPanel.module.css";

interface FeedbackPanelProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORIES = [
  { value: "", label: "General" },
  { value: "bug", label: "Something broke" },
  { value: "idea", label: "Idea" },
  { value: "billing", label: "Billing" },
];

export function FeedbackPanel({ open, onClose }: FeedbackPanelProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const { session } = useAppSession();
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setSent(false);
    setError(null);
    setMessage("");
    setCategory("");
    setRating(null);
    setEmail(session.email ?? "");
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, open, session.email]);

  if (!open) return null;

  const pagePath = `${location.pathname}${location.search}`;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) {
      setError("Please enter a short message.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await submitFeedback({
        message: trimmed,
        pagePath,
        category: category || undefined,
        rating: rating ?? undefined,
        email: email.trim() || undefined,
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send feedback");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.root}>
      <button
        type="button"
        className={styles.scrim}
        aria-label="Close feedback"
        onClick={onClose}
      />
      <aside
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className={styles.head}>
          <h2 id={titleId} className={styles.title}>
            Feedback
          </h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.close}
            onClick={onClose}
          >
            Close
          </button>
        </header>
        <div className={styles.body}>
          <p className={styles.hint}>
            Tell us what worked or what felt confusing. The page you were on is
            included automatically.
          </p>
          <p className={styles.pageMeta}>Page: {pagePath}</p>
          {sent ? (
            <p className={styles.success} role="status">
              Thanks, we got your note.
            </p>
          ) : (
            <form onSubmit={(e) => void onSubmit(e)}>
              <FeedbackFields
                message={message}
                setMessage={setMessage}
                category={category}
                setCategory={setCategory}
                rating={rating}
                setRating={setRating}
                email={email}
                setEmail={setEmail}
                showEmail={!session.email}
              />
              {error ? (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                className={styles.submit}
                disabled={busy}
              >
                {busy ? "Sending…" : "Send feedback"}
              </button>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}

function FeedbackFields(props: {
  message: string;
  setMessage: (v: string) => void;
  category: string;
  setCategory: (v: string) => void;
  rating: number | null;
  setRating: (v: number | null) => void;
  email: string;
  setEmail: (v: string) => void;
  showEmail: boolean;
}) {
  return (
    <>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="feedback-message">
          Message
        </label>
        <textarea
          id="feedback-message"
          className={styles.textarea}
          required
          value={props.message}
          onChange={(e) => props.setMessage(e.target.value)}
          placeholder="What should we improve?"
        />
      </div>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="feedback-category">
          Category
        </label>
        <select
          id="feedback-category"
          className={styles.select}
          value={props.category}
          onChange={(e) => props.setCategory(e.target.value)}
        >
          {CATEGORIES.map((c) => (
            <option key={c.value || "general"} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.field}>
        <span className={styles.label}>Rating (optional)</span>
        <div className={styles.stars} role="group" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              className={props.rating === n ? styles.starOn : styles.star}
              onClick={() =>
                props.setRating(props.rating === n ? null : n)
              }
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      {props.showEmail ? (
        <div className={styles.field}>
          <label className={styles.label} htmlFor="feedback-email">
            Email (optional)
          </label>
          <input
            id="feedback-email"
            type="email"
            className={styles.input}
            autoComplete="email"
            value={props.email}
            onChange={(e) => props.setEmail(e.target.value)}
          />
        </div>
      ) : null}
    </>
  );
}