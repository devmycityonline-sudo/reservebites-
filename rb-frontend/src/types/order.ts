export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'ready_for_pickup'
  | 'picked_up'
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
  variant_name: string;
  quantity: number;
  unit_price: string;
  selected_addons: { id?: number; name: string; price: string }[];
  addons_total: string;
  item_total: string;
  special_instructions: string;
}

export interface TakeawayOrder {
  id: number;
  order_number: string;
  restaurant: number;
  restaurant_name: string;
  branch: number;
  branch_name: string;
  service_type: OrderType;
  status: TakeawayOrderStatus;
  subtotal: string;
  tax_amount: string;
  discount_amount: string;
  total_amount: string;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  special_instructions: string;
  cancelled_reason: string;
  rejection_reason?: string;
  scheduled_pickup_time: string | null;
  estimated_ready_at: string | null;
  estimated_ready_time?: string | null;
  picked_up_at: string | null;
  cancelled_at: string | null;
  version: number;
  customer_name: string;
  customer_phone: string | null;
  order_source?: 'app' | 'kiosk' | 'pos' | 'staff';
  token_number?: number | null;
  table_number?: string;
  kiosk_name?: string | null;
  items: TakeawayOrderItem[];
  status_logs?: OrderStatusLog[];
  created_at: string;
  updated_at: string;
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
  cancelled_reason?: string;
  rejection_reason?: string;
}

export interface OrderTrackData {
  order_number: string;
  status: TakeawayOrderStatus;
  estimated_ready_time: string | null;
  scheduled_pickup_time: string | null;
  pickup_instructions: string;
  branch_name: string;
  branch_address: string;
  rejection_reason?: string;
  cancelled_reason?: string;
  updated_at: string;
}

export interface UnavailableItemError {
  menu_item_id: number;
  message: string;
}

export type Order = TakeawayOrder;
export type OrderItem = TakeawayOrderItem;
