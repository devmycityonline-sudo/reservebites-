import type { MenuItemType } from '@/types/menu';

export type MenuItemBasePricePayloadInput = {
  itemType: MenuItemType;
  basePriceInput: string;
  hasSizeVariants: boolean;
  comboPreviewBase: number;
};

/**
 * Build base_price for menu item create/update payloads.
 * - Combo: always send computed bundle price.
 * - Standard + variants + blank starting price: omit key (backend defaults to 0).
 * - Standard + variants + value (including 0): send as number.
 * - Standard + no variants: always send trimmed string (caller validates first).
 */
export function buildMenuItemBasePricePayload(
  input: MenuItemBasePricePayloadInput,
): { base_price?: number | string } {
  if (input.itemType === 'combo') {
    return { base_price: String(input.comboPreviewBase) };
  }

  const trimmed = input.basePriceInput.trim();

  if (input.hasSizeVariants) {
    if (trimmed === '') {
      return {};
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      return { base_price: parsed };
    }
    return {};
  }

  return { base_price: trimmed };
}
