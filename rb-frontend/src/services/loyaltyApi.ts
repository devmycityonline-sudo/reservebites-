import api from '@/lib/axios';

export type LoyaltyTransaction = {
  id: number;
  transaction_type: 'earn' | 'redeem' | 'expire' | 'admin_adjustment' | 'birthday_bonus';
  points: number;
  order_number: string | null;
  description: string;
  created_at: string;
};

export type LoyaltyRedemptionRules = {
  is_enabled: boolean;
  point_value_inr: string;
  min_redeem_points: number;
  redeem_increment: number;
  max_redeem_percent_of_order: string;
};

export type LoyaltySummary = {
  points_balance: number;
  lifetime_points_earned: number;
  tier: string;
  tier_label: string;
  tier_perks?: string[];
  is_enabled: boolean;
  redemption: LoyaltyRedemptionRules;
  transactions: LoyaltyTransaction[];
};

export type LoyaltyTierConfig = {
  id: number;
  tier: string;
  tier_name: string;
  multiplier: string;
  lifetime_points_threshold: number;
  perks: string[];
  display_order: number;
  is_active: boolean;
  updated_at: string;
};

export type LoyaltyProgramSettings = {
  is_enabled: boolean;
  points_per_currency_unit: string;
  minimum_order_value_to_earn: string;
  earn_base: 'subtotal_excl_delivery_tax' | 'total_incl_delivery_tax';
  max_points_per_order: number;
  max_points_per_day: number;
  birthday_bonus_points: number;
  updated_at: string;
};

export type LoyaltyRedemptionSettings = {
  point_value_inr: string;
  min_redeem_points: number;
  redeem_increment: number;
  max_redeem_percent_of_order: string;
  updated_at: string;
};

export type LoyaltyExpirySettings = {
  expiry_duration: number;
  expiry_unit: 'days' | 'months';
  expiry_warning_days: number;
  updated_at: string;
};

export type LoyaltyTierCohort = {
  tier: string;
  tier_label: string;
  active_members: number;
  total_points_outstanding: number;
  liability_inr: string;
};

export type LoyaltyMetrics = {
  active_members: number;
  total_points_outstanding: number;
  liability_inr: string;
  tier_cohorts: LoyaltyTierCohort[];
};

export type LoyaltyAuditEntry = {
  id: number;
  section: string;
  field_name: string;
  old_value: string;
  new_value: string;
  admin_name: string;
  created_at: string;
};

export type LoyaltyAdminSettings = {
  program: LoyaltyProgramSettings;
  tiers: LoyaltyTierConfig[];
  redemption: LoyaltyRedemptionSettings;
  expiry: LoyaltyExpirySettings;
  metrics: LoyaltyMetrics;
  audit_log: LoyaltyAuditEntry[];
};

export type LoyaltyCampaign = {
  id: number;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  bonus_type: 'multiplier' | 'fixed_bonus';
  bonus_value: string;
  eligibility_rule: 'none' | 'first_completed_order';
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type LoyaltyCustomerSummary = {
  id: number;
  name: string;
  email: string;
  phone: string;
  points_balance: number;
  lifetime_points_earned: number;
  tier: string;
  tier_label: string;
  tier_perks: string[];
};

export type LoyaltyAdjustmentLogEntry = {
  id: number;
  admin_name: string;
  customer_name: string;
  points_delta: number;
  reason: string;
  created_at: string;
};

export const loyaltyApi = {
  summary: () => api.get<LoyaltySummary>('/api/loyalty/summary/'),

  customerConfig: () => api.get<LoyaltyRedemptionRules>('/api/loyalty/config/'),

  previewRedemption: (points_to_redeem: number, payable_amount: string) =>
    api.post<{ points_to_redeem: number; discount_amount: string; available_balance: number }>(
      '/api/loyalty/preview-redemption/',
      { points_to_redeem, payable_amount },
    ),

  adminGetSettings: () => api.get<LoyaltyAdminSettings>('/api/admin/loyalty/settings/'),

  adminUpdateSettings: (payload: {
    program?: Partial<LoyaltyProgramSettings>;
    tiers?: Partial<LoyaltyTierConfig>[];
    redemption?: Partial<LoyaltyRedemptionSettings>;
    expiry?: Partial<LoyaltyExpirySettings>;
  }) => api.patch<LoyaltyAdminSettings>('/api/admin/loyalty/settings/', payload),

  adminListTiers: () => api.get<LoyaltyTierConfig[]>('/api/admin/loyalty/tiers/'),

  adminUpdateTiers: (tiers: Partial<LoyaltyTierConfig>[]) =>
    api.patch<LoyaltyTierConfig[]>('/api/admin/loyalty/tiers/', { tiers }),

  adminListCampaigns: () => api.get<LoyaltyCampaign[]>('/api/admin/loyalty/campaigns/'),

  adminCreateCampaign: (payload: Omit<LoyaltyCampaign, 'id' | 'created_at' | 'updated_at'>) =>
    api.post<LoyaltyCampaign>('/api/admin/loyalty/campaigns/', payload),

  adminUpdateCampaign: (id: number, payload: Partial<LoyaltyCampaign>) =>
    api.patch<LoyaltyCampaign>(`/api/admin/loyalty/campaigns/${id}/`, payload),

  adminDeleteCampaign: (id: number) => api.delete(`/api/admin/loyalty/campaigns/${id}/`),

  adminLookupCustomers: (q: string) =>
    api.get<{ results: LoyaltyCustomerSummary[] }>('/api/admin/loyalty/customers/', { params: { q } }),

  adminCustomerDetail: (userId: number) =>
    api.get<LoyaltyCustomerSummary & { recent_adjustments: LoyaltyAdjustmentLogEntry[] }>(
      `/api/admin/loyalty/customers/${userId}/`,
    ),

  adminCreateAdjustment: (payload: { customer_id: number; points_delta: number; reason: string }) =>
    api.post<LoyaltyAdjustmentLogEntry>('/api/admin/loyalty/adjustments/', payload),
};
