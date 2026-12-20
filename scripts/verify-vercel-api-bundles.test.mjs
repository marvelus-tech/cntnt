import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { verifyVercelApiBundlesLoad } from "./verify-vercel-api-bundles.mjs";

describe("Vercel API CJS bundles cold-start", () => {
  it("loads every API handler bundle via require()", async () => {
    const { handlersChecked } = await verifyVercelApiBundlesLoad();
    assert.ok(
      handlersChecked >= 10,
      `expected many handlers, got ${handlersChecked}`,
    );
  });

  it("loads api/media/house/prepare without module-init throw", async () => {
    await verifyVercelApiBundlesLoad({
      handlerFilter: (rel) => rel === "api/media/house/prepare.ts",
    });
  });
});