import type { OrderStatus } from '@/types/customer';
import type { TakeawayOrderStatus } from '@/types/order';

type StatusMeta = { label: string; className: string };

export const orderStatusMap: Record<string, StatusMeta> = {
  pending: { label: 'Pending', className: 'bg-yellow-500/15 text-yellow-700 border-yellow-200' },
  accepted: { label: 'Confirmed', className: 'bg-blue-500/15 text-blue-700 border-blue-200' },
  confirmed: { label: 'Confirmed', className: 'bg-blue-500/15 text-blue-700 border-blue-200' },
  preparing: { label: 'Preparing', className: 'bg-orange-500/15 text-orange-700 border-orange-200' },
  ready: { label: 'Ready', className: 'bg-emerald-500/15 text-emerald-700 border-emerald-200' },
  ready_for_pickup: { label: 'Ready', className: 'bg-emerald-500/15 text-emerald-700 border-emerald-200' },
  picked_up: { label: 'Picked Up', className: 'bg-purple-500/15 text-purple-700 border-purple-200' },
  out_for_delivery: { label: 'Out for Delivery', className: 'bg-purple-500/15 text-purple-700 border-purple-200' },
  delivered: { label: 'Delivered', className: 'bg-green-500/15 text-green-700 border-green-200' },
  completed: { label: 'Delivered', className: 'bg-green-500/15 text-green-700 border-green-200' },
  cancelled: { label: 'Cancelled', className: 'bg-red-500/15 text-red-700 border-red-200' },
  rejected: { label: 'Rejected', className: 'bg-red-500/15 text-red-700 border-red-200' },
};

export function getOrderStatusDisplay(status: OrderStatus | TakeawayOrderStatus): StatusMeta {
  return orderStatusMap[status] ?? {
    label: status.replace(/_/g, ' '),
    className: 'bg-muted text-muted-foreground',
  };
}

export const deliveryTimelineSteps = [
  { keys: ['pending'], label: 'Order Placed' },
  { keys: ['confirmed', 'accepted'], label: 'Confirmed' },
  { keys: ['preparing'], label: 'Preparing' },
  { keys: ['ready', 'ready_for_pickup'], label: 'Ready' },
  { keys: ['picked_up'], label: 'Picked Up' },
  { keys: ['out_for_delivery'], label: 'Out for Delivery' },
  { keys: ['delivered', 'completed'], label: 'Delivered' },
] as const;

export function timelineStepIndex(status: string, steps = deliveryTimelineSteps): number {
  const idx = steps.findIndex((step) => step.keys.includes(status as never));
  return idx >= 0 ? idx : 0;
}

export function timestampForStep(
  stepKeys: readonly string[],
  statusLogs: { old_status: string; new_status: string; changed_at: string }[] | undefined,
): string | null {
  if (!statusLogs?.length) return null;
  for (const log of statusLogs) {
    if (stepKeys.includes(log.new_status)) return log.changed_at;
  }
  return null;
}

export function canCustomerCancel(status: string): boolean {
  return status === 'pending';
}
