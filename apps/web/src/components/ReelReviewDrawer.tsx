import type { HouseReelProject } from "@cntnt/edit-recipe";
import type { HouseTranscribeStubRow } from "@cntnt/pipeline";
import { useEffect, useId, useRef } from "react";
import { HouseReelReview } from "./HouseReelReview";
import styles from "./ReelReviewDrawer.module.css";

interface ReelReviewDrawerProps {
  open: boolean;
  onClose: () => void;
  onEditSources?: () => void;
  project: HouseReelProject;
  stubPipeline?: boolean;
  transcribe?: HouseTranscribeStubRow[];
}

export function ReelReviewDrawer({
  open,
  onClose,
  onEditSources,
  project,
  stubPipeline,
  transcribe,
}: ReelReviewDrawerProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div className={styles.root}>
      <button
        type="button"
        className={styles.scrim}
        aria-label="Close caption and cut editor"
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
            Edit reel
          </h2>
          <div className={styles.headActions}>
            {onEditSources ? (
              <button
                type="button"
                className={styles.sourcesLink}
                onClick={() => {
                  onClose();
                  onEditSources();
                }}
              >
                Sources and brief
              </button>
            ) : null}
            <button
              ref={closeRef}
              type="button"
              className={styles.close}
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </header>
        <div className={styles.body}>
          <HouseReelReview
            project={project}
            stubPipeline={stubPipeline}
            transcribe={transcribe}
          />
        </div>
      </aside>
    </div>
  );
}