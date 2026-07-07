export type DeliveryAgentStatus = 'pending' | 'approved' | 'rejected';

export interface DeliveryAgentRecord {
  id: number;
  name: string;
  email: string;
  email_verified?: boolean;
  phone: string;
  alternate_phone?: string;
  date_of_birth?: string | null;
  gender?: string;
  profile_photo?: string | null;
  city: string;
  area?: string;
  address_line?: string;
  pincode?: string;
  preferred_areas?: string[];
  availability_type?: string;
  aadhar_number?: string;
  pan_number?: string;
  driving_license_number?: string;
  vehicle_type: string;
  vehicle_number?: string;
  account_holder_name?: string;
  bank_name?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  status: DeliveryAgentStatus;
  rejection_reason?: string;
  is_available: boolean;
  created_at: string;
  updated_at?: string;
}

export interface UnifiedDeliveryAgentRecord extends DeliveryAgentRecord {
  unified_id: string;
  source: 'portal' | 'legacy';
  legacy_profile_id?: number | null;
}

export interface DeliveryAgentSelfProfile extends DeliveryAgentRecord {
  profile_photo_url: string | null;
  aadhar_document_url: string | null;
  pan_document_url: string | null;
  driving_license_document_url: string | null;
  rc_document_url: string | null;
  account_number: string;
  ifsc_code: string;
}

export interface DeliveryAgentAdminDetail extends DeliveryAgentRecord {
  profile_photo_url: string | null;
  aadhar_document: string | null;
  aadhar_document_url: string | null;
  pan_document: string | null;
  pan_document_url: string | null;
  driving_license_document: string | null;
  driving_license_document_url: string | null;
  id_proof: string | null;
  id_proof_url: string | null;
  rc_document: string | null;
  rc_document_url: string | null;
  account_number: string;
  ifsc_code: string;
}

export interface DeliveryAgentLoginResponse {
  access: string;
  refresh: string;
  user: {
    id: number;
    username: string;
    email: string;
    full_name: string;
    phone: string;
    role: string;
    panel: string | null;
    auth_provider: string;
    redirect_to: string;
  };
  agent: DeliveryAgentRecord;
}

export interface PortalDeliveryOrder {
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
  items: { menu_item_name: string; variant_name: string; quantity: number; item_total: string }[];
  created_at: string;
  estimated_delivery_minutes: number | null;
  assigned_at: string | null;
  delivered_at: string | null;
}
