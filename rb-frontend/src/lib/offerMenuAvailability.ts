import type { MenuCategory } from '@/types/customer';
import type { Offer } from '@/types/offer';

export type MenuItemAvailabilityMap = ReadonlyMap<number, boolean>;
export type MenuCategoryItemsMap = ReadonlyMap<number, readonly number[]>;

export type MenuAvailabilityContext = {
  itemAvailability: MenuItemAvailabilityMap;
  categoryItems: MenuCategoryItemsMap;
};

export function buildMenuAvailabilityMaps(categories: MenuCategory[]): MenuAvailabilityContext {
  const itemAvailability = new Map<number, boolean>();
  const categoryItems = new Map<number, number[]>();

  for (const category of categories) {
    const ids: number[] = [];
    for (const item of category.items) {
      ids.push(item.id);
      itemAvailability.set(item.id, item.is_available);
    }
    categoryItems.set(category.id, ids);
  }

  return { itemAvailability, categoryItems };
}

function resolveBogoBuyIds(offer: Offer): number[] {
  if (offer.rules?.buy_item_ids?.length) return offer.rules.buy_item_ids;
  if (offer.bogoBuyItems?.length) return offer.bogoBuyItems.map((row) => row.id);
  return offer.applicableTo ?? [];
}

function resolveBogoGetIds(offer: Offer): number[] {
  if (offer.rules?.get_item_ids?.length) return offer.rules.get_item_ids;
  if (offer.bogoGetItems?.length) return offer.bogoGetItems.map((row) => row.id);
  return resolveBogoBuyIds(offer);
}

function isItemAvailable(itemId: number, itemAvailability: MenuItemAvailabilityMap): boolean {
  return itemAvailability.get(itemId) === true;
}

function everyItemAvailable(itemIds: number[], itemAvailability: MenuItemAvailabilityMap): boolean {
  if (itemIds.length === 0) return false;
  return itemIds.every((id) => isItemAvailable(id, itemAvailability));
}

function someItemAvailable(itemIds: number[], itemAvailability: MenuItemAvailabilityMap): boolean {
  if (itemIds.length === 0) return false;
  return itemIds.some((id) => isItemAvailable(id, itemAvailability));
}

function someCategoryHasAvailableItem(
  categoryIds: number[],
  itemAvailability: MenuItemAvailabilityMap,
  categoryItems: MenuCategoryItemsMap,
): boolean {
  if (categoryIds.length === 0) return false;
  return categoryIds.some((categoryId) => {
    const itemIds = categoryItems.get(categoryId) ?? [];
    return someItemAvailable(itemIds, itemAvailability);
  });
}

/**
 * Whether an offer's scoped menu items are purchasable on the current branch menu.
 * When menuLoaded is false, returns true to avoid a flash of unavailable state.
 */
export function isOfferMenuAvailable(
  offer: Offer,
  itemAvailability: MenuItemAvailabilityMap,
  categoryItems: MenuCategoryItemsMap,
  menuLoaded: boolean,
): boolean {
  if (!menuLoaded) return true;

  switch (offer.type) {
    case 'BOGO': {
      const buyIds = resolveBogoBuyIds(offer);
      const getIds = resolveBogoGetIds(offer);
      const required = [...new Set([...buyIds, ...getIds])];
      return everyItemAvailable(required, itemAvailability);
    }
    case 'COMBO': {
      return everyItemAvailable(offer.applicableTo ?? [], itemAvailability);
    }
    case 'CATEGORY': {
      return someCategoryHasAvailableItem(offer.applicableTo ?? [], itemAvailability, categoryItems);
    }
    case 'ITEM': {
      return someItemAvailable(offer.applicableTo ?? [], itemAvailability);
    }
    case 'FLAT':
    case 'MIN_ORDER':
    case 'FREE_DELIVERY': {
      const scopedIds = offer.applicableTo ?? [];
      if (scopedIds.length === 0) return true;
      return someItemAvailable(scopedIds, itemAvailability);
    }
    default:
      return true;
  }
}
