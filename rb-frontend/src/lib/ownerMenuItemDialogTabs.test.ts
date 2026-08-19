import { describe, expect, it } from 'vitest';

import {
  buildOwnerMenuItemDialogTabs,
  coerceOwnerMenuItemFormTab,
} from './ownerMenuItemDialogTabs';

describe('ownerMenuItemDialogTabs', () => {
  it('always exposes three tabs for standard items even with no variants or extras', () => {
    expect(
      buildOwnerMenuItemDialogTabs({
        itemType: 'standard',
        variantCount: 0,
        addonCount: 0,
      }).map((tab) => tab.id),
    ).toEqual(['details', 'variants', 'addons']);
  });

  it('coerces a stale variants tab back to details when only the details tab exists', () => {
    const legacySingleTab = buildOwnerMenuItemDialogTabs({
      itemType: 'standard',
      variantCount: 0,
      addonCount: 0,
    }).slice(0, 1);

    expect(coerceOwnerMenuItemFormTab('variants', legacySingleTab)).toBe('details');
  });

  it('keeps variants tab active when size options tab is available', () => {
    const tabs = buildOwnerMenuItemDialogTabs({
      itemType: 'standard',
      variantCount: 2,
      addonCount: 0,
    });

    expect(coerceOwnerMenuItemFormTab('variants', tabs)).toBe('variants');
  });
});
