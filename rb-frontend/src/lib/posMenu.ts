import type { APIMenuItem } from '@/types/customer';
import type { MenuCategory, MenuItem, MenuItemVariant } from '@/types/menu';

/** Hide categories with no menu items on POS category rail. */
export function filterCategoriesWithMenuItems(
  categories: MenuCategory[],
  items: MenuItem[],
): MenuCategory[] {
  const categoryIdsWithItems = new Set(items.map((item) => item.category));
  return categories.filter((category) => categoryIdsWithItems.has(category.id));
}

export function pickDefaultVariant(item: MenuItem): MenuItemVariant | null {
  const active = item.variants.filter((variant) => variant.is_active);
  if (active.length === 0) return null;
  return active.find((variant) => variant.is_default) ?? active[0];
}

/** Cart line identity — variant + addon combo defines a unique line. */
export function itemCartKey(menuItemId: number, variantId: number | null, addonIds: number[] = []) {
  const addons = [...addonIds].sort((a, b) => a - b).join(',');
  return `${menuItemId}-${variantId ?? 'base'}-${addons || 'none'}`;
}

export function menuItemNeedsCustomization(item: MenuItem): boolean {
  if (item.item_type === 'combo') return false;
  const hasVariants = item.variants.some((variant) => variant.is_active);
  const hasAddons = item.addon_groups.some(
    (group) => group.is_active && group.options.some((option) => option.is_active),
  );
  return hasVariants || hasAddons;
}

export function toApiMenuItem(item: MenuItem): APIMenuItem {
  return {
    id: item.id,
    name: item.name,
    slug: item.slug,
    description: item.description,
    image: item.image,
    food_type: item.food_type,
    item_type: item.item_type,
    base_price: item.base_price,
    discount_percent: item.discount_percent,
    discounted_price: item.discounted_price,
    is_available: item.is_available,
    is_featured: item.is_featured,
    prep_time_minutes: item.prep_time_minutes,
    calories: item.calories,
    tags: item.tags,
    combo_components: item.combo_components ?? [],
    variants: item.variants
      .filter((variant) => variant.is_active)
      .map((variant) => ({
        id: variant.id,
        name: variant.name,
        price: variant.price,
        is_default: variant.is_default,
      })),
    addon_groups: item.addon_groups
      .filter((group) => group.is_active)
      .map((group) => ({
        id: group.id,
        name: group.name,
        is_required: group.is_required,
        min_select: group.min_select,
        max_select: group.max_select,
        options: group.options
          .filter((option) => option.is_active)
          .map((option) => ({
            id: option.id,
            name: option.name,
            price: option.price,
          })),
      })),
  };
}

export function computePosUnitPrice(
  item: MenuItem,
  variantId: number | null,
  addonIds: number[],
): number {
  const variant = variantId ? item.variants.find((entry) => entry.id === variantId) : null;
  let base = 0;
  if (variant) {
    base = Number.parseFloat(variant.price);
  } else {
    const discounted = Number.parseFloat(item.discounted_price);
    base = Number.isFinite(discounted) ? discounted : Number.parseFloat(item.base_price);
  }
  if (!Number.isFinite(base)) base = 0;

  let addonsTotal = 0;
  for (const group of item.addon_groups) {
    for (const option of group.options) {
      if (addonIds.includes(option.id)) {
        const price = Number.parseFloat(option.price);
        if (Number.isFinite(price)) addonsTotal += price;
      }
    }
  }
  return base + addonsTotal;
}

export function resolveAddonNames(item: MenuItem, addonIds: number[]): string[] {
  const names: string[] = [];
  for (const group of item.addon_groups) {
    for (const option of group.options) {
      if (addonIds.includes(option.id)) names.push(option.name);
    }
  }
  return names;
}

export function menuItemUnitPrice(item: MenuItem): number {
  const variant = pickDefaultVariant(item);
  if (variant) {
    const parsed = Number.parseFloat(variant.price);
    if (Number.isFinite(parsed)) return parsed;
  }
  const discounted = Number.parseFloat(item.discounted_price);
  if (Number.isFinite(discounted)) return discounted;
  const base = Number.parseFloat(item.base_price);
  return Number.isFinite(base) ? base : 0;
}

export function isVegFoodType(foodType: string): boolean {
  return foodType === 'veg' || foodType === 'vegan' || foodType === 'jain';
}

export type PosCartItem = {
  menu_item_id: number;
  name: string;
  image: string;
  variant_id: number | null;
  variant_name?: string | null;
  addon_ids: number[];
  addon_names?: string[];
  quantity: number;
  unit_price: number;
  special_instructions?: string;
};

export function normalizePosLineNote(note?: string): string {
  return (note ?? '').trim();
}

export function cartLineKey(line: Pick<PosCartItem, 'menu_item_id' | 'variant_id' | 'addon_ids' | 'special_instructions'>) {
  const note = normalizePosLineNote(line.special_instructions);
  return `${itemCartKey(line.menu_item_id, line.variant_id, line.addon_ids)}|${note}`;
}

export type PosOrderStatusChip = 'pending' | 'preparing' | 'ready' | 'served';

export function orderStatusChip(status: string): PosOrderStatusChip | null {
  if (['pending', 'accepted', 'confirmed'].includes(status)) return 'pending';
  if (status === 'preparing') return 'preparing';
  if (['ready', 'ready_for_pickup'].includes(status)) return 'ready';
  if (['completed', 'picked_up', 'delivered'].includes(status)) return 'served';
  return null;
}

export const ORDER_STATUS_CHIP_LABEL: Record<PosOrderStatusChip, string> = {
  pending: 'Pending',
  preparing: 'Preparing',
  ready: 'Ready',
  served: 'Served',
};

export const ORDER_STATUS_CHIP_COLOR: Record<PosOrderStatusChip, string> = {
  pending: '#f59e0b',
  preparing: '#FF5722',
  ready: '#10b981',
  served: '#64748b',
};

export const TABLE_STATUS_COLOR: Record<string, string> = {
  available: '#10b981',
  occupied: '#FF5722',
  reserved: '#3b82f6',
};
