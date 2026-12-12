import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  authPathSegments,
  authPathSegmentsFromUrl,
} from "./authRoutes.js";

describe("authPathSegmentsFromUrl", () => {
  it("parses magic-link from pathname", () => {
    assert.deepEqual(
      authPathSegmentsFromUrl("/api/auth/magic-link"),
      ["magic-link"],
    );
  });

  it("parses nested api keys path", () => {
    assert.deepEqual(authPathSegmentsFromUrl("/api/auth/keys/abc"), [
      "keys",
      "abc",
    ]);
  });

  it("returns empty for bare auth prefix", () => {
    assert.deepEqual(authPathSegmentsFromUrl("/api/auth"), []);
  });
});

describe("authPathSegments", () => {
  it("prefers query.path over URL", () => {
    assert.deepEqual(
      authPathSegments({ path: "session" }, "/api/auth/magic-link"),
      ["session"],
    );
  });

  it("falls back to URL when query.path is missing", () => {
    assert.deepEqual(
      authPathSegments({}, "/api/auth/magic-link"),
      ["magic-link"],
    );
  });
});