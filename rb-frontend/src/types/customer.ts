// ── Restaurant ────────────────────────────────────────────────────────────

export interface PublicBranch {
  id: number;
  name: string;
  city: string;
  address: string;
  address_line1: string;
  phone: string;
  google_maps_link: string;
  operating_hours: Record<string, { is_open: boolean; open: string; close: string }>;
  is_active: boolean;
  is_primary: boolean;
  is_open_now: boolean;
  /** Public walk-in entrance token (printed QR / Direct Queue). */
  walkin_qr_token?: string;
}

export interface RestaurantCard {
  id: number;
  name: string;
  slug: string;
  logo: string | null;
  banner: string | null;
  cover_image?: string | null;
  cuisine_types: string[];
  service_types: string[];
  price_range: 'budget' | 'mid' | 'premium' | '';
  avg_cost_for_two: number | null;
  city: string;
  locality: string;
  branch_id: number;
  branch_name: string;
  branch_city: string;
  branch_address: string;
  accepts_takeaway?: boolean;
  primary_branch: Pick<PublicBranch, 'id' | 'name' | 'city' | 'address'> | null;
  branch_count?: number;
  is_open_now: boolean;
  is_temporarily_closed?: boolean;
  temporarily_closed_until?: string | null;
  avg_rating: number | null;
  review_count?: number;
  offer_badge?: string | null;
  is_premium_listing?: boolean;
  premium_badge?: string | null;
  /** Present when API sends outlet classification — do not invent client-side. */
  outlet_type?: 'pure_veg' | 'non_veg' | 'both' | '' | null;
  /** true/false when known; omit/null when unknown (no badge). */
  pure_veg?: boolean | null;
  /** Real ETA minutes when API provides it — never fake on the client. */
  estimated_delivery_minutes?: number | null;
  delivery_time_minutes?: number | null;
  /** Branch pin — used for client-side distance when user coords exist. */
  branch_latitude?: number | null;
  branch_longitude?: number | null;
  /** Present when listing API receives customer lat/lng — do not invent. */
  distance_km?: number | null;
  /** Restaurant signup time — used for "New" vs "No ratings yet" on cards. */
  created_at?: string | null;
}

export interface RestaurantDetail extends Omit<RestaurantCard, 'branch_id' | 'branch_name' | 'branch_city' | 'branch_address'> {
  description: string;
  address_line1: string;
  operating_hours: Record<string, { is_open: boolean; open: string; close: string }>;
  seating_capacity: number | null;
  seating_type: string;
  delivery_radius_km: number | null;
  delivery_type: string;
  restaurant_gallery: string[];
  food_gallery: string[];
  menu_gallery: string[];
  branches: PublicBranch[];
}

export interface PublicRestaurantReview {
  id: number;
  rating: number;
  comment: string;
  customer_name: string;
  created_at: string;
  owner_reply?: string;
  owner_replied_at?: string;
}

export interface PaginatedPublicRestaurantReviews {
  results: PublicRestaurantReview[];
  avg_rating: number | null;
  review_count: number;
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

// ── Menu ─────────────────────────────────────────────────────────────────

export interface AddOnOption {
  id: number;
  name: string;
  price: string;
}

export interface AddOnGroup {
  id: number;
  name: string;
  is_required: boolean;
  min_select: number;
  max_select: number;
  options: AddOnOption[];
}

export interface MenuItemVariant {
  id: number;
  name: string;
  price: string;
  is_default: boolean;
}

export type FoodType = 'veg' | 'non_veg' | 'egg' | 'jain' | 'vegan';

export type MenuItemType = 'standard' | 'combo';

export type MenuComboComponent = {
  id?: number;
  component_item: number;
  component_name: string;
  quantity: number;
  variant?: number | null;
  variant_name?: string;
  unit_price?: string;
  line_total?: string;
  sort_order?: number;
};

export interface APIMenuItem {
  id: number;
  name: string;
  slug: string;
  description: string;
  image: string;
  food_type: FoodType;
  item_type?: MenuItemType;
  base_price: string;
  discount_percent: string;
  discounted_price: string;
  is_available: boolean;
  is_featured: boolean;
  prep_time_minutes: number | null;
  calories: number | null;
  tags: string[];
  variants: MenuItemVariant[];
  addon_groups: AddOnGroup[];
  combo_components?: MenuComboComponent[];
}

export interface MenuCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  image: string;
  sort_order: number;
  items: APIMenuItem[];
}

// ── Cart ─────────────────────────────────────────────────────────────────

export interface CartItemAPI {
  id: number;
  menu_item: number;
  menu_item_name: string;
  menu_item_image: string;
  menu_category?: number;
  item_type?: MenuItemType;
  combo_components?: MenuComboComponent[];
  variant: number | null;
  variant_name: string | null;
  quantity: number;
  selected_addons: number[];
  addon_labels: string[];
  special_instructions: string;
  unit_price: string;
  item_total: string;
}

export type CartServiceType = 'delivery' | 'dine_in' | 'takeaway' | 'drive_through';

export interface CartAPI {
  id: number;
  branch: number | null;
  service_type: CartServiceType;
  restaurant: {
    id: number;
    name: string;
    slug: string;
    logo: string | null;
    city?: string;
    branch_city?: string;
    branch_latitude?: number | null;
    branch_longitude?: number | null;
    branch_delivery_radius_km?: number | null;
    delivery_radius_km?: number | null;
    is_temporarily_closed?: boolean;
  } | null;
  branch_is_open_now?: boolean;
  items: CartItemAPI[];
  item_count: number;
  subtotal: string;
  delivery_fee: string;
  packaging_fee?: string;
  platform_fee?: string;
  tax_amount: string;
  total_amount: string;
  /** True when an item lacks an active tax category — do not guess GST. */
  tax_unavailable?: boolean;
  tax_error?: string | null;
  /** Guest carts only: waiting on /api/tax/preview/. */
  tax_pending?: boolean;
  updated_at: string;
}

export interface AddToCartPayload {
  branch_id: number;
  menu_item_id: number;
  variant_id?: number | null;
  quantity: number;
  selected_addons?: number[];
  special_instructions?: string;
  service_type: CartServiceType;
}

// ── Orders ───────────────────────────────────────────────────────────────

export type OrderStatus =
  | 'pending' | 'confirmed' | 'preparing' | 'ready' | 'ready_for_pickup'
  | 'picked_up' | 'out_for_delivery' | 'delivered' | 'completed' | 'cancelled';

export type OrderServiceType = 'delivery' | 'dine_in' | 'takeaway' | 'drive_through';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export interface OrderItemAPI {
  id: number;
  menu_item: number | null;
  menu_item_name: string;
  variant_name: string;
  quantity: number;
  unit_price: string;
  addons_snapshot: { name: string; price: string }[];
  components_snapshot?: MenuComboComponent[] | null;
  addons_total: string;
  item_total: string;
  special_instructions: string;
  hsn_sac_code?: string;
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

export interface OrderAPI {
  id: number;
  order_number: string;
  restaurant: number;
  restaurant_name: string;
  restaurant_logo: string | null;
  branch: number;
  branch_name: string;
  branch_address?: string;
  service_type: OrderServiceType;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: string;
  subtotal: string;
  discount_amount: string;
  delivery_fee: string;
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
  total_amount: string;
  delivery_address: number | null;
  delivery_address_label?: string;
  delivery_address_text?: string;
  delivery_instructions: string;
  estimated_delivery_minutes: number | null;
  table_number: string;
  number_of_guests: number | null;
  special_instructions: string;
  estimated_ready_at: string | null;
  delivery_agent_assigned?: boolean;
  delivery_agent_name?: string;
  delivery_agent_phone?: string;
  delivery_agent_vehicle?: string;
  assigned_at?: string | null;
  picked_up_at?: string | null;
  delivered_at?: string | null;
  cancelled_reason?: string;
  rejection_reason?: string;
  status_logs?: { old_status: string; new_status: string; changed_at: string }[];
  items: OrderItemAPI[];
  loyalty_points_redeemed?: number;
  loyalty_discount_amount?: string;
  estimated_loyalty_points?: number;
  created_at: string;
  updated_at: string;
}

export interface PlaceOrderPayload {
  idempotency_key: string;
  service_type: OrderServiceType;
  payment_method?: string;
  special_instructions?: string;
  delivery_address_id?: number;
  delivery_instructions?: string;
  table_number?: string;
  number_of_guests?: number;
  offer_code?: string;
  loyalty_points_to_redeem?: number;
}

export interface RestaurantListParams {
  city?: string;
  search?: string;
  cuisine?: string;
  service_type?: string;
  order_mode?: string;
  price_range?: string;
  pure_veg?: boolean;
  category?: string;
  page?: number;
  page_size?: number;
  min_rating?: number;
  max_menu_price?: number;
  max_avg_cost_for_two?: number;
  fast_delivery?: boolean;
  is_open_now?: boolean;
  has_offers?: boolean;
  has_free_delivery?: boolean;
  has_non_veg?: boolean;
  sort?: "relevance" | "rating" | "fastest" | "cost_low" | "cost_high" | "distance";
  /** Customer coords for distance-aware relevance / browse defaults */
  lat?: number;
  lng?: number;
}

export interface PaginatedRestaurants<T> {
  results: T[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export type PublicRestaurantListItem = RestaurantCard & {
  cuisine_tags?: string[];
  supported_order_modes?: string[];
  is_open?: boolean;
  search_match?: PublicSearchMatch | null;
};

export interface PublicSearchMatch {
  match_types: string[];
  matched_menu_items: Array<{ id: number; name: string }>;
}

export interface MenuItemSearchResult {
  id: number;
  name: string;
  slug: string;
  description: string;
  image: string;
  food_type: FoodType;
  base_price: string;
  discount_percent: string;
  discounted_price: string;
  price: string;
  price_from: boolean;
  prep_time_minutes: number | null;
  needs_customization: boolean;
  restaurant_id: number;
  restaurant_name: string;
  restaurant_slug: string;
  restaurant_logo: string;
  restaurant_avg_rating: number | null;
  restaurant_review_count: number;
  branch_id: number;
  branch_name: string;
  category_name: string;
  is_available: boolean;
}

export interface MenuItemSearchResponse {
  results: MenuItemSearchResult[];
  total: number;
  q: string;
}

export interface MenuItemDiscoverResponse {
  results: MenuItemSearchResult[];
  total: number;
}

// ── Delivery Agent ────────────────────────────────────────────────────────

export type AgentApprovalStatus = 'pending' | 'approved' | 'rejected';
export type VehicleType = 'bike' | 'scooter' | 'bicycle' | 'car';
export type AvailabilityType = 'full_time' | 'part_time';

export interface DeliveryAgentProfile {
  id: number;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string | null;
  profile_photo: string | null;
  aadhar_number: string;
  pan_number: string;
  driving_license_number: string;
  vehicle_type: VehicleType;
  vehicle_number: string;
  city: string;
  areas: string[];
  availability: AvailabilityType;
  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  bank_name: string;
  approval_status: AgentApprovalStatus;
  rejection_reason: string;
  is_online: boolean;
  total_deliveries: number;
  rating: string;
  submitted_at: string;
  approved_at: string | null;
  created_at: string;
}

export interface DeliveryOrder {
  id: number;
  order_number: string;
  status: string;
  restaurant_name: string;
  restaurant_address: string;
  customer_name: string;
  customer_phone: string;
  delivery_address_full: string;
  delivery_instructions: string;
  subtotal: string;
  delivery_fee: string;
  total_amount: string;
  payment_method?: string;
  payment_status?: string;
  is_cod?: boolean;
  cod_amount?: string;
  surge_active?: boolean;
  items: { menu_item_name: string; variant_name: string; quantity: number; item_total: string }[];
  created_at: string;
  estimated_delivery_minutes: number | null;
  assigned_at: string | null;
  delivered_at: string | null;
}
