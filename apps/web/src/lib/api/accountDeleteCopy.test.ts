import { describe, expect, it } from "vitest";
import { ACCOUNT_DELETE_CONFIRMATION } from "./accountDeleteCopy";

describe("account delete copy", () => {
  it("uses the server confirmation phrase", () => {
    expect(ACCOUNT_DELETE_CONFIRMATION).toBe("DELETE MY ACCOUNT");
  });
});