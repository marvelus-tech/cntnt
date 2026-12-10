import { describe, expect, it } from "vitest";
import { FAQ_ITEMS } from "./faqItems";

describe("faqItems", () => {
  it("uses unique ids for every accordion item", () => {
    const ids = FAQ_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});