import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createSessionToken,
  sessionMatchesUserRow,
  verifySessionToken,
  type SessionPayload,
} from "./authSession.js";
import {
  legacyUserIdFromEmail,
  newUserId,
  type UserAuthRecord,
} from "./users.js";

const env = {
  AUTH_SESSION_SECRET: "test-secret-test-secret-test-secret!!",
} as NodeJS.ProcessEnv;

const email = "creator@example.com";

describe("sessionMatchesUserRow", () => {
  const legacyId = legacyUserIdFromEmail(email);

  it("rejects when user row is missing after account deletion", () => {
    const payload: SessionPayload = {
      email,
      userId: legacyId,
      exp: Date.now() + 60_000,
      accountEpoch: "old-epoch",
    };
    assert.equal(sessionMatchesUserRow(payload, null, true), false);
  });

  it("rejects old session after re-sign-up with new user id", () => {
    const payload: SessionPayload = {
      email,
      userId: legacyId,
      exp: Date.now() + 60_000,
    };
    const newAccount: UserAuthRecord = {
      id: newUserId(),
      email,
      accountEpoch: "fresh-epoch",
    };
    assert.notEqual(newAccount.id, legacyId);
    assert.equal(sessionMatchesUserRow(payload, newAccount, true), false);
  });

  it("rejects when account_epoch in cookie does not match database", () => {
    const row: UserAuthRecord = {
      id: legacyId,
      email,
      accountEpoch: "live-epoch",
    };
    const payload: SessionPayload = {
      email,
      userId: legacyId,
      exp: Date.now() + 60_000,
      accountEpoch: "stale-epoch",
    };
    assert.equal(sessionMatchesUserRow(payload, row, true), false);
  });

  it("allows legacy cookies without accountEpoch after migration", () => {
    const row: UserAuthRecord = {
      id: legacyId,
      email,
      accountEpoch: "migrated-epoch",
    };
    const payload: SessionPayload = {
      email,
      userId: legacyId,
      exp: Date.now() + 60_000,
    };
    assert.equal(sessionMatchesUserRow(payload, row, true), true);
  });

  it("accepts cookie when epoch matches", () => {
    const epoch = "same-epoch";
    const row: UserAuthRecord = { id: legacyId, email, accountEpoch: epoch };
    const payload: SessionPayload = {
      email,
      userId: legacyId,
      exp: Date.now() + 60_000,
      accountEpoch: epoch,
    };
    assert.equal(sessionMatchesUserRow(payload, row, true), true);
  });
});

describe("createSessionToken", () => {
  it("embeds userId and accountEpoch from sign-in", () => {
    const userId = newUserId();
    const accountEpoch = "epoch-123";
    const token = createSessionToken(email, env, {
      email,
      userId,
      accountEpoch,
    });
    assert.ok(token);
    const parsed = verifySessionToken(token!, env);
    assert.ok(parsed);
    assert.equal(parsed!.userId, userId);
    assert.equal(parsed!.accountEpoch, accountEpoch);
    assert.notEqual(parsed!.userId, legacyUserIdFromEmail(email));
  });
});