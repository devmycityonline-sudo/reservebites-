import { describe, expect, it } from 'vitest';

import {
  buildCartEligibilityContext,
  buildItemNameLookup,
  checkOfferEligibility,
  enrichOfferWithItemNames,
  expandMenuItemIdsByQuantity,
  formatAppliedOfferSummary,
  formatOfferApplyError,
  formatOfferMechanicHeadline,
  formatOfferMarketplaceTeaser,
  formatOfferSavingsBadge,
  formatOfferScopeFallbackText,
  formatOfferScopeText,
  listOfferScopeNames,
  normalizeMenuItemId,
  offerShowsScopeSummary,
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
  it('formats BOGO mechanic headline and omits savings badge without prices', () => {
    expect(formatOfferMechanicHeadline(baseOffer())).toBe('Buy 2, get 1 free');
    expect(formatOfferSavingsBadge(baseOffer())).toBeNull();
  });

  it('formats BOGO savings badge when get item prices are available', () => {
    const offer = baseOffer({
      bogoGetItems: [{ id: 11, name: 'Cheese Pizza', price: '90' }],
    });
    expect(formatOfferSavingsBadge(offer)).toBe('Save ₹90');
  });

  it('shows upper-bound savings when multiple get-items have different prices', () => {
    const offer = baseOffer({
      bogoGetItems: [
        { id: 11, name: 'Premium Pizza', price: '300' },
        { id: 12, name: 'Veggie Pizza', price: '260' },
      ],
      rules: {
        buy_item_ids: [10],
        get_item_ids: [11, 12],
        buy_quantity: 2,
        get_quantity: 1,
      },
    });
    expect(formatOfferSavingsBadge(offer)).toBe('Save up to ₹300');
  });

  it('keeps exact savings when multiple get-items share the same price', () => {
    const offer = baseOffer({
      bogoGetItems: [
        { id: 11, name: 'Cheese Pizza', price: '90' },
        { id: 12, name: 'Margherita Pizza', price: '90' },
      ],
      rules: {
        buy_item_ids: [10],
        get_item_ids: [11, 12],
        buy_quantity: 2,
        get_quantity: 1,
      },
    });
    expect(formatOfferSavingsBadge(offer)).toBe('Save ₹90');
  });

  it('uses buy-item price for same-item BOGO when get items are absent', () => {
    const offer = baseOffer({
      bogoBuyItems: [{ id: 10, name: 'Burger', price: '100' }],
      bogoGetItems: [],
      rules: {
        buy_item_ids: [10],
        get_item_ids: [],
        buy_quantity: 2,
        get_quantity: 1,
      },
    });
    expect(formatOfferSavingsBadge(offer)).toBe('Save ₹100');
  });

  it('omits BOGO savings badge when any get item price is missing', () => {
    const offer = baseOffer({
      bogoGetItems: [
        { id: 11, name: 'Cheese Pizza', price: '90' },
        { id: 12, name: 'Mystery Pizza' },
      ],
    });
    expect(formatOfferSavingsBadge(offer)).toBeNull();
  });

  it('formats percentage discount headline and savings badge', () => {
    const offer = baseOffer({
      type: 'FLAT',
      discountType: 'PERCENTAGE',
      discountValue: '20',
    });
    expect(formatOfferMechanicHeadline(offer)).toBe('20% off');
    expect(formatOfferSavingsBadge(offer)).toBe('20% off');
  });

  it('omits savings badge for free delivery offers', () => {
    const offer = baseOffer({ type: 'FREE_DELIVERY', discountValue: '0' });
    expect(formatOfferMechanicHeadline(offer)).toBe('Free delivery');
    expect(formatOfferSavingsBadge(offer)).toBeNull();
  });

  it('formats scope fallback for free delivery without min order', () => {
    const offer = baseOffer({ type: 'FREE_DELIVERY', minOrderValue: '0' });
    expect(offerShowsScopeSummary(offer)).toBe(false);
    expect(formatOfferScopeFallbackText(offer)).toBe('Get free delivery on eligible orders');
  });

  it('formats scope fallback for free delivery with min order', () => {
    const offer = baseOffer({ type: 'FREE_DELIVERY', minOrderValue: '399' });
    expect(formatOfferScopeFallbackText(offer)).toBe('Get free delivery on orders over ₹399');
  });

  it('formats scope fallback for whole-order flat discount', () => {
    const offer = baseOffer({
      type: 'FLAT',
      discountType: 'PERCENTAGE',
      discountValue: '15',
      applicableTo: [],
      applicableItemNames: [],
    });
    expect(formatOfferScopeFallbackText(offer)).toBe('Applies to your entire order');
  });

  it('formats scope fallback for min-order discount without repeating headline', () => {
    const offer = baseOffer({
      type: 'MIN_ORDER',
      discountType: 'PERCENTAGE',
      discountValue: '10',
      minOrderValue: '399',
    });
    expect(formatOfferMechanicHeadline(offer)).toBe('10% off orders over ₹399');
    expect(formatOfferScopeFallbackText(offer)).toBe('Applies to your entire order');
  });

  it('does not add scope fallback for BOGO offers with real scope content', () => {
    expect(offerShowsScopeSummary(baseOffer())).toBe(true);
    expect(formatOfferScopeFallbackText(baseOffer())).toBeNull();
  });

  it('formats BOGO scope with named items', () => {
    const text = formatOfferScopeText(baseOffer());
    expect(text).toContain('Capsicum Pizza');
    expect(text).toContain('Cheese Pizza');
  });

  it('normalizes string menu item ids for BOGO eligibility and names', () => {
    const lookup = buildItemNameLookup([[['17', 'Classic Burger']]]);
    const enriched = enrichOfferWithItemNames(
      baseOffer({
        bogoBuyItems: [{ id: '17' as unknown as number, name: 'Item #17' }],
        bogoGetItems: [{ id: '17' as unknown as number, name: 'Item #17' }],
        rules: {
          buy_item_ids: ['17' as unknown as number],
          get_item_ids: ['17' as unknown as number],
          buy_quantity: 2,
          get_quantity: 1,
        },
      }),
      lookup,
    );
    expect(normalizeMenuItemId('17')).toBe(17);
    expect(formatOfferScopeText(enriched)).toBe('Buy 2× Classic Burger, get 1 free');
    const cart = buildCartEligibilityContext(
      [cartLine({ menu_item: 17, quantity: 2, menu_item_name: 'Classic Burger' })],
      160,
    );
    expect(checkOfferEligibility(enriched, cart).eligible).toBe(true);
  });

  it('enrichOfferWithItemNames replaces Item # placeholders from branch menu lookup', () => {
    const lookup = buildItemNameLookup([
      [
        [17, 'Classic Burger'],
        [12, 'Veggie Burger'],
      ],
    ]);
    const enriched = enrichOfferWithItemNames(
      baseOffer({
        bogoBuyItems: [
          { id: 17, name: 'Item #17' },
          { id: 12, name: 'Item #12' },
        ],
        bogoGetItems: [{ id: 12, name: 'Item #12' }],
        rules: { buy_item_ids: [17, 12], get_item_ids: [12], buy_quantity: 2, get_quantity: 1 },
      }),
      lookup,
    );
    expect(formatOfferScopeText(enriched)).toBe('Buy 2× Classic Burger, Veggie Burger, get 1 free');
    const cart = buildCartEligibilityContext([], 0);
    expect(checkOfferEligibility(enriched, cart).message).toBe('Add 2× Classic Burger to use this offer');
  });

  it('formatOfferMarketplaceTeaser surfaces BOGO item scope', () => {
    expect(formatOfferMarketplaceTeaser(baseOffer())).toContain('Capsicum Pizza');
  });

  it('formatOfferMarketplaceTeaser surfaces category scope with On prefix', () => {
    const offer = baseOffer({
      type: 'CATEGORY',
      applicableCategoryNames: ['Continental', 'Italian'],
      discountLabel: '20% off',
      title: 'Weekend special',
    });
    expect(formatOfferMarketplaceTeaser(offer)).toBe('On Continental, Italian');
  });

  it('formatOfferMarketplaceTeaser surfaces min order for flat offers', () => {
    const offer = baseOffer({
      type: 'FLAT',
      discountType: 'PERCENTAGE',
      discountValue: '40',
      minOrderValue: '299',
      title: 'special weekend',
      discountLabel: '40%',
      applicableTo: [],
      applicableItemNames: [],
      bogoBuyItems: undefined,
      bogoGetItems: undefined,
    });
    expect(formatOfferMarketplaceTeaser(offer)).toBe('Min order ₹299');
  });

  it('formatOfferMarketplaceTeaser omits vague item scope without names', () => {
    const offer = baseOffer({
      type: 'ITEM',
      title: 'special weekend',
      discountLabel: '40%',
      applicableItemNames: [],
      bogoBuyItems: undefined,
      bogoGetItems: undefined,
    });
    expect(formatOfferMarketplaceTeaser(offer)).toBeNull();
  });

  it('formatOfferMarketplaceTeaser surfaces free delivery minimum', () => {
    const offer = baseOffer({
      type: 'FREE_DELIVERY',
      minOrderValue: '399',
      title: 'Free delivery deal',
      discountLabel: 'Free delivery',
      bogoBuyItems: undefined,
      bogoGetItems: undefined,
    });
    expect(formatOfferMarketplaceTeaser(offer)).toBe('Get free delivery on orders over ₹399');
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

  it('expands multi-qty cart lines for validate menuItemIds (legacy repeated-per-unit)', () => {
    expect(
      expandMenuItemIdsByQuantity([
        { menu_item: 10, quantity: 2 },
        { menu_item: 11, quantity: 1 },
      ]),
    ).toEqual([10, 10, 11]);
  });

  it('dedupes BOGO buy/get scope names when sets overlap', () => {
    const offer = baseOffer({
      bogoBuyItems: [
        { id: 10, name: 'frankie' },
        { id: 11, name: 'Masala Dosa' },
        { id: 12, name: 'Meduvada' },
      ],
      bogoGetItems: [
        { id: 10, name: 'frankie' },
        { id: 11, name: 'Masala Dosa' },
        { id: 12, name: 'Meduvada' },
      ],
    });
    expect(listOfferScopeNames(offer)).toEqual(['frankie', 'Masala Dosa', 'Meduvada']);
  });

  it('does not count combo shell toward BOGO buy-item eligibility', () => {
    const cart = buildCartEligibilityContext(
      [
        cartLine({
          menu_item: 99,
          menu_item_name: 'Combo Meal',
          quantity: 1,
          item_total: '180.00',
          unit_price: '180.00',
        }),
      ],
      180,
    );
    const result = checkOfferEligibility(baseOffer(), cart);
    expect(result.eligible).toBe(false);
    expect(result.message).toContain('Capsicum Pizza');
  });

  it('counts only standalone lines when combo and target item are both in cart', () => {
    const cart = buildCartEligibilityContext(
      [
        cartLine({
          menu_item: 99,
          menu_item_name: 'Combo Meal',
          quantity: 1,
          item_total: '180.00',
          unit_price: '180.00',
        }),
        cartLine({ quantity: 2 }),
      ],
      360,
    );
    expect(checkOfferEligibility(baseOffer(), cart).eligible).toBe(true);
    expect(cart.quantities[10]).toBe(2);
    expect(cart.quantities[99]).toBe(1);
  });

  it('does not count combo shell toward ITEM offer eligibility', () => {
    const offer = baseOffer({
      type: 'ITEM',
      applicableTo: [10],
      applicableItemNames: ['Capsicum Pizza'],
    });
    const cart = buildCartEligibilityContext(
      [cartLine({ menu_item: 99, menu_item_name: 'Combo Meal', quantity: 1 })],
      180,
    );
    const result = checkOfferEligibility(offer, cart);
    expect(result.eligible).toBe(false);
    expect(result.message).toBe('Add Capsicum Pizza to use this offer');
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

describe('formatOfferApplyError', () => {
  it('adds a next-step hint for phone-required failures', () => {
    expect(formatOfferApplyError('Phone number is required to apply this offer.')).toContain('Add one in Profile');
  });

  it('passes through other errors', () => {
    expect(formatOfferApplyError('Minimum order value of ₹200 required.')).toBe(
      'Minimum order value of ₹200 required.',
    );
  });
});
