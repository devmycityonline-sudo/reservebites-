import api from '@/lib/axios';

type ApiEnvelope<T> = { success: boolean; data: T; message?: string };

function unwrap<T>(res: { data: ApiEnvelope<T> }): T {
  if (!res.data?.success) throw new Error(res.data?.message || 'Request failed');
  return res.data.data;
}

export type SubscriptionPlan = {
  id: number;
  name: string;
  tier: string;
  description: string;
  price_monthly_per_branch: string;
  price_annual_per_branch: string;
  included_kds: number;
  included_pos: number;
  included_kiosk: number;
  included_branches?: number;
  included_captain_app?: number;
  max_orders_per_month: number | null;
  is_active: boolean;
  sort_order?: number;
};

export type AddonModule = {
  id: number;
  code: string;
  name: string;
  description: string;
  billing_unit: 'per_device' | 'flat_per_branch';
  price_monthly: string;
  price_annual: string;
  is_active: boolean;
};

export type RestaurantSubscription = {
  id: number;
  plan: number | null;
  plan_detail?: SubscriptionPlan | null;
  billing_cycle: 'monthly' | 'annual';
  status: 'trial' | 'pending_activation' | 'active' | 'past_due' | 'cancelled';
  trial_ends_at: string | null;
  trial_days_remaining: number | null;
  write_allowed: boolean;
  next_billing_date: string | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  auto_renew?: boolean;
  cancel_at_period_end?: boolean;
  access?: {
    status: string | null;
    write_allowed: boolean;
    trial_days_remaining: number | null;
    trial_period_days?: number;
    needs_plan_selection?: boolean;
    live_ops_allowed?: boolean;
    cancel_at_period_end?: boolean;
    features?: Partial<Record<'pos' | 'kds' | 'kiosk' | 'captain_app' | 'delivery', boolean>>;
    branch_id?: number | null;
  };
};

export type InvoiceLine = {
  id: number;
  branch: number | null;
  branch_name?: string | null;
  item_type: string;
  description: string;
  quantity: number;
  unit_price: string;
  discount_applied: string;
  line_total: string;
};

export type Invoice = {
  id: number;
  period_start: string;
  period_end: string;
  billing_cycle: string;
  subtotal: string;
  discount_total: string;
  gst_amount: string;
  grand_total: string;
  status: string;
  razorpay_addon_payment_link?: string;
  line_items: InvoiceLine[];
  generated_at: string;
};

export type BranchAddonRow = {
  id: number;
  branch: number;
  branch_name: string;
  addon: number;
  addon_detail: AddonModule;
  quantity: number;
  is_active: boolean;
};

export type PlanQuote = {
  plan_id: number;
  unit_price: string;
  unit_price_after_discount: string;
  discount_per_branch: string;
  has_discount: boolean;
  offer_labels: string[];
};

export type PlanQuotesResponse = {
  billing_cycle: string;
  branch_count: number;
  quotes: PlanQuote[];
  auto_offers: Array<{
    id: number;
    name: string;
    label: string;
    applies_to: string;
    plan_id: number | null;
  }>;
  redeemed_coupons: Array<{
    offer_id: number;
    name: string;
    label: string;
    coupon_code: string;
  }>;
};

export type PricingOffer = {
  id: number;
  name: string;
  applies_to: string;
  plan: number | null;
  addon: number | null;
  discount_type: string;
  discount_value: string;
  valid_from: string;
  valid_to: string;
  free_duration_months: number;
  free_duration_days: number;
  coupon_code: string;
  max_redemptions: number | null;
  times_redeemed: number;
  is_active: boolean;
  is_valid?: boolean;
};

export type InvoicePreviewLine = {
  branch_id?: number | null;
  item_type?: string;
  description: string;
  quantity: number;
  unit_price: string;
  discount_applied?: string;
  line_total: string;
};

export type InvoicePreview = {
  subtotal: string;
  discount_total: string;
  gst_percent?: string;
  gst_amount: string;
  grand_total: string;
  plan_portion: string;
  addon_portion: string;
  billing_cycle?: string;
  line_items: InvoicePreviewLine[];
};

export type PaymentMethodSummary = {
  type: string;
  method: string;
  label: string;
};

export type SaasBillingConfig = {
  trial_period_days: number;
  trial_enabled: boolean;
  past_due_grace_days?: number;
  manual_offline_billing?: boolean;
  manual_offline_billing_reason?: string;
  manual_offline_billing_enabled_at?: string | null;
  manual_offline_billing_enabled_by?: number | null;
  manual_offline_billing_enabled_by_name?: string | null;
  updated_at?: string;
};

export type RazorpayCheckoutPrefill = {
  name?: string;
  email?: string;
  contact?: string;
};

export type ActivateSubscriptionResult = {
  subscription: RestaurantSubscription;
  razorpay_key_id?: string | null;
  razorpay_plan_id?: string;
  mandate_order?: { id: string; amount: number; currency?: string } | null;
  razorpay_subscription?: { id: string } | null;
  manual_offline_billing?: boolean;
  free_activation?: boolean;
  activation_charge?: string;
  /** Server-sourced from authenticated restaurant owner (never FE cache). */
  checkout_prefill?: RazorpayCheckoutPrefill;
  checkout_preview: InvoicePreview;
};

export const saasBillingApi = {
  getTrialConfig: () =>
    api
      .get<ApiEnvelope<{ trial_period_days: number }>>('/api/saas/trial-config/')
      .then(unwrap),
  listPlans: () => api.get<ApiEnvelope<SubscriptionPlan[]>>('/api/saas/plans/').then(unwrap),
  listAddons: () => api.get<ApiEnvelope<AddonModule[]>>('/api/saas/addons/').then(unwrap),
  getSubscription: (restaurantId: number, branchId?: number) =>
    api
      .get<ApiEnvelope<RestaurantSubscription>>(`/api/restaurants/my/${restaurantId}/saas/subscription/`, {
        params: branchId ? { branch_id: branchId } : undefined,
      })
      .then(unwrap),
  preview: (
    restaurantId: number,
    params?: { billing_cycle?: string; plan_id?: number; addons_only?: boolean },
  ) =>
    api
      .get<ApiEnvelope<InvoicePreview>>(`/api/restaurants/my/${restaurantId}/saas/preview/`, {
        params: {
          ...(params?.billing_cycle ? { billing_cycle: params.billing_cycle } : {}),
          ...(params?.plan_id ? { plan_id: params.plan_id } : {}),
          ...(params?.addons_only ? { addons_only: 1 } : {}),
        },
      })
      .then(unwrap),
  planQuotes: (restaurantId: number, billing_cycle: 'monthly' | 'annual' = 'monthly') =>
    api
      .get<ApiEnvelope<PlanQuotesResponse>>(`/api/restaurants/my/${restaurantId}/saas/plan-quotes/`, {
        params: { billing_cycle },
      })
      .then(unwrap),
  listInvoices: (restaurantId: number) =>
    api
      .get<ApiEnvelope<Invoice[]>>(`/api/restaurants/my/${restaurantId}/saas/invoices/`)
      .then(unwrap),
  ensureInvoicePaymentLink: (restaurantId: number, invoiceId: number) =>
    api
      .post<ApiEnvelope<Invoice>>(`/api/restaurants/my/${restaurantId}/saas/invoices/${invoiceId}/`)
      .then(unwrap),
  getInvoice: (restaurantId: number, id: number) =>
    api
      .get<ApiEnvelope<Invoice>>(`/api/restaurants/my/${restaurantId}/saas/invoices/${id}/`)
      .then(unwrap),
  invoicePrintUrl: (restaurantId: number, id: number) =>
    `/api/restaurants/my/${restaurantId}/saas/invoices/${id}/?format=html`,
  listBranchAddons: (restaurantId: number) =>
    api
      .get<ApiEnvelope<BranchAddonRow[]>>(`/api/restaurants/my/${restaurantId}/saas/branch-addons/`)
      .then(unwrap),
  upsertBranchAddon: (
    restaurantId: number,
    payload: { branch_id: number; addon_id: number; quantity: number; confirm_proration?: boolean },
  ) =>
    api
      .put<ApiEnvelope<unknown>>(`/api/restaurants/my/${restaurantId}/saas/branch-addons/`, payload)
      .then(unwrap),
  redeemCoupon: (restaurantId: number, coupon_code: string) =>
    api
      .post<ApiEnvelope<PricingOffer>>(`/api/restaurants/my/${restaurantId}/saas/redeem-coupon/`, {
        coupon_code,
      })
      .then(unwrap),
  activate: (
    restaurantId: number,
    payload: { plan_id: number; billing_cycle: string; coupon_code?: string; razorpay_plan_id?: string },
  ) =>
    api
      .post<ApiEnvelope<ActivateSubscriptionResult>>(
        `/api/restaurants/my/${restaurantId}/saas/activate/`,
        payload,
      )
      .then(unwrap),
  activateAddonsOnly: (
    restaurantId: number,
    payload: { billing_cycle: string; coupon_code?: string },
  ) =>
    api
      .post<ApiEnvelope<ActivateSubscriptionResult & { addons_only?: boolean }>>(
        `/api/restaurants/my/${restaurantId}/saas/activate-addons/`,
        payload,
      )
      .then(unwrap),
  confirmActivation: (
    restaurantId: number,
    payload?: {
      razorpay_payment_id?: string;
      razorpay_order_id?: string;
      razorpay_signature?: string;
      mandate_id?: string;
    },
  ) =>
    api
      .post<ApiEnvelope<RestaurantSubscription>>(
        `/api/restaurants/my/${restaurantId}/saas/confirm-activation/`,
        payload ?? {},
      )
      .then(unwrap),
  abandonActivation: (restaurantId: number) =>
    api
      .post<ApiEnvelope<RestaurantSubscription>>(
        `/api/restaurants/my/${restaurantId}/saas/abandon-activation/`,
        {},
      )
      .then(unwrap),
  cancelSubscription: (restaurantId: number) =>
    api
      .post<ApiEnvelope<RestaurantSubscription>>(
        `/api/restaurants/my/${restaurantId}/saas/cancel/`,
        {},
      )
      .then(unwrap),
  reactivateSubscription: (restaurantId: number) =>
    api
      .post<ApiEnvelope<RestaurantSubscription>>(
        `/api/restaurants/my/${restaurantId}/saas/reactivate/`,
        {},
      )
      .then(unwrap),
  getPaymentMethod: (restaurantId: number) =>
    api
      .get<ApiEnvelope<{ has_method: boolean; summary: PaymentMethodSummary | null }>>(
        `/api/restaurants/my/${restaurantId}/saas/payment-method/`,
      )
      .then(unwrap),
  initiatePaymentMethodUpdate: (restaurantId: number) =>
    api
      .post<
        ApiEnvelope<{
          razorpay_key_id?: string | null;
          mandate_order?: { id: string; amount: number; currency?: string } | null;
          checkout_prefill?: RazorpayCheckoutPrefill;
        }>
      >(`/api/restaurants/my/${restaurantId}/saas/payment-method/update/`, { action: 'init' })
      .then(unwrap),
  confirmPaymentMethodUpdate: (restaurantId: number, razorpay_payment_id: string) =>
    api
      .post<ApiEnvelope<{ has_method: boolean; summary: PaymentMethodSummary }>>(
        `/api/restaurants/my/${restaurantId}/saas/payment-method/update/`,
        { action: 'confirm', razorpay_payment_id },
      )
      .then(unwrap),

  // Superadmin
  adminListPlans: () => api.get<ApiEnvelope<SubscriptionPlan[]>>('/api/admin/saas/plans/').then(unwrap),
  adminSavePlan: (payload: Partial<SubscriptionPlan> & { id?: number }) =>
    payload.id
      ? api.patch<ApiEnvelope<SubscriptionPlan>>(`/api/admin/saas/plans/${payload.id}/`, payload).then(unwrap)
      : api.post<ApiEnvelope<SubscriptionPlan>>('/api/admin/saas/plans/', payload).then(unwrap),
  adminDeletePlan: (id: number) =>
    api.delete<ApiEnvelope<null>>(`/api/admin/saas/plans/${id}/`).then(unwrap),
  adminListAddons: () => api.get<ApiEnvelope<AddonModule[]>>('/api/admin/saas/addons/').then(unwrap),
  adminSaveAddon: (payload: Partial<AddonModule> & { id?: number }) =>
    payload.id
      ? api.patch<ApiEnvelope<AddonModule>>(`/api/admin/saas/addons/${payload.id}/`, payload).then(unwrap)
      : api.post<ApiEnvelope<AddonModule>>('/api/admin/saas/addons/', payload).then(unwrap),
  adminDeleteAddon: (id: number) =>
    api.delete<ApiEnvelope<null>>(`/api/admin/saas/addons/${id}/`).then(unwrap),
  adminListOffers: () => api.get<ApiEnvelope<PricingOffer[]>>('/api/admin/saas/offers/').then(unwrap),
  adminSaveOffer: (payload: Partial<PricingOffer> & { id?: number }) =>
    payload.id
      ? api.patch<ApiEnvelope<PricingOffer>>(`/api/admin/saas/offers/${payload.id}/`, payload).then(unwrap)
      : api.post<ApiEnvelope<PricingOffer>>('/api/admin/saas/offers/', payload).then(unwrap),
  adminDeleteOffer: (id: number) =>
    api.delete<ApiEnvelope<null>>(`/api/admin/saas/offers/${id}/`).then(unwrap),
  adminListInvoices: () =>
    api
      .get<ApiEnvelope<Array<Invoice & { restaurant_name: string }>>>('/api/admin/saas/invoices/')
      .then(unwrap),
  adminGetBillingConfig: () =>
    api
      .get<ApiEnvelope<SaasBillingConfig>>('/api/admin/saas/billing-config/')
      .then(unwrap),
  adminSaveBillingConfig: (payload: Partial<SaasBillingConfig>) =>
    api
      .put<ApiEnvelope<SaasBillingConfig>>('/api/admin/saas/billing-config/', payload)
      .then(unwrap),
  getDeviceUsage: (restaurantId: number) =>
    api
      .get<ApiEnvelope<BranchDeviceUsage[]>>(`/api/restaurants/my/${restaurantId}/device-usage/`)
      .then(unwrap),
  releaseDeviceSession: (
    restaurantId: number,
    payload: { branch_id: number; device_code: 'pos' | 'kds' | 'kiosk'; session_id: string },
  ) =>
    api
      .post<ApiEnvelope<{ released: boolean }>>(
        `/api/restaurants/my/${restaurantId}/device-usage/release/`,
        payload,
      )
      .then(unwrap),
  acquirePosSession: (payload: { branch_id: number; session_id?: string; refresh?: string }) =>
    api
      .post<ApiEnvelope<{ session_id: string; branch_id: number; capacity: number; in_use: number }>>(
        '/api/pos/session/acquire/',
        payload,
      )
      .then(unwrap),
  releasePosSession: (payload: { branch_id: number; session_id?: string; refresh?: string }) =>
    api
      .post<ApiEnvelope<{ released: boolean }>>('/api/pos/session/release/', payload)
      .then(unwrap),
};

export type DeviceSessionRow = {
  session_id: string;
  user_id: number | null;
  display_name: string;
  role: string;
  login_at: string;
  last_seen?: string;
  expires_at: string;
  slot_number: number;
};

export type BranchDeviceUsage = {
  branch_id: number;
  branch_name: string;
  branch_code: string;
  pos: { capacity: number; in_use: number; sessions: DeviceSessionRow[]; over_capacity?: boolean };
  kds: { capacity: number; in_use: number; sessions: DeviceSessionRow[]; over_capacity?: boolean };
  kiosk: {
    capacity: number;
    in_use: number;
    over_capacity?: boolean;
    devices: Array<{
      id: string;
      name: string;
      status: string;
      last_sync?: string | null;
      created_at?: string | null;
    }>;
  };
};