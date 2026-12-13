import { useCallback, useEffect, useState } from "react";
import { fetchBillingBalance } from "../lib/api/billingClient";

export function useCreditBalance(authenticated: boolean, loading: boolean) {
  const [balance, setBalance] = useState<number | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!authenticated) {
      setBalance(null);
      return;
    }
    setBalanceLoading(true);
    try {
      const data = await fetchBillingBalance();
      setBalance(data.balance);
    } catch {
      setBalance(null);
    } finally {
      setBalanceLoading(false);
    }
  }, [authenticated]);

  useEffect(() => {
    if (loading) return;
    void reload();
  }, [loading, reload]);

  return { balance, balanceLoading, reloadBalance: reload };
}