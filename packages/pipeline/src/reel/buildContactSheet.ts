import type {
  ContactSheet,
  ContactSheetTile,
  HouseReelProject,
} from "@cntnt/edit-recipe";
import {
  CONTACT_SHEET_COLUMNS_PER_ROW,
  CONTACT_SHEET_TILE_HEIGHT,
  CONTACT_SHEET_TILE_WIDTH,
  phraseOutputSpans,
} from "@cntnt/edit-recipe";

const DEDUPE_EPS = 0.09;
const MAX_TILES = 48;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampTime(t: number, max: number): number {
  return round2(Math.min(Math.max(t, 0), max));
}

type DraftTile = Omit<ContactSheetTile, "timeSec"> & { timeSec: number };

function mergeTile(existing: DraftTile, incoming: DraftTile): DraftTile {
  const priority: Record<ContactSheetTile["kind"], number> = {
    end: 5,
    hook: 4,
    shot: 3,
    caption: 2,
    cut: 1,
  };
  if (priority[incoming.kind] >= priority[existing.kind]) {
    return { ...incoming, phraseId: incoming.phraseId ?? existing.phraseId };
  }
  return existing;
}

function pushTile(
  bucket: Map<string, DraftTile>,
  timeSec: number,
  tile: Omit<DraftTile, "timeSec">,
  durationSec: number,
) {
  const t = clampTime(timeSec, durationSec);
  const key = t.toFixed(2);
  const next: DraftTile = { ...tile, timeSec: t };
  const prev = bucket.get(key);
  bucket.set(key, prev ? mergeTile(prev, next) : next);
}

const SHOT_KIND_LABEL: Record<HouseReelProject["shots"][number]["type"], string> =
  {
    hook: "Hook shot",
    vid: "B-roll cut",
    sr: "Screen cut",
    card: "Card cut",
  };

export interface BuildContactSheetInput {
  project: Pick<
    HouseReelProject,
    | "phrases"
    | "shots"
    | "captions"
    | "hook"
    | "endCard"
    | "sfx"
  >;
  durationSec: number;
}

/** Sample output times for Studio contact sheet (reference §12). */
export function buildContactSheet(
  input: BuildContactSheetInput,
): ContactSheet {
  const { project, durationSec } = input;
  const bucket = new Map<string, DraftTile>();
  const spans = phraseOutputSpans(project.phrases);
  const phrases = project.phrases;

  pushTile(bucket, 0, { label: "Open hook", kind: "hook" }, durationSec);

  const hookEnd = project.hook?.hookEnd;
  if (hookEnd != null && hookEnd > 0.05) {
    pushTile(
      bucket,
      hookEnd * 0.5,
      { label: "Hook mid", kind: "hook" },
      durationSec,
    );
    pushTile(
      bucket,
      hookEnd - 0.04,
      { label: "Hook end", kind: "hook" },
      durationSec,
    );
  }

  project.shots.forEach((shot, shotIndex) => {
    pushTile(
      bucket,
      shot.t0,
      {
        label: `${SHOT_KIND_LABEL[shot.type]} ${shot.t0.toFixed(1)}s`,
        kind: "shot",
        shotIndex,
      },
      durationSec,
    );
    const dur = shot.t1 - shot.t0;
    if (dur >= 2.5) {
      pushTile(
        bucket,
        (shot.t0 + shot.t1) / 2,
        {
          label: `${SHOT_KIND_LABEL[shot.type]} mid`,
          kind: "shot",
          shotIndex,
        },
        durationSec,
      );
    }
  });

  phrases.forEach((phrase, index) => {
    const span = spans[index]!;
    const block = project.captions[index];
    if (block) {
      pushTile(
        bucket,
        block.t0,
        {
          label: `Caption ${phrase.id}`,
          kind: "caption",
          phraseId: phrase.id,
        },
        durationSec,
      );
      const tokens = block.lines.flat();
      for (const token of tokens) {
        if (token.kind === "accent") {
          const at = token.at < 0 ? block.t0 : token.at;
          pushTile(
            bucket,
            at,
            {
              label: `Punch: ${token.text}`,
              kind: "caption",
              phraseId: phrase.id,
            },
            durationSec,
          );
        }
      }
    } else {
      pushTile(
        bucket,
        span.outStart,
        {
          label: `Line ${phrase.id}`,
          kind: "caption",
          phraseId: phrase.id,
        },
        durationSec,
      );
    }
  });

  const cuts = project.sfx?.cuts ?? [];
  for (const cut of cuts.slice(0, 16)) {
    pushTile(
      bucket,
      cut,
      { label: `Whoosh cut ${cut.toFixed(2)}s`, kind: "cut" },
      durationSec,
    );
  }

  const end = project.endCard;
  if (end) {
    pushTile(
      bucket,
      end.start,
      { label: "End card open", kind: "end" },
      durationSec,
    );
    pushTile(
      bucket,
      end.start + end.hold * 0.5,
      { label: "End card lockup", kind: "end" },
      durationSec,
    );
    pushTile(
      bucket,
      end.start + end.hold - 0.04,
      { label: "End card tail", kind: "end" },
      durationSec,
    );
  } else {
    pushTile(
      bucket,
      Math.max(durationSec - 0.5, 0),
      { label: "Timeline end", kind: "end" },
      durationSec,
    );
  }

  let tiles = [...bucket.values()].sort((a, b) => a.timeSec - b.timeSec);

  if (tiles.length > MAX_TILES) {
    const keep = new Set<number>();
    const mustKeep = (t: DraftTile) =>
      t.kind === "hook" ||
      t.kind === "end" ||
      t.label.startsWith("Open") ||
      t.label.includes("Punch");
    tiles.forEach((t, i) => {
      if (mustKeep(t)) keep.add(i);
    });
    const stride = Math.ceil(tiles.length / (MAX_TILES - keep.size));
    tiles.forEach((t, i) => {
      if (keep.has(i)) return;
      if (i % stride === 0) keep.add(i);
    });
    tiles = tiles.filter((_, i) => keep.has(i)).slice(0, MAX_TILES);
  }

  for (let i = 1; i < tiles.length; i++) {
    const prev = tiles[i - 1]!;
    const cur = tiles[i]!;
    if (cur.timeSec - prev.timeSec < DEDUPE_EPS) {
      tiles[i - 1] = mergeTile(prev, cur);
      tiles.splice(i, 1);
      i -= 1;
    }
  }

  return {
    tileWidth: CONTACT_SHEET_TILE_WIDTH,
    tileHeight: CONTACT_SHEET_TILE_HEIGHT,
    columnsPerRow: CONTACT_SHEET_COLUMNS_PER_ROW,
    tiles,
  };
}