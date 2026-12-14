import { describe, expect, it } from "vitest";
import {
  validateStudioFileAdd,
  studioFileRejectMessage,
  totalMediaBytes,
} from "./studioSourceFiles";

function mockFile(name: string, size: number, type = "video/mp4"): File {
  const file = new File([new Uint8Array(8)], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

describe("validateStudioFileAdd", () => {
  it("allows manifest-sized video under per-file cap", () => {
    const file = mockFile("clip.mov", 89 * 1024 * 1024, "video/quicktime");
    const check = validateStudioFileAdd(file, []);
    expect(check.ok).toBe(true);
  });

  it("rejects document over 10 MB", () => {
    const file = mockFile("brief.pdf", 11 * 1024 * 1024, "application/pdf");
    const check = validateStudioFileAdd(file, []);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(studioFileRejectMessage(file, check.reason)).toContain("10 MB");
    }
  });

  it("rejects media total over 250 MB", () => {
    const a = mockFile("a.mov", 130 * 1024 * 1024);
    const b = mockFile("b.mov", 130 * 1024 * 1024);
    expect(totalMediaBytes([a])).toBe(130 * 1024 * 1024);
    const check = validateStudioFileAdd(b, [a]);
    expect(check.ok).toBe(false);
  });
});