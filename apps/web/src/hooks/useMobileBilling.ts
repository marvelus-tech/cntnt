import { useEffect, useState } from "react";
import { getNativePlatform } from "../lib/native";
import {
  checkoutPolicyForPlatform,
  readIosStorefrontCountryCode,
  type MobileCheckoutPolicy,
} from "../lib/mobileBilling";

export function useMobileBilling(): {
  policy: MobileCheckoutPolicy;
  loading: boolean;
} {
  const platform = getNativePlatform();
  const [policy, setPolicy] = useState<MobileCheckoutPolicy>(() =>
    checkoutPolicyForPlatform(platform, null),
  );
  const [loading, setLoading] = useState(platform === "ios");

  useEffect(() => {
    let active = true;
    if (platform !== "ios") {
      setPolicy(checkoutPolicyForPlatform(platform, null));
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    void readIosStorefrontCountryCode()
      .then((code) => {
        if (!active) return;
        setPolicy(checkoutPolicyForPlatform("ios", code));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [platform]);

  return { policy, loading };
}