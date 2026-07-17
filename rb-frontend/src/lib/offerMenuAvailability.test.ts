import { describe, expect, it } from 'vitest';

import {
  buildMenuAvailabilityMaps,
  isOfferMenuAvailable,
  type MenuAvailabilityContext,
} from '@/lib/offerMenuAvailability';
import type { MenuCategory } from '@/types/customer';
import type { Offer } from '@/types/offer';

const menu = (items: Array<{ id: number; categoryId: number; is_available?: boolean }>): MenuAvailabilityContext =>
  buildMenuAvailabilityMaps(
    items.reduce<MenuCategory[]>((categories, row) => {
      let category = categories.find((entry) => entry.id === row.categoryId);
      if (!category) {
        category = {
          id: row.categoryId,
          name: `Category ${row.categoryId}`,
          slug: `category-${row.categoryId}`,
          description: '',
          image: '',
          sort_order: row.categoryId,
          items: [],
        };
        categories.push(category);
      }
      category.items.push({
        id: row.id,
        name: `Item ${row.id}`,
        slug: `item-${row.id}`,
        description: '',
        image: '',
        food_type: 'veg',
        base_price: '100',
        discount_percent: '0',
        discounted_price: '100',
        is_available: row.is_available ?? true,
        is_featured: false,
        prep_time_minutes: null,
        calories: null,
        tags: [],
        variants: [],
        addon_groups: [],
      });
      return categories;
    }, []),
  );

const baseOffer = (overrides: Partial<Offer> = {}): Offer =>
  ({
    id: 1,
    restaurantId: 1,
    title: 'Offer',
    code: 'OFFER1',
    description: '',
    type: 'BOGO',
    discountType: 'PERCENTAGE',
    discountValue: '100',
    applicableTo: [],
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    allDay: true,
    totalUsedCount: 0,
    isActive: true,
    showOnPage: true,
    rules: { buy_item_ids: [10], get_item_ids: [11], buy_quantity: 1, get_quantity: 1 },
    ...overrides,
  }) as Offer;

describe('offerMenuAvailability', () => {
  const { itemAvailability, categoryItems } = menu([
    { id: 10, categoryId: 1 },
    { id: 11, categoryId: 1 },
    { id: 20, categoryId: 2, is_available: false },
    { id: 21, categoryId: 2 },
  ]);

  it('treats BOGO as available when buy and get items are on the menu', () => {
    const offer = baseOffer();
    expect(isOfferMenuAvailable(offer, itemAvailability, categoryItems, true)).toBe(true);
  });

  it('treats BOGO as unavailable when get item is missing from menu', () => {
    const offer = baseOffer({ rules: { buy_item_ids: [10], get_item_ids: [99], buy_quantity: 1, get_quantity: 1 } });
    expect(isOfferMenuAvailable(offer, itemAvailability, categoryItems, true)).toBe(false);
  });

  it('treats category offers as available when at least one category item is available', () => {
    const offer = baseOffer({ type: 'CATEGORY', applicableTo: [2], rules: undefined });
    expect(isOfferMenuAvailable(offer, itemAvailability, categoryItems, true)).toBe(true);
  });

  it('treats category offers as unavailable when no category items are available', () => {
    const unavailableOnly = buildMenuAvailabilityMaps([
      {
        id: 3,
        name: 'Sides',
        slug: 'sides',
        description: '',
        image: '',
        sort_order: 1,
        items: [
          {
            id: 30,
            name: 'Fries',
            slug: 'fries',
            description: '',
            image: '',
            food_type: 'veg',
            base_price: '50',
            discount_percent: '0',
            discounted_price: '50',
            is_available: false,
            is_featured: false,
            prep_time_minutes: null,
            calories: null,
            tags: [],
            variants: [],
            addon_groups: [],
          },
        ],
      },
    ]);
    const offer = baseOffer({ type: 'CATEGORY', applicableTo: [3], rules: undefined });
    expect(
      isOfferMenuAvailable(
        offer,
        unavailableOnly.itemAvailability,
        unavailableOnly.categoryItems,
        true,
      ),
    ).toBe(false);
  });

  it('renders as available while menu availability has not loaded', () => {
    const offer = baseOffer({ rules: { buy_item_ids: [10], get_item_ids: [99], buy_quantity: 1, get_quantity: 1 } });
    expect(isOfferMenuAvailable(offer, itemAvailability, categoryItems, false)).toBe(true);
  });

  it('treats offers with no resolvable scoped items as unavailable', () => {
    const offer = baseOffer({ type: 'ITEM', applicableTo: [], rules: undefined });
    expect(isOfferMenuAvailable(offer, itemAvailability, categoryItems, true)).toBe(false);
  });
});
