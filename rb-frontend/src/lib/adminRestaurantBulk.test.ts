import { describe, expect, it } from "vitest";

import type { AdminRestaurantListItem } from "@/services/adminRestaurantService";
import {
  bulkRestaurantActionLabel,
  partitionSelectedRestaurantsForBulkActions,
} from "@/lib/adminRestaurantBulk";

function row(id: number, status: AdminRestaurantListItem["status"]): AdminRestaurantListItem {
  return {
    id,
    name: `Restaurant ${id}`,
    owner_name: "Owner",
    branch_count: 1,
    orders_today: 0,
    revenue_today: "0",
    status,
    city: "Mumbai",
    cover_image_url: null,
  };
}

describe("partitionSelectedRestaurantsForBulkActions", () => {
  const restaurants = [row(1, "active"), row(2, "active"), row(3, "suspended"), row(4, "pending")];

  it("returns only suspend targets when all selected are active", () => {
    const result = partitionSelectedRestaurantsForBulkActions(restaurants, [1, 2]);
    expect(result.activeIds).toEqual([1, 2]);
    expect(result.suspendedIds).toEqual([]);
    expect(result.isMixed).toBe(false);
  });

  it("returns only activate targets when all selected are suspended", () => {
    const result = partitionSelectedRestaurantsForBulkActions(restaurants, [3]);
    expect(result.activeIds).toEqual([]);
    expect(result.suspendedIds).toEqual([3]);
    expect(result.isMixed).toBe(false);
  });

  it("returns both groups for mixed active and suspended selections", () => {
    const result = partitionSelectedRestaurantsForBulkActions(restaurants, [1, 3]);
    expect(result.activeIds).toEqual([1]);
    expect(result.suspendedIds).toEqual([3]);
    expect(result.isMixed).toBe(true);
  });

  it("ignores pending or rejected rows for bulk status actions", () => {
    const result = partitionSelectedRestaurantsForBulkActions(restaurants, [1, 4]);
    expect(result.activeIds).toEqual([1]);
    expect(result.suspendedIds).toEqual([]);
  });
});

describe("bulkRestaurantActionLabel", () => {
  it("shows scoped counts for mixed selections", () => {
    expect(bulkRestaurantActionLabel("activate", 3, true)).toBe("Activate (3)");
    expect(bulkRestaurantActionLabel("suspend", 5, true)).toBe("Suspend (5)");
  });

  it("shows plain labels for single-status selections", () => {
    expect(bulkRestaurantActionLabel("activate", 2, false)).toBe("Activate");
    expect(bulkRestaurantActionLabel("suspend", 4, false)).toBe("Suspend");
  });
});
