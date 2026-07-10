import type { CartItemAPI } from '@/types/customer';
import type { Offer, OfferNamedItem } from '@/types/offer';

export const OFFER_NOT_AVAILABLE_MESSAGE = "This offer isn't available right now.";

export type CartEligibilityContext = {
  menuItemIds: number[];
  categoryIds: number[];
  quantities: Record<number, number>;
  subtotal: number;
};

export type OfferEligibilityResult = {
  eligible: boolean;
  message: string;
};

const MAX_INLINE_NAMES = 2;

export function buildCartEligibilityContext(
  items: CartItemAPI[],
  subtotal: number,
): CartEligibilityContext {
  const quantities: Record<number, number> = {};
  const categoryIds: number[] = [];

  for (const item of items) {
    quantities[item.menu_item] = (quantities[item.menu_item] ?? 0) + item.quantity;
    if (item.menu_category != null) {
      categoryIds.push(item.menu_category);
    }
  }

  return {
    menuItemIds: items.map((item) => item.menu_item),
    categoryIds,
    quantities,
    subtotal,
  };
}

function resolveBogoBuyRefs(offer: Offer): OfferNamedItem[] {
  if (offer.bogoBuyItems?.length) return offer.bogoBuyItems;
  const ids = offer.rules?.buy_item_ids?.length
    ? offer.rules.buy_item_ids
    : offer.applicableTo ?? [];
  return ids.map((id) => ({ id, name: `Item #${id}` }));
}

function resolveBogoGetRefs(offer: Offer): OfferNamedItem[] {
  if (offer.bogoGetItems?.length) return offer.bogoGetItems;
  const buyRefs = resolveBogoBuyRefs(offer);
  const ids = offer.rules?.get_item_ids?.length ? offer.rules.get_item_ids : buyRefs.map((row) => row.id);
  return ids.map((id) => {
    const named = buyRefs.find((row) => row.id === id);
    return named ?? { id, name: `Item #${id}` };
  });
}

function joinNames(names: string[], max = MAX_INLINE_NAMES): { text: string; extra: number } {
  const cleaned = names.filter(Boolean);
  if (cleaned.length <= max) {
    return { text: cleaned.join(', '), extra: 0 };
  }
  return {
    text: cleaned.slice(0, max).join(', '),
    extra: cleaned.length - max,
  };
}

export function formatOfferScopeText(offer: Offer): string {
  const label = offer.discountLabel ?? offer.title;

  if (offer.type === 'BOGO') {
    const buyRefs = resolveBogoBuyRefs(offer);
    const getRefs = resolveBogoGetRefs(offer);
    const buyQty = offer.rules?.buy_quantity ?? offer.buyQuantity ?? 1;
    const getQty = offer.rules?.get_quantity ?? offer.getQuantity ?? 1;

    if (buyRefs.length === 0) {
      return `Buy ${buyQty}, get ${getQty} free`;
    }

    const buyNames = joinNames(buyRefs.map((row) => row.name));
    const getNames = joinNames(getRefs.map((row) => row.name));
    const buyLabel =
      buyQty > 1 ? `${buyQty}× ${buyNames.text}` : buyNames.text;
    const getLabel =
      getQty > 1 ? `${getQty}× ${getNames.text}` : getNames.text;

    if (getRefs.length === 0 || getRefs.every((row) => buyRefs.some((buy) => buy.id === row.id))) {
      return `Buy ${buyLabel}, get ${getQty} free`;
    }
    return `Buy: ${buyLabel} → Get: ${getLabel} free`;
  }

  if (offer.type === 'ITEM' || offer.type === 'COMBO') {
    const names = offer.applicableItemNames ?? [];
    if (!names.length) return `${label} on selected items`;
    const joined = joinNames(names);
    const prefix = offer.type === 'COMBO' ? 'Combo deal' : label;
    return `${prefix}: ${joined.text}${joined.extra ? ` +${joined.extra} more` : ''}`;
  }

  if (offer.type === 'CATEGORY') {
    const names = offer.applicableCategoryNames ?? [];
    if (!names.length) return `${label} on selected categories`;
    const joined = joinNames(names);
    return `${label} off all items in ${joined.text}${joined.extra ? ` +${joined.extra} more` : ''}`;
  }

  return label;
}

export function checkOfferEligibility(
  offer: Offer,
  cart: CartEligibilityContext,
): OfferEligibilityResult {
  const minOrder = Number(offer.minOrderValue ?? 0);

  if (offer.type === 'MIN_ORDER' || offer.type === 'FLAT' || offer.type === 'FREE_DELIVERY') {
    if (minOrder > 0 && cart.subtotal < minOrder) {
      const shortfall = Math.ceil(minOrder - cart.subtotal);
      return {
        eligible: false,
        message: `Add ₹${shortfall} more to reach minimum order`,
      };
    }
    return { eligible: true, message: 'Eligible with your current cart' };
  }

  if (offer.type === 'ITEM' || offer.type === 'COMBO') {
    const ids = offer.applicableTo ?? [];
    if (!ids.length) {
      return { eligible: true, message: 'Eligible with your current cart' };
    }
    const matched = ids.some((id) => cart.menuItemIds.includes(id));
    if (matched) {
      return { eligible: true, message: 'Eligible with your current cart' };
    }
    const missing =
      offer.applicableItemNames?.[0] ??
      (ids[0] ? `item #${ids[0]}` : 'a qualifying item');
    return {
      eligible: false,
      message: `Add ${missing} to use this offer`,
    };
  }

  if (offer.type === 'CATEGORY') {
    const ids = offer.applicableTo ?? [];
    if (!ids.length) {
      return { eligible: true, message: 'Eligible with your current cart' };
    }
    const matched = ids.some((id) => cart.categoryIds.includes(id));
    if (matched) {
      return { eligible: true, message: 'Eligible with your current cart' };
    }
    const missing =
      offer.applicableCategoryNames?.[0] ??
      (ids[0] ? `category #${ids[0]}` : 'a qualifying category');
    return {
      eligible: false,
      message: `Add an item from ${missing} to use this offer`,
    };
  }

  if (offer.type === 'BOGO') {
    const buyRefs = resolveBogoBuyRefs(offer);
    const buyQty = Math.max(offer.rules?.buy_quantity ?? offer.buyQuantity ?? 1, 1);
    if (!buyRefs.length) {
      return { eligible: true, message: 'Eligible with your current cart' };
    }
    const totalBuyUnits = buyRefs.reduce(
      (sum, row) => sum + (cart.quantities[row.id] ?? 0),
      0,
    );
    if (totalBuyUnits >= buyQty) {
      return { eligible: true, message: 'Eligible with your current cart' };
    }
    const shortfall = buyQty - totalBuyUnits;
    const target =
      buyRefs.find((row) => (cart.quantities[row.id] ?? 0) < buyQty) ?? buyRefs[0];
    const itemLabel = target?.name ?? 'qualifying item';

    if (totalBuyUnits > 0) {
      return {
        eligible: false,
        message:
          shortfall === 1
            ? `Add 1 more ${itemLabel} to use this offer`
            : `Add ${shortfall} more ${itemLabel} to use this offer`,
      };
    }

    return {
      eligible: false,
      message:
        shortfall === 1
          ? `Add ${itemLabel} to use this offer`
          : `Add ${shortfall}× ${itemLabel} to use this offer`,
    };
  }

  return { eligible: true, message: 'Eligible with your current cart' };
}

export function formatAppliedOfferSummary(
  offer: Offer,
  discount: number,
  freeDelivery: boolean,
): string {
  const amount = discount > 0 ? ` (-₹${Math.round(discount)})` : '';

  if (offer.type === 'FREE_DELIVERY' && freeDelivery) {
    return `Free delivery applied${amount}`;
  }

  if (offer.type === 'BOGO') {
    const scope = formatOfferScopeText(offer);
    return `BOGO applied: ${scope}${amount}`;
  }

  const scope = formatOfferScopeText(offer);
  const title = offer.title || offer.discountLabel || offer.code;
  return `${title} applied: ${scope}${amount}`;
}

export function listOfferScopeNames(offer: Offer): string[] {
  if (offer.type === 'BOGO') {
    return [
      ...resolveBogoBuyRefs(offer).map((row) => row.name),
      ...resolveBogoGetRefs(offer).map((row) => row.name),
    ];
  }
  if (offer.type === 'CATEGORY') {
    return offer.applicableCategoryNames ?? [];
  }
  if (offer.type === 'ITEM' || offer.type === 'COMBO') {
    return offer.applicableItemNames ?? [];
  }
  return [];
}

/** Hide top-of-cart banner when inline eligibility already explains the failure. */
export function shouldShowOfferApplyBanner(
  error: string | null | undefined,
  offer: Offer | undefined,
  cart: CartEligibilityContext,
): boolean {
  if (!error?.trim()) return false;
  if (!offer) return true;
  const eligibility = checkOfferEligibility(offer, cart);
  return eligibility.eligible;
}
