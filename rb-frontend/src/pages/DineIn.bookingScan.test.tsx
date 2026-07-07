import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
  },
}));

vi.mock("@/components/layout/AppLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/home/RestaurantCard", () => ({
  default: () => null,
}));

vi.mock("@/hooks/useServiceRestaurants", () => ({
  useServiceRestaurants: vi.fn(),
}));

vi.mock("@/hooks/useMarketplaceOffers", () => ({
  useMarketplaceOffers: vi.fn(() => ({ offers: [] })),
  buildRestaurantOfferMap: vi.fn(() => new Map()),
  buildRestaurantOfferCodeMap: vi.fn(() => new Map()),
  restaurantIdsWithOffers: vi.fn(() => new Set()),
}));

vi.mock("@/lib/qrBookingRedirect", () => ({
  resolveBookingScanTarget: vi.fn(),
  buildRestaurantReservePath: vi.fn(
    (slug: string, branchId: number) =>
      `/restaurant/${slug}/reserve?branch=${branchId}&mode=dine-in`,
  ),
}));

import DineIn from "@/pages/DineIn";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import { resolveBookingScanTarget } from "@/lib/qrBookingRedirect";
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

describe("DineIn Book Now QR redirect", () => {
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
    vi.mocked(resolveBookingScanTarget).mockResolvedValue({
      slug: "ocean-flame",
      branchId: 12,
    });
  });

  it("navigates to RestaurantReserve when a booking code is entered", async () => {
    render(
      <MemoryRouter>
        <DineIn />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /book now/i }));

    const input = screen.getByPlaceholderText(/enter qr code/i);
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => {
      expect(resolveBookingScanTarget).toHaveBeenCalledWith("5", [restaurant]);
    });

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        "/restaurant/ocean-flame/reserve?branch=12&mode=dine-in",
      );
    });
  });
});
