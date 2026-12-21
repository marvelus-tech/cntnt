import { useCallback, useEffect, useState } from "react";
import { walletReelsFromCredits } from "../lib/creditsConfig";
import { fetchBillingBalance } from "../lib/api/billingClient";

export function useCreditBalance(authenticated: boolean, loading: boolean) {
  const [balance, setBalance] = useState<number | null>(null);
  const [balanceReels, setBalanceReels] = useState<number | null>(null);
  const [freeWatermarkedTrialAvailable, setFreeWatermarkedTrialAvailable] =
    useState(false);
  const [balanceLoading, setBalanceLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!authenticated) {
      setBalance(null);
      setBalanceReels(null);
      setFreeWatermarkedTrialAvailable(false);
      return;
    }
    setBalanceLoading(true);
    try {
      const data = await fetchBillingBalance();
      setBalance(data.balance);
      setBalanceReels(
        typeof data.balanceReels === "number"
          ? data.balanceReels
          : walletReelsFromCredits(data.balance),
      );
      setFreeWatermarkedTrialAvailable(
        Boolean(data.freeWatermarkedTrialAvailable),
      );
    } catch {
      setBalance(null);
      setBalanceReels(null);
      setFreeWatermarkedTrialAvailable(false);
    } finally {
      setBalanceLoading(false);
    }
  }, [authenticated]);

  useEffect(() => {
    if (loading) return;
    void reload();
  }, [loading, reload]);

  return {
    balance,
    balanceReels,
    freeWatermarkedTrialAvailable,
    balanceLoading,
    reloadBalance: reload,
  };
}