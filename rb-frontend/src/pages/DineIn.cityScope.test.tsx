import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/layout/AppLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/home/RestaurantCard", () => ({
  default: ({ restaurant }: { restaurant: { name: string } }) => (
    <div data-testid="restaurant-card">{restaurant.name}</div>
  ),
  RestaurantCardSkeleton: () => <div data-testid="restaurant-skeleton" />,
  RESTAURANT_CARD_GRID_CLASS: "grid",
  RESTAURANT_CARD_MEDIA_CLASS: "relative aspect-[4/3]",
}));

vi.mock("@/components/location/CityFilterHint", () => ({
  CityFilterHint: () => null,
}));

vi.mock("@/components/dine-in/MobileAppOnlyModal", () => ({
  default: () => null,
}));

vi.mock("@/hooks/useServiceRestaurants", () => ({
  useServiceRestaurants: vi.fn(),
}));

vi.mock("@/hooks/useMarketplaceOffers", () => ({
  useMarketplaceOffers: vi.fn(() => ({ offers: [], loading: false })),
  buildBranchOfferCodeMap: vi.fn(() => new Map()),
}));

vi.mock("@/hooks/useRestaurantGridPageSize", () => ({
  useRestaurantGridPageSize: () => 4,
}));

vi.mock("@/components/location/LocationContext", () => ({
  useLocation2: vi.fn(),
}));

vi.mock("framer-motion", () => ({
  motion: {
    button: ({ children, ...props }: React.ComponentProps<"button">) => (
      <button {...props}>{children}</button>
    ),
    div: ({ children, ...props }: React.ComponentProps<"div">) => <div {...props}>{children}</div>,
    section: ({ children, ...props }: React.ComponentProps<"section">) => (
      <section {...props}>{children}</section>
    ),
    p: ({ children, ...props }: React.ComponentProps<"p">) => <p {...props}>{children}</p>,
    h2: ({ children, ...props }: React.ComponentProps<"h2">) => <h2 {...props}>{children}</h2>,
  },
  useReducedMotion: () => true,
}));

import DineIn from "@/pages/DineIn";
import { useLocation2 } from "@/components/location/LocationContext";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import type { RestaurantCard } from "@/types/customer";

const ahmedabadRestaurant = (overrides: Partial<RestaurantCard> = {}): RestaurantCard => ({
  id: 1,
  name: "Spice Garden",
  slug: "spice-garden",
  logo: null,
  banner: null,
  cuisine_types: ["North Indian"],
  service_types: ["dine_in"],
  price_range: "mid",
  avg_cost_for_two: 800,
  city: "Ahmedabad",
  locality: "Satellite",
  branch_id: 10,
  branch_name: "Satellite",
  branch_city: "Ahmedabad",
  branch_address: "1 SG Road",
  primary_branch: null,
  is_open_now: true,
  avg_rating: 4.4,
  ...overrides,
});

describe("DineIn city scoping and collections", () => {
  beforeAll(() => {
    class IntersectionObserverMock {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useLocation2).mockReturnValue({
      location: {
        city: "Ahmedabad",
        area: "Satellite",
        lat: 23.02,
        lng: 72.57,
        confirmed: true,
      },
      setLocation: vi.fn(),
      loading: false,
      error: null,
    });
  });

  it("passes the selected city to useServiceRestaurants like Delivery does", () => {
    vi.mocked(useServiceRestaurants).mockReturnValue({
      restaurants: [ahmedabadRestaurant()],
      loading: false,
      cityFilterUsed: "Ahmedabad",
      cityFilterUnconfirmed: false,
    });

    render(
      <MemoryRouter>
        <DineIn />
      </MemoryRouter>,
    );

    expect(useServiceRestaurants).toHaveBeenCalledWith(
      "dine_in",
      "Ahmedabad",
      { lat: 23.02, lng: 72.57 },
    );
  });

  it("shows only city-scoped restaurants and matching result count label", () => {
    vi.mocked(useServiceRestaurants).mockReturnValue({
      restaurants: [ahmedabadRestaurant()],
      loading: false,
      cityFilterUsed: "Ahmedabad",
      cityFilterUnconfirmed: false,
    });

    render(
      <MemoryRouter>
        <DineIn />
      </MemoryRouter>,
    );

    expect(screen.getByText("Spice Garden")).toBeInTheDocument();
    expect(screen.queryByText("Dbg Kiosk")).not.toBeInTheDocument();
    expect(screen.getByText("1 Dine Out Restaurant in Ahmedabad")).toBeInTheDocument();
  });

  it("hides zero-count collection tiles from the carousel", () => {
    vi.mocked(useServiceRestaurants).mockReturnValue({
      restaurants: [ahmedabadRestaurant({ avg_cost_for_two: 700, branch_name: "Indoor Hall" })],
      loading: false,
      cityFilterUsed: "Ahmedabad",
      cityFilterUnconfirmed: false,
    });

    render(
      <MemoryRouter>
        <DineIn />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Open Right Now/i)).toBeInTheDocument();
    expect(screen.queryByText(/Premium Evenings/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/0 curated fine-dine/i)).not.toBeInTheDocument();
  });
});
