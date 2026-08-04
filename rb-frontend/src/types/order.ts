export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'ready_for_pickup'
  | 'picked_up'
  | 'out_for_delivery'
  | 'delivered'
  | 'completed'
  | 'cancelled'
  | 'rejected';

export type OrderType = 'takeaway' | 'delivery' | 'dine_in' | 'drive_through';
export type PaymentMethod = 'cash' | 'card' | 'upi' | 'online';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type TakeawayOrderStatus = OrderStatus;

export interface OrderStatusLog {
  old_status: string;
  new_status: string;
  changed_at: string;
}

export interface TakeawayOrderItem {
  id: number;
  menu_item: number | null;
  variant: number | null;
  menu_item_name: string;
  menu_item_image?: string | null;
  variant_name: string;
  quantity: number;
  unit_price: string;
  selected_addons: { id?: number; name: string; price: string }[];
  addons_total: string;
  item_total: string;
  special_instructions: string;
  kitchen_status?: KitchenItemStatus;
  item_status?: 'active' | 'cancelled';
  is_combo?: boolean;
  component_sub_lines?: { name: string; quantity: number; variant_name?: string }[];
  hsn_sac_code?: string;
  tax_category_name?: string;
  taxable_value?: string;
  cgst_percent?: string;
  sgst_percent?: string;
  igst_percent?: string;
  cess_percent?: string;
  cgst_amount?: string;
  sgst_amount?: string;
  igst_amount?: string;
  cess_amount?: string;
  tax_amount?: string;
}

export type KitchenItemStatus = 'pending' | 'preparing' | 'ready' | 'served';

export type KdsAgeingTier = 'new' | 'on_track' | 'warning' | 'critical';

export interface UpdateKdsItemStatusPayload {
  kitchen_status: Exclude<KitchenItemStatus, 'pending'>;
  table_number: string;
}

export interface UpdateKdsItemStatusResponse {
  updated_count: number;
  kitchen_status: KitchenItemStatus;
  menu_item_id: number;
  variant_id: number | null;
  table_number: string;
}

export interface TakeawayOrder {
  id: number;
  order_number: string;
  restaurant: number;
  restaurant_name: string;
  restaurant_logo?: string | null;
  branch: number;
  branch_name: string;
  branch_address?: string;
  service_type: OrderType;
  status: TakeawayOrderStatus;
  subtotal: string;
  tax_amount: string;
  taxable_value?: string;
  cgst_amount?: string;
  sgst_amount?: string;
  igst_amount?: string;
  cess_amount?: string;
  is_inter_state_tax?: boolean;
  invoice_number?: string;
  restaurant_gstin_snapshot?: string;
  platform_gstin_snapshot?: string;
  restaurant_taxable_value?: string;
  restaurant_cgst_amount?: string;
  restaurant_sgst_amount?: string;
  restaurant_igst_amount?: string;
  restaurant_cess_amount?: string;
  restaurant_tax_amount?: string;
  platform_taxable_value?: string;
  platform_cgst_amount?: string;
  platform_sgst_amount?: string;
  platform_igst_amount?: string;
  platform_cess_amount?: string;
  platform_tax_amount?: string;
  packaging_fee?: string;
  platform_fee?: string;
  discount_amount: string;
  offer_code?: string;
  loyalty_points_redeemed?: number;
  loyalty_discount_amount?: string;
  estimated_loyalty_points?: number;
  delivery_fee?: string;
  total_amount: string;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  special_instructions: string;
  delivery_instructions?: string;
  delivery_address_label?: string;
  delivery_address_text?: string;
  delivery_agent_name?: string;
  delivery_agent_phone?: string;
  delivery_agent_vehicle?: string;
  estimated_delivery_minutes?: number | null;
  cancelled_reason: string;
  rejection_reason?: string;
  scheduled_pickup_time: string | null;
  estimated_ready_at: string | null;
  estimated_ready_time?: string | null;
  picked_up_at: string | null;
  delivered_at?: string | null;
  assigned_at?: string | null;
  cancelled_at: string | null;
  version: number;
  customer_name: string;
  customer_phone: string | null;
  order_source?: 'app' | 'kiosk' | 'pos' | 'staff';
  token_number?: number | null;
  table_number?: string;
  number_of_guests?: number | null;
  kiosk_name?: string | null;
  customer_vehicle_type?: string;
  customer_vehicle_number?: string;
  customer_vehicle_color?: string;
  customer_vehicle_nickname?: string;
  pickup_slot?: string | null;
  pickup_minutes?: number | null;
  platform_fee?: string;
  queue_position?: number | null;
  queue_status?: string;
  arrived?: boolean;
  arrived_at?: string | null;
  items: TakeawayOrderItem[];
  status_logs?: OrderStatusLog[];
  amendments?: OrderAmendment[];
  is_split?: boolean;

  has_review?: boolean;
  review_rating?: number | null;

  is_held?: boolean;
  held_at?: string | null;
  split_stale_after_amend?: boolean;
  created_at: string;
  updated_at: string;
}

export type KdsQueueOrder = TakeawayOrder & {
  elapsed_seconds?: number | null;
  prep_minutes?: number | null;
  accepted_at?: string | null;
  ageing_tier?: KdsAgeingTier;
  is_overdue?: boolean;
};

export interface OrderAmendment {
  id: number;
  amend_number: number;
  added_items: Record<string, unknown>[];
  removed_items: Record<string, unknown>[];
  note: string;
  amended_by: number | null;
  amended_by_name: string;
  amended_at: string;
  added_count: number;
  removed_count: number;
}

export interface TakeawaySettings {
  is_enabled: boolean;
  accepts_scheduled: boolean;
  advance_order_hours: number;
  min_pickup_gap_minutes: number;
  max_active_orders: number | null;
  auto_accept: boolean;
  avg_prep_time_minutes: number;
  pickup_instructions: string | null;
  created_at?: string;
  estimated_loyalty_points?: number;
  updated_at?: string;
}

export interface TakeawayOrderItemInput {
  menu_item_id: number;
  variant_id?: number | null;
  addon_ids?: number[];
  quantity: number;
}

export interface CreateTakeawayOrderPayload {
  branch_id: number;
  items: TakeawayOrderItemInput[];
  special_instructions?: string;
  idempotency_key: string;
  scheduled_pickup_time?: string | null;
  payment_method?: PaymentMethod;
  offer_code?: string;
}

export interface TakeawayOrderListResponse {
  results: TakeawayOrder[];
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface OwnerTakeawayOrdersResponse extends TakeawayOrderListResponse {
  meta: {
    total_orders: number;
    total_revenue: string;
    avg_order_value: string;
    /** Present when filtering to today's IST calendar day. */
    older_open_count?: number;
  };
}

export interface TakeawayOrderListFilters {
  status?: string;
  search?: string;
  date?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
  pickup_queue?: boolean;
}

export interface UpdateTakeawayStatusPayload {
  status: TakeawayOrderStatus;
  version: number;
  prep_minutes?: number;
  cancelled_reason?: string;
  rejection_reason?: string;
}

export interface OrderTrackData {
  id: number;
  order_number: string;
  service_type?: string;
  status: TakeawayOrderStatus;
  payment_status?: string;
  payment_method?: string;
  subtotal?: string;
  discount_amount?: string;
  delivery_fee?: string;
  packaging_fee?: string;
  platform_fee?: string;
  tax_amount?: string;
  cgst_amount?: string;
  sgst_amount?: string;
  igst_amount?: string;
  cess_amount?: string;
  is_inter_state_tax?: boolean;
  invoice_number?: string;
  restaurant_gstin_snapshot?: string;
  platform_gstin_snapshot?: string;
  restaurant_cgst_amount?: string;
  restaurant_sgst_amount?: string;
  restaurant_igst_amount?: string;
  restaurant_tax_amount?: string;
  platform_cgst_amount?: string;
  platform_sgst_amount?: string;
  platform_igst_amount?: string;
  platform_tax_amount?: string;
  total_amount?: string;
  delivery_instructions?: string;
  estimated_delivery_minutes?: number | null;
  estimated_ready_time: string | null;
  scheduled_pickup_time: string | null;
  pickup_slot?: string;
  pickup_minutes?: number | null;
  customer_vehicle_type?: string;
  customer_vehicle_number?: string;
  customer_vehicle_color?: string;
  customer_vehicle_nickname?: string;
  pickup_instructions: string;
  preparation_note?: string;
  queue_position?: number | null;
  queue_status?: string;
  orders_ahead?: number;
  estimated_wait_minutes?: number;
  arrived?: boolean;
  restaurant_name?: string;
  restaurant_logo?: string | null;
  delivery_address_text?: string;
  delivery_agent_name?: string;
  delivery_agent_phone?: string;
  delivery_agent_vehicle?: string;
  items?: TakeawayOrderItem[];
  status_logs?: Array<{
    old_status: string;
    new_status: string;
    changed_at: string;
  }>;
  branch_name: string;
  branch_address: string;
  table_number?: string;
  table_qr_token?: string | null;
  rejection_reason?: string;
  cancelled_reason?: string;
  created_at?: string;
  updated_at: string;
}

export interface UnavailableItemError {
  menu_item_id: number;
  message: string;
}

export type Order = TakeawayOrder;
export type OrderItem = TakeawayOrderItem;
