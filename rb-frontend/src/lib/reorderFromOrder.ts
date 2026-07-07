import { cartUnitPrice } from '@/lib/menuItemCart';
import type { AddToCartDisplayMeta } from '@/lib/guestCart';
import type { APIMenuItem, AddToCartPayload, CartServiceType, MenuCategory } from '@/types/customer';
import type { TakeawayOrder, TakeawayOrderItem } from '@/types/order';
import { filterMenuCategoriesWithItems } from '@/utils/publicMenu';

/** Skip reorder line when current unit price differs from the past order by more than this ratio. */
export const REORDER_PRICE_CHANGE_THRESHOLD = 0.15;

export type ReorderSkipReason = 'unavailable' | 'price_changed';

export type ReorderSkippedItem = {
  name: string;
  reason: ReorderSkipReason;
};

export type ReorderCartLine = {
  payload: AddToCartPayload;
  meta: AddToCartDisplayMeta;
};

export type ReorderPlan = {
  lines: ReorderCartLine[];
  skipped: ReorderSkippedItem[];
};

export function orderServiceTypeToCart(serviceType: TakeawayOrder['service_type']): CartServiceType {
  if (
    serviceType === 'delivery' ||
    serviceType === 'dine_in' ||
    serviceType === 'takeaway' ||
    serviceType === 'drive_through'
  ) {
    return serviceType;
  }
  return 'delivery';
}

function indexMenuItems(categories: MenuCategory[]): Map<number, APIMenuItem> {
  const map = new Map<number, APIMenuItem>();
  for (const category of filterMenuCategoriesWithItems(categories)) {
    for (const item of category.items) {
      map.set(item.id, item);
    }
  }
  return map;
}

function resolveAddonIds(
  orderAddons: TakeawayOrderItem['selected_addons'],
  menuItem: APIMenuItem,
): number[] | null {
  if (!orderAddons?.length) return [];

  const allOptions = menuItem.addon_groups.flatMap((group) => group.options);
  const ids: number[] = [];

  for (const addon of orderAddons) {
    if (addon.id && allOptions.some((opt) => opt.id === addon.id)) {
      ids.push(addon.id);
      continue;
    }
    const byName = allOptions.find(
      (opt) => opt.name.trim().toLowerCase() === addon.name.trim().toLowerCase(),
    );
    if (!byName) return null;
    ids.push(byName.id);
  }

  return ids;
}

function variantIsAvailable(menuItem: APIMenuItem, variantId: number | null): boolean {
  if (!variantId) return true;
  return menuItem.variants.some((variant) => variant.id === variantId);
}

function orderedUnitPrice(orderItem: TakeawayOrderItem): number {
  const total = parseFloat(orderItem.item_total);
  if (!Number.isFinite(total) || orderItem.quantity <= 0) return 0;
  return total / orderItem.quantity;
}

export function priceChangeExceeded(
  orderItem: TakeawayOrderItem,
  menuItem: APIMenuItem,
  variantId: number | null,
  addonIds: number[],
  threshold = REORDER_PRICE_CHANGE_THRESHOLD,
): boolean {
  const previous = orderedUnitPrice(orderItem);
  if (previous <= 0) return false;
  const current = parseFloat(cartUnitPrice(menuItem, variantId, addonIds)) || 0;
  return Math.abs(current - previous) / previous > threshold;
}

function buildMeta(
  menuItem: APIMenuItem,
  payload: AddToCartPayload,
  order: TakeawayOrder,
): AddToCartDisplayMeta {
  const addonLabels: string[] = [];
  for (const group of menuItem.addon_groups) {
    for (const opt of group.options) {
      if ((payload.selected_addons ?? []).includes(opt.id)) {
        addonLabels.push(opt.name);
      }
    }
  }
  const variant = menuItem.variants.find((v) => v.id === payload.variant_id);
  return {
    menu_item_name: menuItem.name,
    menu_item_image: menuItem.image,
    variant_name: variant?.name ?? null,
    unit_price: cartUnitPrice(menuItem, payload.variant_id ?? null, payload.selected_addons ?? []),
    addon_labels: addonLabels,
    restaurant: {
      id: order.restaurant,
      name: order.restaurant_name,
      slug: '',
      logo: order.restaurant_logo ?? null,
    },
  };
}

export function buildReorderPlan(order: TakeawayOrder, menuCategories: MenuCategory[]): ReorderPlan {
  const menuById = indexMenuItems(menuCategories);
  const serviceType = orderServiceTypeToCart(order.service_type);
  const lines: ReorderCartLine[] = [];
  const skipped: ReorderSkippedItem[] = [];

  for (const orderItem of order.items) {
    if (orderItem.item_status === 'cancelled') continue;

    const label = orderItem.menu_item_name || 'Item';
    if (!orderItem.menu_item) {
      skipped.push({ name: label, reason: 'unavailable' });
      continue;
    }

    const menuItem = menuById.get(orderItem.menu_item);
    if (!menuItem || !menuItem.is_available) {
      skipped.push({ name: label, reason: 'unavailable' });
      continue;
    }

    const variantId = orderItem.variant ?? null;
    if (!variantIsAvailable(menuItem, variantId)) {
      skipped.push({ name: label, reason: 'unavailable' });
      continue;
    }

    const addonIds = resolveAddonIds(orderItem.selected_addons, menuItem);
    if (addonIds === null) {
      skipped.push({ name: label, reason: 'unavailable' });
      continue;
    }

    if (priceChangeExceeded(orderItem, menuItem, variantId, addonIds)) {
      skipped.push({ name: label, reason: 'price_changed' });
      continue;
    }

    const payload: AddToCartPayload = {
      branch_id: order.branch,
      menu_item_id: menuItem.id,
      variant_id: variantId,
      quantity: orderItem.quantity,
      selected_addons: addonIds,
      special_instructions: orderItem.special_instructions ?? '',
      service_type: serviceType,
    };

    lines.push({
      payload,
      meta: buildMeta(menuItem, payload, order),
    });
  }

  return { lines, skipped };
}
