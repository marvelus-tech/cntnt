import { useEffect, useRef } from "react";
import { FaqAccordion } from "./FaqAccordion";
import { FAQ_INTRO, FAQ_ITEMS } from "../content/faqItems";
import styles from "./NativeFaqSheet.module.css";

interface NativeFaqSheetProps {
  open: boolean;
  onClose: () => void;
}

export function NativeFaqSheet({ open, onClose }: NativeFaqSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
    } else if (!open && node.open) {
      node.close();
    }
  }, [open]);

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    const onCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    node.addEventListener("cancel", onCancel);
    return () => node.removeEventListener("cancel", onCancel);
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="native-faq-title"
      onClose={onClose}
    >
      <div className={styles.sheet}>
        <header className={styles.header}>
          <h2 id="native-faq-title" className={styles.title}>
            FAQ
          </h2>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label="Close FAQ"
          >
            Close
          </button>
        </header>
        <p className={styles.intro}>{FAQ_INTRO}</p>
        <div className={styles.body}>
          <FaqAccordion items={FAQ_ITEMS} />
        </div>
      </div>
    </dialog>
  );
}