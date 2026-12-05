import styles from "./PromptBar.module.css";

interface PromptBarProps {
  brief: string;
  onBriefChange: (value: string) => void;
  onSubmit: () => void;
  busy: boolean;
  id?: string;
  placeholder?: string;
}

export function PromptBar({
  brief,
  onBriefChange,
  onSubmit,
  busy,
  id = "studio-brief",
  placeholder = "Angle, audience, or CTA (optional)",
}: PromptBarProps) {
  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!busy) onSubmit();
    }
  }

  return (
    <div className={styles.bar}>
      <label className="sr-only" htmlFor={id}>
        Brief: angle, audience, or call to action
      </label>
      <textarea
        id={id}
        className={styles.input}
        rows={1}
        value={brief}
        onChange={(e) => onBriefChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        disabled={busy}
        aria-busy={busy}
      />
      <button
        type="button"
        className={styles.submit}
        onClick={onSubmit}
        disabled={busy}
        aria-label={busy ? "Writing caption" : "Generate caption"}
      >
        <span className={styles.arrow} aria-hidden>
          →
        </span>
      </button>
    </div>
  );
}