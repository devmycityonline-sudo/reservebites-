import type { TakeawayOrder } from '@/types/order';

const VEHICLE_ICONS: Record<string, string> = {
  hatchback: '🚗',
  sedan: '🚙',
  suv: '🚐',
  bike: '🏍️',
};

/** Staff / owner lane cards — matches StaffDriveThroughPanel treatment. */
export function formatDriveThroughVehicle(order: TakeawayOrder): string {
  const type = (order.customer_vehicle_type || 'sedan').toLowerCase();
  const icon = VEHICLE_ICONS[type] ?? '🚗';
  const color = order.customer_vehicle_color || '';
  const label = type.charAt(0).toUpperCase() + type.slice(1);
  const number = order.customer_vehicle_number || '—';
  return `${icon} ${[color, label].filter(Boolean).join(' ')} — ${number}`;
}

const STATUS_SORT_RANK: Record<string, number> = {
  ready: 0,
  ready_for_pickup: 0,
  preparing: 1,
  accepted: 2,
  confirmed: 2,
  pending: 3,
};

export function sortDriveThroughQueue(orders: TakeawayOrder[]): TakeawayOrder[] {
  return [...orders].sort((a, b) => {
    const rankA = STATUS_SORT_RANK[a.status] ?? 99;
    const rankB = STATUS_SORT_RANK[b.status] ?? 99;
    if (rankA !== rankB) return rankA - rankB;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });
}

export function formatVehicleTypeLabel(type?: string | null): string {
  const raw = type?.trim();
  if (!raw) return '';
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

export const POS_DRIVE_THROUGH_VEHICLE_TYPES = [
  { value: 'sedan', label: 'Sedan' },
  { value: 'hatchback', label: 'Hatchback' },
  { value: 'suv', label: 'SUV' },
  { value: 'bike', label: 'Bike' },
  { value: 'other', label: 'Other' },
] as const;

export function formatVehicleDescription(order: TakeawayOrder): string {
  const color = order.customer_vehicle_color?.trim();
  const type = order.customer_vehicle_type?.trim();
  const typeLabel = type
    ? type.charAt(0).toUpperCase() + type.slice(1).toLowerCase()
    : '';
  return [color, typeLabel].filter(Boolean).join(' ') || 'Vehicle';
}

export function formatItemsSummary(order: TakeawayOrder): string {
  return (
    order.items
      ?.map((item) => `${item.menu_item_name}${item.quantity > 1 ? ` x${item.quantity}` : ''}`)
      .join(', ') ?? ''
  );
}

export function driveThroughStatusLabel(order: TakeawayOrder): string {
  if (order.status === 'picked_up' || order.status === 'completed') return 'Collected';
  if (order.status === 'ready' || order.status === 'ready_for_pickup') return 'Ready';
  if (order.status === 'preparing') return 'Preparing';
  if (order.status === 'pending') return 'Pending';
  return order.status.replace(/_/g, ' ');
}

export function canMarkDriveThroughReady(order: TakeawayOrder): boolean {
  return order.status === 'preparing';
}

export function canMarkDriveThroughCollected(order: TakeawayOrder): boolean {
  if (order.status === 'picked_up' || order.status === 'completed' || order.status === 'cancelled') {
    return false;
  }
  if (order.payment_status !== 'paid') {
    return false;
  }
  return order.status === 'ready' || order.status === 'ready_for_pickup';
}
