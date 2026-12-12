import type {
  HouseReelProject,
  HouseRenderSection,
  PhraseEdl,
} from "@cntnt/edit-recipe";
import { HOUSE_RENDER_SECTIONS, houseWhooshEnabled } from "@cntnt/edit-recipe";
import { phraseOutputSpans } from "@cntnt/edit-recipe";
import { useMemo } from "react";
import styles from "./HouseReelReview.module.css";

interface HouseReelReviewProps {
  project: HouseReelProject;
  className?: string;
  /** When set, phrase approval toggles call back (Studio can persist on run). */
  onToggleApproved?: (phraseId: string, approved: boolean) => void;
  onMovePhrase?: (phraseId: string, direction: "up" | "down") => void;
  busy?: boolean;
  canPartialRerender?: boolean;
  partialRerenderBusy?: boolean;
  partialRerenderSection?: HouseRenderSection | null;
  onPartialRerender?: (section: HouseRenderSection) => void;
  onWhooshEnabledChange?: (enabled: boolean) => void;
}

const SECTION_LABELS: Record<HouseRenderSection, string> = {
  hook: "Re-render hook",
  body: "Re-render body",
  end: "Re-render end card",
};

export function HouseReelReview({
  project,
  className,
  onToggleApproved,
  onMovePhrase,
  busy = false,
  canPartialRerender = false,
  partialRerenderBusy = false,
  partialRerenderSection = null,
  onPartialRerender,
  onWhooshEnabledChange,
}: HouseReelReviewProps) {
  const rows = useMemo(() => cutListRows(project.phrases), [project.phrases]);
  const whooshOn = houseWhooshEnabled(project);
  const mainVoice = project.sources.voice.find((v) => v.id === "main");
  const audioAsm = project.audioAssembly;

  return (
    <section
      className={[styles.wrap, className].filter(Boolean).join(" ")}
      aria-labelledby="house-reel-review-heading"
    >
      <header className={styles.head}>
        <h3 id="house-reel-review-heading" className={styles.title}>
          House reel draft
        </h3>
        <p className={styles.note}>
          Draft for your review only. Nothing is published automatically until
          you approve.
        </p>
      </header>

      <div className={styles.audioPanel}>
        <label className={styles.whooshLabel}>
          <input
            type="checkbox"
            checked={whooshOn}
            disabled={busy || !onWhooshEnabledChange}
            onChange={(e) => onWhooshEnabledChange?.(e.target.checked)}
          />
          Phrase-cut whoosh SFX on export
        </label>
        {(audioAsm || mainVoice?.audioProcess) && (
          <p className={styles.audioMeta}>
            Voice DSP:{" "}
            {[
              mainVoice?.audioProcess?.stage1 && "denoise",
              mainVoice?.audioProcess?.stage2 && "tone",
              mainVoice?.audioProcess?.stage3 && "level",
              (audioAsm?.stage4 ?? mainVoice?.audioProcess?.stage4) && "bed",
              (audioAsm?.stage5 ?? mainVoice?.audioProcess?.stage5) && "whoosh",
              (audioAsm?.stage6 ?? mainVoice?.audioProcess?.stage6) && "master",
            ]
              .filter(Boolean)
              .join(", ") || "pending"}
            {(audioAsm?.masterIntegratedLufs ??
              mainVoice?.audioProcess?.masterIntegratedLufs) != null ? (
              <>
                {" "}
                (
                {(
                  audioAsm?.masterIntegratedLufs ??
                  mainVoice?.audioProcess?.masterIntegratedLufs
                )!.toFixed(1)}{" "}
                LUFS)
              </>
            ) : null}
            {audioAsm?.whooshCount != null && whooshOn
              ? ` (${audioAsm.whooshCount} whoosh${
                  audioAsm.whooshCount === 1 ? "" : "es"
                })`
              : null}
          </p>
        )}
      </div>

      <div className={styles.grid}>
        <div>
          <h4 className={styles.sub}>Proposed cut list</h4>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Phrase</th>
                  <th scope="col">Src in</th>
                  <th scope="col">Out</th>
                  <th scope="col">Kind</th>
                  <th scope="col">Hint</th>
                  <th scope="col">OK</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.id}>
                    <td>
                      {onMovePhrase ? (
                        <div className={styles.orderBtns}>
                          <button
                            type="button"
                            className={styles.orderBtn}
                            disabled={busy || index === 0}
                            aria-label={`Move phrase ${row.id} up`}
                            onClick={() => onMovePhrase(row.id, "up")}
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            className={styles.orderBtn}
                            disabled={busy || index === rows.length - 1}
                            aria-label={`Move phrase ${row.id} down`}
                            onClick={() => onMovePhrase(row.id, "down")}
                          >
                            Down
                          </button>
                        </div>
                      ) : (
                        index + 1
                      )}
                    </td>
                    <td>
                      <span className={styles.phraseId}>{row.id}</span>
                      <span className={styles.phraseText}>{row.text}</span>
                    </td>
                    <td>
                      {row.sourceStart.toFixed(2)}–{row.sourceEnd.toFixed(2)}
                    </td>
                    <td>
                      {row.outputStart.toFixed(2)}–{row.outputEnd.toFixed(2)}
                    </td>
                    <td>{row.kind}</td>
                    <td className={styles.hintCell}>
                      {row.cutHint ?? (
                        <span className={styles.hintMuted}>n/a</span>
                      )}
                    </td>
                    <td>
                      {onToggleApproved ? (
                        <button
                          type="button"
                          className={styles.approveBtn}
                          disabled={busy}
                          aria-pressed={row.approved}
                          onClick={() =>
                            onToggleApproved(row.id, !row.approved)
                          }
                        >
                          {row.approved ? "Approved" : "Approve"}
                        </button>
                      ) : row.approved ? (
                        "Yes"
                      ) : (
                        "No"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className={styles.storyboard}>
          <h4 className={styles.sub}>Storyboard</h4>
          {project.shots.length > 0 ? (
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Out time</th>
                    <th scope="col">Type</th>
                    <th scope="col">Clip</th>
                  </tr>
                </thead>
                <tbody>
                  {project.shots.map((shot, i) => (
                    <tr key={`shot-${i}-${shot.t0}`}>
                      <td>
                        {shot.t0.toFixed(2)}–{shot.t1.toFixed(2)}
                      </td>
                      <td>{shot.type}</td>
                      <td>
                        {"clip" in shot && shot.clip ? (
                          <code>{shot.clip}</code>
                        ) : (
                          "n/a"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={styles.placeholder}>
              Shot pairing preview will appear here after storyboard analysis.
            </p>
          )}
          {project.styleFlavor ? (
            <p className={styles.flavor}>
              Style: <code>{project.styleFlavor}</code>
              {project.styleFlavorNotes
                ? `: ${project.styleFlavorNotes}`
                : project.styleFlavorSource
                  ? ` (${project.styleFlavorSource})`
                  : null}
            </p>
          ) : null}
          {canPartialRerender && onPartialRerender ? (
            <div className={styles.partialRow}>
              {HOUSE_RENDER_SECTIONS.map((section) => (
                <button
                  key={section}
                  type="button"
                  className={styles.partialBtn}
                  disabled={busy || partialRerenderBusy}
                  onClick={() => onPartialRerender(section)}
                >
                  {partialRerenderSection === section
                    ? "Rendering…"
                    : SECTION_LABELS[section]}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function cutListRows(phrases: PhraseEdl[]) {
  const spans = phraseOutputSpans(phrases);
  return phrases.map((p, i) => ({
    id: p.id,
    text: p.text,
    sourceStart: p.s,
    sourceEnd: p.e,
    outputStart: spans[i]!.outStart,
    outputEnd: spans[i]!.outEnd,
    kind: p.kind,
    approved: p.approved,
    cutHint: p.cutHint,
  }));
}