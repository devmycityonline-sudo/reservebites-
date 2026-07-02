import type { OrderAmendment } from '@/types/order';
import type { TakeawayOrder } from '@/types/order';
import type { PosBill, PosSessionPhase } from '@/types/pos';

export type PosOrderDetail = TakeawayOrder & {
  amendments?: OrderAmendment[];
  is_split?: boolean;
  split_stale_after_amend?: boolean;
  active_bill?: PosBill | null;
};

export function resolvePosResumePhase(
  order: Pick<TakeawayOrder, 'payment_status'>,
  bill: PosBill | null | undefined,
): PosSessionPhase {
  if (order.payment_status === 'paid' || bill?.status === 'paid') {
    return 'paid';
  }
  if (bill?.status === 'unpaid') {
    return 'billing';
  }
  return 'kitchen';
}

export function parseDeliveryCustomerFromOrder(order: TakeawayOrder): {
  name: string;
  phone: string;
  address: string;
} {
  const lines = (order.delivery_instructions || '').split('\n');
  const read = (prefix: string) =>
    lines
      .find((line) => line.startsWith(`${prefix}:`))
      ?.slice(prefix.length + 1)
      .trim() ?? '';
  return {
    name: read('Customer'),
    phone: read('Phone'),
    address: read('Address'),
  };
}
