import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { VercelRequest } from "@vercel/node";
import { readStripeWebhookRawBody } from "./requestBody.js";

describe("readStripeWebhookRawBody", () => {
  it("rejects a pre-parsed JSON body (signature would fail)", async () => {
    const req = { body: { id: "evt_test" } } as VercelRequest;
    await assert.rejects(
      () => readStripeWebhookRawBody(req),
      /bodyParser: false/,
    );
  });

  it("accepts a string body", async () => {
    const req = { body: '{"id":"evt_test"}' } as VercelRequest;
    const buf = await readStripeWebhookRawBody(req);
    assert.equal(buf.toString("utf8"), '{"id":"evt_test"}');
  });
});