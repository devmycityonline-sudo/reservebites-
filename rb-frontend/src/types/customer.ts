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
  avg_rating: number;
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

export interface APIMenuItem {
  id: number;
  name: string;
  slug: string;
  description: string;
  image: string;
  food_type: FoodType;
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
  variant: number | null;
  variant_name: string | null;
  quantity: number;
  selected_addons: number[];
  addon_labels: string[];
  special_instructions: string;
  unit_price: string;
  item_total: string;
}

export interface CartAPI {
  id: number;
  branch: number | null;
  service_type: 'delivery' | 'dine_in';
  restaurant: { id: number; name: string; slug: string; logo: string | null } | null;
  items: CartItemAPI[];
  item_count: number;
  subtotal: string;
  delivery_fee: string;
  tax_amount: string;
  total_amount: string;
  updated_at: string;
}

export interface AddToCartPayload {
  branch_id: number;
  menu_item_id: number;
  variant_id?: number | null;
  quantity: number;
  selected_addons?: number[];
  special_instructions?: string;
  service_type: 'delivery' | 'dine_in';
}

// ── Orders ───────────────────────────────────────────────────────────────

export type OrderStatus =
  | 'pending' | 'confirmed' | 'preparing' | 'ready' | 'ready_for_pickup'
  | 'out_for_delivery' | 'delivered' | 'completed' | 'cancelled';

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
  addons_total: string;
  item_total: string;
  special_instructions: string;
}

export interface OrderAPI {
  id: number;
  order_number: string;
  restaurant: number;
  restaurant_name: string;
  restaurant_logo: string | null;
  branch: number;
  branch_name: string;
  service_type: OrderServiceType;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: string;
  subtotal: string;
  discount_amount: string;
  delivery_fee: string;
  tax_amount: string;
  total_amount: string;
  delivery_address: number | null;
  delivery_instructions: string;
  estimated_delivery_minutes: number | null;
  table_number: string;
  number_of_guests: number | null;
  special_instructions: string;
  estimated_ready_at: string | null;
  items: OrderItemAPI[];
  created_at: string;
  updated_at: string;
}

export interface PlaceOrderPayload {
  service_type: OrderServiceType;
  payment_method?: string;
  special_instructions?: string;
  delivery_address_id?: number;
  delivery_instructions?: string;
  table_number?: string;
  number_of_guests?: number;
  offer_code?: string;
}

export interface RestaurantListParams {
  city?: string;
  search?: string;
  cuisine?: string;
  service_type?: string;
  price_range?: string;
  pure_veg?: boolean;
  category?: string;
}
