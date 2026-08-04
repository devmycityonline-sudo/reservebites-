import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";

import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import { publicApi } from "@/services/customerApi";
import type { RestaurantCard } from "@/types/customer";

vi.mock("@/lib/branchCitiesCache", () => ({
  getBranchCities: vi.fn(async () => ["Ahmedabad"]),
}));

vi.mock("@/services/customerApi", () => ({
  publicApi: {
    getPublicRestaurants: vi.fn(),
  },
}));

function card(id: number, name: string, avg_cost_for_two: number | null): RestaurantCard {
  return {
    id,
    name,
    slug: name.toLowerCase().replace(/\s+/g, "-"),
    logo: null,
    banner: null,
    cuisine_types: ["Indian"],
    service_types: ["delivery"],
    price_range: "mid",
    avg_cost_for_two,
    city: "Ahmedabad",
    locality: "",
    branch_id: id,
    branch_name: "Main",
    branch_city: "Ahmedabad",
    branch_address: "",
    primary_branch: null,
    is_open_now: true,
    avg_rating: 4,
  };
}

describe("useServiceRestaurants sort refetch", () => {
  beforeEach(() => {
    vi.mocked(publicApi.getPublicRestaurants).mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("refetches with the new sort param and replaces list order", async () => {
    const relevanceOrder = [card(1, "Rated Place", 800), card(2, "Cheap Place", 200)];
    const costOrder = [card(2, "Cheap Place", 200), card(1, "Rated Place", 800)];

    vi.mocked(publicApi.getPublicRestaurants).mockImplementation(async (params) => {
      const rows = params?.sort === "cost_low" ? costOrder : relevanceOrder;
      return {
        data: rows,
        pagination: { page: 1, page_size: 100, total: rows.length, total_pages: 1 },
      } as Awaited<ReturnType<typeof publicApi.getPublicRestaurants>>;
    });

    const { result, rerender } = renderHook(
      ({ sort }) =>
        useServiceRestaurants("delivery", "Ahmedabad", {
          listingParams: { sort },
          lat: 23.02,
          lng: 72.57,
        }),
      { initialProps: { sort: "relevance" as const } },
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.restaurants.map((r) => r.name)).toEqual(["Rated Place", "Cheap Place"]);
    expect(vi.mocked(publicApi.getPublicRestaurants).mock.calls.at(-1)?.[0]).toMatchObject({
      sort: "relevance",
      lat: 23.02,
      lng: 72.57,
    });

    await act(async () => {
      rerender({ sort: "cost_low" });
    });

    await waitFor(() =>
      expect(result.current.restaurants.map((r) => r.name)).toEqual(["Cheap Place", "Rated Place"]),
    );
    expect(vi.mocked(publicApi.getPublicRestaurants).mock.calls.at(-1)?.[0]).toMatchObject({
      sort: "cost_low",
      lat: 23.02,
      lng: 72.57,
    });
  });

  it("keeps the previous restaurant order when a sort refetch fails", async () => {
    vi.mocked(publicApi.getPublicRestaurants)
      .mockResolvedValueOnce({
        data: [card(1, "First", 100)],
        pagination: { page: 1, page_size: 100, total: 1, total_pages: 1 },
      } as Awaited<ReturnType<typeof publicApi.getPublicRestaurants>>)
      .mockRejectedValueOnce(new Error("500 distance SQL"));

    const { result, rerender } = renderHook(
      ({ sort }) =>
        useServiceRestaurants("delivery", "Ahmedabad", {
          listingParams: { sort },
          lat: 23.02,
          lng: 72.57,
        }),
      { initialProps: { sort: "relevance" as const } },
    );

    await waitFor(() => expect(result.current.restaurants).toHaveLength(1));

    await act(async () => {
      rerender({ sort: "cost_low" });
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.restaurants.map((r) => r.name)).toEqual(["First"]);
  });
});
