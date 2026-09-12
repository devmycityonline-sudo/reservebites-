import api from '@/lib/axios';

type ApiEnvelope<T> = { success: boolean; data: T; message?: string };

function unwrap<T>(res: { data: ApiEnvelope<T> }): T {
  if (!res.data?.success) throw new Error(res.data?.message || 'Request failed');
  return res.data.data;
}

export type PremiumListingConfig = {
  duration_days: number;
  badge_label: string;
  enabled: boolean;
};

export type PremiumListingStatus = {
  is_active: boolean;
  is_requested: boolean;
  badge_label: string | null;
  boost_until: string | null;
  duration_days: number;
};

export const premiumListingApi = {
  getPublicConfig: () =>
    api.get<ApiEnvelope<PremiumListingConfig>>('/api/public/premium-listing-config/').then(unwrap),

  getStatus: (restaurantId: number) =>
    api
      .get<ApiEnvelope<PremiumListingStatus>>(`/api/restaurants/my/${restaurantId}/premium-listing/`)
      .then(unwrap),

  requestPremium: (restaurantId: number) =>
    api
      .post<ApiEnvelope<PremiumListingStatus>>(`/api/restaurants/my/${restaurantId}/premium-listing/request/`)
      .then(unwrap),
};
