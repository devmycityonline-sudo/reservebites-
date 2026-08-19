import { describe, expect, it } from 'vitest';

import { buildMenuItemBasePricePayload } from '@/lib/menuItemPayload';

describe('buildMenuItemBasePricePayload', () => {
  it('omits base_price when variants exist and starting price is blank', () => {
    expect(
      buildMenuItemBasePricePayload({
        itemType: 'standard',
        basePriceInput: '',
        hasSizeVariants: true,
        comboPreviewBase: 0,
      }),
    ).toEqual({});
  });

  it('omits base_price when variants exist and starting price is whitespace only', () => {
    expect(
      buildMenuItemBasePricePayload({
        itemType: 'standard',
        basePriceInput: '   ',
        hasSizeVariants: true,
        comboPreviewBase: 0,
      }),
    ).toEqual({});
  });

  it('sends numeric base_price when variants exist and owner typed a value', () => {
    expect(
      buildMenuItemBasePricePayload({
        itemType: 'standard',
        basePriceInput: '250',
        hasSizeVariants: true,
        comboPreviewBase: 0,
      }),
    ).toEqual({ base_price: 250 });
  });

  it('sends zero when variants exist and owner explicitly typed 0', () => {
    expect(
      buildMenuItemBasePricePayload({
        itemType: 'standard',
        basePriceInput: '0',
        hasSizeVariants: true,
        comboPreviewBase: 0,
      }),
    ).toEqual({ base_price: 0 });
  });

  it('sends trimmed string when no variants exist', () => {
    expect(
      buildMenuItemBasePricePayload({
        itemType: 'standard',
        basePriceInput: '199.00',
        hasSizeVariants: false,
        comboPreviewBase: 0,
      }),
    ).toEqual({ base_price: '199.00' });
  });

  it('sends combo preview base for combo items', () => {
    expect(
      buildMenuItemBasePricePayload({
        itemType: 'combo',
        basePriceInput: '',
        hasSizeVariants: false,
        comboPreviewBase: 480,
      }),
    ).toEqual({ base_price: '480' });
  });
});
