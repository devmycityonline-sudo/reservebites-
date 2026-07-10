import { describe, expect, it } from "vitest";

import { filterCategoriesByMenuSearch, filterMenuItemsBySearch } from "@/lib/menuItemSearch";
import type { MenuItem } from "@/types/menu";

const baseItem = (overrides: Partial<MenuItem> = {}): MenuItem =>
  ({
    id: 1,
    category: 10,
    branch: 1,
    name: "Paneer Tikka",
    slug: "paneer-tikka",
    description: "Smoky cottage cheese",
    image: "",
    food_type: "veg",
    item_type: "standard",
    base_price: "249",
    discount_percent: "0",
    discounted_price: "249",
    is_available: true,
    is_featured: false,
    is_active: true,
    sort_order: 0,
    prep_time_minutes: 20,
    calories: 320,
    tags: ["spicy", "bestseller"],
    created_at: "",
    updated_at: "",
    variants: [{ id: 1, item: 1, name: "Half", price: "149", is_default: false, is_active: true, sort_order: 0 }],
    addon_groups: [],
    combo_components: [],
    ...overrides,
  }) as MenuItem;

describe("filterMenuItemsBySearch", () => {
  const items = [
    baseItem(),
    baseItem({ id: 2, name: "Butter Chicken", category: 11, food_type: "non_veg", tags: [], variants: [] }),
    baseItem({ id: 3, name: "Veg Combo", item_type: "combo", tags: [], variants: [], combo_components: [{ id: 1, component_item: 2, component_name: "Naan", quantity: 2, variant: null, variant_name: "", unit_price: "0", line_total: "0", sort_order: 0 }] }),
  ];

  it("returns all items when query is empty", () => {
    expect(filterMenuItemsBySearch(items, "")).toHaveLength(3);
  });

  it("matches name, tags, variants, and category", () => {
    expect(filterMenuItemsBySearch(items, "paneer")).toHaveLength(1);
    expect(filterMenuItemsBySearch(items, "spicy")).toHaveLength(1);
    expect(filterMenuItemsBySearch(items, "half")).toHaveLength(1);
    expect(filterMenuItemsBySearch(items, "starter", { 10: "Starters" })).toHaveLength(2);
  });

  it("supports multi-word queries", () => {
    expect(filterMenuItemsBySearch(items, "butter chicken")).toHaveLength(1);
    expect(filterMenuItemsBySearch(items, "veg combo")).toHaveLength(1);
  });
});

describe("filterCategoriesByMenuSearch", () => {
  const categories = [
    { id: 10, name: "Starters" },
    { id: 11, name: "Main Course" },
  ];
  const items = [
    baseItem(),
    baseItem({ id: 2, name: "Butter Chicken", category: 11, food_type: "non_veg", tags: [], variants: [] }),
  ];

  it("returns all categories when query is empty", () => {
    expect(filterCategoriesByMenuSearch(categories, items, "", {})).toHaveLength(2);
  });

  it("matches category name or products inside category", () => {
    expect(filterCategoriesByMenuSearch(categories, items, "starter", {})).toHaveLength(1);
    expect(filterCategoriesByMenuSearch(categories, items, "butter", {})).toHaveLength(1);
  });
});
