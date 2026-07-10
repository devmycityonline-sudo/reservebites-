import type { APIMenuItem, AddToCartPayload, CartItemAPI, MenuComboComponent, MenuItemSearchResult } from '@/types/customer';
import type { AddToCartDisplayMeta } from '@/lib/guestCart';

export function formatComboIncludes(
  components: Pick<MenuComboComponent, 'component_name' | 'quantity' | 'variant_name'>[] | undefined,
): string {
  if (!components?.length) return '';
  return components
    .map((component) => {
      const qty = component.quantity > 1 ? `${component.quantity}× ` : '';
      const variant = component.variant_name ? ` (${component.variant_name})` : '';
      return `${qty}${component.component_name}${variant}`;
    })
    .join(', ');
}

export function menuItemNeedsCustomization(
  item: Pick<APIMenuItem, 'item_type' | 'variants' | 'addon_groups'>,
): boolean {
  if (item.item_type === 'combo') return false;
  return item.variants.length > 0 || item.addon_groups.some((group) => group.options.length > 0);
}

export function getCartQuantityForMenuItem(items: CartItemAPI[], menuItemId: number): number {
  return items
    .filter((line) => line.menu_item === menuItemId)
    .reduce((sum, line) => sum + line.quantity, 0);
}

/** Latest simple line (no variant/add-ons) — used for +/- on non-customizable dishes. */
export function getSimpleCartLine(
  items: CartItemAPI[],
  menuItemId: number,
): CartItemAPI | undefined {
  return [...items]
    .reverse()
    .find(
      (line) =>
        line.menu_item === menuItemId &&
        !line.variant &&
        (!line.selected_addons || line.selected_addons.length === 0),
    );
}

export function cartUnitPrice(
  item: APIMenuItem,
  variantId: number | null,
  addonIds: number[],
): string {
  const variant = item.variants.find((v) => v.id === variantId);
  let base = parseFloat(variant?.price ?? item.discounted_price ?? item.base_price) || 0;
  for (const group of item.addon_groups) {
    for (const opt of group.options) {
      if (addonIds.includes(opt.id)) {
        base += parseFloat(opt.price) || 0;
      }
    }
  }
  return base.toFixed(2);
}

export function buildCartMetaFromApiItem(
  item: APIMenuItem,
  dish: MenuItemSearchResult,
  payload: AddToCartPayload,
): AddToCartDisplayMeta {
  const addonLabels: string[] = [];
  for (const group of item.addon_groups) {
    for (const opt of group.options) {
      if ((payload.selected_addons ?? []).includes(opt.id)) {
        addonLabels.push(opt.name);
      }
    }
  }
  const variant = item.variants.find((v) => v.id === payload.variant_id);
  return {
    menu_item_name: item.name,
    menu_item_image: item.image,
    variant_name: variant?.name ?? null,
    unit_price: cartUnitPrice(item, payload.variant_id ?? null, payload.selected_addons ?? []),
    addon_labels: addonLabels,
    restaurant: {
      id: dish.restaurant_id,
      name: dish.restaurant_name,
      slug: dish.restaurant_slug,
      logo: dish.restaurant_logo ?? null,
    },
  };
}

export function buildCartMetaFromSearchResult(dish: MenuItemSearchResult): AddToCartDisplayMeta {
  return {
    menu_item_name: dish.name,
    menu_item_image: dish.image,
    variant_name: null,
    unit_price: dish.price,
    addon_labels: [],
    restaurant: {
      id: dish.restaurant_id,
      name: dish.restaurant_name,
      slug: dish.restaurant_slug,
      logo: dish.restaurant_logo ?? null,
    },
  };
}

export function buildSimpleAddPayload(
  dish: MenuItemSearchResult,
  serviceType: AddToCartPayload['service_type'],
): AddToCartPayload {
  return {
    branch_id: dish.branch_id,
    menu_item_id: dish.id,
    variant_id: null,
    quantity: 1,
    selected_addons: [],
    special_instructions: '',
    service_type: serviceType,
  };
}
