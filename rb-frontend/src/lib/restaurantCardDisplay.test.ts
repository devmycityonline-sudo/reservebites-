import { describe, expect, it } from 'vitest';

import {
  formatRestaurantCardServiceLine,
  getRestaurantCardBranchLine,
  getRestaurantCardCuisineChips,
  getRestaurantCardLocationLabel,
  isPlausibleRestaurantDistanceKm,
  resolveRestaurantCardDistanceKm,
  resolveRestaurantPriceTier,
} from '@/lib/restaurantCardDisplay';
import { formatRestaurantRatingSummary } from '@/lib/restaurantRating';

describe('restaurant card rating display', () => {
  it('shows rating summary only when reviews exist', () => {
    expect(formatRestaurantRatingSummary(4.2, 12).hasReviews).toBe(true);
    expect(formatRestaurantRatingSummary(null, 0).hasReviews).toBe(false);
    expect(formatRestaurantRatingSummary(4.2, 0).hasReviews).toBe(false);
  });
});

describe('restaurant card optional field helpers', () => {
  it('omits empty cuisine and location labels', () => {
    expect(getRestaurantCardCuisineChips([])).toEqual([]);
    expect(getRestaurantCardCuisineChips(['', '  '])).toEqual([]);
    expect(
      getRestaurantCardLocationLabel({ branch_city: '', locality: '   ', city: '' }),
    ).toBe('');
  });

  it('handles Dbg-like sparse card data', () => {
    expect(
      getRestaurantCardBranchLine({
        name: 'Dbg',
        branch_name: 'M',
        branch_city: '',
        locality: '',
        city: '',
      }),
    ).toBe('M');
    expect(
      getRestaurantCardLocationLabel({
        branch_city: '',
        locality: '',
        city: '',
      }),
    ).toBe('');
    expect(getRestaurantCardCuisineChips([])).toEqual([]);
  });

  it('keeps full card metadata when present', () => {
    expect(getRestaurantCardCuisineChips(['North Indian', ''])).toEqual(['North Indian']);
    expect(
      getRestaurantCardLocationLabel({
        branch_city: 'Bengaluru',
        locality: '',
        city: '',
      }),
    ).toBe('Bengaluru');
  });
});

describe('resolveRestaurantPriceTier', () => {
  it('buckets avg cost for two', () => {
    expect(resolveRestaurantPriceTier(250, '')).toBe('₹');
    expect(resolveRestaurantPriceTier(500, '')).toBe('₹₹');
    expect(resolveRestaurantPriceTier(900, '')).toBe('₹₹₹');
  });

  it('falls back to price_range when avg cost is missing', () => {
    expect(resolveRestaurantPriceTier(null, 'budget')).toBe('₹');
    expect(resolveRestaurantPriceTier(null, 'mid')).toBe('₹₹');
    expect(resolveRestaurantPriceTier(null, 'premium')).toBe('₹₹₹');
  });

  it('returns null when no pricing signal exists', () => {
    expect(resolveRestaurantPriceTier(null, '')).toBeNull();
  });
});

describe('resolveRestaurantCardDistanceKm', () => {
  it('prefers API distance_km', () => {
    expect(
      resolveRestaurantCardDistanceKm({ distance_km: 2.3, branch_latitude: null, branch_longitude: null }, 19, 72),
    ).toBe(2.3);
  });

  it('computes haversine when branch coords and user coords exist', () => {
    const km = resolveRestaurantCardDistanceKm(
      { distance_km: null, branch_latitude: 19.076, branch_longitude: 72.8777 },
      19.086,
      72.8777,
    );
    expect(km).not.toBeNull();
    expect(km!).toBeGreaterThan(0);
  });

  it('returns null without enough location data', () => {
    expect(
      resolveRestaurantCardDistanceKm({ distance_km: null, branch_latitude: null, branch_longitude: null }, null, null),
    ).toBeNull();
  });

  it('rejects backend distance sentinel values', () => {
    expect(
      resolveRestaurantCardDistanceKm({ distance_km: 9999, branch_latitude: null, branch_longitude: null }, 19, 72),
    ).toBeNull();
    expect(isPlausibleRestaurantDistanceKm(9999)).toBe(false);
    expect(formatRestaurantCardServiceLine(null, resolveRestaurantCardDistanceKm(
      { distance_km: 9999, branch_latitude: null, branch_longitude: null },
      19,
      72,
    ))).toBeNull();
  });

  it('accepts real API distance values', () => {
    const km = resolveRestaurantCardDistanceKm(
      { distance_km: 2.3, branch_latitude: 19.076, branch_longitude: 72.8777 },
      19.086,
      72.8777,
    );
    expect(km).toBe(2.3);
    expect(formatRestaurantCardServiceLine(null, km)).toBe('2.3 km');
  });
});

describe('formatRestaurantCardServiceLine', () => {
  it('joins eta and distance', () => {
    expect(formatRestaurantCardServiceLine(28, 2.3)).toBe('28 min · 2.3 km');
  });

  it('omits missing segments', () => {
    expect(formatRestaurantCardServiceLine(null, 2.3)).toBe('2.3 km');
    expect(formatRestaurantCardServiceLine(25, null)).toBe('25 min');
    expect(formatRestaurantCardServiceLine(null, null)).toBeNull();
  });
});
