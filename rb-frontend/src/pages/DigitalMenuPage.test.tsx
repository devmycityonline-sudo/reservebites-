import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DigitalMenuPage from "./DigitalMenuPage";
import { publicApi } from "@/services/customerApi";
import type { MenuCategory, RestaurantDetail } from "@/types/customer";

const mockRestaurant: RestaurantDetail = {
  id: 101,
  name: "Bitess Grill",
  slug: "bitess-1",
  logo: null,
  banner: null,
  cover_image: "https://example.com/cover.jpg",
  description: "Authentic tandoori, pasta and grills.",
  cuisine_types: ["Italian", "Grill", "Continental"],
  service_types: ["dine_in"],
  price_range: "mid",
  avg_cost_for_two: 600,
  city: "Ahmedabad",
  locality: "Saraspur",
  is_open_now: true,
  avg_rating: 4.5,
  review_count: 24,
  estimated_delivery_minutes: 30,
  restaurant_gallery: [],
  food_gallery: [],
  menu_gallery: [],
  address_line1: "Main Road, Saraspur",
  operating_hours: {},
  seating_capacity: 50,
  seating_type: "indoor",
  delivery_radius_km: 10,
  delivery_type: "standard",
  primary_branch: null,
  branches: [
    {
      id: 25,
      name: "Saraspur Branch",
      city: "Ahmedabad",
      address: "Saraspur Crossroad",
      address_line1: "Shop 10, Saraspur",
      phone: "+91 9876543210",
      google_maps_link: "https://maps.google.com",
      operating_hours: {},
      is_active: true,
      is_primary: true,
      is_open_now: true,
    },
  ],
};

const mockMenuCategories: MenuCategory[] = [
  {
    id: 1,
    name: "Chef's Picks",
    sort_order: 1,
    items: [
      {
        id: 10,
        name: "Paneer Franky",
        slug: "paneer-franky",
        description: "Fresh cottage cheese rolled in paratha with spices.",
        image: "https://example.com/franky.jpg",
        food_type: "veg",
        base_price: "130.00",
        discount_percent: "0",
        discounted_price: "130.00",
        is_available: true,
        is_featured: true,
        prep_time_minutes: 15,
        rating: null,
        review_count: 0,
        category: 1,
        variants: [],
        add_on_groups: [],
      },
      {
        id: 11,
        name: "Chicken Waffles",
        slug: "chicken-waffles",
        description: "Crispy fried chicken with honey glaze waffles.",
        image: "https://example.com/waffles.jpg",
        food_type: "non_veg",
        base_price: "240.00",
        discount_percent: "10",
        discounted_price: "216.00",
        is_available: true,
        is_featured: false,
        prep_time_minutes: 20,
        rating: null,
        review_count: 0,
        category: 1,
        variants: [],
        add_on_groups: [],
      },
    ],
  },
];

describe("DigitalMenuPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders restaurant details and digital menu without cart or order buttons", async () => {
    vi.spyOn(publicApi, "getPublicRestaurantDetail").mockResolvedValue({
      data: mockRestaurant,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });
    vi.spyOn(publicApi, "getPublicBranchMenu").mockResolvedValue({
      data: mockMenuCategories,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });

    render(
      <MemoryRouter initialEntries={["/digital-menu/bitess-1?branch=25"]}>
        <Routes>
          <Route path="/digital-menu/:slug" element={<DigitalMenuPage />} />
        </Routes>
      </MemoryRouter>,
    );

    // Verify restaurant name, branch and menu dishes loaded
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Bitess Grill", level: 1 }),
      ).toBeInTheDocument();
      expect(screen.getByText("Paneer Franky")).toBeInTheDocument();
    });

    expect(screen.getByText("Saraspur Branch")).toBeInTheDocument();
    expect(
      screen.getAllByText("Shop 10, Saraspur, Ahmedabad").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("+91 9876543210")).toBeInTheDocument();
    expect(screen.getByText("View Only Menu")).toBeInTheDocument();

    expect(screen.getByText("Chicken Waffles")).toBeInTheDocument();
    expect(screen.getByText("INR 130.00")).toBeInTheDocument();
    expect(screen.getByText("INR 216.00")).toBeInTheDocument();

    // Verify there are NO "Add +" or "Your Order" cart buttons
    expect(screen.queryByText(/Add \+/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Your Order/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Proceed to Pay/i)).not.toBeInTheDocument();
  });

  it("filters dishes by Veg / Non-veg diet toggle", async () => {
    vi.spyOn(publicApi, "getPublicRestaurantDetail").mockResolvedValue({
      data: mockRestaurant,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });
    vi.spyOn(publicApi, "getPublicBranchMenu").mockResolvedValue({
      data: mockMenuCategories,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });

    render(
      <MemoryRouter initialEntries={["/digital-menu/bitess-1?branch=25"]}>
        <Routes>
          <Route path="/digital-menu/:slug" element={<DigitalMenuPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Paneer Franky")).toBeInTheDocument();
    });

    // Click Veg filter
    const vegButton = screen.getByRole("button", { name: /^veg$/i });
    fireEvent.click(vegButton);

    expect(screen.getByText("Paneer Franky")).toBeInTheDocument();
    expect(screen.queryByText("Chicken Waffles")).not.toBeInTheDocument();

    // Click Non-Veg filter
    const nonVegButton = screen.getByRole("button", { name: /^non-veg$/i });
    fireEvent.click(nonVegButton);

    expect(screen.queryByText("Paneer Franky")).not.toBeInTheDocument();
    expect(screen.getByText("Chicken Waffles")).toBeInTheDocument();
  });

  it("filters dishes by live search input", async () => {
    vi.spyOn(publicApi, "getPublicRestaurantDetail").mockResolvedValue({
      data: mockRestaurant,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });
    vi.spyOn(publicApi, "getPublicBranchMenu").mockResolvedValue({
      data: mockMenuCategories,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });

    render(
      <MemoryRouter initialEntries={["/digital-menu/bitess-1?branch=25"]}>
        <Routes>
          <Route path="/digital-menu/:slug" element={<DigitalMenuPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Paneer Franky")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/search dishes/i);
    fireEvent.change(searchInput, { target: { value: "waffle" } });

    expect(screen.getByText("Chicken Waffles")).toBeInTheDocument();
    expect(screen.queryByText("Paneer Franky")).not.toBeInTheDocument();
  });
});
