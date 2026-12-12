import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  houseStudioSectionFromWorker,
  houseWorkerSectionKey,
  houseWorkerSectionKeys,
  resolveHouseExportEncode,
} from "../src/houseExport.js";

describe("house export ladder (phase 13)", () => {
  it("maps body to rest for worker section keys", () => {
    assert.equal(houseWorkerSectionKey("hook"), "hook");
    assert.equal(houseWorkerSectionKey("body"), "rest");
    assert.equal(houseWorkerSectionKey("end"), "end");
    assert.deepEqual(houseWorkerSectionKeys(), ["hook", "rest", "end"]);
    assert.equal(houseStudioSectionFromWorker("rest"), "body");
  });

  it("resolves reference encode presets", () => {
    const master = resolveHouseExportEncode("master");
    assert.equal(master.video.crf, 15);
    assert.equal(master.audio.bitrate, "256k");

    const chat = resolveHouseExportEncode("chat");
    assert.equal(chat.video.crf, 23);
    assert.equal(chat.video.maxrate, "9M");
    assert.equal(chat.audio.copyFromMaster, true);

    const small = resolveHouseExportEncode("small");
    assert.equal(small.video.bitrate, "2200k");
    assert.equal(small.audio.bitrate, "128k");
  });
});