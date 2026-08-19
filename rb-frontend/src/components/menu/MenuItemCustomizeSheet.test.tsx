import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
import { saveCustomization } from "@/lib/itemCustomizationMemory";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/lib/menuItemImage", () => ({
  getMenuItemImage: () => "https://example.com/item.jpg",
  MENU_ITEM_IMAGE_FALLBACK: "https://example.com/fallback.jpg",
}));

function createStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

const baseItem = {
  id: 101,
  name: "Margherita Pizza",
  slug: "margherita-pizza",
  description: "Classic cheese pizza",
  image: "",
  food_type: "veg" as const,
  item_type: "standard" as const,
  base_price: "199.00",
  discount_percent: "0",
  discounted_price: "199.00",
  is_available: true,
  is_featured: false,
  prep_time_minutes: 20,
  calories: null,
  tags: [],
  variants: [
    { id: 1, name: "Regular", price: "199.00", is_default: true },
    { id: 2, name: "Large", price: "299.00", is_default: false },
  ],
  addon_groups: [
    {
      id: 10,
      name: "Extra toppings",
      is_required: false,
      min_select: 0,
      max_select: 2,
      options: [{ id: 501, name: "Extra cheese", price: "40.00" }],
    },
  ],
};

function renderSheet(
  overrides: Partial<React.ComponentProps<typeof MenuItemCustomizeSheet>> = {},
) {
  const onConfirm = vi.fn().mockResolvedValue(undefined);
  const onOpenChange = vi.fn();

  render(
    <MenuItemCustomizeSheet
      item={baseItem}
      open
      onOpenChange={onOpenChange}
      branchId={7}
      serviceType="delivery"
      onConfirm={onConfirm}
      {...overrides}
    />,
  );

  return { onConfirm, onOpenChange };
}

describe("MenuItemCustomizeSheet", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createStorage());
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens full picker when no saved customization exists", () => {
    renderSheet();

    expect(screen.getByRole("heading", { name: "Choose size" })).toBeInTheDocument();
    expect(screen.queryByText("Last ordered today")).not.toBeInTheDocument();
  });

  it("prefills from saved memory by default", async () => {
    saveCustomization(baseItem.id, {
      variant_id: 1,
      selected_addons: [501],
      special_instructions: "Less spicy",
    });

    renderSheet();

    expect(screen.getByLabelText(/cooking request/i)).toHaveValue("Less spicy");
    fireEvent.click(screen.getByRole("button", { name: /add to cart/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /regular/i })).toBeInTheDocument();
    });
  });

  it("opens with defaults when prefillFromMemory is false", () => {
    saveCustomization(baseItem.id, {
      variant_id: 1,
      selected_addons: [501],
      special_instructions: "Less spicy",
    });

    renderSheet({ prefillFromMemory: false });

    expect(screen.getByLabelText(/cooking request/i)).toHaveValue("");
  });

  it("includes trimmed cooking instructions in the add payload", async () => {
    const { onConfirm } = renderSheet();

    fireEvent.change(screen.getByLabelText(/cooking request/i), {
      target: { value: "  No onion  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /add to cart/i }));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          special_instructions: "No onion",
        }),
      );
    });
  });

  it("keeps a required variant selected when the same variant is clicked again", async () => {
    const { onConfirm } = renderSheet();

    fireEvent.click(screen.getByRole("button", { name: /regular/i }));
    fireEvent.click(screen.getByRole("button", { name: /regular/i }));
    fireEvent.click(screen.getByRole("button", { name: /add to cart/i }));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          variant_id: 1,
        }),
      );
    });
  });
});
