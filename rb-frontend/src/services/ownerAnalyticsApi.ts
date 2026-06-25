import axios from '@/lib/axios';

export interface OwnerAnalyticsSummary {
  total_revenue: string;
  total_orders: number;
  avg_order_value: string;
  repeat_customer_rate: number;
}

export interface OwnerAnalyticsDayPoint {
  label: string;
  date: string;
  value: number;
  orders: number;
}

export interface OwnerAnalyticsBreakdownPoint {
  name: string;
  value: number;
}

export interface OwnerAnalyticsBestSeller {
  name: string;
  sold: number;
}

export interface OwnerAnalyticsData {
  period: 'week' | 'month';
  summary: OwnerAnalyticsSummary;
  revenue_by_day: OwnerAnalyticsDayPoint[];
  order_type_breakdown: OwnerAnalyticsBreakdownPoint[];
  peak_hours: number[][];
  best_selling_items: OwnerAnalyticsBestSeller[];
}

type AnalyticsResponse = {
  success: boolean;
  data: OwnerAnalyticsData;
  message: string;
};

export const getOwnerAnalytics = (
  restaurantId: number,
  params?: { period?: 'week' | 'month'; branch_id?: number },
) =>
  axios
    .get<AnalyticsResponse>(`/api/restaurants/my/${restaurantId}/analytics/`, { params })
    .then((res) => {
      if (!res.data.success) throw new Error('Failed to load analytics');
      return res.data.data;
    });

export const downloadOwnerAnalyticsCsv = async (
  restaurantId: number,
  params?: { period?: 'week' | 'month'; branch_id?: number },
) => {
  const response = await axios.get(`/api/restaurants/my/${restaurantId}/analytics/`, {
    params: { ...params, export: 'csv' },
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `analytics-${restaurantId}.csv`;
  link.click();
  window.URL.revokeObjectURL(url);
};
