import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DeliveryLiveOffersCarousel } from "@/components/delivery/DeliveryLiveOffersCarousel";
import type { MarketplaceOffer } from "@/types/offer";

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    vi.fn(() => ({
      observe: vi.fn(),
      disconnect: vi.fn(),
      unobserve: vi.fn(),
    })),
  );
});

function marketplaceOffer(overrides: Partial<MarketplaceOffer> = {}): MarketplaceOffer {
  return {
    id: 1,
    restaurantId: 10,
    restaurantName: "Spice Garden",
    restaurantSlug: "spice-garden",
    branchId: 5,
    imageUrl: null,
    title: "special weekend",
    code: "WEEKEND40",
    description: "",
    type: "FLAT",
    discountType: "PERCENTAGE",
    discountValue: "40",
    minOrderValue: "299",
    applicableTo: [],
    startDate: "",
    endDate: "",
    allDay: true,
    totalUsedCount: 0,
    isActive: true,
    showOnPage: true,
    discountLabel: "40%",
    ...overrides,
  };
}

describe("DeliveryLiveOffersCarousel", () => {
  it("renders scope teaser when offer has min order data", () => {
    render(
      <DeliveryLiveOffersCarousel
        offers={[marketplaceOffer()]}
        onOfferClick={vi.fn()}
      />,
    );

    expect(screen.getByText("Min order ₹299")).toBeInTheDocument();
    expect(screen.getByText("Spice Garden")).toBeInTheDocument();
  });

  it("omits scope teaser line when no meaningful scope is available", () => {
    render(
      <DeliveryLiveOffersCarousel
        offers={[
          marketplaceOffer({
            type: "ITEM",
            minOrderValue: null,
            applicableItemNames: [],
            title: "special weekend",
            discountLabel: "40%",
          }),
        ]}
        onOfferClick={vi.fn()}
      />,
    );

    expect(screen.queryByText("Min order ₹299")).not.toBeInTheDocument();
    expect(screen.queryByText("On selected items")).not.toBeInTheDocument();
    expect(screen.getByText("View offer →")).toBeInTheDocument();
  });

  it("calls onOfferClick when card is clicked", () => {
    const onOfferClick = vi.fn();
    const offer = marketplaceOffer({
      type: "CATEGORY",
      applicableCategoryNames: ["Biryani"],
    });

    render(<DeliveryLiveOffersCarousel offers={[offer]} onOfferClick={onOfferClick} />);

    fireEvent.click(screen.getByRole("button", { name: /Spice Garden/i }));
    expect(onOfferClick).toHaveBeenCalledWith(offer);
  });
});
