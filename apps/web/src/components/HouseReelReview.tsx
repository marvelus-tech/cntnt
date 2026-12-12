import type {
  HouseReelProject,
  HouseRenderSection,
  PhraseEdl,
} from "@cntnt/edit-recipe";
import { HOUSE_RENDER_SECTIONS, houseWhooshEnabled } from "@cntnt/edit-recipe";
import { phraseOutputSpans } from "@cntnt/edit-recipe";
import { useMemo, useState } from "react";
import styles from "./HouseReelReview.module.css";

type HouseShot = HouseReelProject["shots"][number];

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
  onEndCardChange?: (patch: { hold: number }) => void;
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
  onEndCardChange,
}: HouseReelReviewProps) {
  const rows = useMemo(() => cutListRows(project.phrases), [project.phrases]);
  const [activePhraseId, setActivePhraseId] = useState<string | null>(null);
  const timeline = useMemo(
    () => storyboardTimeline(project.shots, project.phrases),
    [project.shots, project.phrases],
  );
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
        <div className={styles.cutPanel}>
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
                  <tr
                    key={row.id}
                    className={
                      activePhraseId === row.id ? styles.rowActive : undefined
                    }
                    onMouseEnter={() => setActivePhraseId(row.id)}
                    onMouseLeave={() =>
                      setActivePhraseId((cur) => (cur === row.id ? null : cur))
                    }
                  >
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
      </div>

      <KineticCaptionPanel
        project={project}
        rows={rows}
        activePhraseId={activePhraseId}
        onPhraseHover={setActivePhraseId}
        busy={busy}
      />

      <EndCardPanel
        project={project}
        durationSec={timeline.durationSec}
        busy={busy}
        onEndCardChange={onEndCardChange}
      />

      <p className={styles.captionHint}>
        Hover a cut-list phrase to highlight its storyboard shots on the output
        timeline.
      </p>

      <MotionStoryboard
        project={project}
        timeline={timeline}
        activePhraseId={activePhraseId}
        canPartialRerender={canPartialRerender}
        partialRerenderBusy={partialRerenderBusy}
        partialRerenderSection={partialRerenderSection}
        onPartialRerender={onPartialRerender}
        busy={busy}
      />
    </section>
  );
}

const SHOT_LABELS: Record<HouseShot["type"], string> = {
  hook: "Hook",
  vid: "B-roll",
  sr: "Screen",
  card: "Card",
};

function storyboardTimeline(
  shots: HouseShot[],
  phrases: PhraseEdl[],
): { durationSec: number; segments: Array<HouseShot & { label: string }> } {
  const spans = phraseOutputSpans(phrases);
  const phraseEnd =
    spans.length > 0
      ? spans[spans.length - 1]!.outEnd +
        (phrases[phrases.length - 1]?.gapAfter ?? 0)
      : 1;
  const shotEnd = shots.reduce((m, s) => Math.max(m, s.t1), 0);
  const durationSec = Math.max(phraseEnd, shotEnd, 0.5);
  return {
    durationSec,
    segments: shots.map((s) => ({ ...s, label: SHOT_LABELS[s.type] })),
  };
}

function shotMatchesPhrase(shot: HouseShot, phraseId: string | null): boolean {
  if (!phraseId) return false;
  return shot.phraseIds?.includes(phraseId) ?? false;
}

function MotionSegment({
  seg,
  durationSec,
  activePhraseId,
}: {
  seg: HouseShot & { label: string };
  durationSec: number;
  activePhraseId: string | null;
}) {
  const widthPct = Math.max(((seg.t1 - seg.t0) / durationSec) * 100, 1.5);
  const active = shotMatchesPhrase(seg, activePhraseId);
  return (
    <div
      className={[
        styles.timelineSeg,
        styles[`seg_${seg.type}`],
        active ? styles.timelineSegActive : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ width: `${widthPct}%` }}
      title={`${seg.label} ${seg.t0.toFixed(2)}s to ${seg.t1.toFixed(2)}s`}
    >
      <span className={styles.segLabel}>{seg.label}</span>
    </div>
  );
}

function MotionStoryboard({
  project,
  timeline,
  activePhraseId,
  canPartialRerender,
  partialRerenderBusy,
  partialRerenderSection,
  onPartialRerender,
  busy,
}: {
  project: HouseReelProject;
  timeline: ReturnType<typeof storyboardTimeline>;
  activePhraseId: string | null;
  canPartialRerender: boolean;
  partialRerenderBusy: boolean;
  partialRerenderSection: HouseRenderSection | null;
  onPartialRerender?: (section: HouseRenderSection) => void;
  busy: boolean;
}) {
  return (
    <section className={styles.storyboard}>
      <h4 className={styles.sub}>Output timeline</h4>
      {project.shots.length > 0 ? (
        <>
          <div
            className={styles.timeline}
            role="img"
            aria-label="Output storyboard timeline"
          >
            {timeline.segments.map((seg) => (
              <MotionSegment
                key={`${seg.type}-${seg.t0}`}
                seg={seg}
                durationSec={timeline.durationSec}
                activePhraseId={activePhraseId}
              />
            ))}
          </div>
          <div className={styles.timelineMeta}>
            <span>0s</span>
            <span>
              {project.hook?.hookEnd != null
                ? `Hook ends ${project.hook.hookEnd.toFixed(2)}s`
                : null}
            </span>
            <span>{timeline.durationSec.toFixed(1)}s</span>
          </div>
          <ul className={styles.shotList}>
            {project.shots.map((shot, i) => (
              <li
                key={`shot-${i}-${shot.t0}`}
                className={[
                  styles.shotCard,
                  shotMatchesPhrase(shot, activePhraseId)
                    ? styles.shotCardActive
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <MotionShotHeader shot={shot} />
                {shot.rationale ? (
                  <p className={styles.shotRationale}>{shot.rationale}</p>
                ) : null}
                {shot.phraseIds?.length ? (
                  <p className={styles.shotPhrases}>
                    Phrases:{" "}
                    {shot.phraseIds.map((id) => (
                      <code key={id}>{id}</code>
                    ))}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </>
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
    </section>
  );
}

function MotionShotHeader({ shot }: { shot: HouseShot }) {
  const asset =
    shot.type === "card"
      ? shot.still
      : "clip" in shot && shot.clip
        ? shot.clip
        : shot.type === "sr"
          ? shot.clip ?? "screen"
          : null;
  return (
    <div className={styles.shotHead}>
      <span className={styles.shotType}>{SHOT_LABELS[shot.type]}</span>
      <span className={styles.shotTime}>
        {shot.t0.toFixed(2)}s to {shot.t1.toFixed(2)}s
      </span>
      {asset ? <code className={styles.shotAsset}>{asset}</code> : null}
    </div>
  );
}

function KineticCaptionPanel({
  project,
  rows,
  activePhraseId,
  onPhraseHover,
  busy,
}: {
  project: HouseReelProject;
  rows: ReturnType<typeof cutListRows>;
  activePhraseId: string | null;
  onPhraseHover: (id: string | null) => void;
  busy: boolean;
}) {
  const captions = project.captions;
  if (captions.length === 0) {
    return (
      <section className={styles.captionPanel} aria-labelledby="kinetic-caps-h">
        <h4 id="kinetic-caps-h" className={styles.sub}>
          Kinetic captions
        </h4>
        <p className={styles.placeholder}>
          Caption tokens appear after Analyze reel builds the house plan.
        </p>
      </section>
    );
  }

  return (
    <section className={styles.captionPanel} aria-labelledby="kinetic-caps-h">
      <h4 id="kinetic-caps-h" className={styles.sub}>
        Kinetic captions
      </h4>
      <p className={styles.captionMeta}>
        Word-by-word tokens synced to output time. Punch words use your accent
        color ({project.brand.accent}).
      </p>
      <ul className={styles.captionList}>
        {rows.map((row, index) => {
          const block = captions[index];
          if (!block) return null;
          const tokens = block.lines.flat();
          const active = activePhraseId === row.id;
          return (
            <li
              key={row.id}
              className={[
                styles.captionRow,
                active ? styles.captionRowActive : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onMouseEnter={() => onPhraseHover(row.id)}
              onMouseLeave={() => {
                if (activePhraseId === row.id) onPhraseHover(null);
              }}
            >
              <div className={styles.captionRowHead}>
                <span className={styles.phraseId}>{row.id}</span>
                <span className={styles.captionTiming}>
                  {block.t0.toFixed(2)}s to {block.t1.toFixed(2)}s
                  {block.y != null ? ` · y ${block.y}` : null}
                  {block.box ? " · boxed" : ""}
                </span>
              </div>
              <p className={styles.captionPreview} aria-hidden={busy}>
                {tokens.map((token, i) => (
                  <span
                    key={`${row.id}-${i}-${token.text}`}
                    className={[
                      styles.captionToken,
                      token.kind === "accent" ? styles.tokenAccent : "",
                      token.kind === "I" ? styles.tokenSerif : "",
                      token.kind === "B" ? styles.tokenSans : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    title={`${token.at.toFixed(2)}s`}
                  >
                    {token.text}
                  </span>
                ))}
              </p>
              <details className={styles.tokenDetails}>
                <summary>Token times</summary>
                <table className={styles.tokenTable}>
                  <thead>
                    <tr>
                      <th scope="col">Text</th>
                      <th scope="col">At</th>
                      <th scope="col">Kind</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tokens.map((token, i) => (
                      <tr key={`${row.id}-tok-${i}`}>
                        <td>{token.text}</td>
                        <td>{token.at.toFixed(2)}s</td>
                        <td>{token.kind ?? "B"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function EndCardPanel({
  project,
  durationSec,
  busy,
  onEndCardChange,
}: {
  project: HouseReelProject;
  durationSec: number;
  busy: boolean;
  onEndCardChange?: (patch: { hold: number }) => void;
}) {
  const end = project.endCard;
  const hold = end?.hold ?? 1.1;
  const start = end?.start ?? Math.max(durationSec - hold, 0);

  return (
    <section className={styles.endCardPanel} aria-labelledby="end-card-h">
      <h4 id="end-card-h" className={styles.sub}>
        End card
      </h4>
      <div className={styles.endCardLockup}>
        <p className={styles.endCardBrand}>{project.brand.name}</p>
        <p className={styles.endCardHandle}>{project.brand.handle}</p>
      </div>
      <p className={styles.endCardMeta}>
        Locks up at {start.toFixed(2)}s for {hold.toFixed(2)}s (through{" "}
        {(start + hold).toFixed(2)}s).
      </p>
      {onEndCardChange ? (
        <label className={styles.holdField}>
          <span>Hold length (seconds)</span>
          <input
            type="range"
            min={0.5}
            max={2.5}
            step={0.05}
            value={hold}
            disabled={busy}
            onChange={(e) =>
              onEndCardChange({ hold: Number.parseFloat(e.target.value) })
            }
          />
          <span className={styles.holdValue}>{hold.toFixed(2)}s</span>
        </label>
      ) : null}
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