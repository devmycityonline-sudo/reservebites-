import {
  getSavedCustomization,
  isSavedCustomizationValid,
  type SavedCustomization,
} from '@/lib/itemCustomizationMemory';
import type { APIMenuItem } from '@/types/customer';
import type { TakeawayOrder, TakeawayOrderItem } from '@/types/order';

export type ResolvedLastCustomization = {
  variant_id: number | null;
  selected_addons: number[];
  special_instructions: string;
  quantity: number;
  saved_at: string | null;
  source: 'order' | 'local';
};

function resolveOrderAddonIds(
  orderAddons: TakeawayOrderItem['selected_addons'],
  menuItem: APIMenuItem,
): number[] | null {
  if (!orderAddons?.length) return [];

  const allOptions = menuItem.addon_groups.flatMap((group) => group.options);
  const ids: number[] = [];

  for (const addon of orderAddons) {
    if (addon.id && allOptions.some((option) => option.id === addon.id)) {
      ids.push(addon.id);
      continue;
    }
    const byName = allOptions.find(
      (option) => option.name.trim().toLowerCase() === addon.name.trim().toLowerCase(),
    );
    if (!byName) return null;
    ids.push(byName.id);
  }

  return ids;
}

function toSavedCustomization(entry: ResolvedLastCustomization): SavedCustomization {
  return {
    variant_id: entry.variant_id,
    selected_addons: entry.selected_addons,
    special_instructions: entry.special_instructions,
    saved_at: entry.saved_at ?? new Date().toISOString(),
  };
}

export function findLastCustomizationInOrders(
  orders: TakeawayOrder[],
  menuItem: APIMenuItem,
  branchId: number,
): ResolvedLastCustomization | null {
  for (const order of orders) {
    if (order.branch !== branchId) continue;

    for (const line of order.items) {
      if (line.item_status === 'cancelled') continue;
      if (line.menu_item !== menuItem.id) continue;

      const addonIds = resolveOrderAddonIds(line.selected_addons, menuItem);
      if (addonIds === null) continue;

      const candidate: ResolvedLastCustomization = {
        variant_id: line.variant ?? null,
        selected_addons: addonIds,
        special_instructions: line.special_instructions?.trim() ?? '',
        quantity: Math.max(1, line.quantity),
        saved_at: order.created_at ?? null,
        source: 'order',
      };

      if (isSavedCustomizationValid(menuItem, toSavedCustomization(candidate))) {
        return candidate;
      }
    }
  }

  return null;
}

export function resolveLastItemCustomization(
  menuItem: APIMenuItem,
  branchId: number,
  orders: TakeawayOrder[] = [],
): ResolvedLastCustomization | null {
  const fromOrder = findLastCustomizationInOrders(orders, menuItem, branchId);
  if (fromOrder) return fromOrder;

  const local = getSavedCustomization(menuItem.id);
  if (!local || !isSavedCustomizationValid(menuItem, local)) return null;

  return {
    variant_id: local.variant_id,
    selected_addons: local.selected_addons,
    special_instructions: local.special_instructions?.trim() ?? '',
    quantity: 1,
    saved_at: local.saved_at,
    source: 'local',
  };
}

export function formatRepeatCustomizationLines(
  menuItem: APIMenuItem,
  customization: ResolvedLastCustomization,
): string[] {
  const lines: string[] = [];

  if (customization.variant_id != null) {
    const variant = menuItem.variants.find((entry) => entry.id === customization.variant_id);
    if (variant) lines.push(`Size: ${variant.name}`);
  }

  for (const group of menuItem.addon_groups) {
    for (const option of group.options) {
      if (customization.selected_addons.includes(option.id)) {
        lines.push(`${group.name}: ${option.name}`);
      }
    }
  }

  if (customization.special_instructions) {
    lines.push(`Cooking request: ${customization.special_instructions}`);
  }

  return lines;
}
