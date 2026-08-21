import { describe, expect, it } from "vitest";

import {
  formatAdminOwnerName,
  RESTAURANT_ROW_ACTIONS_CLASS,
} from "@/lib/adminRestaurantListDisplay";

describe("formatAdminOwnerName", () => {
  it("returns trimmed owner name when present", () => {
    expect(formatAdminOwnerName("  Dbg  ", "owner@test.com")).toBe("Dbg");
  });

  it("falls back to email when name is blank", () => {
    expect(formatAdminOwnerName("", "owner@test.com")).toBe("owner@test.com");
  });

  it("shows Unassigned when both name and email are missing", () => {
    expect(formatAdminOwnerName("", "")).toBe("Unassigned");
    expect(formatAdminOwnerName(null, null)).toBe("Unassigned");
  });
});

describe("restaurant row actions layout constants", () => {
  it("reserves fixed width for the actions column", () => {
    expect(RESTAURANT_ROW_ACTIONS_CLASS).toContain("w-[10.25rem]");
  });
});
