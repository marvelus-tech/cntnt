import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  exportDownloadFilename,
  isJobDownloadable,
} from "./mediaJobDownload.js";

describe("media job download", () => {
  it("formats attachment filename", () => {
    assert.equal(exportDownloadFilename("mj_abc"), "r33l-mj_abc.mp4");
  });

  it("allows succeeded jobs with trusted blob URLs", () => {
    assert.equal(
      isJobDownloadable({
        id: "mj_1",
        createdAt: "",
        updatedAt: "",
        status: "succeeded",
        recipe: { schemaVersion: "1.0.0", durationSec: 1 },
        outputMp4Url:
          "https://abc.public.blob.vercel-storage.com/media-outputs/mj_1.mp4",
        downloadReady: true,
      }),
      true,
    );
  });

  it("rejects in-flight renders", () => {
    assert.equal(
      isJobDownloadable({
        id: "mj_1",
        createdAt: "",
        updatedAt: "",
        status: "rendering",
        recipe: { schemaVersion: "1.0.0", durationSec: 1 },
      }),
      false,
    );
  });
});