export type OwnerMenuItemFormTab = 'details' | 'variants' | 'addons';

export type OwnerMenuItemDialogTab = {
  id: OwnerMenuItemFormTab;
  label: string;
  count?: number;
};

export function buildOwnerMenuItemDialogTabs(input: {
  itemType: 'standard' | 'combo';
  variantCount: number;
  addonCount: number;
}): OwnerMenuItemDialogTab[] {
  if (input.itemType === 'combo') {
    return [{ id: 'details', label: 'Meal bundle' }];
  }

  return [
    { id: 'details', label: 'Item details' },
    { id: 'variants', label: 'Size options', count: input.variantCount },
    { id: 'addons', label: 'Extras', count: input.addonCount },
  ];
}

/** Keep active tab valid when the tab bar changes (e.g. create vs edit). */
export function coerceOwnerMenuItemFormTab(
  formTab: OwnerMenuItemFormTab,
  tabs: OwnerMenuItemDialogTab[],
): OwnerMenuItemFormTab {
  return tabs.some((tab) => tab.id === formTab) ? formTab : 'details';
}

export function ownerMenuItemDialogSessionKey(editingItemId: number | null | undefined): string {
  return editingItemId == null ? 'create' : `edit-${editingItemId}`;
}
