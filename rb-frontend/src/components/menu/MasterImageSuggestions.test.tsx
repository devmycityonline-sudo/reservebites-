import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import MasterImageSuggestions from "./MasterImageSuggestions";
import { masterCatalogApi, type MasterFoodItem } from "@/services/masterCatalogService";

const mockMasterItems: MasterFoodItem[] = [
  {
    id: 1,
    name: "Margherita Pizza",
    category: 10,
    category_name: "Pizza",
    food_type: "veg",
    image: "/media/master_food_items/margherita-1.jpg",
    image_url: "",
    photos: [
      "/media/master_food_items/margherita-1.jpg",
      "/media/master_food_items/margherita-2.jpg",
    ],
    description: "Classic cheesy pizza",
    tags: ["pizza", "cheese"],
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: 2,
    name: "Chicken Pepperoni Pizza",
    category: 10,
    category_name: "Pizza",
    food_type: "non_veg",
    image: "/media/master_food_items/pepperoni.jpg",
    image_url: "",
    photos: ["/media/master_food_items/pepperoni.jpg"],
    description: "Spicy chicken pepperoni",
    tags: ["pizza", "chicken"],
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];

describe("MasterImageSuggestions", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("does not render when search query is shorter than 2 characters", () => {
    const { container } = render(
      <MasterImageSuggestions
        searchQuery="p"
        onSelectImage={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("fetches and renders all photo variations for matching master food items", async () => {
    vi.spyOn(masterCatalogApi, "search").mockResolvedValue({
      data: mockMasterItems,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });

    const handleSelect = vi.fn();

    render(
      <MasterImageSuggestions
        searchQuery="pizza"
        onSelectImage={handleSelect}
      />,
    );

    // Wait for debounced search to finish
    await waitFor(() => {
      expect(screen.getByText("Suggested Photos from Platform Library")).toBeInTheDocument();
      // Should show total 3 photos (2 for Margherita, 1 for Pepperoni)
      expect(screen.getByText("3 photos")).toBeInTheDocument();
    });

    // Buttons for both Margherita photo 1 and photo 2 should exist
    const photoButtons = screen.getAllByRole("button");
    expect(photoButtons.length).toBe(3);

    // Click on photo 2 of Margherita Pizza
    fireEvent.click(photoButtons[1]);

    expect(handleSelect).toHaveBeenCalledWith(
      "/media/master_food_items/margherita-2.jpg",
      "veg",
    );
  });

  it("highlights the currently selected image with Selected badge", async () => {
    vi.spyOn(masterCatalogApi, "search").mockResolvedValue({
      data: mockMasterItems,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });

    render(
      <MasterImageSuggestions
        searchQuery="pizza"
        selectedImageUrl="/media/master_food_items/margherita-2.jpg"
        onSelectImage={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Selected")).toBeInTheDocument();
    });
  });

  it("deselects the image when clicking the already-selected image again", async () => {
    vi.spyOn(masterCatalogApi, "search").mockResolvedValue({
      data: mockMasterItems,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });

    const handleSelect = vi.fn();

    render(
      <MasterImageSuggestions
        searchQuery="pizza"
        selectedImageUrl="/media/master_food_items/margherita-2.jpg"
        onSelectImage={handleSelect}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Selected")).toBeInTheDocument();
    });

    const photoButtons = screen.getAllByRole("button");
    // Click on the selected photo button (index 1)
    fireEvent.click(photoButtons[1]);

    expect(handleSelect).toHaveBeenCalledWith("", "veg");
  });
});
