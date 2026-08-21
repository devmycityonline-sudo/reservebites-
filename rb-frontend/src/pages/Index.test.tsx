import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import Index from "@/pages/Index";

vi.mock("@/components/layout/AppLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/home/PlatformHeroCarousel", () => ({
  default: () => <div data-testid="hero-banner" />,
}));

vi.mock("@/components/location/LocationConfirmBanner", () => ({
  LocationConfirmBanner: () => null,
}));

vi.mock("@/components/location/LocationContext", () => ({
  useLocation2: () => ({
    location: null,
    setCityBrowseFallback: vi.fn(),
    cityBrowseFallback: null,
    openLocationPicker: vi.fn(),
    status: "idle",
    locationFailureReason: null,
  }),
}));

vi.mock("@/hooks/useRestaurantGridPageSize", () => ({
  useRestaurantGridPageSize: () => 4,
}));

vi.mock("@/hooks/useModeSwitchGuard", () => ({
  useModeSwitchGuard: () => ({
    requestNavigateToMode: vi.fn(),
  }),
}));

vi.mock("framer-motion", () => ({
  motion: {
    section: ({ children, ...props }: React.ComponentProps<"section">) => (
      <section {...props}>{children}</section>
    ),
    button: ({ children, ...props }: React.ComponentProps<"button">) => (
      <button {...props}>{children}</button>
    ),
  },
  useReducedMotion: () => true,
}));

vi.mock("@/services/customerApi", () => ({
  publicApi: {
    getHomeMarqueeCategories: vi.fn().mockResolvedValue([]),
    getHomeNearbyRestaurants: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("@/services/offerService", () => ({
  offerApi: {
    listMarketplace: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

function renderIndex() {
  return render(
    <MemoryRouter>
      <Index />
    </MemoryRouter>,
  );
}

describe("Index homepage section order", () => {
  it("renders service mode cards before the category carousel", async () => {
    renderIndex();

    const serviceHeading = await screen.findByRole("heading", {
      name: "How would you like it?",
    });
    const categoriesHeading = screen.getByRole("heading", {
      name: "What's on your mind?",
    });

    expect(
      serviceHeading.compareDocumentPosition(categoriesHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("lists all four service mode cards", async () => {
    renderIndex();

    expect(await screen.findByRole("button", { name: /Delivery/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Dine-in/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Drive Through/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pick Up/i })).toBeInTheDocument();
  });
});
