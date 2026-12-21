import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_XAI_CHAT_MODEL,
  DEFAULT_XAI_VISION_MODEL,
  resolveXaiChatModel,
  resolveXaiVisionModel,
} from "../src/xaiModels.js";

describe("xaiModels", () => {
  it("uses defaults when env unset", () => {
    assert.equal(resolveXaiChatModel({}), DEFAULT_XAI_CHAT_MODEL);
    assert.equal(resolveXaiVisionModel({}), DEFAULT_XAI_VISION_MODEL);
  });

  it("honors env overrides", () => {
    assert.equal(
      resolveXaiChatModel({ XAI_CHAT_MODEL: "grok-4" }),
      "grok-4",
    );
    assert.equal(
      resolveXaiVisionModel({ XAI_VISION_MODEL: "grok-4" }),
      "grok-4",
    );
  });
});