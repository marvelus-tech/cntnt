import { StorefrontCountry } from "@r33l/storefront-country";
import { getNativePlatform, type NativePlatform } from "./native";

/** How checkout affordances should behave inside native shells vs the open web. */
export type MobileCheckoutPolicy =
  | "web_checkout"
  | "ios_us_manage_on_web"
  | "native_balance_only";

export function checkoutPolicyForPlatform(
  platform: NativePlatform,
  storefrontCountryCode: string | null,
): MobileCheckoutPolicy {
  if (platform === "web") return "web_checkout";
  if (platform === "android") return "native_balance_only";
  if (platform === "ios") {
    if (storefrontCountryCode === "USA") return "ios_us_manage_on_web";
    return "native_balance_only";
  }
  return "web_checkout";
}

export function canShowInAppCheckout(policy: MobileCheckoutPolicy): boolean {
  return policy === "web_checkout";
}

export function canShowManageOnWebAccount(policy: MobileCheckoutPolicy): boolean {
  return policy === "ios_us_manage_on_web";
}

export const MANAGE_ACCOUNT_WEB_URL = "https://r33l.si/billing";

export async function readIosStorefrontCountryCode(): Promise<string | null> {
  if (getNativePlatform() !== "ios") return null;
  try {
    const { countryCode } = await StorefrontCountry.getCountryCode();
    if (!countryCode || countryCode === "null") return null;
    return countryCode;
  } catch {
    return null;
  }
}