import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MEDIA_RENDER_CREDITS } from "./credits.js";
import {
  mediaRenderIdempotencyKey,
  mediaRenderRefundIdempotencyKey,
  respondInsufficientCredits,
} from "./mediaRenderBilling.js";
import { isBillingAdmin } from "./credits.js";

describe("mediaRenderIdempotencyKey", () => {
  it("keys full renders by job id and updatedAt", () => {
    assert.equal(
      mediaRenderIdempotencyKey("mj_abc", "2026-12-13T00:00:00.000Z"),
      "spend:media-render:mj_abc:full:2026-12-13T00:00:00.000Z",
    );
  });

  it("pairs refund keys with spend scope", () => {
    assert.equal(
      mediaRenderRefundIdempotencyKey("mj_abc", "2026-12-13T00:00:00.000Z"),
      "refund:media-render:mj_abc:full:2026-12-13T00:00:00.000Z",
    );
  });

  it("keys partial renders with sorted sections", () => {
    assert.equal(
      mediaRenderIdempotencyKey(
        "mj_abc",
        "2026-12-13T01:00:00.000Z",
        ["end", "hook"],
      ),
      "spend:media-render:mj_abc:partial:end,hook:2026-12-13T01:00:00.000Z",
    );
  });

  it("uses MEDIA_RENDER_CREDITS constant for menu alignment", () => {
    assert.equal(MEDIA_RENDER_CREDITS, 35);
  });
});

describe("media render billing admin bypass", () => {
  const env = {
    BILLING_ADMIN_EMAILS: "billing@test.io",
  } as NodeJS.ProcessEnv;

  it("skips spend for billing admins (same helper as generate)", () => {
    assert.equal(isBillingAdmin("billing@test.io", env), true);
  });
});

describe("respondInsufficientCredits", () => {
  it("sets 402 payload with billing path", () => {
    let statusCode = 0;
    let body: Record<string, unknown> = {};
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: Record<string, unknown>) {
        body = payload;
      },
    } as import("@vercel/node").VercelResponse;

    respondInsufficientCredits(res, 10, MEDIA_RENDER_CREDITS);
    assert.equal(statusCode, 402);
    assert.equal(body.code, "insufficient_credits");
    assert.equal(body.balance, 10);
    assert.equal(body.required, 35);
    assert.equal(body.buyUrl, "/settings/billing");
  });
});