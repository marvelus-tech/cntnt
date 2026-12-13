import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CREDIT_MENU,
  MEDIA_RENDER_CREDITS,
  MIN_CREDITS_PER_GENERATE,
  RECIPE_LLM_SURCHARGE_CREDITS,
  STARTER_MONTHLY_CREDITS,
  TOPUP_MINI_CREDITS,
  creditsForGenerateSuccess,
  creditsForUsage,
  idempotentLedgerResult,
  isBillingAdmin,
} from "./credits.js";

describe("creditsForGenerateSuccess", () => {
  it("charges zero on offline stub runs with no xAI usage", () => {
    assert.equal(creditsForGenerateSuccess({ stub: true }), 0);
    assert.equal(
      creditsForGenerateSuccess({
        stub: true,
        usage: { inputTokens: 0, outputTokens: 0 },
      }),
      0,
    );
  });

  it("charges token usage when stub true but caption hit xAI", () => {
    const usage = { inputTokens: 400, outputTokens: 60 };
    assert.equal(
      creditsForGenerateSuccess({ stub: true, usage }),
      creditsForUsage(usage),
    );
  });

  it("uses menu default when no token usage", () => {
    assert.equal(
      creditsForGenerateSuccess({ stub: false }),
      CREDIT_MENU.studio_generate,
    );
  });

  it("uses token formula when usage is present", () => {
    assert.equal(
      creditsForGenerateSuccess({
        stub: false,
        usage: { inputTokens: 10_000, outputTokens: 20_000 },
      }),
      creditsForUsage({ inputTokens: 10_000, outputTokens: 20_000 }),
    );
  });
});

describe("creditsForUsage", () => {
  it("applies floor when token cost is tiny", () => {
    assert.equal(
      creditsForUsage({ inputTokens: 100, outputTokens: 50 }),
      MIN_CREDITS_PER_GENERATE,
    );
  });

  it("scales with input and output tokens", () => {
    // 0.15 * 10 + 0.6 * 20 = 1.5 + 12 = 13.5 -> 14
    assert.equal(
      creditsForUsage({ inputTokens: 10_000, outputTokens: 20_000 }),
      14,
    );
  });

  it("adds recipe surcharge when requested", () => {
    const base = creditsForUsage({ inputTokens: 100, outputTokens: 50 });
    const withRecipe = creditsForUsage(
      { inputTokens: 100, outputTokens: 50 },
      { includeRecipeSurcharge: true },
    );
    assert.equal(withRecipe, base + RECIPE_LLM_SURCHARGE_CREDITS);
  });
});

describe("locked SKUs", () => {
  it("matches R33L home pricing constants", () => {
    assert.equal(TOPUP_MINI_CREDITS, 100);
    assert.equal(STARTER_MONTHLY_CREDITS, 380);
    assert.equal(CREDIT_MENU.studio_generate, 12);
    assert.equal(CREDIT_MENU.render, 35);
    assert.equal(MEDIA_RENDER_CREDITS, CREDIT_MENU.render);
    assert.equal(CREDIT_MENU.bundle, 40);
    assert.equal(CREDIT_MENU.studio_generate + CREDIT_MENU.render - CREDIT_MENU.bundle, 7);
  });
});

describe("isBillingAdmin", () => {
  const env = {
    BILLING_ADMIN_EMAILS: "Owner@Example.com, dev@test.io",
  } as NodeJS.ProcessEnv;

  it("matches case-insensitive comma list", () => {
    assert.equal(isBillingAdmin("owner@example.com", env), true);
    assert.equal(isBillingAdmin("dev@test.io", env), true);
    assert.equal(isBillingAdmin("other@test.io", env), false);
  });

  it("returns false when env unset", () => {
    assert.equal(isBillingAdmin("owner@example.com", {} as NodeJS.ProcessEnv), false);
  });
});

describe("ledger idempotency", () => {
  it("replays prior balance from existing ledger row", () => {
    const result = idempotentLedgerResult({
      id: "cred_abc",
      balance_after: 188,
      delta_credits: 100,
    });
    assert.equal(result.duplicated, true);
    assert.equal(result.ledgerId, "cred_abc");
    assert.equal(result.balanceAfter, 188);
    assert.equal(result.deltaCredits, 100);
  });

  it("spend replay returns negative delta unchanged", () => {
    const result = idempotentLedgerResult({
      id: "cred_spend",
      balance_after: 65,
      delta_credits: -35,
    });
    assert.equal(result.balanceAfter, 65);
    assert.equal(result.deltaCredits, -35);
  });
});