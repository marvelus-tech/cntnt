import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chunkDocument,
  embedChunks,
  generateInstagramCaption,
  ingest,
  retrieveTopK,
  type StylePack,
} from "../src/index.js";

const stylePack: StylePack = {
  id: "soshl-house-default",
  name: "Soshl house",
  locale: "en-AU",
  voice: {
    tone: ["direct", "warm"],
    pov: "we",
    sentenceLength: "mixed",
  },
  platformRules: {
    instagram: { maxCaptionChars: 2200, hashtagPolicy: "minimal", emojiOk: true },
  },
  video: {
    visualPreset: "soshl-house",
    defaultBrand: { name: "Soshl", handle: "@soshl" },
  },
  banned: ["game-changer", "unlock"],
};

describe("ingest", () => {
  it("parses plain text", async () => {
    const doc = await ingest({
      name: "brief.txt",
      mime: "text/plain",
      bytes: new TextEncoder().encode("Hello from cntnt."),
    });
    assert.equal(doc.text, "Hello from cntnt.");
  });
});

describe("chunk → embed → retrieve", () => {
  it("produces chunks and scores them", async () => {
    const doc = await ingest({
      name: "long.md",
      mime: "text/markdown",
      bytes: new TextEncoder().encode("a".repeat(1500)),
    });
    const chunks = chunkDocument(doc);
    assert.ok(chunks.length > 1);
    const embedded = await embedChunks(chunks);
    const hits = await retrieveTopK(embedded, { angle: "launch" }, 3);
    assert.equal(hits.length, 3);
    assert.ok(hits[0]!.score >= hits[1]!.score);
  });
});

describe("generate (stub)", () => {
  it("returns instagram output", async () => {
    const doc = await ingest({
      name: "source.txt",
      mime: "text/plain",
      bytes: new TextEncoder().encode("Product launches next week."),
    });
    const chunks = chunkDocument(doc);
    const embedded = await embedChunks(chunks);
    const result = await generateInstagramCaption({
      projectId: "proj_test",
      stylePack,
      brief: { angle: "launch teaser" },
      chunks: embedded,
    });
    assert.equal(result.outputs[0]?.platform, "instagram");
    assert.equal(result.stub, true);
    assert.ok(result.outputs[0]!.caption.includes("shaped this caption"));
    assert.ok(!result.outputs[0]!.caption.includes("STUB"));
    assert.ok(result.recipe);
    assert.equal(result.recipe?.exportPreset, "instagram_reel_1080x1920");
    assert.equal(result.recipe?.visual?.preset, "soshl-house");
    assert.ok(
      result.recipe?.textLayers.some((l) => l.composition === "HouseKineticCaption"),
    );
    assert.ok(result.recipe?.textLayers.some((l) => l.composition === "EndCard"));
  });
});