import { describe, expect, it } from 'vitest';

import {
  buildOrdersByTableMap,
  canResumePosTableOrder,
  canStartPosTableOrder,
  getPosTableDisplayStatus,
  isPosTableTransferTarget,
  resolvePosTableOrder,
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
  it('prefers server display_status so API and UI stay identical', () => {
    expect(
      getPosTableDisplayStatus(
        table({ status: 'available', display_status: 'occupied' }),
        null,
      ),
    ).toBe('occupied');
    expect(
      getPosTableDisplayStatus(
        table({ status: 'occupied', display_status: 'billing' }),
        order({ status: 'ready' }),
      ),
    ).toBe('billing');
  });

  it('shows billing when unpaid order is ready on occupied table without display_status', () => {
    expect(
      getPosTableDisplayStatus(table({ status: 'occupied' }), order({ status: 'ready' })),
    ).toBe('billing');
  });

  it('trusts API available even if a stale order map entry exists', () => {
    expect(
      getPosTableDisplayStatus(table({ status: 'available' }), order({ status: 'preparing' })),
    ).toBe('available');
  });

  it('resolvePosTableOrder prefers embedded active_order from tables API', () => {
    const embedded = {
      id: 99,
      order_number: 'POS-99',
      status: 'preparing',
      payment_status: 'pending',
      total_amount: '157.50',
      created_at: '2026-08-12T10:00:00Z',
      number_of_guests: 2,
      table_number: 'T1',
      service_type: 'dine_in',
      is_held: false,
    };
    const map = new Map([['T1', order({ id: 10 })]]);
    expect(resolvePosTableOrder(table({ active_order: embedded }), map)?.id).toBe(99);
  });

  it('resumes only when table is occupied/billing and order exists', () => {
    const occupied = table({ status: 'occupied', display_status: 'occupied' });
    expect(canResumePosTableOrder(occupied, order({ status: 'preparing' }))).toBe(true);
    expect(canResumePosTableOrder(table({ status: 'available' }), order())).toBe(false);
    expect(canStartPosTableOrder(table({ status: 'available' }), order())).toBe(true);
  });

  it('starts new order only when truly free', () => {
    expect(canStartPosTableOrder(table({ status: 'available' }), null)).toBe(true);
    expect(canStartPosTableOrder(table({ status: 'reserved' }), null)).toBe(true);
    expect(canStartPosTableOrder(table({ status: 'occupied' }), null)).toBe(false);
  });

  it('blocks transfer onto occupied tables from API status', () => {
    const t = table({ id: 2, status: 'available' });
    expect(isPosTableTransferTarget(t, order(), 1)).toBe(true);
    expect(isPosTableTransferTarget(table({ id: 2, status: 'occupied' }), order(), 1)).toBe(
      false,
    );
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
