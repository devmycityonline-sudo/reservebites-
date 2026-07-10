import type {
  KioskCartLine,
  KioskMenuItem,
  PublicMenuAddOnGroup,
  PublicMenuItemVariant,
} from '@/utils/kioskMenuMapper';

function parsePrice(value: string | number): number {
  const n = typeof value === 'number' ? value : parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

export function kioskItemNeedsCustomization(item: Pick<KioskMenuItem, 'variants' | 'addon_groups'>): boolean {
  return item.variants.length > 0 || item.addon_groups.some((group) => group.options.length > 0);
}

export function kioskCartLineKey(
  menuItemId: number,
  variantId: number | null,
  addonIds: number[] = [],
  specialInstructions = '',
): string {
  const addons = [...addonIds].sort((a, b) => a - b).join(',');
  const note = specialInstructions.trim();
  return `${menuItemId}-${variantId ?? 'base'}-${addons || 'none'}-${note || 'none'}`;
}

export function computeKioskUnitPrice(
  item: Pick<KioskMenuItem, 'variants' | 'addon_groups' | 'displayPrice'>,
  variantId: number | null,
  addonIds: number[],
): number {
  const variant = item.variants.find((v) => v.id === variantId);
  const base = variant
    ? parsePrice(variant.price)
    : item.displayPrice;

  let addonsTotal = 0;
  for (const group of item.addon_groups) {
    for (const option of group.options) {
      if (addonIds.includes(option.id)) {
        addonsTotal += parsePrice(option.price);
      }
    }
  }
  return base + addonsTotal;
}

export function resolveVariantName(
  variants: PublicMenuItemVariant[],
  variantId: number | null,
): string | null {
  if (!variantId) return null;
  return variants.find((v) => v.id === variantId)?.name ?? null;
}

export function resolveAddonLabels(
  groups: PublicMenuAddOnGroup[],
  addonIds: number[],
): string[] {
  const labels: string[] = [];
  for (const group of groups) {
    for (const option of group.options) {
      if (addonIds.includes(option.id)) {
        labels.push(option.name);
      }
    }
  }
  return labels;
}

export function getKioskCartQtyForMenuItem(lines: KioskCartLine[], menuItemId: number): number {
  return lines
    .filter((line) => line.menuItemId === menuItemId)
    .reduce((sum, line) => sum + line.qty, 0);
}

export function buildKioskCartLine(
  item: KioskMenuItem,
  payload: {
    variantId: number | null;
    addonIds: number[];
    quantity: number;
    specialInstructions?: string;
  },
): KioskCartLine {
  const variantName = resolveVariantName(item.variants, payload.variantId);
  const addonLabels = resolveAddonLabels(item.addon_groups, payload.addonIds);
  const unitPrice = computeKioskUnitPrice(item, payload.variantId, payload.addonIds);
  const specialInstructions = payload.specialInstructions?.trim() ?? '';

  return {
    cartKey: kioskCartLineKey(
      item.menuItemId,
      payload.variantId,
      payload.addonIds,
      specialInstructions,
    ),
    menuItemId: item.menuItemId,
    variantId: payload.variantId,
    variantName,
    addonIds: payload.addonIds,
    addonLabels,
    name: item.name,
    price: unitPrice,
    description: item.description,
    image: item.image,
    isVeg: item.isVeg,
    qty: payload.quantity,
    specialInstructions,
  };
}

export function formatKioskLineSummary(line: KioskCartLine): string {
  const parts: string[] = [];
  if (line.variantName) parts.push(line.variantName);
  if (line.addonLabels.length) parts.push(line.addonLabels.join(', '));
  if (line.specialInstructions) parts.push(`Note: ${line.specialInstructions}`);
  return parts.join(' · ');
}
