import { describe, expect, it } from "vitest";

import {
  buildDineCollectionCards,
  populatedDineCollectionCards,
} from "@/lib/dineInCollections";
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

describe("dineInCollections", () => {
  it("builds collection counts from the provided restaurant list only", () => {
    const restaurants = [
      baseRestaurant({ id: 1, is_open_now: true }),
      baseRestaurant({ id: 2, branch_id: 11, is_open_now: false }),
    ];

    const cards = buildDineCollectionCards(restaurants);
    const openNow = cards.find((card) => card.id === "open-now");

    expect(openNow?.count).toBe(1);
    expect(openNow?.subtitle).toBe("1 spot currently serving");
  });

  it("hides collections with zero matches in the current city list", () => {
    const restaurants = [
      baseRestaurant({
        id: 1,
        avg_cost_for_two: 600,
        branch_name: "Indoor Hall",
        cuisine_types: ["Continental"],
        is_open_now: true,
      }),
    ];

    const populated = populatedDineCollectionCards(buildDineCollectionCards(restaurants));

    expect(populated.some((card) => card.id === "open-now")).toBe(true);
    expect(populated.some((card) => card.id === "premium-evenings")).toBe(false);
    expect(populated.some((card) => card.id === "rooftop-vibes")).toBe(false);
    expect(populated.every((card) => card.count > 0)).toBe(true);
  });

  it("updates counts when the restaurant list changes (city switch simulation)", () => {
    const ahmedabad = [
      baseRestaurant({ id: 1, branch_city: "Ahmedabad", is_open_now: true }),
      baseRestaurant({ id: 2, branch_id: 11, branch_city: "Ahmedabad", is_open_now: true }),
    ];
    const pune = [baseRestaurant({ id: 3, branch_id: 20, branch_city: "Pune", is_open_now: false })];

    const ahmedabadOpen = populatedDineCollectionCards(buildDineCollectionCards(ahmedabad)).find(
      (card) => card.id === "open-now",
    );
    const puneOpen = populatedDineCollectionCards(buildDineCollectionCards(pune)).find(
      (card) => card.id === "open-now",
    );

    expect(ahmedabadOpen?.count).toBe(2);
    expect(puneOpen).toBeUndefined();
  });
});
