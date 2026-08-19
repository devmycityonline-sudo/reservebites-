import { describe, expect, it } from 'vitest';

import { applyDishResultFilters } from '@/lib/searchDishFilters';
import type { MenuItemSearchResult } from '@/types/customer';

const baseDish = (overrides: Partial<MenuItemSearchResult>): MenuItemSearchResult => ({
  id: 1,
  name: 'Dish',
  slug: 'dish',
  description: '',
  image: '',
  food_type: 'veg',
  base_price: '100',
  discount_percent: '0',
  discounted_price: '100',
  price: '100',
  price_from: false,
  prep_time_minutes: null,
  needs_customization: false,
  restaurant_id: 1,
  restaurant_name: 'R',
  restaurant_slug: 'r',
  restaurant_logo: '',
  restaurant_avg_rating: null,
  restaurant_review_count: 0,
  branch_id: 1,
  branch_name: 'Main',
  category_name: 'Cat',
  ...overrides,
});

describe('applyDishResultFilters', () => {
  it('filters veg and sorts by price', () => {
    const dishes = [
      baseDish({ id: 1, food_type: 'non_veg', price: '200' }),
      baseDish({ id: 2, food_type: 'veg', price: '150' }),
      baseDish({ id: 3, food_type: 'veg', price: '120' }),
    ];

    const filtered = applyDishResultFilters(dishes, { foodFilter: 'veg', sort: 'price_asc' });
    expect(filtered.map((d) => d.id)).toEqual([3, 2]);
  });

  it('sorts by restaurant rating', () => {
    const dishes = [
      baseDish({ id: 1, restaurant_avg_rating: 3.5, restaurant_review_count: 10 }),
      baseDish({ id: 2, restaurant_avg_rating: 4.8, restaurant_review_count: 5 }),
    ];

    const sorted = applyDishResultFilters(dishes, { foodFilter: 'all', sort: 'rating_desc' });
    expect(sorted[0].id).toBe(2);
  });
});
