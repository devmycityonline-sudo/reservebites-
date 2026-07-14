import { resolveMediaUrl } from '@/lib/mediaUrl';
import type { TakeawayOrder, TakeawayOrderItem, TakeawayOrderStatus } from '@/types/order';

export type OrderHistoryTab = 'all' | 'active' | 'delivered' | 'cancelled';

export type OrderProgressStep = {
  keys: readonly TakeawayOrderStatus[];
  label: string;
  shortLabel: string;
};

const ACTIVE_STATUSES = new Set<TakeawayOrderStatus>([
  'pending',
  'accepted',
  'confirmed',
  'preparing',
  'ready',
  'ready_for_pickup',
  'out_for_delivery',
]);

const DELIVERED_STATUSES = new Set<TakeawayOrderStatus>([
  'delivered',
  'completed',
  'picked_up',
]);

const CANCELLED_STATUSES = new Set<TakeawayOrderStatus>(['cancelled', 'rejected']);

export function getOrderProgressSteps(serviceType?: string): OrderProgressStep[] {
  if (serviceType === 'delivery') {
    return [
      { keys: ['pending'], label: 'Placed', shortLabel: 'Placed' },
      { keys: ['accepted', 'confirmed'], label: 'Confirmed', shortLabel: 'Confirmed' },
      { keys: ['preparing'], label: 'Preparing', shortLabel: 'Prep' },
      { keys: ['ready', 'ready_for_pickup'], label: 'Ready', shortLabel: 'Ready' },
      { keys: ['picked_up', 'out_for_delivery'], label: 'On the way', shortLabel: 'En route' },
      { keys: ['delivered', 'completed'], label: 'Delivered', shortLabel: 'Done' },
    ];
  }

  if (serviceType === 'dine_in') {
    return [
      { keys: ['pending'], label: 'Placed', shortLabel: 'Placed' },
      { keys: ['accepted', 'confirmed'], label: 'Confirmed', shortLabel: 'Confirmed' },
      { keys: ['preparing'], label: 'Preparing', shortLabel: 'Prep' },
      { keys: ['ready', 'ready_for_pickup'], label: 'Ready', shortLabel: 'Ready' },
      { keys: ['picked_up', 'delivered', 'completed'], label: 'Served', shortLabel: 'Served' },
    ];
  }

  return [
    { keys: ['pending'], label: 'Placed', shortLabel: 'Placed' },
    { keys: ['accepted', 'confirmed'], label: 'Confirmed', shortLabel: 'Confirmed' },
    { keys: ['preparing'], label: 'Preparing', shortLabel: 'Prep' },
    { keys: ['ready', 'ready_for_pickup'], label: 'Ready', shortLabel: 'Ready' },
    { keys: ['picked_up', 'delivered', 'completed'], label: 'Picked up', shortLabel: 'Done' },
  ];
}

export function orderProgressStepIndex(
  status: TakeawayOrderStatus,
  steps: OrderProgressStep[],
): number {
  const idx = steps.findIndex((step) => step.keys.includes(status));
  return idx >= 0 ? idx : 0;
}

export function isTerminalOrderStatus(status: TakeawayOrderStatus): boolean {
  return DELIVERED_STATUSES.has(status) || CANCELLED_STATUSES.has(status);
}

export function filterOrdersByTab(orders: TakeawayOrder[], tab: OrderHistoryTab): TakeawayOrder[] {
  if (tab === 'all') return orders;
  if (tab === 'active') {
    return orders.filter((order) => ACTIVE_STATUSES.has(order.status));
  }
  if (tab === 'delivered') {
    return orders.filter((order) => DELIVERED_STATUSES.has(order.status));
  }
  return orders.filter((order) => CANCELLED_STATUSES.has(order.status));
}

export function countOrdersByTab(orders: TakeawayOrder[]): Record<OrderHistoryTab, number> {
  return {
    all: orders.length,
    active: filterOrdersByTab(orders, 'active').length,
    delivered: filterOrdersByTab(orders, 'delivered').length,
    cancelled: filterOrdersByTab(orders, 'cancelled').length,
  };
}

function itemImage(item: TakeawayOrderItem): string | null {
  const image = item.menu_item_image?.trim();
  return image ? resolveMediaUrl(image) : null;
}

export function getPrimaryOrderItem(order: TakeawayOrder): TakeawayOrderItem | null {
  if (!order.items.length) return null;

  const withImages = order.items.filter((item) => itemImage(item));
  if (withImages.length) {
    return [...withImages].sort((a, b) => b.quantity - a.quantity)[0];
  }

  return [...order.items].sort((a, b) => b.quantity - a.quantity)[0];
}

export function getPrimaryOrderImage(order: TakeawayOrder): string | null {
  const primaryItem = getPrimaryOrderItem(order);
  if (primaryItem) {
    const image = itemImage(primaryItem);
    if (image) return image;
  }

  const restaurantLogo = order.restaurant_logo?.trim();
  return restaurantLogo ? resolveMediaUrl(restaurantLogo) : null;
}

export function getExtraItemCount(order: TakeawayOrder): number {
  return Math.max(order.items.length - 1, 0);
}

export function formatItemsSummary(order: TakeawayOrder): string {
  return order.items.map((item) => `${item.quantity}× ${item.menu_item_name}`).join(', ');
}

/** Primary card title: up to 2 item lines, then "+N more" when needed. */
export function formatOrderItemsHeading(order: TakeawayOrder): string {
  if (!order.items.length) {
    return order.restaurant_name || 'Order';
  }

  const parts = order.items
    .slice(0, 2)
    .map((item) => `${item.quantity}x ${item.menu_item_name}`);

  if (order.items.length > 2) {
    parts.push(`+${order.items.length - 2} more`);
  }

  return parts.join(', ');
}

export const ORDER_HISTORY_TABS: { id: OrderHistoryTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];
