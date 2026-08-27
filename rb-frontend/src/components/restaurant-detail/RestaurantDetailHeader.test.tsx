import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RestaurantDetailHeader } from "./RestaurantDetailHeader";
import type { RestaurantDetail } from "@/types/customer";

const mockRestaurant: RestaurantDetail = {
  id: 101,
  name: "Urban Spice Grill",
  slug: "urban-spice-grill",
  logo: null,
  banner: null,
  cover_image: "https://example.com/restaurant-cover.jpg",
  description: "Authentic tandoori and charcoal grill delicacies.",
  cuisine_types: ["North Indian", "Mughlai", "Biryani", "BBQ"],
  service_types: ["delivery", "dine_in", "takeaway"],
  price_range: "mid",
  avg_cost_for_two: 650,
  city: "Ahmedabad",
  locality: "Bodakdev",
  is_open_now: true,
  avg_rating: 4.6,
  review_count: 320,
  estimated_delivery_minutes: 25,
  restaurant_gallery: [
    "https://example.com/gallery1.jpg",
    "https://example.com/gallery2.jpg",
  ],
  food_gallery: [],
  menu_gallery: [],
  branches: [],
  address_line1: "101 SG Highway",
  operating_hours: {},
  seating_capacity: 40,
  seating_type: "indoor",
  delivery_radius_km: 10,
  delivery_type: "standard",
  primary_branch: null,
};

describe("RestaurantDetailHeader", () => {
  it("renders dynamic restaurant name, description, cuisines, and stats capsule", () => {
    render(
      <RestaurantDetailHeader
        restaurant={mockRestaurant}
        selectedBranch={null}
        currentMode="delivery"
      />
    );

    // Dynamic restaurant name
    expect(screen.getAllByText(/Urban Spice/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Grill/i).length).toBeGreaterThan(0);

    // Dynamic description
    expect(
      screen.getAllByText(/Authentic tandoori and charcoal grill delicacies/i).length
    ).toBeGreaterThan(0);

    // Dynamic cuisine badges
    expect(screen.getAllByText("North Indian").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Mughlai").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Biryani").length).toBeGreaterThan(0);

    // Dynamic stats: Rating, ETA, Cost for two
    expect(screen.getAllByText(/4.6★/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/\(320 reviews\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/25 Min/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/₹650/i).length).toBeGreaterThan(0);

    // Brand uppercase label
    expect(screen.getAllByText("RESERVEBITES").length).toBeGreaterThan(0);

    // Verify static offer card overlay is NOT rendered
    expect(screen.queryByText(/WEEKEND OFFER/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Flat 25% Off/i)).not.toBeInTheDocument();
  });

  it("renders toolbar items when provided", () => {
    render(
      <RestaurantDetailHeader
        restaurant={mockRestaurant}
        selectedBranch={null}
        toolbar={<div data-testid="custom-toolbar">Toolbar Controls</div>}
      />
    );

    expect(screen.getByTestId("custom-toolbar")).toBeInTheDocument();
  });
});
