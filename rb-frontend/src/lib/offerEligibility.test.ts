import { describe, expect, it } from 'vitest';

import {
  buildCartEligibilityContext,
  checkOfferEligibility,
  formatAppliedOfferSummary,
  formatOfferScopeText,
  shouldShowOfferApplyBanner,
} from '@/lib/offerEligibility';
import type { CartItemAPI } from '@/types/customer';
import type { Offer } from '@/types/offer';

const baseOffer = (overrides: Partial<Offer> = {}): Offer =>
  ({
    id: 1,
    restaurantId: 1,
    title: 'B2G1',
    code: 'B2G1',
    description: '',
    type: 'BOGO',
    discountType: 'PERCENTAGE',
    discountValue: '100',
    applicableTo: [10],
    buyQuantity: 2,
    getQuantity: 1,
    startDate: '',
    endDate: '',
    allDay: true,
    totalUsedCount: 0,
    isActive: true,
    showOnPage: true,
    discountLabel: 'B2G1',
    bogoBuyItems: [{ id: 10, name: 'Capsicum Pizza' }],
    bogoGetItems: [{ id: 11, name: 'Cheese Pizza' }],
    rules: { buy_item_ids: [10], get_item_ids: [11], buy_quantity: 2, get_quantity: 1 },
    ...overrides,
  }) as Offer;

const cartLine = (overrides: Partial<CartItemAPI> = {}): CartItemAPI =>
  ({
    id: 1,
    menu_item: 10,
    menu_item_name: 'Capsicum Pizza',
    menu_item_image: '',
    menu_category: 5,
    quantity: 1,
    variant: null,
    variant_name: null,
    selected_addons: [],
    addon_labels: [],
    special_instructions: '',
    unit_price: '90.00',
    item_total: '90.00',
    ...overrides,
  }) as CartItemAPI;

describe('offerEligibility', () => {
  it('formats BOGO scope with named items', () => {
    const text = formatOfferScopeText(baseOffer());
    expect(text).toContain('Capsicum Pizza');
    expect(text).toContain('Cheese Pizza');
  });

  it('flags BOGO ineligible when buy quantity is short', () => {
    const cart = buildCartEligibilityContext([cartLine()], 90);
    const result = checkOfferEligibility(baseOffer(), cart);
    expect(result.eligible).toBe(false);
    expect(result.message).toBe('Add 1 more Capsicum Pizza to use this offer');
  });

  it('uses generic add message when qualifying item is absent from cart', () => {
    const cart = buildCartEligibilityContext([], 0);
    const offer = baseOffer({
      buyQuantity: 1,
      rules: { buy_item_ids: [10], get_item_ids: [11], buy_quantity: 1, get_quantity: 1 },
    });
    const result = checkOfferEligibility(offer, cart);
    expect(result.eligible).toBe(false);
    expect(result.message).toBe('Add Capsicum Pizza to use this offer');
  });

  it('uses plural absent message when multiple units required and cart is empty', () => {
    const cart = buildCartEligibilityContext([], 0);
    const result = checkOfferEligibility(baseOffer({ buyQuantity: 3, rules: { buy_item_ids: [10], buy_quantity: 3 } }), cart);
    expect(result.message).toBe('Add 3× Capsicum Pizza to use this offer');
  });

  it('marks BOGO eligible when buy threshold met', () => {
    const cart = buildCartEligibilityContext([cartLine({ quantity: 2 })], 180);
    const result = checkOfferEligibility(baseOffer(), cart);
    expect(result.eligible).toBe(true);
  });

  it('formats applied BOGO summary with discount', () => {
    const summary = formatAppliedOfferSummary(baseOffer(), 90, false);
    expect(summary).toContain('BOGO applied');
    expect(summary).toContain('(-₹90)');
  });

  it('suppresses apply banner when client eligibility already fails', () => {
    const cart = buildCartEligibilityContext([cartLine()], 90);
    const offer = baseOffer();
    expect(
      shouldShowOfferApplyBanner(
        "This offer isn't available right now.",
        offer,
        cart,
      ),
    ).toBe(false);
  });

  it('shows apply banner for unknown backend errors without offer context', () => {
    expect(shouldShowOfferApplyBanner('Offer usage limit reached', undefined, buildCartEligibilityContext([], 0))).toBe(true);
  });
});
