import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/layout/AppLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/home/RestaurantCard", () => ({
  default: () => null,
  RestaurantCardSkeleton: () => null,
  RESTAURANT_CARD_GRID_CLASS: "grid",
  RESTAURANT_CARD_MEDIA_CLASS: "relative aspect-[4/3]",
}));

vi.mock("@/hooks/useServiceRestaurants", () => ({
  useServiceRestaurants: vi.fn(),
}));

vi.mock("@/hooks/useMarketplaceOffers", () => ({
  useMarketplaceOffers: vi.fn(() => ({ offers: [] })),
  buildBranchOfferCodeMap: vi.fn(() => new Map()),
}));

vi.mock("@/components/location/LocationContext", () => ({
  useLocation2: vi.fn(() => ({
    location: null,
    setLocation: vi.fn(),
    loading: false,
    error: null,
  })),
}));

vi.mock("@/components/location/CityFilterHint", () => ({
  CityFilterHint: () => null,
}));

import DineIn from "@/pages/DineIn";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import type { RestaurantCard } from "@/types/customer";

const restaurant: RestaurantCard = {
  id: 5,
  name: "Ocean Flame",
  slug: "ocean-flame",
  logo: null,
  banner: null,
  cuisine_types: ["Seafood"],
  service_types: ["dine_in"],
  price_range: "mid",
  avg_cost_for_two: 900,
  city: "Mumbai",
  locality: "Bandra",
  branch_id: 12,
  branch_name: "Bandra",
  branch_city: "Mumbai",
  branch_address: "1 Sea Rd",
  primary_branch: { id: 12, name: "Bandra", city: "Mumbai", address: "1 Sea Rd" },
  is_open_now: true,
  avg_rating: 4.6,
};

describe("DineIn mobile app modal", () => {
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
    vi.mocked(useServiceRestaurants).mockReturnValue({
      restaurants: [restaurant],
      loading: false,
      cityFilterUsed: undefined,
      cityFilterUnconfirmed: false,
    });
  });

  it("shows the mobile app modal when Book Now is clicked", () => {
    render(
      <MemoryRouter>
        <DineIn />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /book now/i }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Available on Mobile App Only")).toBeInTheDocument();
    expect(screen.getByText(/qr scanning, table booking, and menu browsing/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /google play/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /app store/i })).toBeInTheDocument();
  });

  it("shows the mobile app modal when Scan QR for Menu is clicked", () => {
    render(
      <MemoryRouter>
        <DineIn />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /scan qr for menu/i }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Available on Mobile App Only")).toBeInTheDocument();
  });
});
