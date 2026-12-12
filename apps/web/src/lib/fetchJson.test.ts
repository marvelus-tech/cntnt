import { describe, expect, it } from "vitest";
import { fetchJson } from "./fetchJson";

describe("fetchJson", () => {
  it("throws a readable error for plain-text bodies", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response("This Serverless Function has crashed", {
        status: 500,
        headers: { "content-type": "text/plain" },
      });

    await expect(fetchJson("/api/runs")).rejects.toMatchObject({
      message: expect.stringContaining("This Serverless Function"),
      status: 500,
    });

    globalThis.fetch = original;
  });
});