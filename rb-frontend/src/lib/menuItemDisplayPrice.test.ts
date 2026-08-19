import { describe, expect, it } from 'vitest';

import {
  formatMenuItemPriceLabel,
  getMenuItemPriceDisplay,
  isMenuBasePriceEmptyOrZero,
} from './menuItemDisplayPrice';

describe('menuItemDisplayPrice', () => {
  it('shows fixed price when base_price is set', () => {
    expect(
      formatMenuItemPriceLabel({
        item_type: 'standard',
        base_price: '249',
        discounted_price: '249',
        variants: [{ price: '199', is_active: true }],
      }),
    ).toBe('₹249');
  });

  it('shows From cheapest variant when base_price is zero and variants exist', () => {
    expect(
      getMenuItemPriceDisplay({
        item_type: 'standard',
        base_price: '0',
        discounted_price: '0',
        variants: [
          { price: '249', is_active: true },
          { price: '199', is_active: true },
        ],
      }),
    ).toEqual({
      primary: 'From ₹199',
      strikethrough: null,
      isFromPrice: true,
    });
  });

  it('shows clear unpriced label when base is zero and there are no variants', () => {
    expect(
      formatMenuItemPriceLabel({
        item_type: 'standard',
        base_price: '0',
        discounted_price: '0',
        variants: [],
      }),
    ).toBe('Price not set');
  });

  it('includes strikethrough when discount applies to a fixed base price', () => {
    expect(
      getMenuItemPriceDisplay({
        item_type: 'standard',
        base_price: '200',
        discounted_price: '180',
        discount_percent: '10',
        variants: [],
      }),
    ).toEqual({
      primary: '₹180',
      strikethrough: '₹200',
      isFromPrice: false,
    });
  });

  it('uses combo discounted price even when base_price is zero', () => {
    expect(
      formatMenuItemPriceLabel({
        item_type: 'combo',
        base_price: '0',
        discounted_price: '180',
      }),
    ).toBe('₹180');
  });

  it('treats blank base price like zero for variant-priced items', () => {
    expect(isMenuBasePriceEmptyOrZero('')).toBe(true);
    expect(
      formatMenuItemPriceLabel({
        item_type: 'standard',
        base_price: '',
        variants: [{ price: '149', is_active: true }],
      }),
    ).toBe('From ₹149');
  });
});
