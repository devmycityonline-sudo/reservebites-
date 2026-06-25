import axios from '@/lib/axios';
import type { RestaurantSettlement } from '@/services/settlementsApi';

type AdminSettlementsEnvelope = {
  success: boolean;
  data: {
    summary: {
      gross_revenue: string;
      commission_amount: string;
      net_payout: string;
    };
    results: RestaurantSettlement[];
  };
};

export const getAdminRestaurantSettlements = (params?: { sync?: boolean }) =>
  axios
    .get<AdminSettlementsEnvelope>('/api/admin/restaurant-settlements/', {
      params: params?.sync ? { sync: '1' } : undefined,
    })
    .then((res) => {
      if (!res.data.success) throw new Error('Failed to load settlements');
      return res.data.data;
    });

export const approveRestaurantSettlement = (settlementId: number, paymentReference?: string) =>
  axios
    .post<{ success: boolean; data: RestaurantSettlement; message: string }>(
      `/api/admin/restaurant-settlements/${settlementId}/approve/`,
      { payment_reference: paymentReference ?? '' },
    )
    .then((res) => {
      if (!res.data.success) throw new Error('Failed to approve settlement');
      return res.data.data;
    });

export const holdRestaurantSettlement = (settlementId: number, reason: string) =>
  axios
    .post<{ success: boolean; data: RestaurantSettlement; message: string }>(
      `/api/admin/restaurant-settlements/${settlementId}/hold/`,
      { reason },
    )
    .then((res) => {
      if (!res.data.success) throw new Error('Failed to hold settlement');
      return res.data.data;
    });
