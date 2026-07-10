import type { TakeawayOrderStatus } from '@/types/order';

export const AMENDABLE_ORDER_STATUSES: TakeawayOrderStatus[] = [
  'pending',
  'accepted',
  'confirmed',
  'preparing',
  'ready',
  'ready_for_pickup',
];

export function isOrderAmendable(status: string | undefined): boolean {
  if (!status) return false;
  return AMENDABLE_ORDER_STATUSES.includes(status as TakeawayOrderStatus);
}

export type AmendKotItems = {
  added: AmendKotLine[];
  removed: AmendKotLine[];
};

import type { KotComponentSubLine } from '@/lib/kotComboLines';

export type AmendKotComponentSubLine = KotComponentSubLine;

export type AmendKotLine = {
  menu_item_name: string;
  variant_name?: string;
  quantity: number;
  unit_price?: string;
  addons_total?: string;
  item_total?: string;
  selected_addons?: { name: string; price?: string }[];
  special_instructions?: string;
  is_combo?: boolean;
  component_sub_lines?: AmendKotComponentSubLine[];
};

export type StagedAmendRemove = {
  order_item_id: number;
  quantity: number;
  name: string;
  maxQuantity: number;
};
