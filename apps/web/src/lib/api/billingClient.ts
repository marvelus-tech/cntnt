import { fetchJson } from "../fetchJson";

export type BillingSku = "topup_mini" | "topup_boost";

export interface LedgerRow {
  id: string;
  deltaCredits: number;
  balanceAfter: number;
  kind: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface BillingBalanceResponse {
  balance: number;
  balanceReels?: number;
  freeWatermarkedTrialAvailable?: boolean;
  ledger: LedgerRow[];
}

export async function fetchBillingBalance(): Promise<BillingBalanceResponse> {
  const { response, data } = await fetchJson<BillingBalanceResponse & { error?: string }>(
    "/api/billing/balance",
    { credentials: "include" },
  );
  if (response.status === 401) {
    throw new Error("Sign in required");
  }
  if (!response.ok) {
    throw new Error(data.error ?? "Could not load balance");
  }
  return {
    balance: data.balance ?? 0,
    balanceReels: data.balanceReels,
    freeWatermarkedTrialAvailable: data.freeWatermarkedTrialAvailable,
    ledger: data.ledger ?? [],
  };
}

export async function startBillingCheckout(sku: BillingSku): Promise<string> {
  const { response, data } = await fetchJson<{ url?: string; error?: string }>(
    "/api/billing/checkout",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ sku }),
    },
  );
  if (response.status === 401) {
    throw new Error("Sign in required");
  }
  if (!response.ok || !data.url) {
    throw new Error(data.error ?? "Could not start checkout");
  }
  return data.url;
}