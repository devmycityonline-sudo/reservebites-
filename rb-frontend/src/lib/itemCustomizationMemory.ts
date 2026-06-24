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
