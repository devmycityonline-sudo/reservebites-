export function categoryToSlug(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "");
}

export function categoryNameFromSlug(
  slug: string,
  categories: Array<{ name: string }>,
): string | null {
  const normalized = slug.toLowerCase();
  const match = categories.find((c) => categoryToSlug(c.name) === normalized);
  return match?.name ?? null;
}

export function displayCategoryTitle(slug: string, categoryName: string | null): string {
  if (categoryName) return categoryName;
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}
