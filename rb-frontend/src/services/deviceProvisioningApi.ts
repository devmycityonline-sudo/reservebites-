import api from '@/lib/axios';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
};

function unwrap<T>(res: { data: ApiEnvelope<T> }): T {
  if (!res.data?.success) {
    throw new Error('Request failed');
  }
  return res.data.data;
}

export type DevicePricingConfig = {
  per_outlet_price: string;
  kiosk_addon_price: string;
  pos_addon_price: string;
  kds_addon_price: string;
  is_configured?: boolean;
  updated_at?: string;
};

export type BranchCostBreakdown = {
  outlet_fee: string;
  extra_kiosk_cost: string;
  extra_pos_cost: string;
  extra_kds_cost: string;
  monthly_cost: string;
};

export type BranchDeviceAllocationRow = {
  branch_id: number;
  branch_name: string;
  branch_code: string;
  is_primary: boolean;
  is_active: boolean;
  kiosk_qty: number;
  pos_qty: number;
  kds_qty: number;
  outlet_fee: string;
  extra_kiosk_cost: string;
  extra_pos_cost: string;
  extra_kds_cost: string;
  monthly_cost: string;
};

export type RestaurantDeviceAllocationRow = {
  restaurant_id: number;
  restaurant_name: string;
  number_of_outlets: number;
  branch_count: number;
  monthly_cost_total: number;
  branches: BranchDeviceAllocationRow[];
};

export function computeBranchMonthlyDeviceCost(
  quantities: { kiosk: number; pos: number; kds: number },
  pricing: DevicePricingConfig,
): number {
  const outletFee = Number(pricing.per_outlet_price) || 0;
  const extraKiosk =
    Math.max(0, quantities.kiosk - 1) * (Number(pricing.kiosk_addon_price) || 0);
  const extraPos = Math.max(0, quantities.pos - 1) * (Number(pricing.pos_addon_price) || 0);
  const extraKds = Math.max(0, quantities.kds - 1) * (Number(pricing.kds_addon_price) || 0);
  return outletFee + extraKiosk + extraPos + extraKds;
}

/** @deprecated Use computeBranchMonthlyDeviceCost — kept for OwnerBranchForm qty field names. */
export function computeMonthlyDeviceCost(
  quantities: { kiosk_qty: number; pos_qty: number; kds_qty: number },
  pricing: DevicePricingConfig,
): number {
  return computeBranchMonthlyDeviceCost(
    {
      kiosk: quantities.kiosk_qty,
      pos: quantities.pos_qty,
      kds: quantities.kds_qty,
    },
    pricing,
  );
}

export function computeRestaurantMonthlyDeviceCost(
  branchQuantities: Array<{ kiosk: number; pos: number; kds: number }>,
  pricing: DevicePricingConfig,
): number {
  return branchQuantities.reduce(
    (total, qty) => total + computeBranchMonthlyDeviceCost(qty, pricing),
    0,
  );
}

export const deviceProvisioningApi = {
  getPricing: () => api.get<ApiEnvelope<DevicePricingConfig>>('/api/device-pricing/').then(unwrap),

  getAdminPricing: () =>
    api.get<ApiEnvelope<DevicePricingConfig>>('/api/admin/device-pricing/').then(unwrap),

  saveAdminPricing: (payload: Partial<DevicePricingConfig>) =>
    api.put<ApiEnvelope<DevicePricingConfig>>('/api/admin/device-pricing/', payload).then(unwrap),

  listAdminAllocations: () =>
    api.get<ApiEnvelope<RestaurantDeviceAllocationRow[]>>('/api/admin/device-allocations/').then(unwrap),
};
