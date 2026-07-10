export interface PublicMenuItemVariant {
  id: number;
  name: string;
  price: string;
  is_default: boolean;
}

export interface PublicMenuAddOnOption {
  id: number;
  name: string;
  price: string;
}

export interface PublicMenuAddOnGroup {
  id: number;
  name: string;
  is_required: boolean;
  min_select: number;
  max_select: number;
  options: PublicMenuAddOnOption[];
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
  prep_time_minutes?: number | null;
  tags?: string[];
  variants: PublicMenuItemVariant[];
  addon_groups: PublicMenuAddOnGroup[];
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
  /** Unique key for grid cards (may duplicate menuItemId for featured rows). */
  gridKey: string;
  menuItemId: number;
  name: string;
  displayPrice: number;
  description: string;
  category: string;
  image: string;
  isVeg: boolean;
  isBestSeller: boolean;
  prep_time_minutes?: number | null;
  tags?: string[];
  variants: PublicMenuItemVariant[];
  addon_groups: PublicMenuAddOnGroup[];
}

export interface KioskCartLine {
  cartKey: string;
  menuItemId: number;
  variantId: number | null;
  variantName: string | null;
  addonIds: number[];
  addonLabels: string[];
  name: string;
  price: number;
  description: string;
  image: string;
  isVeg: boolean;
  qty: number;
  specialInstructions?: string;
}

function mapPublicItemToKiosk(item: PublicMenuItem, category: string, gridKey: string): KioskMenuItem {
  const defaultVariant =
    item.variants.find((variant) => variant.is_default) ?? item.variants[0] ?? null;
  const price = defaultVariant
    ? Number(defaultVariant.price)
    : Number(item.discounted_price || item.base_price);

  return {
    gridKey,
    menuItemId: item.id,
    name: item.name,
    displayPrice: Number.isFinite(price) ? price : 0,
    description: item.description || '',
    category,
    image: item.image || '',
    isVeg: item.food_type === 'veg',
    isBestSeller: item.is_featured,
    prep_time_minutes: item.prep_time_minutes ?? null,
    tags: item.tags ?? [],
    variants: item.variants ?? [],
    addon_groups: item.addon_groups ?? [],
  };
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
      const mapped = mapPublicItemToKiosk(item, category.name, String(item.id));
      items.push(mapped);

      if (item.is_featured && !seenFeatured.has(item.id)) {
        seenFeatured.add(item.id);
        items.push(mapPublicItemToKiosk(item, 'Recommended', `featured-${item.id}`));
      }
    }
  }

  if (items.some((item) => item.category === 'Recommended')) {
    categoryNames.unshift('Recommended');
  }

  return { items, categories: categoryNames };
}
