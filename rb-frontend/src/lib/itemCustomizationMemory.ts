import type { APIMenuItem } from '@/types/customer';

export type SavedCustomization = {
  variant_id: number | null;
  selected_addons: number[];
  special_instructions: string;
  saved_at: string;
};

const storageKey = (menuItemId: number) => `rb_item_custom_${menuItemId}`;

export function getSavedCustomization(menuItemId: number): SavedCustomization | null {
  try {
    const raw = localStorage.getItem(storageKey(menuItemId));
    if (!raw) return null;
    return JSON.parse(raw) as SavedCustomization;
  } catch {
    return null;
  }
}

export function saveCustomization(
  menuItemId: number,
  data: Omit<SavedCustomization, 'saved_at'>,
): void {
  try {
    const payload: SavedCustomization = { ...data, saved_at: new Date().toISOString() };
    localStorage.setItem(storageKey(menuItemId), JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function matchesSavedCustomization(
  saved: SavedCustomization | null,
  variantId: number | null,
  addonIds: number[],
): boolean {
  if (!saved) return false;
  const sortedA = [...addonIds].sort((a, b) => a - b);
  const sortedB = [...saved.selected_addons].sort((a, b) => a - b);
  return saved.variant_id === variantId && JSON.stringify(sortedA) === JSON.stringify(sortedB);
}

export function isSavedCustomizationValid(
  item: APIMenuItem,
  saved: SavedCustomization,
): boolean {
  if (item.item_type === 'combo') return false;

  if (item.variants.length > 0) {
    if (saved.variant_id == null) return false;
    if (!item.variants.some((variant) => variant.id === saved.variant_id)) return false;
  } else if (saved.variant_id != null) {
    return false;
  }

  const optionIds = new Set(item.addon_groups.flatMap((group) => group.options.map((option) => option.id)));
  for (const addonId of saved.selected_addons) {
    if (!optionIds.has(addonId)) return false;
  }

  for (const group of item.addon_groups) {
    const groupOptionIds = group.options.map((option) => option.id);
    const picked = saved.selected_addons.filter((id) => groupOptionIds.includes(id)).length;
    if (group.is_required && picked < Math.max(1, group.min_select)) return false;
    if (picked < group.min_select) return false;
  }

  return true;
}

export function formatCustomizationSummary(
  item: APIMenuItem,
  variantId: number | null,
  addonIds: number[],
): string {
  const parts: string[] = [];

  if (variantId != null) {
    const variant = item.variants.find((entry) => entry.id === variantId);
    if (variant) parts.push(variant.name);
  }

  for (const group of item.addon_groups) {
    for (const option of group.options) {
      if (addonIds.includes(option.id)) {
        parts.push(option.name);
      }
    }
  }

  return parts.length > 0 ? parts.join(' · ') : 'Standard';
}

export type RepeatCustomizationChip = {
  label: string;
  value: string;
};

/** Variants have no group name in the API; match the full-picker heading ("Choose size"). */
const VARIANT_CHIP_LABEL = 'Size';

export function buildRepeatCustomizationChips(
  item: APIMenuItem,
  variantId: number | null,
  addonIds: number[],
): RepeatCustomizationChip[] {
  const chips: RepeatCustomizationChip[] = [];

  if (variantId != null && item.variants.length > 0) {
    const variant = item.variants.find((entry) => entry.id === variantId);
    if (variant) {
      chips.push({ label: VARIANT_CHIP_LABEL, value: variant.name });
    }
  }

  for (const group of item.addon_groups) {
    for (const option of group.options) {
      if (addonIds.includes(option.id)) {
        chips.push({ label: group.name, value: option.name });
      }
    }
  }

  return chips;
}

export function formatSavedAtLabel(savedAt: string | undefined | null): string {
  if (!savedAt) return "You've ordered this before";

  const savedDate = new Date(savedAt);
  if (Number.isNaN(savedDate.getTime())) return 'Ordered before';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfSaved = new Date(
    savedDate.getFullYear(),
    savedDate.getMonth(),
    savedDate.getDate(),
  );
  const diffDays = Math.floor(
    (startOfToday.getTime() - startOfSaved.getTime()) / 86_400_000,
  );

  if (diffDays < 0) return "You've ordered this before";
  if (diffDays === 0) return 'Last ordered today';
  if (diffDays === 1) return 'Last ordered yesterday';
  if (diffDays <= 6) return `Last ordered ${diffDays} days ago`;
  if (diffDays <= 13) return 'Last ordered 1 week ago';
  if (diffDays <= 29) return 'Last ordered 2 weeks ago';
  if (diffDays <= 59) return 'Last ordered 1 month ago';

  return 'Ordered before';
}
