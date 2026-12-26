import { describe, expect, it, vi, beforeEach } from "vitest";
import { submitFeedback } from "./feedbackClient";

vi.mock("../fetchJson", () => ({
  fetchJson: vi.fn(),
}));

import { fetchJson } from "../fetchJson";

describe("submitFeedback", () => {
  beforeEach(() => {
    vi.mocked(fetchJson).mockReset();
  });

  it("throws when the API reports an error", async () => {
    vi.mocked(fetchJson).mockResolvedValue({
      response: { ok: false, status: 400 } as Response,
      data: { error: "Invalid feedback payload" },
    });

    await expect(
      submitFeedback({ message: "Hi", pagePath: "/generate" }),
    ).rejects.toThrow(/Invalid/);
  });

  it("resolves on ok", async () => {
    vi.mocked(fetchJson).mockResolvedValue({
      response: { ok: true, status: 200 } as Response,
      data: { ok: true },
    });

    await expect(
      submitFeedback({ message: "Great", pagePath: "/" }),
    ).resolves.toBeUndefined();
  });
});