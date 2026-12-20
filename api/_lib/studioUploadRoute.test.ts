import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import handler, { studioUploadPrefix } from "../media/studio/upload.js";
import { createSessionToken } from "./authSession.js";

function mockRes(): VercelResponse & {
  statusCode: number;
  jsonBody: unknown;
  allowHeader?: string;
} {
  const state = {
    statusCode: 0,
    jsonBody: undefined as unknown,
    allowHeader: undefined as string | undefined,
  };
  return {
    get statusCode() {
      return state.statusCode;
    },
    get jsonBody() {
      return state.jsonBody;
    },
    get allowHeader() {
      return state.allowHeader;
    },
    status(code: number) {
      state.statusCode = code;
      return this as VercelResponse;
    },
    json(body: unknown) {
      state.jsonBody = body;
      return this as VercelResponse;
    },
    setHeader(name: string, value: string) {
      if (name.toLowerCase() === "allow") state.allowHeader = value;
    },
  } as VercelResponse & {
    statusCode: number;
    jsonBody: unknown;
    allowHeader?: string;
  };
}

describe("studioUploadPrefix", () => {
  it("scopes uploads under studio-uploads/<userId>/", () => {
    assert.equal(studioUploadPrefix("abc123"), "studio-uploads/abc123/");
  });
});

describe("studio upload handler", () => {
  const env = {
    AUTH_SESSION_SECRET: "test-secret-test-secret-test-secret!!",
    BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_test",
  } as NodeJS.ProcessEnv;

  const originalEnv = { ...process.env };

  it("GET returns prefix for authenticated session", async () => {
    process.env.AUTH_SESSION_SECRET = env.AUTH_SESSION_SECRET;
    process.env.BLOB_READ_WRITE_TOKEN = env.BLOB_READ_WRITE_TOKEN;

    const token = createSessionToken("studio@example.com", env);
    assert.ok(token);
    const req = {
      method: "GET",
      headers: { cookie: `cntnt_session=${encodeURIComponent(token!)}` },
      body: {},
    } as VercelRequest;
    const res = mockRes();

    await handler(req, res);

    assert.equal(res.statusCode, 200);
    const body = res.jsonBody as { prefix?: string };
    assert.ok(body.prefix?.startsWith("studio-uploads/"));
    assert.ok(body.prefix?.endsWith("/"));

    Object.assign(process.env, originalEnv);
  });

  it("GET returns 401 without session", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = env.BLOB_READ_WRITE_TOKEN;
    delete process.env.AUTH_SESSION_SECRET;

    const req = { method: "GET", headers: {}, body: {} } as VercelRequest;
    const res = mockRes();

    await handler(req, res);

    assert.equal(res.statusCode, 401);

    Object.assign(process.env, originalEnv);
  });

  it("GET returns 503 when blob token missing", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;

    const req = { method: "GET", headers: {}, body: {} } as VercelRequest;
    const res = mockRes();

    await handler(req, res);

    assert.equal(res.statusCode, 503);

    Object.assign(process.env, originalEnv);
  });
});