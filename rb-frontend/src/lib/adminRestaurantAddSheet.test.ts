import { describe, expect, it } from "vitest";

import { menuByRole } from "@/components/panel/PanelLayout";
import {
  closeAddRestaurantSearchParams,
  isAddRestaurantSheetOpen,
  openAddRestaurantSearchParams,
} from "@/lib/adminRestaurantAddSheet";

describe("admin restaurant nav", () => {
  it("shows only one Restaurants entry and no separate Add Restaurant nav item", () => {
    const labels = menuByRole.admin.map((item) => item.label);
    expect(labels.filter((label) => label === "Restaurants")).toHaveLength(1);
    expect(labels).not.toContain("Add Restaurant");
  });
});

describe("adminRestaurantAddSheet query helpers", () => {
  it("opens and closes the add-restaurant sheet via search params", () => {
    const closed = new URLSearchParams("status=active");
    expect(isAddRestaurantSheetOpen(closed)).toBe(false);

    const opened = openAddRestaurantSearchParams(closed);
    expect(isAddRestaurantSheetOpen(opened)).toBe(true);
    expect(opened.get("status")).toBe("active");

    const closedAgain = closeAddRestaurantSearchParams(opened);
    expect(isAddRestaurantSheetOpen(closedAgain)).toBe(false);
    expect(closedAgain.get("status")).toBe("active");
  });
});
