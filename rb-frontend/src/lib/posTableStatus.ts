import type { TakeawayOrder } from '@/types/order';
import type { Table, TableActiveOrder, TableDisplayStatus } from '@/types/table';

/** POS floor operational status (includes UI-only `billing` when API omits display_status). */
export type PosTableDisplayStatus = TableDisplayStatus;

export const POS_FLOOR_ACTIVE_ORDER_STATUSES = new Set([
  'pending',
  'accepted',
  'confirmed',
  'preparing',
  'ready',
  'ready_for_pickup',
]);

const DISPLAY_STATUSES = new Set<PosTableDisplayStatus>([
  'available',
  'occupied',
  'billing',
  'reserved',
  'cleaning',
  'inactive',
]);

/** Prefer the live order embedded on the tables API; fall back to staff-orders map. */
export function resolvePosTableOrder(
  table: Table,
  ordersByTable?: Map<string, TakeawayOrder>,
): TakeawayOrder | TableActiveOrder | null {
  if (table.active_order) return table.active_order;
  return ordersByTable?.get(table.table_number) ?? null;
}

/**
 * Effective status for POS floor / select / transfer.
 * Prefers server `display_status` (computed from DB table + order) so Network and UI match.
 */
export function getPosTableDisplayStatus(
  table: Table,
  order?: TakeawayOrder | TableActiveOrder | null,
): PosTableDisplayStatus {
  if (table.display_status && DISPLAY_STATUSES.has(table.display_status)) {
    return table.display_status;
  }

  if (!table.is_active || table.status === 'inactive') return 'inactive';
  if (table.status === 'cleaning') return 'cleaning';

  if (
    table.status === 'occupied' &&
    order &&
    order.payment_status !== 'paid' &&
    (order.status === 'ready' || order.status === 'ready_for_pickup')
  ) {
    return 'billing';
  }

  if (table.status === 'occupied') return 'occupied';
  if (table.status === 'reserved') return 'reserved';
  return 'available';
}

/** Resume an existing POS order on this table (occupied or billing). */
export function canResumePosTableOrder(
  table: Table,
  order?: TakeawayOrder | TableActiveOrder | null,
): boolean {
  if (!order || order.payment_status === 'paid') return false;
  const status = getPosTableDisplayStatus(table, order);
  return status === 'occupied' || status === 'billing';
}

/** Start a new dine-in draft on this table. */
export function canStartPosTableOrder(
  table: Table,
  order?: TakeawayOrder | TableActiveOrder | null,
): boolean {
  if (canResumePosTableOrder(table, order)) return false;
  const status = getPosTableDisplayStatus(table, order);
  return status === 'available' || status === 'reserved';
}

/** Valid transfer destination: free for seating, not the current table. */
export function isPosTableTransferTarget(
  table: Table,
  order: TakeawayOrder | TableActiveOrder | null | undefined,
  currentTableId: number | null,
): boolean {
  if (!table.is_active) return false;
  if (currentTableId != null && table.id === currentTableId) return false;
  return getPosTableDisplayStatus(table, order) === 'available';
}

/** Build table_number → latest active unpaid dine-in order map for the floor. */
export function buildOrdersByTableMap(
  orders: TakeawayOrder[],
): Map<string, TakeawayOrder> {
  const map = new Map<string, TakeawayOrder>();
  for (const order of orders) {
    if (!order.table_number) continue;
    if (!POS_FLOOR_ACTIVE_ORDER_STATUSES.has(order.status)) continue;
    if (order.service_type !== 'dine_in') continue;
    if (order.is_held) continue;
    if (order.payment_status === 'paid') continue;
    const existing = map.get(order.table_number);
    if (!existing || new Date(order.created_at) > new Date(existing.created_at)) {
      map.set(order.table_number, order);
    }
  }
  return map;
}
