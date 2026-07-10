import type { MenuItem } from "@/types/menu";

export function menuItemSearchHaystack(
  item: MenuItem,
  categoryName?: string,
): string {
  const parts = [
    item.name,
    item.description,
    categoryName ?? "",
    item.food_type.replace("_", " "),
    item.item_type === "combo" ? "combo" : "",
    ...(item.tags ?? []),
    ...(item.variants ?? []).map((variant) => variant.name),
    ...(item.combo_components ?? []).map((row) => row.component_name),
  ];
  return parts.join(" ").toLowerCase();
}

export function filterMenuItemsBySearch(
  items: MenuItem[],
  query: string,
  categoryNameById: Record<number, string> = {},
): MenuItem[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return items;

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const haystack = menuItemSearchHaystack(item, categoryNameById[item.category]);
    return tokens.every((token) => haystack.includes(token));
  });
}

export function categoryMatchesMenuSearch(
  category: { id: number; name: string },
  items: MenuItem[],
  query: string,
  categoryNameById: Record<number, string>,
): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  if (category.name.toLowerCase().includes(trimmed)) return true;
  return items.some(
    (item) =>
      item.is_active &&
      item.category === category.id &&
      filterMenuItemsBySearch([item], query, categoryNameById).length > 0,
  );
}

export function filterCategoriesByMenuSearch<T extends { id: number; name: string }>(
  categories: T[],
  items: MenuItem[],
  query: string,
  categoryNameById: Record<number, string>,
): T[] {
  const trimmed = query.trim();
  if (!trimmed) return categories;
  return categories.filter((category) =>
    categoryMatchesMenuSearch(category, items, trimmed, categoryNameById),
  );
}
