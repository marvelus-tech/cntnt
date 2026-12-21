import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { VercelRequest } from "@vercel/node";
import {
  API_KEY_PREFIX,
  LEGACY_API_KEY_PREFIX,
  apiKeyDisplayPrefix,
  hashApiKey,
  isApiKeyBearerSecret,
} from "./apiKeys.js";
import { resolvePrincipal, isApiKeyPrincipal } from "./resolvePrincipal.js";
import { usageEventToRow } from "./usage.js";
import { createSessionToken } from "./authSession.js";

describe("api key hashing", () => {
  it("hash is stable and prefix is display-only", () => {
    const secret = `${API_KEY_PREFIX}abcdefghijklmnopqrstuvwxyz`;
    const h1 = hashApiKey(secret);
    const h2 = hashApiKey(secret);
    assert.equal(h1, h2);
    assert.equal(h1.length, 64);
    assert.equal(apiKeyDisplayPrefix(secret), "abcdefgh");
    assert.notEqual(apiKeyDisplayPrefix(secret), secret);
  });

  it("accepts legacy cntnt_ prefix for verify", () => {
    const legacy = `${LEGACY_API_KEY_PREFIX}legacykeymaterial`;
    assert.equal(isApiKeyBearerSecret(legacy), true);
    assert.equal(apiKeyDisplayPrefix(legacy), "legacyke");
    assert.equal(isApiKeyBearerSecret("sk_live_fake"), false);
  });
});

describe("resolvePrincipal", () => {
  const env = {
    AUTH_SESSION_SECRET: "test-secret-test-secret-test-secret!!",
  } as NodeJS.ProcessEnv;

  it("resolves session cookie without postgres", async () => {
    const token = createSessionToken("agent@example.com", env);
    assert.ok(token);
    const req = {
      headers: {
        cookie: `cntnt_session=${encodeURIComponent(token)}`,
      },
    } as VercelRequest;
    const principal = await resolvePrincipal(req, env);
    assert.ok(principal);
    assert.equal(isApiKeyPrincipal(principal), false);
    if (!isApiKeyPrincipal(principal)) {
      assert.equal(principal.email, "agent@example.com");
    }
  });

  it("returns null for bearer without postgres", async () => {
    const req = {
      headers: { authorization: `Bearer ${API_KEY_PREFIX}fake` },
    } as VercelRequest;
    const principal = await resolvePrincipal(req, env);
    assert.equal(principal, null);
  });
});

describe("usage event shape", () => {
  it("maps to postgres row fields", () => {
    const row = usageEventToRow({
      userId: "u1",
      runId: "run_abc",
      model: "grok-4-1-fast-non-reasoning",
      inputTokens: 10.7,
      outputTokens: 3.2,
      latencyMs: 99.1,
      stub: false,
      source: "api",
    });
    assert.equal(row.user_id, "u1");
    assert.equal(row.run_id, "run_abc");
    assert.equal(row.input_tokens, 10);
    assert.equal(row.output_tokens, 3);
    assert.equal(row.latency_ms, 99);
    assert.equal(row.source, "api");
  });
});