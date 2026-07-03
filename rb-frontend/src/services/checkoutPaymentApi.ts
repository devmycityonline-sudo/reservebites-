import api from '@/lib/axios';
import type { OrderAPI, PlaceOrderPayload } from '@/types/customer';
import type { CreateTakeawayOrderPayload, TakeawayOrder } from '@/types/order';
import type { CreateDriveThroughOrderPayload } from '@/types/driveThrough';

export type CheckoutOrderType =
  | 'delivery_dine_in'
  | 'takeaway'
  | 'drive_through'
  | 'pos';

export interface CheckoutPaymentConfig {
  razorpay_enabled: boolean;
  razorpay_key_id: string;
}

export interface CheckoutPaymentInitiateResponse {
  session_id: string;
  reference: string;
  order_type: CheckoutOrderType;
  razorpay_order_id: string;
  razorpay_key_id: string;
  amount: string;
  amount_paise: number;
  currency: string;
  payment_method: string;
  status?: string;
  payment_link_url?: string;
}

export interface CheckoutPaymentVerifyPayload {
  session_id: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
}

export interface CheckoutPaymentStatusResponse {
  status: string;
  paid: boolean;
  payment_link_url?: string;
  razorpay_order_id?: string;
  amount?: string;
  order?: OrderAPI | TakeawayOrder;
}

export interface CheckoutPaymentReconcileResponse {
  reconciled: Array<{
    session_id: string;
    reference: string;
    order: OrderAPI | TakeawayOrder | null;
  }>;
  count: number;
}

type InitiatePayload =
  | (PlaceOrderPayload & { payment_method: 'upi' | 'card'; order_type?: 'delivery_dine_in' })
  | (CreateTakeawayOrderPayload & { payment_method: 'upi' | 'card'; order_type: 'takeaway' })
  | (CreateDriveThroughOrderPayload & { payment_method: 'upi' | 'card'; order_type: 'drive_through' })
  | { order_type: 'pos'; bill_id: number; amount?: string; payment_method?: 'upi' | 'card' };

export const checkoutPaymentApi = {
  config: () => api.get<CheckoutPaymentConfig>('/api/checkout/payments/config/'),

  initiate: (payload: InitiatePayload) =>
    api.post<CheckoutPaymentInitiateResponse>('/api/checkout/payments/initiate/', payload),

  verify: (payload: CheckoutPaymentVerifyPayload) =>
    api.post<OrderAPI | TakeawayOrder>('/api/checkout/payments/verify/', payload),

  status: (sessionId: string) =>
    api.get<CheckoutPaymentStatusResponse>(`/api/checkout/payments/${sessionId}/status/`),

  reconcile: (sessionId?: string) =>
    api.post<CheckoutPaymentReconcileResponse>('/api/checkout/payments/reconcile/', {
      ...(sessionId ? { session_id: sessionId } : {}),
    }),
};
