import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isBlobNotFoundError } from "./blobErrors.js";
import { BlobDeletionError } from "./userBlobPurge.js";

describe("isBlobNotFoundError", () => {
  it("treats 404-shaped errors as not found", () => {
    assert.equal(isBlobNotFoundError({ status: 404, message: "x" }), true);
    assert.equal(isBlobNotFoundError(new Error("Blob not found")), true);
    assert.equal(isBlobNotFoundError(new Error("network reset")), false);
  });

  it("wraps non-not-found delete failures", () => {
    const err = new BlobDeletionError("fail", "media-outputs/x.mp4", new Error("timeout"));
    assert.equal(err.ref, "media-outputs/x.mp4");
  });
});