import { describe, expect, it, vi, beforeEach } from "vitest";
import { fetchBillingBalance } from "./billingClient";

vi.mock("../fetchJson", () => ({
  fetchJson: vi.fn(),
}));

import { fetchJson } from "../fetchJson";

describe("fetchBillingBalance billingAdmin", () => {
  beforeEach(() => {
    vi.mocked(fetchJson).mockReset();
  });

  it("passes through billingAdmin from the API", async () => {
    vi.mocked(fetchJson).mockResolvedValue({
      response: { ok: true, status: 200 } as Response,
      data: {
        balance: 0,
        balanceReels: 0,
        billingAdmin: true,
        ledger: [],
      },
    });

    const data = await fetchBillingBalance();
    expect(data.billingAdmin).toBe(true);
  });
});