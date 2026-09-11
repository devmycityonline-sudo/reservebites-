import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RestaurantDetailHeader } from "./RestaurantDetailHeader";
import type { RestaurantDetail } from "@/types/customer";

const mockRestaurant: RestaurantDetail = {
  id: 101,
  name: "EasyFull",
  slug: "easyfull",
  logo: null,
  banner: null,
  cover_image: "https://example.com/restaurant-cover.jpg",
  description: "Authentic tandoori and charcoal grill delicacies.",
  cuisine_types: ["North Indian", "South Indian", "Italian", "Biryani", "Chinese"],
  service_types: ["delivery", "dine_in", "takeaway"],
  price_range: "mid",
  avg_cost_for_two: 650,
  city: "Ahmedabad",
  locality: "Nikol",
  is_open_now: true,
  avg_rating: null,
  review_count: 0,
  estimated_delivery_minutes: 30,
  restaurant_gallery: [],
  food_gallery: [],
  menu_gallery: [],
  branches: [],
  address_line1: "Shop 12, 4th Floor",
  operating_hours: {},
  seating_capacity: 40,
  seating_type: "indoor",
  delivery_radius_km: 10,
  delivery_type: "standard",
  primary_branch: null,
};

describe("RestaurantDetailHeader", () => {
  it("renders a simple hero banner with dynamic restaurant data", () => {
    render(
      <RestaurantDetailHeader
        restaurant={mockRestaurant}
        selectedBranch={null}
        currentMode="delivery"
      />,
    );

    expect(screen.getByText("ReserveBites")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "EasyFull" })).toBeInTheDocument();
    expect(screen.getByText("North Indian")).toBeInTheDocument();
    expect(screen.getByText("Chinese")).toBeInTheDocument();
    expect(screen.getByText("No reviews yet")).toBeInTheDocument();
    expect(screen.getByText(/Ahmedabad · Shop 12, 4th Floor/i)).toBeInTheDocument();
    expect(screen.getByText("~30 min")).toBeInTheDocument();
    expect(screen.queryByText(/Happy Diners/i)).not.toBeInTheDocument();
  });

  it("renders toolbar items when provided", () => {
    render(
      <RestaurantDetailHeader
        restaurant={mockRestaurant}
        selectedBranch={null}
        toolbar={<div data-testid="custom-toolbar">Toolbar Controls</div>}
      />,
    );

    expect(screen.getByTestId("custom-toolbar")).toBeInTheDocument();
  });
});
