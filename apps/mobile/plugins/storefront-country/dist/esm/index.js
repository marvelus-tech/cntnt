import { registerPlugin } from "@capacitor/core";
const StorefrontCountry = registerPlugin("StorefrontCountry", {
    web: () => import("./web").then((m) => new m.StorefrontCountryWeb()),
});
export * from "./definitions";
export { StorefrontCountry };
