import type { HouseRenderSection, HouseSectionRange } from "@cntnt/edit-recipe";

export interface PartialSegmentFile {
  section: HouseRenderSection;
  path: string;
}

/** Sections to render this pass (full build when omitted). */
export function sectionsRequested(
  renderSections: HouseRenderSection[] | undefined,
): HouseRenderSection[] {
  if (!renderSections?.length) {
    return ["hook", "body", "end"];
  }
  const order: HouseRenderSection[] = ["hook", "body", "end"];
  return order.filter((s) => renderSections.includes(s));
}

export function rangeForSection(
  ranges: HouseSectionRange[],
  section: HouseRenderSection,
): HouseSectionRange {
  const found = ranges.find((r) => r.section === section);
  if (!found) {
    throw new Error(`Missing section range for ${section}`);
  }
  return found;
}

export function sectionDurationSec(range: HouseSectionRange): number {
  return Math.max(0.05, range.endSec - range.startSec);
}

/** ffmpeg concat demuxer list file lines (stream copy). */
export function buildConcatDemuxerLines(
  segments: PartialSegmentFile[],
): string {
  return segments.map((s) => `file '${s.path.replace(/'/g, "'\\''")}'`).join("\n");
}

/**
 * Replace listed sections in a full segment map, then return ordered paths hook→body→end.
 */
export function mergeSegmentFiles(
  existing: Partial<Record<HouseRenderSection, string>>,
  fresh: PartialSegmentFile[],
): PartialSegmentFile[] {
  const merged = { ...existing };
  for (const seg of fresh) {
    merged[seg.section] = seg.path;
  }
  const order: HouseRenderSection[] = ["hook", "body", "end"];
  return order
    .filter((s) => merged[s])
    .map((s) => ({ section: s, path: merged[s]! }));
}