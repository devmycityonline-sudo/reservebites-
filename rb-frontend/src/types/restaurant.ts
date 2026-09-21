import type { OperatingHours } from '@/types/restaurantRegister';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type Restaurant = {
  id: number;
  name: string;
  slug: string;
  logo: string | null;
  banner: string | null;
  description: string;
  approval_status: ApprovalStatus;
  approved_at: string | null;
  approved_by: number | null;
  approved_by_name: string | null;
  rejection_reason: string | null;
  fssai_number: string;
  gst_number: string;
  pan_number: string;
  cuisine_types: string[];
  service_types: string[];
  is_active: boolean;
  city: string;
  state: string;
  avg_cost_for_two: number | null;
  price_range: string;
  operating_hours: OperatingHours | Record<string, unknown>;
  seating_capacity: number | null;
  seating_type: string;
  delivery_radius_km: number | null;
  delivery_type: string;
  google_maps_link: string;
  restaurant_gallery: string[];
  food_gallery: string[];
  branch_count: number;
  created_at?: string;
};

export type RestaurantListItem = Pick<
  Restaurant,
  | 'id'
  | 'name'
  | 'slug'
  | 'logo'
  | 'banner'
  | 'description'
  | 'approval_status'
  | 'cuisine_types'
  | 'service_types'
  | 'is_active'
  | 'city'
  | 'state'
  | 'branch_count'
>;

export type RestaurantUpdate = Partial<
  Pick<
    Restaurant,
    | 'description'
    | 'logo'
    | 'banner'
    | 'cuisine_types'
    | 'service_types'
    | 'avg_cost_for_two'
    | 'price_range'
    | 'operating_hours'
    | 'seating_capacity'
    | 'seating_type'
    | 'delivery_radius_km'
    | 'delivery_type'
    | 'google_maps_link'
    | 'restaurant_gallery'
    | 'food_gallery'
  >
>;

export type RestaurantStats = {
  branch_count: number;
  staff_count: number;
  menu_item_count: number;
};

export type Branch = {
  id: number;
  name: string;
  branch_code: string;
  address_line1: string;
  address_line2: string;
  locality?: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  google_maps_link: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  delivery_radius_km?: number | null;
  operating_hours: OperatingHours | Record<string, unknown>;
  is_primary: boolean;
  is_active: boolean;
  is_warehouse?: boolean;
  kiosk_upi_vpa?: string;
  walkin_qr_token?: string;
  walkin_url?: string;
  menu_url?: string;
  kiosk_qty?: number;
  pos_qty?: number;
  kds_qty?: number;
  monthly_device_cost?: string;
  created_at: string;
};

export type BranchWrite = Partial<
  Pick<
    Branch,
    | 'name'
    | 'address_line1'
    | 'address_line2'
    | 'locality'
    | 'city'
    | 'state'
    | 'pincode'
    | 'phone'
    | 'email'
    | 'google_maps_link'
    | 'latitude'
    | 'longitude'
    | 'delivery_radius_km'
    | 'operating_hours'
    | 'is_active'
    | 'is_warehouse'
    | 'kiosk_upi_vpa'
  >
> & {
  kiosk_qty?: number;
  pos_qty?: number;
  kds_qty?: number;
};
