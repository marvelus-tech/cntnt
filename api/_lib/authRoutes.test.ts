import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  authPathSegments,
  authPathSegmentsFromUrl,
  handleMagicLink,
} from "./authRoutes.js";

describe("authPathSegmentsFromUrl", () => {
  it("parses magic-link from pathname", () => {
    assert.deepEqual(
      authPathSegmentsFromUrl("/api/auth/magic-link"),
      ["magic-link"],
    );
  });

  it("parses nested api keys path", () => {
    assert.deepEqual(authPathSegmentsFromUrl("/api/auth/keys/abc"), [
      "keys",
      "abc",
    ]);
  });

  it("parses account delete path", () => {
    assert.deepEqual(authPathSegmentsFromUrl("/api/auth/account/delete"), [
      "account",
      "delete",
    ]);
  });

  it("returns empty for bare auth prefix", () => {
    assert.deepEqual(authPathSegmentsFromUrl("/api/auth"), []);
  });
});

describe("authPathSegments", () => {
  it("prefers query.path over URL", () => {
    assert.deepEqual(
      authPathSegments({ path: "session" }, "/api/auth/magic-link"),
      ["session"],
    );
  });

  it("falls back to URL when query.path is missing", () => {
    assert.deepEqual(
      authPathSegments({}, "/api/auth/magic-link"),
      ["magic-link"],
    );
  });
});

function mockRes(): VercelResponse & {
  statusCode: number;
  jsonBody: unknown;
} {
  const state = { statusCode: 0, jsonBody: undefined as unknown };
  return {
    get statusCode() {
      return state.statusCode;
    },
    get jsonBody() {
      return state.jsonBody;
    },
    status(code: number) {
      state.statusCode = code;
      return this as VercelResponse;
    },
    json(data: unknown) {
      state.jsonBody = data;
      return this as VercelResponse;
    },
    setHeader: () => this as VercelResponse,
  } as VercelResponse & { statusCode: number; jsonBody: unknown };
}

describe("handleMagicLink POST", () => {
  const saved = {
    NODE_ENV: process.env.NODE_ENV,
    AUTH_EMAIL_API_KEY: process.env.AUTH_EMAIL_API_KEY,
    AUTH_EMAIL_FROM: process.env.AUTH_EMAIL_FROM,
    AUTH_SESSION_SECRET: process.env.AUTH_SESSION_SECRET,
    APP_URL: process.env.APP_URL,
  };

  function restoreEnv() {
    for (const [key, val] of Object.entries(saved)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  }

  it("returns 501 in production when email env is missing", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.AUTH_EMAIL_API_KEY;
    delete process.env.AUTH_EMAIL_FROM;
    const res = mockRes();
    await handleMagicLink(
      { method: "POST", body: { email: "a@example.com" } } as VercelRequest,
      res,
    );
    restoreEnv();
    assert.equal(res.statusCode, 501);
    assert.equal(
      (res.jsonBody as { error?: string }).error,
      "We could not send email right now. Try again later.",
    );
  });

  it("returns stub preview in non-production without email key", async () => {
    process.env.NODE_ENV = "test";
    delete process.env.AUTH_EMAIL_API_KEY;
    const res = mockRes();
    await handleMagicLink(
      { method: "POST", body: { email: "a@example.com" } } as VercelRequest,
      res,
    );
    restoreEnv();
    assert.equal(res.statusCode, 200);
    const body = res.jsonBody as { stub?: boolean; previewLink?: string };
    assert.equal(body.stub, true);
    assert.match(body.previewLink ?? "", /\/api\/auth\/callback\?token=/);
  });

  it("embeds safe returnTo as next on the magic link", async () => {
    process.env.NODE_ENV = "test";
    delete process.env.AUTH_EMAIL_API_KEY;
    process.env.APP_URL = "https://r33l.si";
    process.env.AUTH_SESSION_SECRET =
      "test-secret-test-secret-test-secret!!";
    const res = mockRes();
    await handleMagicLink(
      {
        method: "POST",
        body: { email: "a@example.com", returnTo: "/settings/billing" },
      } as VercelRequest,
      res,
    );
    restoreEnv();
    assert.equal(res.statusCode, 200);
    const body = res.jsonBody as { previewLink?: string };
    const url = new URL(body.previewLink ?? "https://x/");
    assert.equal(url.searchParams.get("next"), "/settings/billing");
  });

  it("emails in production and omits previewLink", async () => {
    const fetchMock = mock.fn(async () =>
      new Response(JSON.stringify({ id: "1" }), { status: 200 }),
    );
    mock.method(globalThis, "fetch", fetchMock);

    process.env.NODE_ENV = "production";
    process.env.AUTH_EMAIL_API_KEY = "re_test";
    process.env.AUTH_EMAIL_FROM = "hello@test.dev";
    process.env.APP_URL = "https://r33l.si";
    process.env.AUTH_SESSION_SECRET =
      "test-secret-test-secret-test-secret!!";

    const res = mockRes();
    await handleMagicLink(
      { method: "POST", body: { email: "a@example.com" } } as VercelRequest,
      res,
    );

    mock.restoreAll();
    restoreEnv();

    assert.equal(res.statusCode, 200);
    const body = res.jsonBody as { ok?: boolean; previewLink?: string };
    assert.equal(body.ok, true);
    assert.equal(body.previewLink, undefined);
    assert.equal(fetchMock.mock.callCount(), 1);
  });
});