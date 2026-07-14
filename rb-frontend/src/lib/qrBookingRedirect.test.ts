import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RestaurantCard } from '@/types/customer';

vi.mock('@/services/tablesService', () => ({
  resolvePublicTable: vi.fn(),
}));

vi.mock('@/services/walkinApi', () => ({
  walkinApi: {
    getPublicBranch: vi.fn(),
  },
}));

import { resolvePublicTable } from '@/services/tablesService';
import { walkinApi } from '@/services/walkinApi';
import {
  buildRestaurantDetailPath,
  buildRestaurantReservePath,
  resolveBookingScanFromLocal,
  resolveBookingScanTarget,
  resolveRestaurantReserveNavigation,
} from '@/lib/qrBookingRedirect';

const restaurants: RestaurantCard[] = [
  {
    id: 5,
    name: 'Ocean Flame',
    slug: 'ocean-flame',
    logo: null,
    banner: null,
    cuisine_types: ['Seafood'],
    service_types: ['dine_in'],
    price_range: 'mid',
    avg_cost_for_two: 900,
    city: 'Mumbai',
    locality: 'Bandra',
    branch_id: 12,
    branch_name: 'Bandra',
    branch_city: 'Mumbai',
    branch_address: '1 Sea Rd',
    primary_branch: { id: 12, name: 'Bandra', city: 'Mumbai', address: '1 Sea Rd' },
    is_open_now: true,
    avg_rating: 4.6,
  },
  {
    id: 5,
    name: 'Ocean Flame',
    slug: 'ocean-flame',
    logo: null,
    banner: null,
    cuisine_types: ['Seafood'],
    service_types: ['dine_in'],
    price_range: 'mid',
    avg_cost_for_two: 900,
    city: 'Mumbai',
    locality: 'Andheri',
    branch_id: 18,
    branch_name: 'Andheri',
    branch_city: 'Mumbai',
    branch_address: '2 Link Rd',
    primary_branch: { id: 12, name: 'Bandra', city: 'Mumbai', address: '1 Sea Rd' },
    is_open_now: true,
    avg_rating: 4.4,
  },
];

describe('qrBookingRedirect (DineIn Book Now / QR scan)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('builds reserve URL with branch and dine-in mode', () => {
    expect(buildRestaurantReservePath('ocean-flame', 12)).toBe(
      '/restaurant/ocean-flame/reserve?branch=12&mode=dine-in',
    );
  });

  it('builds restaurant detail URL with branch and dine-in mode', () => {
    expect(buildRestaurantDetailPath('bitess-1', 17)).toBe(
      '/restaurant/bitess-1?branch=17&mode=dine-in',
    );
  });

  it('builds restaurant detail URL with explicit mode', () => {
    expect(buildRestaurantDetailPath('ocean-flame', 18, 'takeaway')).toBe(
      '/restaurant/ocean-flame?branch=18&mode=takeaway',
    );
  });

  it('resolveRestaurantReserveNavigation returns reserve path for slug + branch', () => {
    expect(resolveRestaurantReserveNavigation('ocean-flame', 18)).toEqual({
      ok: true,
      path: '/restaurant/ocean-flame/reserve?branch=18&mode=dine-in',
    });
  });

  it('resolveRestaurantReserveNavigation rejects missing slug or branch', () => {
    expect(resolveRestaurantReserveNavigation('', 12)).toEqual({
      ok: false,
      error: 'Restaurant not found.',
    });
    expect(resolveRestaurantReserveNavigation('ocean-flame', null)).toEqual({
      ok: false,
      error: 'Select a branch to book a table.',
    });
  });

  it('resolves restaurant URL with explicit branch', () => {
    const target = resolveBookingScanFromLocal(
      'https://app.reservebites.com/restaurant/ocean-flame?branch=18',
      restaurants,
    );
    expect(target).toEqual({ slug: 'ocean-flame', branchId: 18 });
  });

  it('resolves numeric restaurant id via dine-in list', () => {
    const target = resolveBookingScanFromLocal('restaurant:5', restaurants);
    expect(target).toEqual({ slug: 'ocean-flame', branchId: 12 });
  });

  it('resolves numeric branch id via dine-in list', () => {
    const target = resolveBookingScanFromLocal('18', restaurants);
    expect(target).toEqual({ slug: 'ocean-flame', branchId: 18 });
  });

  it('resolves slug-only codes via dine-in list primary branch', () => {
    const target = resolveBookingScanFromLocal('ocean-flame', restaurants);
    expect(target).toEqual({ slug: 'ocean-flame', branchId: 12 });
  });

  it('resolves table QR URL via public table API', async () => {
    const token = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    vi.mocked(resolvePublicTable).mockResolvedValue({
      id: 99,
      table_number: '7',
      capacity: 4,
      min_capacity: 2,
      status: 'available',
      shape: 'square',
      floor_name: 'Ground',
      branch_name: 'Bandra',
      restaurant_name: 'Ocean Flame',
      branch_id: 12,
      restaurant_slug: 'ocean-flame',
    });

    const target = await resolveBookingScanTarget(
      `https://app.reservebites.com/table/${token}`,
      [],
    );

    expect(resolvePublicTable).toHaveBeenCalledWith(token);
    expect(target).toEqual({ slug: 'ocean-flame', branchId: 12 });
    expect(buildRestaurantReservePath(target!.slug, target!.branchId)).toBe(
      '/restaurant/ocean-flame/reserve?branch=12&mode=dine-in',
    );
  });

  it('resolves walk-in entrance QR via public walk-in API', async () => {
    vi.mocked(walkinApi.getPublicBranch).mockResolvedValue({
      id: 18,
      name: 'Andheri',
      restaurant_name: 'Ocean Flame',
      restaurant_slug: 'ocean-flame',
      walkin_url: 'https://app.reservebites.com/walkin/walk-token',
      walkin_qr_token: 'walk-token',
    });

    const target = await resolveBookingScanTarget(
      'https://app.reservebites.com/walkin/walk-token',
      [],
    );

    expect(walkinApi.getPublicBranch).toHaveBeenCalledWith('walk-token');
    expect(target).toEqual({ slug: 'ocean-flame', branchId: 18 });
  });

  it('returns null when code cannot be resolved', async () => {
    const target = await resolveBookingScanTarget('unknown-code-xyz', []);
    expect(target).toBeNull();
  });
});
