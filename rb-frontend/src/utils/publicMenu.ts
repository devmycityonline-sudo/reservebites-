/** Hide menu categories with no available items on customer-facing screens. */
export function filterMenuCategoriesWithItems<T extends { items: unknown[] }>(categories: T[]): T[] {
  return categories.filter((category) => Array.isArray(category.items) && category.items.length > 0);
}
