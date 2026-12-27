import { WebPlugin } from "@capacitor/core";
import type { StorefrontCountryPlugin } from "./definitions";

export class StorefrontCountryWeb
  extends WebPlugin
  implements StorefrontCountryPlugin
{
  async getCountryCode(): Promise<{ countryCode: string | null }> {
    return { countryCode: null };
  }
}