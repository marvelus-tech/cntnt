import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseFeedbackBody } from "./feedback.js";

describe("parseFeedbackBody", () => {
  it("accepts a minimal valid payload", () => {
    const parsed = parseFeedbackBody({
      message: "Love the preview.",
      pagePath: "/generate",
    });
    assert.equal(parsed?.message, "Love the preview.");
    assert.equal(parsed?.pagePath, "/generate");
  });

  it("rejects messages without a leading slash path", () => {
    assert.equal(
      parseFeedbackBody({ message: "Hi", pagePath: "generate" }),
      null,
    );
  });

  it("ignores optional rating outside 1 through 5", () => {
    const dropped = parseFeedbackBody({
      message: "x",
      pagePath: "/",
      rating: 9,
    });
    assert.equal(dropped?.rating, undefined);
    const ok = parseFeedbackBody({ message: "x", pagePath: "/billing", rating: 4 });
    assert.equal(ok?.rating, 4);
  });
});