import type { TakeawayOrderStatus } from '@/types/order';

export type TakeawayQueueColumnKey = 'pending' | 'accepted' | 'preparing' | 'ready';

export type TakeawayQueueColumn = {
  key: TakeawayQueueColumnKey;
  title: string;
  hint: string;
  tone: string;
  nextStatus?: TakeawayOrderStatus;
  actionLabel?: string;
};

/** Shared takeaway queue columns — keep owner and staff panels in sync. */
export const TAKEAWAY_QUEUE_COLUMNS: TakeawayQueueColumn[] = [
  {
    key: 'pending',
    title: 'Pending',
    hint: 'Awaiting acceptance',
    tone: 'bg-slate-50 text-slate-700 border-slate-100',
    nextStatus: 'accepted',
    actionLabel: 'Accept',
  },
  {
    key: 'accepted',
    title: 'Accepted',
    hint: 'Ready to start prep',
    tone: 'bg-sky-50 text-sky-700 border-sky-100',
    nextStatus: 'preparing',
    actionLabel: 'Start Prep',
  },
  {
    key: 'preparing',
    title: 'Preparing',
    hint: 'Kitchen is working on it',
    tone: 'bg-orange-50 text-orange-700 border-orange-100',
    nextStatus: 'ready',
    actionLabel: 'Mark Ready',
  },
  {
    key: 'ready',
    title: 'Ready',
    hint: 'Waiting for guest pickup',
    tone: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    nextStatus: 'picked_up',
    actionLabel: 'Picked Up',
  },
];

export function takeawayColumnKeyForStatus(status: TakeawayOrderStatus): TakeawayQueueColumnKey | null {
  if (status === 'pending') return 'pending';
  if (status === 'accepted' || status === 'confirmed') return 'accepted';
  if (status === 'preparing') return 'preparing';
  if (status === 'ready' || status === 'ready_for_pickup') return 'ready';
  return null;
}

export function getTakeawayQueueAction(
  status: TakeawayOrderStatus,
): { nextStatus: TakeawayOrderStatus; actionLabel: string } | null {
  const column = TAKEAWAY_QUEUE_COLUMNS.find((entry) => entry.key === takeawayColumnKeyForStatus(status));
  if (!column?.nextStatus || !column.actionLabel) return null;
  return { nextStatus: column.nextStatus, actionLabel: column.actionLabel };
}

export type TakeawayOrderSourceBadge = {
  label: string;
  className: string;
};

export function getTakeawayOrderSourceBadge(order: {
  order_source?: string;
  token_number?: number | null;
}): TakeawayOrderSourceBadge | null {
  const source = order.order_source ?? 'app';
  if (source === 'pos') {
    return {
      label: order.token_number ? `POS #${order.token_number}` : 'POS',
      className: 'bg-blue-50 text-blue-700',
    };
  }
  if (source === 'kiosk') {
    return {
      label: order.token_number ? `Kiosk #${order.token_number}` : 'Kiosk',
      className: 'bg-violet-50 text-violet-700',
    };
  }
  if (source === 'app' || source === 'staff') {
    return {
      label: order.token_number ? `Online #${order.token_number}` : 'Online',
      className: 'bg-emerald-50 text-emerald-700',
    };
  }
  return null;
}

export function getTakeawayCustomerLabel(order: {
  order_source?: string;
  service_type?: string;
  customer_name?: string;
  kiosk_name?: string | null;
}): string {
  const name = (order.customer_name ?? '').trim();
  if (order.order_source === 'kiosk') {
    return order.kiosk_name || 'Kiosk Guest';
  }
  if (order.order_source === 'pos') {
    if (order.service_type === 'delivery') {
      return name || 'Delivery Guest';
    }
    return name || 'Walk-in';
  }
  if (!name) {
    return 'Guest';
  }
  return name;
}
