import { WebPlugin } from "@capacitor/core";
import type { StorefrontCountryPlugin } from "./definitions";
export declare class StorefrontCountryWeb extends WebPlugin implements StorefrontCountryPlugin {
    getCountryCode(): Promise<{
        countryCode: string | null;
    }>;
}
