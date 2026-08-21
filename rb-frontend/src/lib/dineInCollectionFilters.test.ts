import { describe, expect, it } from "vitest";

import { filterRestaurantsForDineCollection } from "@/lib/dineInCollectionFilters";
import type { RestaurantCard } from "@/types/customer";

const baseRestaurant = (overrides: Partial<RestaurantCard> = {}): RestaurantCard => ({
  id: 1,
  name: "Test Bistro",
  slug: "test-bistro",
  logo: null,
  banner: null,
  cuisine_types: ["North Indian"],
  service_types: ["dine_in"],
  price_range: "mid",
  avg_cost_for_two: 800,
  city: "Ahmedabad",
  locality: "SG Highway",
  branch_id: 10,
  branch_name: "Main",
  branch_city: "Ahmedabad",
  branch_address: "1 Main St",
  primary_branch: null,
  is_open_now: true,
  avg_rating: 4.2,
  ...overrides,
});

describe("filterRestaurantsForDineCollection", () => {
  const restaurants = [
    baseRestaurant({ id: 1, avg_cost_for_two: 950 }),
    baseRestaurant({ id: 2, cuisine_types: ["Chinese"], avg_cost_for_two: 600 }),
    baseRestaurant({ id: 3, branch_name: "Rooftop Deck", avg_cost_for_two: 700 }),
    baseRestaurant({ id: 4, is_open_now: false }),
  ];

  it("filters premium evenings by avg cost threshold", () => {
    const result = filterRestaurantsForDineCollection(restaurants, "premium-evenings");
    expect(result.map((r) => r.id)).toEqual([1]);
  });

  it("filters family favorites by Indian cuisines", () => {
    const result = filterRestaurantsForDineCollection(restaurants, "family-favorites");
    expect(result.map((r) => r.id)).toEqual([1, 3, 4]);
  });

  it("filters rooftop vibes by branch name pattern", () => {
    const result = filterRestaurantsForDineCollection(restaurants, "rooftop-vibes");
    expect(result.map((r) => r.id)).toEqual([3]);
  });

  it("filters best deals by offer badge", () => {
    const withOffers = [
      baseRestaurant({ id: 1, offer_badge: "20% OFF" }),
      baseRestaurant({ id: 2 }),
      baseRestaurant({ id: 3, offer_badge: "Free dessert" }),
    ];
    const result = filterRestaurantsForDineCollection(withOffers, "best-deals");
    expect(result.map((r) => r.id)).toEqual([1, 3]);
  });

  it("filters open now restaurants", () => {
    const result = filterRestaurantsForDineCollection(restaurants, "open-now");
    expect(result.map((r) => r.id)).toEqual([1, 2, 3]);
  });
});
