export type MenuItemVariantPriceSource = {
  price: string | number;
  is_active?: boolean;
};

export type MenuItemPriceDisplayInput = {
  item_type?: 'standard' | 'combo';
  base_price: string | number | null | undefined;
  discounted_price?: string | number | null | undefined;
  discount_percent?: string | number | null | undefined;
  variants?: MenuItemVariantPriceSource[];
  /** Live preview / computed selling price when base is set (after discounts). */
  sellingPriceOverride?: number | null;
};

export type MenuItemPriceDisplay = {
  primary: string;
  strikethrough: string | null;
  isFromPrice: boolean;
};

export function parseMenuPriceValue(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isMenuBasePriceEmptyOrZero(value: string | number | null | undefined): boolean {
  const parsed = parseMenuPriceValue(value);
  return parsed === null || parsed === 0;
}

export function cheapestActiveVariantPrice(
  variants: MenuItemVariantPriceSource[],
): number | null {
  let min: number | null = null;
  for (const variant of variants) {
    if (variant.is_active === false) continue;
    const parsed = parseMenuPriceValue(variant.price);
    if (parsed === null) continue;
    if (min === null || parsed < min) min = parsed;
  }
  return min;
}

function formatRupeeAmount(amount: number, roundToInt: boolean): string {
  return roundToInt ? `₹${Math.round(amount)}` : `₹${amount.toFixed(2)}`;
}

export function getMenuItemPriceDisplay(
  item: MenuItemPriceDisplayInput,
  options?: { roundToInt?: boolean; unpricedLabel?: string },
): MenuItemPriceDisplay {
  const roundToInt = options?.roundToInt ?? true;
  const unpricedLabel = options?.unpricedLabel ?? 'Price not set';
  const fmt = (amount: number) => formatRupeeAmount(amount, roundToInt);

  if (item.item_type === 'combo') {
    const selling =
      item.sellingPriceOverride ??
      parseMenuPriceValue(item.discounted_price ?? item.base_price);
    if (selling !== null && selling > 0) {
      return { primary: fmt(selling), strikethrough: null, isFromPrice: false };
    }
    return { primary: '₹—', strikethrough: null, isFromPrice: false };
  }

  const baseNum = parseMenuPriceValue(item.base_price);
  const cheapest = cheapestActiveVariantPrice(item.variants ?? []);

  if (baseNum !== null && baseNum > 0) {
    const selling =
      item.sellingPriceOverride ??
      parseMenuPriceValue(item.discounted_price ?? item.base_price) ??
      baseNum;
    const discountPct = parseMenuPriceValue(item.discount_percent) ?? 0;
    const strikethrough =
      discountPct > 0 && selling < baseNum ? fmt(baseNum) : null;
    return { primary: fmt(selling), strikethrough, isFromPrice: false };
  }

  if (cheapest !== null) {
    return { primary: `From ${fmt(cheapest)}`, strikethrough: null, isFromPrice: true };
  }

  return { primary: unpricedLabel, strikethrough: null, isFromPrice: false };
}

export function formatMenuItemPriceLabel(
  item: MenuItemPriceDisplayInput,
  options?: { roundToInt?: boolean; unpricedLabel?: string },
): string {
  return getMenuItemPriceDisplay(item, options).primary;
}
