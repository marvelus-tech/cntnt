import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ACCOUNT_DELETE_CONFIRMATION,
  accountDeletionConfirmed,
  deleteAccountForUser,
  parseAccountDeletionBody,
} from "./accountDeletion.js";
import type { SessionPayload } from "./authSession.js";

const session: SessionPayload = {
  email: "creator@example.com",
  userId: "abc123",
  exp: Date.now() + 60_000,
};

describe("accountDeletion confirmation", () => {
  it("parses JSON body fields", () => {
    assert.deepEqual(
      parseAccountDeletionBody({
        confirmEmail: "a@b.co",
        confirmPhrase: ACCOUNT_DELETE_CONFIRMATION,
      }),
      {
        confirmEmail: "a@b.co",
        confirmPhrase: ACCOUNT_DELETE_CONFIRMATION,
      },
    );
    assert.equal(parseAccountDeletionBody(null), null);
  });

  it("requires matching email and exact phrase", () => {
    assert.equal(
      accountDeletionConfirmed(session, {
        confirmEmail: "creator@example.com",
        confirmPhrase: ACCOUNT_DELETE_CONFIRMATION,
      }),
      true,
    );
    assert.equal(
      accountDeletionConfirmed(session, {
        confirmEmail: "wrong@example.com",
        confirmPhrase: ACCOUNT_DELETE_CONFIRMATION,
      }),
      false,
    );
    assert.equal(
      accountDeletionConfirmed(session, {
        confirmEmail: "creator@example.com",
        confirmPhrase: "delete",
      }),
      false,
    );
  });

  it("is case-insensitive on email", () => {
    assert.equal(
      accountDeletionConfirmed(session, {
        confirmEmail: "Creator@Example.com",
        confirmPhrase: ACCOUNT_DELETE_CONFIRMATION,
      }),
      true,
    );
  });
});

describe("deleteAccountForUser", () => {
  it("refuses without Postgres", async () => {
    await assert.rejects(
      () => deleteAccountForUser("u1", "creator@example.com", {}),
      /POSTGRES_URL required/,
    );
  });
});