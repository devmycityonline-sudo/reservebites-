import { describe, expect, it } from 'vitest';

import { canonicalPopularSearchTerm } from '@/lib/popularSearchTermDisplay';
import { DISH_SORT_CHIP_LABELS } from '@/lib/searchDishSortLabels';
import { applyDishResultFilters } from '@/lib/searchDishFilters';
import type { MenuItemSearchResult } from '@/types/customer';

describe('canonicalPopularSearchTerm', () => {
  it('maps common Margherita typos to the canonical dish name', () => {
    expect(canonicalPopularSearchTerm('margrita')).toBe('Margherita Pizza');
    expect(canonicalPopularSearchTerm('Marghrita')).toBe('Margherita Pizza');
  });

  it('leaves unknown terms unchanged', () => {
    expect(canonicalPopularSearchTerm('Paneer Tikka')).toBe('Paneer Tikka');
  });
});

describe('dish price sort labels', () => {
  it('uses distinct labels for ascending and descending price', () => {
    expect(DISH_SORT_CHIP_LABELS.price_asc).not.toBe(DISH_SORT_CHIP_LABELS.price_desc);
    expect(DISH_SORT_CHIP_LABELS.price_asc).toMatch(/low to high/i);
    expect(DISH_SORT_CHIP_LABELS.price_desc).toMatch(/high to low/i);
  });
});

describe('applyDishResultFilters price sort', () => {
  const dishes = [
    { id: 1, price: '120', food_type: 'veg' },
    { id: 2, price: '80', food_type: 'veg' },
    { id: 3, price: '200', food_type: 'non_veg' },
  ] as MenuItemSearchResult[];

  it('sorts ascending by price', () => {
    const sorted = applyDishResultFilters(dishes, { foodFilter: 'all', sort: 'price_asc' });
    expect(sorted.map((d) => d.id)).toEqual([2, 1, 3]);
  });

  it('sorts descending by price', () => {
    const sorted = applyDishResultFilters(dishes, { foodFilter: 'all', sort: 'price_desc' });
    expect(sorted.map((d) => d.id)).toEqual([3, 1, 2]);
  });
});
