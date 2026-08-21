import { describe, expect, it } from "vitest";

import {
  filterRestaurantsToBrowseCity,
  resolveListingBrowseCity,
  restaurantMatchesBrowseCity,
} from "@/lib/cityScopedListing";
import type { RestaurantCard } from "@/types/customer";

const card = (overrides: Partial<RestaurantCard>): RestaurantCard =>
  ({
    id: 1,
    name: "Test",
    slug: "test",
    logo: null,
    banner: null,
    cuisine_types: [],
    service_types: [],
    price_range: "mid",
    avg_cost_for_two: 500,
    city: "",
    locality: "",
    branch_id: 1,
    branch_name: "Main",
    branch_city: "",
    branch_address: "",
    primary_branch: null,
    is_open_now: true,
    avg_rating: 4,
    ...overrides,
  }) as RestaurantCard;

describe("cityScopedListing", () => {
  it("prefers explicit URL city over saved location", () => {
    expect(
      resolveListingBrowseCity("Surat", { lat: 0, lng: 0, area: "A", city: "Ahmedabad" }),
    ).toBe("Surat");
  });

  it("uses saved location city when URL param is absent", () => {
    expect(
      resolveListingBrowseCity(null, { lat: 0, lng: 0, area: "Surat", city: "Surat" }),
    ).toBe("Surat");
  });

  it("excludes Bengaluru cards from Ahmedabad scope", () => {
    const ahmedabad = card({ id: 1, branch_city: "Ahmedabad", city: "Ahmedabad" });
    const bengaluru = card({ id: 41, name: "Dbg Kiosk", branch_city: "Bengaluru", city: "Bengaluru" });
    const scoped = filterRestaurantsToBrowseCity([ahmedabad, bengaluru], "Ahmedabad", {
      allowAllCities: false,
    });
    expect(scoped.map((r) => r.id)).toEqual([1]);
    expect(restaurantMatchesBrowseCity(bengaluru, "Ahmedabad")).toBe(false);
  });
});
