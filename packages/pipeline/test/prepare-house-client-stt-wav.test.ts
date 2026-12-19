import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { prepareHouseReel } from "../src/reel/prepareHouseReel.js";
import {
  encodeMonoPcm16Wav,
  STT_WAV_SAMPLE_RATE,
} from "../src/reel/sttWav.js";
import type { TranscribeProvider } from "../src/reel/transcribe.js";

describe("prepareHouseReel browser STT WAV", () => {
  it("skips Modal extract when client sttWavBase64 is present", async () => {
    const wav = encodeMonoPcm16Wav(
      new Float32Array([0, 0.1, -0.1, 0.05]),
      STT_WAV_SAMPLE_RATE,
    );
    const modal = mock.fn(async () => {
      throw new Error("Modal should not run");
    });
    const provider: TranscribeProvider = async () => ({
      takeId: "main",
      model: "test",
      language: "en",
      stub: false,
      words: [{ text: "ok", start: 0, end: 0.3 }],
    });

    const logs: string[] = [];
    const result = await prepareHouseReel(
      {
        assets: [
          {
            name: "voiceover.webm",
            mime: "audio/webm",
            base64: Buffer.from("not-real-webm").toString("base64"),
            sttWavBase64: Buffer.from(wav).toString("base64"),
          },
        ],
        brand: { name: "Test" },
      },
      {
        transcribeProvider: provider,
        modalAudioExtract: modal,
        logModalExtract: (m) => logs.push(m),
        tryFfmpegExtract: false,
      },
    );

    assert.equal(result.stubPipeline, false);
    assert.equal(modal.mock.callCount(), 0);
    assert.ok(logs.some((l) => l.includes("browser-stt-wav")));
  });
});