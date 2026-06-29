export interface PublicMenuItemVariant {
  id: number;
  name: string;
  price: string;
  is_default: boolean;
}

export interface PublicMenuItem {
  id: number;
  name: string;
  slug: string;
  description: string;
  image: string;
  food_type: string;
  base_price: string;
  discount_percent: string;
  discounted_price: string;
  is_available: boolean;
  is_featured: boolean;
  variants: PublicMenuItemVariant[];
}

export interface PublicMenuCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  image: string;
  sort_order: number;
  items: PublicMenuItem[];
}

export interface KioskMenuItem {
  id: string;
  menuItemId: number;
  variantId: number | null;
  name: string;
  price: number;
  description: string;
  category: string;
  image: string;
  isVeg: boolean;
  isBestSeller: boolean;
}

export function mapPublicMenuToKiosk(categories: PublicMenuCategory[]): {
  items: KioskMenuItem[];
  categories: string[];
} {
  const items: KioskMenuItem[] = [];
  const categoryNames: string[] = [];
  const seenFeatured = new Set<number>();

  const sorted = [...categories].sort((a, b) => a.sort_order - b.sort_order);

  for (const category of sorted) {
    if (!category.items?.length) continue;
    categoryNames.push(category.name);
    for (const item of category.items) {
      const defaultVariant =
        item.variants.find((variant) => variant.is_default) ?? item.variants[0] ?? null;
      const price = defaultVariant
        ? Number(defaultVariant.price)
        : Number(item.discounted_price || item.base_price);

      const mapped: KioskMenuItem = {
        id: String(item.id),
        menuItemId: item.id,
        variantId: defaultVariant?.id ?? null,
        name: item.name,
        price: Number.isFinite(price) ? price : 0,
        description: item.description || '',
        category: category.name,
        image: item.image || '',
        isVeg: item.food_type === 'veg',
        isBestSeller: item.is_featured,
      };
      items.push(mapped);

      if (item.is_featured && !seenFeatured.has(item.id)) {
        seenFeatured.add(item.id);
        items.push({ ...mapped, id: `featured-${item.id}`, category: 'Recommended' });
      }
    }
  }

  if (items.some((item) => item.category === 'Recommended')) {
    categoryNames.unshift('Recommended');
  }

  return { items, categories: categoryNames };
}
