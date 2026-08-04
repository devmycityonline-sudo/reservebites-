import { describe, expect, it } from "vitest";

import {
  DELIVERY_SORT_OPTIONS,
  listingFiltersToApiParams,
  sortServiceRestaurants,
  type SortId,
} from "@/lib/serviceRestaurantFilters";
import type { RestaurantCard } from "@/types/customer";

function card(partial: Partial<RestaurantCard> & Pick<RestaurantCard, "id" | "name" | "slug">): RestaurantCard {
  return {
    logo: null,
    banner: null,
    cuisine_types: ["Indian"],
    service_types: ["delivery"],
    price_range: "mid",
    avg_cost_for_two: 500,
    city: "Mumbai",
    locality: "",
    branch_id: partial.id,
    branch_name: "Main",
    branch_city: "Mumbai",
    branch_address: "",
    primary_branch: null,
    is_open_now: true,
    avg_rating: 4,
    ...partial,
  };
}

describe("listingFiltersToApiParams sort wiring", () => {
  it("defaults to relevance sort and keeps Relevance as the default option", () => {
    expect(DELIVERY_SORT_OPTIONS[0]?.id).toBe("relevance");
    expect(listingFiltersToApiParams(new Set(), "relevance")).toEqual({ sort: "relevance" });
  });

  it.each([
    ["rating", "rating"],
    ["distance", "distance"],
    ["fastest", "fastest"],
    ["costLow", "cost_low"],
    ["costHigh", "cost_high"],
  ] as Array<[SortId, string]>)("maps %s → sort=%s", (sortBy, sort) => {
    expect(listingFiltersToApiParams(new Set(), sortBy).sort).toBe(sort);
  });

  it("composes sort with active filters without dropping either", () => {
    const params = listingFiltersToApiParams(new Set(["veg"]), "costLow", ["Indian"]);
    expect(params).toEqual({
      pure_veg: true,
      cuisine: "Indian",
      sort: "cost_low",
    });
  });
});

describe("sortServiceRestaurants client fallback", () => {
  const restaurants = [
    card({ id: 1, name: "A", slug: "a", avg_rating: 3, avg_cost_for_two: 800 }),
    card({ id: 2, name: "B", slug: "b", avg_rating: 5, avg_cost_for_two: 200 }),
    card({ id: 3, name: "C", slug: "c", avg_rating: 4, avg_cost_for_two: 500 }),
  ];

  it("sorts rating high to low", () => {
    expect(sortServiceRestaurants(restaurants, "rating").map((r) => r.slug)).toEqual(["b", "c", "a"]);
  });

  it("sorts cost low to high and high to low", () => {
    expect(sortServiceRestaurants(restaurants, "costLow").map((r) => r.slug)).toEqual(["b", "c", "a"]);
    expect(sortServiceRestaurants(restaurants, "costHigh").map((r) => r.slug)).toEqual(["a", "c", "b"]);
  });
});
