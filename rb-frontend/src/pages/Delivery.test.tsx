import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import Delivery from "@/pages/Delivery";

vi.mock("@/components/layout/AppLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/location/LocationContext", () => ({
  useLocation2: () => ({
    location: { city: "Mumbai", area: "Bandra", lat: 19.06, lng: 72.83, confirmed: true },
  }),
}));

vi.mock("@/hooks/useRestaurantGridPageSize", () => ({
  useRestaurantGridPageSize: () => 4,
}));

vi.mock("@/hooks/useServiceRestaurants", () => ({
  useServiceRestaurants: () => ({
    restaurants: [],
    loading: false,
    cityFilterUsed: "Mumbai",
    cityFilterUnconfirmed: false,
  }),
}));

vi.mock("@/hooks/useDeliveryMenuDiscovery", () => ({
  useDeliveryMenuDiscovery: () => ({ dishes: [], loading: false }),
}));

vi.mock("@/hooks/useMarketplaceOffers", () => ({
  useMarketplaceOffers: () => ({ offers: [], loading: false }),
  buildBranchOfferCodeMap: () => new Map(),
}));

vi.mock("@/hooks/useDishSearchCart", () => ({
  useDishSearchCart: () => ({
    getQuantity: () => 0,
    addDish: vi.fn(),
    increaseDish: vi.fn(),
    decreaseDish: vi.fn(),
    actionLoadingId: null,
    customizeItem: null,
    customizeOpen: false,
    setCustomizeOpen: vi.fn(),
    confirmCustomize: vi.fn(),
    customizeBranchId: null,
    switchDialogOpen: false,
    switchDialogCurrentName: "",
    switchDialogTargetName: "",
    confirmSwitchRestaurant: vi.fn(),
    cancelSwitchRestaurant: vi.fn(),
    serviceType: "delivery",
  }),
}));

vi.mock("framer-motion", () => ({
  motion: {
    section: ({ children, ...props }: React.ComponentProps<"section">) => (
      <section {...props}>{children}</section>
    ),
    div: ({ children, ...props }: React.ComponentProps<"div">) => <div {...props}>{children}</div>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useReducedMotion: () => true,
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
  };
});

function renderDelivery() {
  return render(
    <MemoryRouter>
      <Delivery />
    </MemoryRouter>,
  );
}

const FILTER_LABELS = [
  "All",
  "Rating 4+",
  "Pure Veg",
  "Fast Delivery",
  "Under ₹200",
  "Open Now",
  "Offers",
  "Free delivery",
  "Non-Veg only",
];

describe("Delivery filter bar layout", () => {
  it("renders all filter pills including Non-Veg only", () => {
    renderDelivery();

    for (const label of FILTER_LABELS) {
      expect(screen.getByRole("button", { name: new RegExp(label, "i") })).toBeInTheDocument();
    }
  });

  it("uses a wrapping chip row instead of clipped horizontal overflow", () => {
    renderDelivery();

    const chipRow = screen.getByTestId("delivery-filter-chip-row");
    expect(chipRow.className).toMatch(/flex-wrap/);
    expect(chipRow.className).not.toMatch(/overflow-x-auto/);
    expect(chipRow.className).not.toMatch(/w-max/);
  });

  it("keeps the Sort dropdown visible alongside filters", () => {
    renderDelivery();

    expect(screen.getByRole("combobox")).toBeInTheDocument();
    expect(screen.getByText("Filters")).toBeInTheDocument();
  });

  it("still toggles filters when pills wrap to a new line", () => {
    renderDelivery();

    const nonVeg = screen.getByRole("button", { name: /Non-Veg only/i });
    fireEvent.click(nonVeg);
    expect(nonVeg.className).toMatch(/from-brand-orange/);
  });
});
