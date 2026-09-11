import type { CartItemAPI } from '@/types/customer';
import { formatOfferMinOrder, type Offer, type OfferNamedItem } from '@/types/offer';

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

export type ItemNameLookup = ReadonlyMap<number, string>;

export function normalizeMenuItemId(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.floor(parsed);
}

function isPlaceholderItemName(name: string | null | undefined, id: number): boolean {
  const trimmed = name?.trim() ?? '';
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return lower === `item #${id}` || lower === 'selected item';
}

function resolveItemDisplayName(
  id: number,
  lookup: ItemNameLookup | undefined,
  current?: string | null,
): string {
  const fromLookup = lookup?.get(id)?.trim();
  if (fromLookup) return fromLookup;
  if (current?.trim() && !isPlaceholderItemName(current, id)) return current.trim();
  return `Item #${id}`;
}

function enrichNamedItemRefs(
  refs: OfferNamedItem[] | undefined,
  ids: unknown[],
  lookup: ItemNameLookup | undefined,
): OfferNamedItem[] {
  const normalizedIds = ids
    .map((raw) => normalizeMenuItemId(raw))
    .filter((id): id is number => id != null);

  if (refs?.length) {
    return refs.flatMap((ref) => {
      const id = normalizeMenuItemId(ref.id);
      if (id == null) return [];
      return [{
        ...ref,
        id,
        name: resolveItemDisplayName(id, lookup, ref.name),
      }];
    });
  }
  return normalizedIds.map((id) => ({
    id,
    name: resolveItemDisplayName(id, lookup),
  }));
}

/** Collect menu item ids referenced by public offer payloads (for name lookups). */
export function collectOfferReferencedItemIds(offers: Offer[]): number[] {
  const ids = new Set<number>();
  for (const offer of offers) {
    const buyIds = offer.rules?.buy_item_ids?.length ? offer.rules.buy_item_ids : offer.applicableTo ?? [];
    const getIds = offer.rules?.get_item_ids?.length ? offer.rules.get_item_ids : buyIds;
    for (const raw of [...buyIds, ...getIds, ...(offer.applicableTo ?? [])]) {
      const id = normalizeMenuItemId(raw);
      if (id != null) ids.add(id);
    }
    for (const ref of [...(offer.bogoBuyItems ?? []), ...(offer.bogoGetItems ?? [])]) {
      const id = normalizeMenuItemId(ref.id);
      if (id != null) ids.add(id);
    }
  }
  return [...ids].sort((a, b) => a - b);
}

/** Seed lookup from API-resolved names before branch menu / cart enrichment. */
export function buildItemNameLookupFromOffers(offers: Offer[]): Map<number, string> {
  const entries: Array<readonly [number, string]> = [];
  for (const offer of offers) {
    for (const ref of [...(offer.bogoBuyItems ?? []), ...(offer.bogoGetItems ?? [])]) {
      const id = normalizeMenuItemId(ref.id);
      const name = ref.name?.trim();
      if (id == null || !name || isPlaceholderItemName(name, id)) continue;
      entries.push([id, name] as const);
    }
    const appIds = offer.applicableTo ?? [];
    const appNames = offer.applicableItemNames ?? [];
    appIds.forEach((rawId, index) => {
      const id = normalizeMenuItemId(rawId);
      const name = appNames[index]?.trim();
      if (id == null || !name || isPlaceholderItemName(name, id)) return;
      entries.push([id, name] as const);
    });
  }
  return buildItemNameLookup([entries]);
}

/** Replace API placeholders like "Item #17" with real menu names when available. */
export function enrichOfferWithItemNames(offer: Offer, lookup: ItemNameLookup): Offer {
  const buyIds =
    offer.rules?.buy_item_ids?.length ? offer.rules.buy_item_ids : offer.applicableTo ?? [];
  const getIds = offer.rules?.get_item_ids?.length ? offer.rules.get_item_ids : buyIds;

  const next: Offer = { ...offer };

  if (offer.type === 'BOGO') {
    next.bogoBuyItems = enrichNamedItemRefs(offer.bogoBuyItems, buyIds, lookup);
    next.bogoGetItems = enrichNamedItemRefs(offer.bogoGetItems, getIds, lookup);
  }

  if (offer.type === 'ITEM' || offer.type === 'COMBO') {
    const ids = offer.applicableTo ?? [];
    next.applicableItemNames = ids.flatMap((rawId, index) => {
      const id = normalizeMenuItemId(rawId);
      if (id == null) return [];
      return [resolveItemDisplayName(id, lookup, offer.applicableItemNames?.[index])];
    });
  }

  return next;
}

export function buildItemNameLookup(
  sources: Array<Iterable<readonly [unknown, string]> | ReadonlyMap<number, string>>,
): Map<number, string> {
  const map = new Map<number, string>();
  for (const source of sources) {
    const entries = source instanceof Map ? source.entries() : source;
    for (const [rawId, name] of entries) {
      const id = normalizeMenuItemId(rawId);
      const trimmed = name?.trim();
      if (id != null && trimmed) map.set(id, trimmed);
    }
  }
  return map;
}

export function buildCartEligibilityContext(
  items: CartItemAPI[],
  subtotal: number,
): CartEligibilityContext {
  // Count direct cart line menu_item ids only — combo components are not expanded.
  const quantities: Record<number, number> = {};
  const categoryIds: number[] = [];

  for (const item of items) {
    const menuItemId = normalizeMenuItemId(item.menu_item);
    if (menuItemId == null) continue;
    quantities[menuItemId] = (quantities[menuItemId] ?? 0) + item.quantity;
    if (item.menu_category != null) {
      categoryIds.push(item.menu_category);
    }
  }

  return {
    menuItemIds: items.flatMap((item) => {
      const id = normalizeMenuItemId(item.menu_item);
      return id == null ? [] : [id];
    }),
    categoryIds,
    quantities,
    subtotal,
  };
}

/**
 * Expand cart lines into the validate API's legacy repeated-per-unit menuItemIds list.
 * One cart line with quantity 2 must become [id, id] so BOGO buy thresholds match
 * client-side checkOfferEligibility (which uses real quantities).
 */
export function expandMenuItemIdsByQuantity(
  items: ReadonlyArray<{ menu_item?: number; menu_item_id?: number; menuItemId?: number; quantity?: number; qty?: number }>,
): number[] {
  const ids: number[] = [];
  for (const item of items) {
    const menuItemId = item.menu_item ?? item.menu_item_id ?? item.menuItemId;
    if (menuItemId == null || !Number.isFinite(menuItemId)) continue;
    const rawQty = item.quantity ?? item.qty ?? 1;
    const qty = Math.max(1, Math.floor(Number(rawQty)) || 1);
    for (let i = 0; i < qty; i += 1) {
      ids.push(menuItemId);
    }
  }
  return ids;
}

function resolveBogoBuyRefs(offer: Offer, lookup?: ItemNameLookup): OfferNamedItem[] {
  const ids = offer.rules?.buy_item_ids?.length
    ? offer.rules.buy_item_ids
    : offer.applicableTo ?? [];
  return enrichNamedItemRefs(offer.bogoBuyItems, ids, lookup);
}

function resolveBogoGetRefs(offer: Offer, lookup?: ItemNameLookup): OfferNamedItem[] {
  const buyRefs = resolveBogoBuyRefs(offer, lookup);
  const ids = offer.rules?.get_item_ids?.length
    ? offer.rules.get_item_ids
    : buyRefs.map((row) => row.id);
  return enrichNamedItemRefs(offer.bogoGetItems, ids, lookup);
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

function formatDiscountValue(offer: Offer): string | null {
  const val = Number(offer.discountValue);
  if (!Number.isFinite(val) || val <= 0) return null;
  if (offer.discountType === 'PERCENTAGE') return `${val}% off`;
  return `₹${Math.round(val)} off`;
}

/** Plain-language primary mechanic statement for offer cards. */
export function formatOfferMechanicHeadline(offer: Offer): string {
  if (offer.type === 'BOGO') {
    const buyQty = offer.rules?.buy_quantity ?? offer.buyQuantity ?? 1;
    const getQty = offer.rules?.get_quantity ?? offer.getQuantity ?? 1;
    const getDiscount = offer.rules?.get_discount_percent ?? 100;
    if (getDiscount >= 100) {
      return `Buy ${buyQty}, get ${getQty} free`;
    }
    return `Buy ${buyQty}, get ${getQty} at ${getDiscount}% off`;
  }

  if (offer.type === 'FREE_DELIVERY') {
    return 'Free delivery';
  }

  if (offer.type === 'MIN_ORDER') {
    const discount = formatDiscountValue(offer);
    const min = Number(offer.minOrderValue ?? 0);
    if (discount && Number.isFinite(min) && min > 0) {
      return `${discount} orders over ₹${Math.round(min)}`;
    }
    return discount ?? offer.discountLabel ?? offer.title ?? 'Special offer';
  }

  if (
    offer.type === 'FLAT' ||
    offer.type === 'ITEM' ||
    offer.type === 'CATEGORY' ||
    offer.type === 'COMBO'
  ) {
    return formatDiscountValue(offer) ?? offer.discountLabel ?? offer.title ?? 'Special offer';
  }

  return offer.discountLabel ?? offer.title ?? 'Special offer';
}

function parseItemPrice(item: OfferNamedItem): number | null {
  if (item.price == null || item.price === '') return null;
  const value = Number(item.price);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function resolveBogoPricingItems(offer: Offer): OfferNamedItem[] {
  if (offer.bogoGetItems?.length) return offer.bogoGetItems;
  return offer.bogoBuyItems ?? [];
}

/**
 * Pre-cart BOGO savings estimate for offer cards (display only).
 *
 * Checkout still discounts cheapest qualifying units via `_calculate_bogo_discount`.
 * When multiple get-items have different prices we show the upper-bound savings
 * using the highest eligible base_price; otherwise an exact "Save ₹N".
 */
function estimateBogoSavings(offer: Offer): { amount: number; upperBound: boolean } | null {
  const getQty = Math.max(offer.rules?.get_quantity ?? offer.getQuantity ?? 1, 1);
  const getDiscount = offer.rules?.get_discount_percent ?? 100;
  const pricingItems = resolveBogoPricingItems(offer);
  if (pricingItems.length === 0) return null;

  const prices = pricingItems.map(parseItemPrice);
  if (prices.some((price) => price == null)) return null;

  const numericPrices = prices as number[];
  const distinctPrices = [...new Set(numericPrices)];
  const unitPrice =
    distinctPrices.length > 1 ? Math.max(...numericPrices) : numericPrices[0];
  const savings = Math.round(unitPrice * getQty * (getDiscount / 100));
  if (savings <= 0) return null;
  return { amount: savings, upperBound: distinctPrices.length > 1 };
}

/**
 * Quantified savings pill for offer cards. Returns null when no clean figure
 * is derivable (e.g. BOGO without item prices, FREE_DELIVERY).
 */
export function formatOfferSavingsBadge(offer: Offer): string | null {
  if (offer.type === 'FREE_DELIVERY') return null;

  if (
    offer.type === 'FLAT' ||
    offer.type === 'ITEM' ||
    offer.type === 'CATEGORY' ||
    offer.type === 'COMBO' ||
    offer.type === 'MIN_ORDER'
  ) {
    return formatDiscountValue(offer);
  }

  if (offer.type === 'BOGO') {
    const estimate = estimateBogoSavings(offer);
    if (!estimate) return null;
    return estimate.upperBound
      ? `Save up to ₹${estimate.amount}`
      : `Save ₹${estimate.amount}`;
  }

  return null;
}

export function formatOfferScopeText(offer: Offer, lookup?: ItemNameLookup): string {
  const label = offer.discountLabel ?? offer.title;

  if (offer.type === 'BOGO') {
    const buyRefs = resolveBogoBuyRefs(offer, lookup);
    const getRefs = resolveBogoGetRefs(offer, lookup);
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
    if (!names.length) return 'On selected items';
    const joined = joinNames(names);
    return `${joined.text}${joined.extra ? ` +${joined.extra} more` : ''}`;
  }

  if (offer.type === 'CATEGORY') {
    const names = offer.applicableCategoryNames ?? [];
    if (!names.length) return 'On selected categories';
    const joined = joinNames(names);
    return `On ${joined.text}${joined.extra ? ` +${joined.extra} more` : ''}`;
  }

  return label;
}

/** Whether OfferScopeSummary renders meaningful scope/chip content for this offer type. */
export function offerShowsScopeSummary(offer: Offer): boolean {
  return (
    offer.type === 'BOGO' ||
    offer.type === 'ITEM' ||
    offer.type === 'CATEGORY' ||
    offer.type === 'COMBO'
  );
}

/**
 * Secondary scope line for offer types that have no item/category chips
 * (FREE_DELIVERY, whole-order FLAT/MIN_ORDER). Returns null when real scope UI handles it.
 */
export function formatOfferScopeFallbackText(offer: Offer): string | null {
  if (offerShowsScopeSummary(offer)) return null;

  const min = Number(offer.minOrderValue ?? 0);
  const hasMinOrder = Number.isFinite(min) && min > 0;

  if (offer.type === 'FREE_DELIVERY') {
    if (hasMinOrder) return `Get free delivery on orders over ₹${Math.round(min)}`;
    return 'Get free delivery on eligible orders';
  }

  if (offer.type === 'MIN_ORDER') {
    return 'Applies to your entire order';
  }

  if (offer.type === 'FLAT') {
    const ids = offer.applicableTo ?? [];
    const names = offer.applicableItemNames ?? [];
    if (ids.length > 0 || names.length > 0) return null;
    return 'Applies to your entire order';
  }

  return null;
}

function normalizeOfferTeaser(text: string | null | undefined): string | null {
  const trimmed = text?.trim();
  return trimmed ? trimmed : null;
}

/** One-line scope hint for compact marketplace cards (e.g. delivery live offers). */
export function formatOfferMarketplaceTeaser(offer: Offer): string | null {
  if (offerShowsScopeSummary(offer)) {
    const scope = normalizeOfferTeaser(formatOfferScopeText(offer));
    if (!scope) return null;

    const vague = new Set(
      [offer.title, offer.discountLabel, 'On selected items', 'On selected categories']
        .map((value) => value?.trim())
        .filter(Boolean),
    );

    if (offer.type === 'BOGO') return scope;
    if (vague.has(scope)) return null;

    if (offer.type === 'ITEM' || offer.type === 'COMBO') {
      return scope.startsWith('On ') ? scope : `On ${scope}`;
    }

    return scope;
  }

  if (offer.type === 'FLAT') {
    const minLine = normalizeOfferTeaser(formatOfferMinOrder(offer.minOrderValue));
    if (minLine) return minLine;
  }

  return normalizeOfferTeaser(formatOfferScopeFallbackText(offer));
}

export function checkOfferEligibility(
  offer: Offer,
  cart: CartEligibilityContext,
  lookup?: ItemNameLookup,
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
    const ids = (offer.applicableTo ?? []).flatMap((rawId) => {
      const id = normalizeMenuItemId(rawId);
      return id == null ? [] : [id];
    });
    if (!ids.length) {
      return { eligible: true, message: 'Eligible with your current cart' };
    }
    const matched = ids.some((id) => cart.menuItemIds.includes(id));
    if (matched) {
      return { eligible: true, message: 'Eligible with your current cart' };
    }
    const missing =
      ids[0] != null
        ? resolveItemDisplayName(ids[0], lookup, offer.applicableItemNames?.[0])
        : 'a qualifying item';
    return {
      eligible: false,
      message: `Add ${missing} to use this offer`,
    };
  }

  if (offer.type === 'CATEGORY') {
    const ids = (offer.applicableTo ?? []).flatMap((rawId) => {
      const id = normalizeMenuItemId(rawId);
      return id == null ? [] : [id];
    });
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
    const buyRefs = resolveBogoBuyRefs(offer, lookup);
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
    // Buy + get sets often overlap; keep first-seen order and drop duplicates
    // (same Set pattern as CustomerOfferCard ItemTags).
    return [
      ...new Set(
        [
          ...resolveBogoBuyRefs(offer).map((row) => row.name),
          ...resolveBogoGetRefs(offer).map((row) => row.name),
        ].filter(Boolean),
      ),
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

/** User-facing copy for explicit Apply failures (not for background auto-apply). */
export function formatOfferApplyError(
  error: string | null | undefined,
  fallback = 'This offer does not apply to your cart',
): string {
  const message = error?.trim() || fallback;
  if (/phone number is required to apply this offer/i.test(message)) {
    return 'Phone number is required to apply this offer. Add one in Profile, or log in.';
  }
  return message;
}
