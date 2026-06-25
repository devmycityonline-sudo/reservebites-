import axios from '@/lib/axios';

export type SettlementStatus = 'pending' | 'paid' | 'held';

export interface RestaurantSettlement {
  id: number;
  week_start: string;
  week_end: string;
  order_count: number;
  gross_revenue: string;
  commission_amount: string;
  net_payout: string;
  status: SettlementStatus;
  paid_at: string | null;
  payment_reference: string;
  hold_reason: string;
  restaurant_id?: number;
  restaurant_name?: string;
}

export interface OwnerSettlementsResponse {
  current_week: RestaurantSettlement | null;
  results: RestaurantSettlement[];
}

type SettlementsEnvelope = {
  success: boolean;
  data: OwnerSettlementsResponse;
  message: string;
};

export const getOwnerSettlements = (restaurantId: number) =>
  axios
    .get<SettlementsEnvelope>(`/api/restaurants/my/${restaurantId}/settlements/`)
    .then((res) => {
      if (!res.data.success) throw new Error('Failed to load settlements');
      return res.data.data;
    });

export const downloadOwnerSettlementsCsv = async (restaurantId: number) => {
  const response = await axios.get(`/api/restaurants/my/${restaurantId}/settlements/`, {
    params: { export: 'csv' },
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `settlements-${restaurantId}.csv`;
  link.click();
  window.URL.revokeObjectURL(url);
};
