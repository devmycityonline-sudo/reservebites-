import { describe, expect, it } from "vitest";

import { getPublicMenuPath } from "@/lib/menuQr";

describe("getPublicMenuPath", () => {
  it("builds a public view-only menu path", () => {
    expect(getPublicMenuPath("spice-garden", 12)).toBe("/menu/spice-garden/12");
  });
});
