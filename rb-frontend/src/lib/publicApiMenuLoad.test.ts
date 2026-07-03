import { beforeEach, describe, expect, it, vi } from "vitest";

import type { APIMenuItem, MenuCategory, RestaurantDetail } from "@/types/customer";
import { filterMenuCategoriesWithItems } from "@/utils/publicMenu";

vi.mock("@/services/customerApi", () => ({
  publicApi: {
    getPublicRestaurantDetail: vi.fn(),
    getPublicBranchMenu: vi.fn(),
  },
}));

import { publicApi } from "@/services/customerApi";

/** Mirrors TableOrderPage `loadMenu` public_api path. */
async function loadTableOrderMenu(slug: string, branchId: number) {
  const [detailRes, menuRes] = await Promise.all([
    publicApi.getPublicRestaurantDetail(slug),
    publicApi.getPublicBranchMenu(branchId),
  ]);
  return {
    restaurant: detailRes.data,
    menuCategories: filterMenuCategoriesWithItems(menuRes.data),
  };
}

/** Mirrors Cart `openCustomize` public_api path. */
async function loadCartCustomizeMenuItem(branchId: number, menuItemId: number): Promise<APIMenuItem | null> {
  const menuRes = await publicApi.getPublicBranchMenu(branchId);
  const item = filterMenuCategoriesWithItems(menuRes.data)
    .flatMap((cat) => cat.items)
    .find((entry) => entry.id === menuItemId);
  return item ?? null;
}

const mockRestaurant: RestaurantDetail = {
  id: 1,
  name: "Test Kitchen",
  slug: "test-kitchen",
  logo: null,
  cover_image: null,
  cuisine_types: ["Indian"],
  price_range: "mid",
  rating: 4.5,
  review_count: 10,
  branches: [
    {
      id: 42,
      name: "Main",
      branch_code: "main",
      is_primary: true,
      is_active: true,
      address: "1 Test St",
      city: "Mumbai",
      state: "MH",
      pincode: "400001",
    },
  ],
};

const mockItem: APIMenuItem = {
  id: 7,
  name: "Paneer Wrap",
  description: "",
  base_price: "200.00",
  discounted_price: "200.00",
  image: "",
  food_type: "veg",
  is_featured: false,
  is_available: true,
  variants: [{ id: 1, name: "Regular", price: "200.00" }],
  addon_groups: [],
};

const mockCategories: MenuCategory[] = [
  { id: 1, name: "Mains", items: [mockItem] },
  { id: 2, name: "Empty", items: [] },
];

const axiosResponse = <T,>(data: T) => ({
  data,
  status: 200,
  statusText: "OK",
  headers: {},
  config: {} as never,
});

describe("publicApi menu load paths (Cart + TableOrderPage)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("TableOrderPage: loads restaurant detail and branch menu via publicApi", async () => {
    vi.mocked(publicApi.getPublicRestaurantDetail).mockResolvedValue(axiosResponse(mockRestaurant));
    vi.mocked(publicApi.getPublicBranchMenu).mockResolvedValue(axiosResponse(mockCategories));

    const result = await loadTableOrderMenu("test-kitchen", 42);

    expect(publicApi.getPublicRestaurantDetail).toHaveBeenCalledWith("test-kitchen");
    expect(publicApi.getPublicBranchMenu).toHaveBeenCalledWith(42);
    expect(result.restaurant).toEqual(mockRestaurant);
    expect(result.menuCategories).toHaveLength(1);
    expect(result.menuCategories[0].items[0].id).toBe(7);
  });

  it("Cart customize: fetches branch menu by branch id only and finds menu item", async () => {
    vi.mocked(publicApi.getPublicBranchMenu).mockResolvedValue(axiosResponse(mockCategories));

    const item = await loadCartCustomizeMenuItem(42, 7);

    expect(publicApi.getPublicBranchMenu).toHaveBeenCalledWith(42);
    expect(publicApi.getPublicRestaurantDetail).not.toHaveBeenCalled();
    expect(item?.name).toBe("Paneer Wrap");
  });

  it("Cart customize: returns null when item is not in filtered categories", async () => {
    vi.mocked(publicApi.getPublicBranchMenu).mockResolvedValue(
      axiosResponse([{ id: 3, name: "Sides", items: [] }]),
    );

    const item = await loadCartCustomizeMenuItem(42, 7);
    expect(item).toBeNull();
  });
});
