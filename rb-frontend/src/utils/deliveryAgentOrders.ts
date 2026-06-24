import {
  differenceInMinutes,
  eachDayOfInterval,
  format,
  isSameDay,
  isToday,
  isWithinInterval,
  startOfDay,
  subDays,
} from 'date-fns';

import type { DeliveryOrder } from '@/types/customer';

export type WindowKey = 'today' | 'week' | 'month';

export const COMPLETED_STATUSES = ['delivered', 'completed'];
export const CANCELLED_STATUSES = ['cancelled'];

export function getOrderTimestamp(order: DeliveryOrder): Date {
  const raw = order.delivered_at || order.assigned_at || order.created_at;
  return new Date(raw);
}

export function isInWindow(order: DeliveryOrder, windowKey: WindowKey): boolean {
  const date = getOrderTimestamp(order);
  const now = new Date();
  if (windowKey === 'today') return isToday(date);
  if (windowKey === 'week') {
    return isWithinInterval(date, { start: startOfDay(subDays(now, 6)), end: now });
  }
  return isWithinInterval(date, { start: startOfDay(subDays(now, 29)), end: now });
}

export function filterHistoryOrders(orders: DeliveryOrder[], windowKey: WindowKey) {
  return orders
    .filter((o) => [...COMPLETED_STATUSES, ...CANCELLED_STATUSES].includes(o.status))
    .filter((o) => isInWindow(o, windowKey))
    .sort((a, b) => getOrderTimestamp(b).getTime() - getOrderTimestamp(a).getTime());
}

export function filterCompletedOrders(orders: DeliveryOrder[], windowKey: WindowKey) {
  return orders
    .filter((o) => COMPLETED_STATUSES.includes(o.status))
    .filter((o) => isInWindow(o, windowKey));
}

export function parseAmount(value: string | number | null | undefined): number {
  const n = parseFloat(String(value ?? '0'));
  return Number.isFinite(n) ? n : 0;
}

export function orderEarnings(order: DeliveryOrder): number {
  return parseAmount(order.delivery_fee);
}

export function deliveryDurationMinutes(order: DeliveryOrder): number | null {
  if (!order.assigned_at || !order.delivered_at) return null;
  return Math.max(differenceInMinutes(new Date(order.delivered_at), new Date(order.assigned_at)), 0);
}

export function statusLabel(status: string): string {
  if (COMPLETED_STATUSES.includes(status)) return 'Delivered';
  if (CANCELLED_STATUSES.includes(status)) return 'Cancelled';
  return status.replace(/_/g, ' ');
}

export function computeEarningsStats(orders: DeliveryOrder[], windowKey: WindowKey) {
  const completed = filterCompletedOrders(orders, windowKey);
  const ordersDone = completed.length;
  const totalEarned = completed.reduce((sum, o) => sum + orderEarnings(o), 0);
  const avg = ordersDone ? Math.round(totalEarned / ordersDone) : 0;
  return { ordersDone, totalEarned, tips: 0, avg };
}

export function earningsChartData(orders: DeliveryOrder[], windowKey: WindowKey) {
  const completed = filterCompletedOrders(orders, windowKey);
  const now = new Date();

  if (windowKey === 'today') {
    const slots = [
      { label: 'Morning', start: 6, end: 12 },
      { label: 'Afternoon', start: 12, end: 17 },
      { label: 'Evening', start: 17, end: 21 },
      { label: 'Night', start: 21, end: 24 },
    ];
    return slots.map((slot) => ({
      label: slot.label,
      value: completed
        .filter((o) => {
          const hour = getOrderTimestamp(o).getHours();
          return hour >= slot.start && hour < slot.end;
        })
        .reduce((sum, o) => sum + orderEarnings(o), 0),
    }));
  }

  if (windowKey === 'week') {
    const days = eachDayOfInterval({ start: subDays(now, 6), end: now });
    return days.map((day) => ({
      label: format(day, 'EEE'),
      value: completed
        .filter((o) => isSameDay(getOrderTimestamp(o), day))
        .reduce((sum, o) => sum + orderEarnings(o), 0),
    }));
  }

  return [3, 2, 1, 0].map((weeksAgo) => {
    const end = subDays(now, weeksAgo * 7);
    const start = subDays(end, 6);
    return {
      label: `W${4 - weeksAgo}`,
      value: completed
        .filter((o) => {
          const date = getOrderTimestamp(o);
          return isWithinInterval(date, { start: startOfDay(start), end });
        })
        .reduce((sum, o) => sum + orderEarnings(o), 0),
    };
  });
}

export function formatVehicleType(value?: string | null) {
  if (!value) return '—';
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ');
}
