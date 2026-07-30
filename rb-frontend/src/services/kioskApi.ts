import api from '@/lib/axios';

export type KioskStatus = 'active' | 'inactive' | 'maintenance';

export interface KioskQrPayload {
  kiosk_id: string;
  qr_secret: string;
  branch_id: number;
}

export interface OwnerKiosk {
  id: string;
  name: string;
  pin: string;
  status: KioskStatus;
  branch_id: number;
  branch_name: string;
  restaurant_id: number;
  restaurant_slug: string;
  restaurant_name: string;
  last_sync: string | null;
  is_online: boolean;
  qr_payload: KioskQrPayload;
  created_at: string;
}

export interface KioskActivateResponse {
  kiosk_token: string;
  kiosk: { id: string; name: string; status: KioskStatus };
  branch: { id: number; name: string; branch_code: string; city: string };
  restaurant: { id: number; name: string; slug: string; logo: string };
}

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
};

export const kioskApi = {
  list: (restaurantId: number, branchId: number) =>
    api.get<ApiEnvelope<OwnerKiosk[]>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/kiosks/`,
    ),

  create: (restaurantId: number, branchId: number, name: string) =>
    api.post<ApiEnvelope<OwnerKiosk>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/kiosks/`,
      { name },
    ),

  update: (
    restaurantId: number,
    branchId: number,
    kioskId: string,
    payload: Partial<Pick<OwnerKiosk, 'name' | 'status'>>,
  ) =>
    api.patch<ApiEnvelope<OwnerKiosk>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/kiosks/${kioskId}/`,
      payload,
    ),

  activate: (payload: { pin?: string; qr_secret?: string; branch_id?: number }) =>
    api.post<ApiEnvelope<KioskActivateResponse>>('/api/kiosk/activate/', payload),

  /** Confirm device PIN before manual logout (same credential lookup as activate). */
  verifyPin: (payload: { pin: string }) =>
    api.post<ApiEnvelope<{ verified: boolean }>>('/api/kiosk/verify-pin/', payload),

  heartbeat: () => api.post<ApiEnvelope<{ last_sync: string }>>('/api/kiosk/heartbeat/', {}),

  context: () => api.get<ApiEnvelope<KioskActivateResponse>>('/api/kiosk/context/'),

  getMenu: () => api.get<ApiEnvelope<import('@/utils/kioskMenuMapper').PublicMenuCategory[]>>('/api/kiosk/menu/'),

  createOrder: (payload: {
    service_type: 'dine_in' | 'takeaway';
    items: Array<{
      menu_item_id: number;
      variant_id?: number | null;
      addon_ids?: number[];
      quantity: number;
      special_instructions?: string;
    }>;
    payment_method: 'cash' | 'card' | 'upi' | 'online';
    idempotency_key: string;
    payment_session_id?: string;
    special_instructions?: string;
    offer_code?: string;
    customer_phone?: string;
  }) => api.post<ApiEnvelope<KioskOrderResponse>>('/api/kiosk/orders/', payload),

  getPaymentConfig: () =>
    api.get<
      ApiEnvelope<{
        upi_vpa: string;
        merchant_name: string;
        branch_name: string;
        digital_payments_enabled: boolean;
        razorpay_enabled?: boolean;
        razorpay_key_id?: string;
        webhook_secret_configured?: boolean;
      }>
    >('/api/kiosk/payments/config/'),

  initiatePayment: (payload: { amount: string; payment_method: 'card' | 'upi' }) =>
    api.post<ApiEnvelope<KioskPaymentSession>>('/api/kiosk/payments/initiate/', payload),

  getPaymentSession: (sessionId: string) =>
    api.get<ApiEnvelope<KioskPaymentSession>>(`/api/kiosk/payments/${sessionId}/`),

  verifyPayment: (
    sessionId: string,
    payload: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    },
  ) =>
    api.post<ApiEnvelope<KioskPaymentSession>>(
      `/api/kiosk/payments/${sessionId}/verify/`,
      payload,
    ),

  acknowledgePayment: (sessionId: string) =>
    api.post<ApiEnvelope<KioskPaymentSession>>(`/api/kiosk/payments/${sessionId}/acknowledge/`, {}),
};

export interface KioskPaymentSession {
  id: string;
  reference: string;
  amount: string;
  payment_method: 'card' | 'upi';
  status: 'pending' | 'acknowledged' | 'paid' | 'expired' | 'failed';
  upi_uri: string;
  upi_vpa: string;
  merchant_name: string;
  expires_at: string;
  acknowledged_at: string | null;
  paid_at: string | null;
  created_at: string;
  razorpay_order_id?: string;
  razorpay_enabled?: boolean;
  razorpay_key_id?: string;
  amount_paise?: number;
  currency?: string;
}

export interface KioskOrderResponse {
  id: number;
  order_number: string;
  service_type: string;
  status: string;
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
  total_amount: string;
  payment_method: string;
  payment_status: string;
  token_number: number | null;
  table_number: string;
  estimated_ready_at: string | null;
  order_source: string;
  items_count: number;
  items?: Array<{
    menu_item_name: string;
    variant_name?: string;
    quantity: number;
    unit_price: string;
    item_total?: string;
    hsn_sac_code?: string;
    taxable_value?: string;
    cgst_amount?: string;
    sgst_amount?: string;
    igst_amount?: string;
  }>;
  created_at: string;
}

export default kioskApi;
