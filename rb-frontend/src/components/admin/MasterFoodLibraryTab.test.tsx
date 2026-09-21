import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import MasterFoodLibraryTab from "./MasterFoodLibraryTab";
import { masterCatalogApi, type MasterFoodItem } from "@/services/masterCatalogService";
import type { FoodCategory } from "@/services/catalogService";

const mockCategories: FoodCategory[] = [
  { id: 10, name: "Pizza", image: null },
  { id: 11, name: "Burgers", image: null },
];

const mockMasterItems: MasterFoodItem[] = [
  {
    id: 1,
    name: "Margherita Pizza",
    category: 10,
    category_name: "Pizza",
    food_type: "veg",
    image: "/media/master_food_items/margherita.jpg",
    image_url: "",
    description: "Classic cheesy pizza",
    tags: ["pizza", "cheese"],
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];

describe("MasterFoodLibraryTab", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders list of master food items and allows opening create dialog", async () => {
    vi.spyOn(masterCatalogApi, "listAdmin").mockResolvedValue({
      data: mockMasterItems,
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as any,
    });

    render(<MasterFoodLibraryTab categories={mockCategories} />);

    await waitFor(() => {
      expect(screen.getByText("Master Food Product & Image Library")).toBeInTheDocument();
      expect(screen.getByText("Margherita Pizza")).toBeInTheDocument();
      expect(screen.getByText("Classic cheesy pizza")).toBeInTheDocument();
    });

    // Click Add Master Food Item
    const addButton = screen.getByRole("button", { name: /add master food item/i });
    fireEvent.click(addButton);

    expect(screen.getByRole("heading", { name: "Add Master Food Item" })).toBeInTheDocument();
  });
});
