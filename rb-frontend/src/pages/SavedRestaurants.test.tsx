import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

vi.mock("@/components/layout/AppLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/home/RestaurantCard", () => ({
  default: ({ restaurant }: { restaurant: { name: string } }) => <div>{restaurant.name}</div>,
}));

vi.mock("@/components/flows/ProceedToPayLoginSheet", () => ({
  default: () => null,
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/services/customerApi", () => ({
  favoritesApi: {
    list: vi.fn(),
  },
}));

import SavedRestaurants from "@/pages/SavedRestaurants";
import { useAuth } from "@/context/AuthContext";
import { favoritesApi } from "@/services/customerApi";
import type { RestaurantCard } from "@/types/customer";

const mockRestaurant: RestaurantCard = {
  id: 1,
  name: "Favorite Kitchen",
  slug: "favorite-kitchen",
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
  avg_rating: 4.5,
};

describe("SavedRestaurants", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: null,
      login: vi.fn(),
      logout: vi.fn(),
      setUser: vi.fn(),
    });
  });

  it("renders empty state when favorites list is empty", async () => {
    vi.mocked(favoritesApi.list).mockResolvedValue({ data: [] } as never);

    render(<SavedRestaurants />);

    await waitFor(() => {
      expect(screen.getByText("No saved restaurants yet")).toBeInTheDocument();
    });
  });

  it("renders loaded favorites list", async () => {
    vi.mocked(favoritesApi.list).mockResolvedValue({ data: [mockRestaurant] } as never);

    render(<SavedRestaurants />);

    await waitFor(() => {
      expect(screen.getByText("Favorite Kitchen")).toBeInTheDocument();
    });
  });

  it("shows guest login prompt instead of list when unauthenticated", async () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      user: null,
      login: vi.fn(),
      logout: vi.fn(),
      setUser: vi.fn(),
    });

    render(<SavedRestaurants />);

    await waitFor(() => {
      expect(screen.getByText("Sign in to see saved restaurants")).toBeInTheDocument();
    });
    expect(favoritesApi.list).not.toHaveBeenCalled();
  });
});
