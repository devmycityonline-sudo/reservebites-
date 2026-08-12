import { describe, expect, it } from 'vitest';

import {
  buildOrdersByTableMap,
  canResumePosTableOrder,
  canStartPosTableOrder,
  getPosTableDisplayStatus,
  isPosTableTransferTarget,
} from '@/lib/posTableStatus';
import type { TakeawayOrder } from '@/types/order';
import type { Table } from '@/types/table';

const table = (overrides: Partial<Table> = {}): Table =>
  ({
    id: 1,
    table_number: 'T1',
    capacity: 4,
    min_capacity: 1,
    zone: '',
    shape: 'square',
    status: 'available',
    is_active: true,
    guest_count: 0,
    version: 1,
    ...overrides,
  }) as Table;

const order = (overrides: Partial<TakeawayOrder> = {}): TakeawayOrder =>
  ({
    id: 10,
    order_number: 'ORD-1',
    table_number: 'T1',
    service_type: 'dine_in',
    status: 'preparing',
    payment_status: 'pending',
    is_held: false,
    created_at: '2026-08-12T10:00:00Z',
    total_amount: '100.00',
    ...overrides,
  }) as TakeawayOrder;

describe('posTableStatus', () => {
  it('shows billing when unpaid order is ready even if API says occupied', () => {
    expect(
      getPosTableDisplayStatus(table({ status: 'occupied' }), order({ status: 'ready' })),
    ).toBe('billing');
  });

  it('shows occupied from live order even when API still says available', () => {
    expect(
      getPosTableDisplayStatus(table({ status: 'available' }), order({ status: 'preparing' })),
    ).toBe('occupied');
  });

  it('resumes when order exists regardless of stale available API status', () => {
    const t = table({ status: 'available' });
    const o = order({ status: 'preparing' });
    expect(canResumePosTableOrder(t, o)).toBe(true);
    expect(canStartPosTableOrder(t, o)).toBe(false);
  });

  it('starts new order only when truly free', () => {
    expect(canStartPosTableOrder(table({ status: 'available' }), null)).toBe(true);
    expect(canStartPosTableOrder(table({ status: 'reserved' }), null)).toBe(true);
    expect(canStartPosTableOrder(table({ status: 'occupied' }), null)).toBe(false);
  });

  it('blocks transfer onto tables with active orders even if API says available', () => {
    const t = table({ id: 2, status: 'available' });
    expect(isPosTableTransferTarget(t, order(), 1)).toBe(false);
    expect(isPosTableTransferTarget(t, null, 1)).toBe(true);
    expect(isPosTableTransferTarget(t, null, 2)).toBe(false);
  });

  it('buildOrdersByTableMap keeps latest active unpaid dine-in order', () => {
    const map = buildOrdersByTableMap([
      order({ id: 1, created_at: '2026-08-12T09:00:00Z', status: 'preparing' }),
      order({ id: 2, created_at: '2026-08-12T11:00:00Z', status: 'ready' }),
      order({ id: 3, table_number: 'T2', service_type: 'takeaway' }),
      order({ id: 4, is_held: true }),
      order({ id: 5, payment_status: 'paid' }),
    ]);
    expect(map.get('T1')?.id).toBe(2);
    expect(map.has('T2')).toBe(false);
  });
});
