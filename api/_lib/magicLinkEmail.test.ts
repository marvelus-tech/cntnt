import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import {
  magicLinkResendFrom,
  sendMagicLinkViaResend,
} from "./magicLinkEmail.js";

describe("magicLinkResendFrom", () => {
  it("rewrites legacy Soshl display name to R33L", () => {
    assert.equal(
      magicLinkResendFrom("Soshl <auth@info.enpassant.cam>"),
      "R33L <auth@info.enpassant.cam>",
    );
  });

  it("adds R33L when env is bare email", () => {
    assert.equal(
      magicLinkResendFrom("auth@info.enpassant.cam"),
      "R33L <auth@info.enpassant.cam>",
    );
  });
});

describe("sendMagicLinkViaResend", () => {
  it("POSTs to Resend with bearer key and recipient", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchFn = mock.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
    });

    const result = await sendMagicLinkViaResend({
      to: "User@Example.com",
      link: "https://r33l.si/api/auth/callback?token=abc",
      from: "R33L <auth@info.enpassant.cam>",
      apiKey: "re_test_key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    assert.equal(result.ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.url, "https://api.resend.com/emails");
    assert.equal(
      (calls[0]?.init?.headers as Record<string, string>)?.Authorization,
      "Bearer re_test_key",
    );
    const body = JSON.parse(String(calls[0]?.init?.body));
    assert.equal(body.from, "R33L <auth@info.enpassant.cam>");
    assert.match(body.subject, /R33L sign-in link/);
    assert.deepEqual(body.to, ["User@Example.com"]);
    assert.match(body.html, /callback\?token=abc/);
  });

  it("forces R33L from when env still says Soshl", async () => {
    const calls: { init?: RequestInit }[] = [];
    const fetchFn = mock.fn(async (_url, init?: RequestInit) => {
      calls.push({ init });
      return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
    });
    await sendMagicLinkViaResend({
      to: "a@b.com",
      link: "https://example.com/l",
      from: "Soshl <auth@info.enpassant.cam>",
      apiKey: "re_test_key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    const body = JSON.parse(String(calls[0]?.init?.body));
    assert.equal(body.from, "R33L <auth@info.enpassant.cam>");
  });

  it("returns failure status when Resend errors", async () => {
    const fetchFn = mock.fn(async () => new Response("{}", { status: 403 }));
    const result = await sendMagicLinkViaResend({
      to: "a@b.com",
      link: "https://example.com/l",
      from: "x@y.com",
      apiKey: "re_bad",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.status, 403);
  });
});