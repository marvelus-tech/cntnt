import { describe, expect, it } from "vitest";
import {
  reportAggregateBlobUploadProgress,
  studioFileKey,
} from "./studioUploadAggregate";

function mockFile(name: string, size: number, lastModified = 1): File {
  return { name, size, lastModified } as File;
}

describe("reportAggregateBlobUploadProgress", () => {
  it("weights progress by byte size across files", () => {
    const a = mockFile("a.webm", 100);
    const b = mockFile("b.mov", 300);
    const loadedByKey = new Map<string, number>([
      [studioFileKey(a), 50],
      [studioFileKey(b), 150],
    ]);
    let reported = 0;
    reportAggregateBlobUploadProgress([a, b], loadedByKey, (info) => {
      reported = info.percentage;
      expect(info.total).toBe(400);
      expect(info.loaded).toBe(200);
    });
    expect(reported).toBe(50);
  });

  it("uses clip count label for multi-file uploads", () => {
    const a = mockFile("a.webm", 10);
    const b = mockFile("b.mov", 10);
    const loadedByKey = new Map<string, number>();
    reportAggregateBlobUploadProgress([a, b], loadedByKey, (info) => {
      expect(info.fileName).toBe("2 clips");
    });
  });
});