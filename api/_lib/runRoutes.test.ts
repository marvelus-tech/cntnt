import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  runIdFromSegments,
  runsPathSegments,
  runsPathSegmentsFromUrl,
} from "./runRoutes.js";

describe("runsPathSegmentsFromUrl", () => {
  it("parses list path", () => {
    assert.deepEqual(runsPathSegmentsFromUrl("/api/runs"), []);
  });

  it("parses run id path", () => {
    assert.deepEqual(runsPathSegmentsFromUrl("/api/runs/run_abc"), ["run_abc"]);
  });
});

describe("runsPathSegments", () => {
  it("falls back to URL when query.path is missing", () => {
    assert.deepEqual(runsPathSegments({}, "/api/runs/run_xyz"), ["run_xyz"]);
  });
});

describe("runIdFromSegments", () => {
  it("returns first segment", () => {
    assert.equal(runIdFromSegments(["run_1", "extra"]), "run_1");
  });
});