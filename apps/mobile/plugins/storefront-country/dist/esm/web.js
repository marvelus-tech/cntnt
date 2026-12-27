import { WebPlugin } from "@capacitor/core";
export class StorefrontCountryWeb extends WebPlugin {
    async getCountryCode() {
        return { countryCode: null };
    }
}
