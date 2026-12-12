import { describe, expect, it } from "vitest";
import { fetchJson, sanitizeClientErrorMessage } from "./fetchJson";

describe("sanitizeClientErrorMessage", () => {
  it("strips Vercel NOT_FOUND request ids", () => {
    const raw = `The page could not be found

NOT_FOUND

cle1::6mcfm-1797117714915-9a875d5f0329`;
    expect(sanitizeClientErrorMessage(raw, 404)).toBe(
      "Couldn't complete the request. Try again.",
    );
  });
});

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

  it("sanitizes Vercel plain-text 404 bodies", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        "The page could not be found\n\nNOT_FOUND\n\niad1::abc-123",
        {
          status: 404,
          headers: { "content-type": "text/plain" },
        },
      );

    await expect(fetchJson("/api/runs")).rejects.toMatchObject({
      message: "Couldn't complete the request. Try again.",
      status: 404,
    });

    globalThis.fetch = original;
  });
});