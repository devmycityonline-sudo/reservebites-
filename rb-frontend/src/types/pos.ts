export type PosOrderType = 'dine_in' | 'takeaway' | 'delivery' | 'drive_through';

/** Counter orders skip table floor and start a draft session immediately. */
export const POS_COUNTER_ORDER_TYPES: PosOrderType[] = ['takeaway', 'delivery'];

/** Order types that open a draft session on tab select (excludes drive-through queue). */
export const POS_AUTO_DRAFT_ORDER_TYPES: PosOrderType[] = ['takeaway', 'delivery'];

/** Operational phase of the active POS session (UI state machine). */
export type PosSessionPhase =
  | 'idle'           // No session — pick table or start takeaway
  | 'draft'          // Building cart, not sent to kitchen
  | 'kitchen'        // Sent to kitchen — KDS active
  | 'billing'        // Bill generated — payment enabled
  | 'paid';          // Payment complete — close & release

export type PosPaymentMethod = 'cash' | 'card' | 'upi' | 'split';

export type PosBillPaymentMethod = 'cash' | 'card' | 'upi' | 'wallet';

export interface PosDeliveryCustomer {
  name: string;
  phone: string;
  address: string;
  city: string;
}

export interface PosVehicleInfo {
  number: string;
  color: string;
  type: string;
}

export interface CreatePosOrderPayload {
  branch_id: number;
  service_type: PosOrderType;
  items: {
    menu_item_id: number;
    variant_id?: number | null;
    addon_ids?: number[];
    quantity: number;
    special_instructions?: string;
  }[];
  table_id?: number | null;
  table_number?: string;
  guest_count?: number;
  special_instructions?: string;
  idempotency_key: string;
  payment_method?: 'cash' | 'card' | 'upi' | 'online';
  customer_name?: string;
  customer_phone?: string;
  delivery_address_text?: string;
  delivery_city?: string;
  delivery_area?: string;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
  vehicle_number?: string;
  vehicle_type?: string;
  vehicle_color?: string;
  pickup_slot?: string;
  pickup_minutes?: number;
  hold_on_create?: boolean;
  offer_code?: string;
}

export interface PosHeldOrder {
  id: number;
  order_number: string;
  service_type: PosOrderType;
  table_number: string;
  token_number: number | null;
  customer_vehicle_number: string;
  delivery_instructions: string;
  item_count: number;
  total_amount: string;
  held_at: string | null;
  customer_ref: string;
}

export interface PosBill {
  id: number;
  order_id: number;
  subtotal: string;
  service_charge_percent: string;
  service_charge_amount: string;
  gst_percent: string;
  gst_amount: string;
  gst_mode: 'intra_state' | 'inter_state';
  cgst_percent: string;
  cgst_amount: string;
  sgst_percent: string;
  sgst_amount: string;
  igst_percent: string;
  igst_amount: string;
  discount_amount: string;
  discount_type?: '' | 'percent' | 'flat';
  discount_value?: string;
  discount_reason?: string;
  delivery_fee: string;
  platform_fee: string;
  total: string;
  amount_paid?: string;
  balance_due?: string;
  status: 'unpaid' | 'paid' | 'cancelled' | 'voided';
  paid_at?: string | null;
  created_at: string;
}

export interface BillPayment {
  id: number;
  bill_id: number;
  order_id: number;
  amount: string;
  method: PosBillPaymentMethod;
  reference_number: string;
  recorded_at: string;
  recorded_by: number | null;
  recorded_by_name: string;
}

export interface BillPaymentSummary {
  total_paid: string;
  balance_due: string;
  is_fully_paid: boolean;
  change_due: string;
}

export interface BillPaymentsResponse {
  payments: BillPayment[];
  summary: BillPaymentSummary;
  bill: PosBill;
}

export interface SplitBillAllocation {
  order_item_id: number;
  quantity_allocated: number;
  menu_item_name: string;
  variant_name: string;
  unit_price: string;
  line_total: string;
}

export interface SplitBill {
  id: number;
  parent_order_id: number;
  split_index: number;
  label: string;
  item_allocations: SplitBillAllocation[];
  subtotal: string;
  service_charge_amount: string;
  gst_amount: string;
  delivery_fee: string;
  discount_amount: string;
  total: string;
  amount_paid: string;
  balance_due: string;
  status: 'unpaid' | 'paid' | 'cancelled';
  paid_at: string | null;
  created_at: string;
  payments?: SplitBillPayment[];
}

export interface SplitBillPayment {
  id: number;
  split_bill_id: number;
  amount: string;
  method: PosBillPaymentMethod;
  reference_number: string;
  recorded_at: string;
  recorded_by: number | null;
  recorded_by_name: string;
}

export interface SplitBillsResponse {
  splits: SplitBill[];
  summary: {
    total_splits: number;
    total_paid: string;
    total_outstanding: string;
    all_paid: boolean;
    stale_after_amend: boolean;
  };
  is_split: boolean;
}

export type AmendOrderPayload = {
  add_items?: {
    menu_item_id: number;
    variant_id?: number | null;
    addon_ids?: number[];
    quantity: number;
  }[];
  remove_items?: { order_item_id: number; quantity: number }[];
  note?: string;
};

export type AmendOrderResponse = {
  order: import('@/types/order').TakeawayOrder;
  amendment: import('@/types/order').OrderAmendment;
  amend_kot_items: import('@/lib/posAmend').AmendKotItems;
  amend_number: number;
  bill_voided: boolean;
};

export const POS_ORDER_TYPE_META: Record<
  PosOrderType,
  { label: string; color: string; bg: string; border: string }
> = {
  dine_in: {
    label: 'Dine In',
    color: 'text-[#FF5722]',
    bg: 'bg-[#FF5722]',
    border: 'border-[#FF5722]',
  },
  takeaway: {
    label: 'Takeaway',
    color: 'text-[#E64A19]',
    bg: 'bg-[#FF7043]',
    border: 'border-[#FF7043]',
  },
  drive_through: {
    label: 'Drive-Thru',
    color: 'text-[#BF360C]',
    bg: 'bg-[#FF5722]',
    border: 'border-[#FF5722]',
  },
  delivery: {
    label: 'Delivery',
    color: 'text-[#D84315]',
    bg: 'bg-[#FF8A65]',
    border: 'border-[#FF8A65]',
  },
};

export const POS_PHASE_LABEL: Record<PosSessionPhase, string> = {
  idle: 'No active order',
  draft: 'Draft',
  kitchen: 'In Kitchen',
  billing: 'Billing',
  paid: 'Paid',
};
