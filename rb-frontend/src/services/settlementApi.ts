import axios from '@/lib/axios';

export type SettlementStatus =
  | 'pending'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'on_hold'
  | 'held';

export interface SettlementOrderRow {
  order_id: number;
  order_number: string;
  service_type: string;
  total_amount: string;
  status: string;
  completed_at: string;
}

export interface Settlement {
  id: number;
  week_start: string;
  week_end: string;
  total_orders: number;
  gross_amount: string;
  commission_rate: string;
  commission_amount: string;
  net_payout: string;
  status: SettlementStatus;
  bank_account_snapshot: Record<string, unknown>;
  transaction_id: string;
  paid_at: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  orders?: SettlementOrderRow[];
  restaurant_id?: number;
  restaurant_name?: string;
}

export interface OwnerSettlementsResponse {
  current_week: Settlement | null;
  results: Settlement[];
}

export interface PayoutBankDetail {
  account_holder_name: string;
  account_number_masked: string;
  ifsc_code: string;
  bank_name: string;
  branch_name: string;
  upi_id: string;
  is_verified: boolean;
  verified_at: string | null;
}

export interface PayoutBankPayload {
  restaurant_id?: number;
  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  bank_name: string;
  branch_name?: string;
  upi_id?: string;
}

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
};

const unwrap = <T,>(res: { data: ApiEnvelope<T> }): T => {
  if (!res.data.success) throw new Error(res.data.message || 'Request failed');
  return res.data.data;
};

export const getOwnerSettlements = (restaurantId: number, branchId: number) =>
  axios
    .get<ApiEnvelope<OwnerSettlementsResponse>>('/api/owner/settlements/', {
      params: { restaurant_id: restaurantId, branch_id: branchId },
    })
    .then(unwrap);

export const getOwnerSettlementDetail = (
  settlementId: number,
  restaurantId: number,
  branchId: number,
) =>
  axios
    .get<ApiEnvelope<Settlement>>(`/api/owner/settlements/${settlementId}/`, {
      params: { restaurant_id: restaurantId, branch_id: branchId },
    })
    .then(unwrap);

export const getOwnerPayoutBank = (restaurantId: number) =>
  axios
    .get<ApiEnvelope<PayoutBankDetail>>('/api/owner/payout-bank/', {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);

export const saveOwnerPayoutBank = (payload: PayoutBankPayload) =>
  axios.post<ApiEnvelope<PayoutBankDetail>>('/api/owner/payout-bank/', payload).then(unwrap);

export const downloadOwnerSettlementsCsv = async (restaurantId: number, branchId: number) => {
  const response = await axios.get(`/api/restaurants/my/${restaurantId}/settlements/`, {
    params: { export: 'csv', branch_id: branchId },
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `settlements-${restaurantId}-branch-${branchId}.csv`;
  link.click();
  window.URL.revokeObjectURL(url);
};

// Admin
export const getAdminSettlements = (params?: {
  status?: string;
  restaurant_id?: number;
  week_start?: string;
}) =>
  axios.get<ApiEnvelope<Settlement[]>>('/api/admin/settlements/', { params }).then(unwrap);

export const generateAdminSettlements = (week_start?: string) =>
  axios
    .post<ApiEnvelope<{ generated_count: number }>>('/api/admin/settlements/generate/', {
      week_start,
    })
    .then(unwrap);

export const markAdminSettlementPaid = (settlementId: number, transaction_id: string) =>
  axios
    .post<ApiEnvelope<Settlement>>(`/api/admin/settlements/${settlementId}/mark-paid/`, {
      transaction_id,
    })
    .then(unwrap);

export const verifyAdminPayoutBank = (restaurantId: number) =>
  axios
    .post<ApiEnvelope<PayoutBankDetail>>(`/api/admin/payout-bank/${restaurantId}/verify/`)
    .then(unwrap);

export const formatInr = (value: string | number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value));
