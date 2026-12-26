import { describe, expect, it, vi } from "vitest";
import {
  STUDIO_UPLOAD_BYTE_WEIGHT,
  StudioUploadProgressTracker,
  formatUploadingFileStatus,
} from "./studioUploadProgress";

function mockFile(name: string, size: number, lastModified = 1): File {
  return { name, size, lastModified } as File;
}

describe("formatUploadingFileStatus", () => {
  it("includes file index for multi-file uploads", () => {
    expect(formatUploadingFileStatus("clip2.mov", 2, 3)).toBe(
      "Uploading clip2.mov (2 of 3)…",
    );
  });
});

describe("StudioUploadProgressTracker", () => {
  it("uses stable file order when uploads finish out of order", () => {
    const first = mockFile("clip1.mov", 200);
    const second = mockFile("clip2.mov", 400);
    const third = mockFile("voiceover.mp3", 100);
    const lines: string[] = [];
    const tracker = new StudioUploadProgressTracker(
      [first, second, third],
      new Map(),
      (info) => {
        lines.push(info.statusLine);
      },
    );
    tracker.reportFileBytes(second, 200);
    tracker.reportFileBytes(third, 50);
    expect(lines.at(-1)).toContain("clip1.mov (1 of 3)");
    tracker.markFileBytesComplete(first);
    expect(lines.at(-1)).toContain("clip2.mov (2 of 3)");
    tracker.markFileBytesComplete(second);
    tracker.markFileBytesComplete(third);
    expect(lines.at(-1)).toContain("(3 of 3)");
    tracker.stop();
  });

  it("keeps percent monotonic across files", () => {
    const a = mockFile("a.mov", 100);
    const b = mockFile("b.mov", 300);
    const seen: number[] = [];
    const tracker = new StudioUploadProgressTracker(
      [a, b],
      new Map(),
      (info) => {
        seen.push(info.percent);
      },
    );
    tracker.reportFileBytes(a, 50);
    tracker.reportFileBytes(a, 100);
    tracker.markFileBytesComplete(a);
    tracker.reportFileBytes(b, 150);
    for (let i = 1; i < seen.length; i += 1) {
      expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]!);
    }
    tracker.markFileBytesComplete(b);
    expect(seen.at(-1)).toBeCloseTo(STUDIO_UPLOAD_BYTE_WEIGHT * 100, 0);
  });

  it("creeps progress during server processing", () => {
    vi.useFakeTimers();
    const file = mockFile("solo.mov", 100);
    const percents: number[] = [];
    const tracker = new StudioUploadProgressTracker(
      [file],
      new Map(),
      (info) => {
        percents.push(info.percent);
      },
    );
    tracker.markFileBytesComplete(file);
    tracker.startServerProcessing();
    vi.advanceTimersByTime(5_000);
    tracker.stop();
    vi.useRealTimers();
    expect(percents.length).toBeGreaterThan(1);
    expect(percents.at(-1)).toBeGreaterThan(percents[0]!);
  });
});