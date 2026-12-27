import { registerPlugin } from "@capacitor/core";
import type { StorefrontCountryPlugin } from "./definitions";

const StorefrontCountry = registerPlugin<StorefrontCountryPlugin>(
  "StorefrontCountry",
  {
    web: () => import("./web").then((m) => new m.StorefrontCountryWeb()),
  },
);

export * from "./definitions";
export { StorefrontCountry };