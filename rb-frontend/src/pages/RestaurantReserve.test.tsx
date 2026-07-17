import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PublicBranch, RestaurantDetail } from "@/types/customer";

vi.mock("@/services/customerApi", () => ({
  publicApi: {
    getPublicRestaurantDetail: vi.fn(),
  },
}));

import { publicApi } from "@/services/customerApi";

/** Mirrors RestaurantReserve restaurant load effect. */
async function loadReservationRestaurant(
  slug: string,
  branchFromUrl: number,
  hasExplicitBranch = Number.isFinite(branchFromUrl),
) {
  const res = await publicApi.getPublicRestaurantDetail(slug);
  const restaurantName = res.data.name;
  const active = res.data.branches.filter((b) => b.is_active);

  if (hasExplicitBranch) {
    const matched =
      Number.isFinite(branchFromUrl) && branchFromUrl > 0
        ? active.find((b) => b.id === branchFromUrl)
        : undefined;
    return {
      restaurantName,
      branches: active,
      branchId: matched?.id ?? null,
      branchMissing: !matched,
    };
  }

  const selected = active.find((b) => b.is_primary) || active[0];
  return {
    restaurantName,
    branches: active,
    branchId: selected?.id ?? null,
    branchMissing: false,
  };
}

const branches: PublicBranch[] = [
  {
    id: 10,
    name: "Downtown",
    city: "Mumbai",
    address: "1 Main St",
    address_line1: "1 Main St",
    phone: "",
    google_maps_link: "",
    operating_hours: {},
    is_active: true,
    is_primary: false,
    is_open_now: true,
  },
  {
    id: 20,
    name: "Central",
    city: "Mumbai",
    address: "2 Center Rd",
    address_line1: "2 Center Rd",
    phone: "",
    google_maps_link: "",
    operating_hours: {},
    is_active: true,
    is_primary: true,
    is_open_now: true,
  },
];

const mockRestaurant: RestaurantDetail = {
  id: 1,
  name: "Reserve Bistro",
  slug: "reserve-bistro",
  logo: null,
  banner: null,
  cover_image: null,
  cuisine_types: ["Indian"],
  service_types: ["dine_in"],
  price_range: "mid",
  avg_cost_for_two: 800,
  city: "Mumbai",
  locality: "Bandra",
  description: "",
  address_line1: "",
  operating_hours: {},
  seating_capacity: null,
  seating_type: "",
  delivery_radius_km: null,
  delivery_type: "",
  restaurant_gallery: [],
  food_gallery: [],
  menu_gallery: [],
  avg_rating: 4.5,
  is_open_now: true,
  primary_branch: null,
  branches,
};

const axiosResponse = <T,>(data: T) => ({
  data,
  status: 200,
  statusText: "OK",
  headers: {},
  config: {} as never,
});

describe("RestaurantReserve public_api load path", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads restaurant name and selects primary branch by default", async () => {
    vi.mocked(publicApi.getPublicRestaurantDetail).mockResolvedValue(axiosResponse(mockRestaurant));

    const result = await loadReservationRestaurant("reserve-bistro", NaN);

    expect(publicApi.getPublicRestaurantDetail).toHaveBeenCalledWith("reserve-bistro");
    expect(result.restaurantName).toBe("Reserve Bistro");
    expect(result.branchId).toBe(20);
    expect(result.branches).toHaveLength(2);
  });

  it("honours branch query param when branch is active", async () => {
    vi.mocked(publicApi.getPublicRestaurantDetail).mockResolvedValue(axiosResponse(mockRestaurant));

    const result = await loadReservationRestaurant("reserve-bistro", 10);

    expect(result.branchId).toBe(10);
    expect(result.branchMissing).toBe(false);
  });

  it("does not fall back when branch query param is unknown", async () => {
    vi.mocked(publicApi.getPublicRestaurantDetail).mockResolvedValue(axiosResponse(mockRestaurant));

    const result = await loadReservationRestaurant("reserve-bistro", 99999);

    expect(result.branchId).toBeNull();
    expect(result.branchMissing).toBe(true);
  });

  it("filters inactive branches from selection", async () => {
    vi.mocked(publicApi.getPublicRestaurantDetail).mockResolvedValue(
      axiosResponse({
        ...mockRestaurant,
        branches: [
          ...branches,
          {
            ...branches[0],
            id: 99,
            name: "Closed",
            is_active: false,
            is_primary: false,
          },
        ],
      }),
    );

    const result = await loadReservationRestaurant("reserve-bistro", NaN);

    expect(result.branches).toHaveLength(2);
    expect(result.branches.every((b) => b.is_active)).toBe(true);
  });
});
