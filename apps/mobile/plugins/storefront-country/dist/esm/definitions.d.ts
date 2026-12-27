export interface StorefrontCountryPlugin {
    getCountryCode(): Promise<{
        countryCode: string | null;
    }>;
}
