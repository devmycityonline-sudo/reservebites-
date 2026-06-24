import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
  errors?: Record<string, unknown>;
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || response?.data?.message || 'Request failed'));
  }
  return response.data.data;
}

async function request<T>(promise: Promise<AxiosResponse<ApiEnvelope<T>>>): Promise<T> {
  const response = await promise;
  return unwrap(response);
}

export interface AgentEarningLine {
  id: number;
  order_id: number;
  order_number: string;
  base_pay: string;
  distance_km: string;
  distance_pay: string;
  tip_amount: string;
  peak_bonus: string;
  peak_rule_name?: string | null;
  special_bonus: string;
  special_bonus_name?: string | null;
  milestone_bonus: string;
  milestone_rule_name?: string | null;
  surge_multiplier: string;
  gross_earning: string;
  is_cod: boolean;
  cod_amount: string;
  cod_collected: boolean;
  cod_deposited: boolean;
  cod_deposit_reference?: string;
  status: string;
  created_at: string;
}

export interface EarningsSummary {
  total_earned: string | number;
  orders_completed: number;
  cod_pending: string | number;
  surge_active: boolean;
  surge_multiplier: string | number;
}

export interface AgentPayout {
  id: number;
  week_start: string;
  week_end: string;
  total_deliveries: number;
  total_gross_earning: string;
  total_cod_collected: string;
  total_cod_deposited: string;
  cod_outstanding: string;
  net_payout: string;
  status: string;
  paid_at: string | null;
  payment_reference: string;
  hold_reason?: string;
}

export interface MilestoneProgress {
  id: number;
  name: string;
  milestone_type: string;
  target_count: number;
  bonus_amount: string;
  current_count: number;
  progress_percent: number;
}

export interface DeliveryPricingConfig {
  id: number;
  base_pay_per_delivery: string;
  free_km: string;
  pay_per_extra_km: string;
  platform_fee: string;
  lane_fee: string;
  max_cod_per_day: string;
  cod_deposit_day: string;
  surge_multiplier: string;
  surge_min_online_agents: number;
  surge_min_pending_orders: number;
  surge_active: boolean;
  is_active: boolean;
}

export interface PeakHourRule {
  id?: number;
  name: string;
  days: string[];
  start_time: string;
  end_time: string;
  bonus_amount: string;
  bonus_multiplier: string;
  bonus_type: 'flat' | 'multiplier';
  is_active: boolean;
}

export interface SpecialBonus {
  id?: number;
  name: string;
  bonus_amount: string;
  start_datetime: string;
  end_datetime: string;
  is_active: boolean;
  is_currently_active?: boolean;
}

export interface MilestoneRule {
  id?: number;
  name: string;
  milestone_type: string;
  target_count: number;
  bonus_amount: string;
  is_active: boolean;
  agents_hit_today?: number;
}

export interface CodOutstandingRow {
  agent_id: number;
  agent_name: string;
  agent_phone: string;
  cod_outstanding: string;
  oldest_pending_days: number;
  pending_orders: number;
}

export const deliveryEarningsApi = {
  today: () =>
    request(
      api.get<ApiEnvelope<{ summary: EarningsSummary; orders: AgentEarningLine[] }>>(
        '/api/delivery/earnings/today/',
      ),
    ),

  thisWeek: () =>
    request(
      api.get<
        ApiEnvelope<{
          week_start: string;
          week_end: string;
          payout: AgentPayout;
          cod_deposit_day: string;
        }>
      >('/api/delivery/earnings/this-week/'),
    ),

  history: () =>
    request(api.get<ApiEnvelope<AgentEarningLine[]>>('/api/delivery/earnings/history/')),

  milestones: () =>
    request(api.get<ApiEnvelope<MilestoneProgress[]>>('/api/delivery/earnings/milestones/')),

  codPending: () =>
    request(
      api.get<
        ApiEnvelope<{
          total_outstanding: string;
          max_cod_per_day: string;
          collected_today: string;
          orders: AgentEarningLine[];
        }>
      >('/api/delivery/cod/pending/'),
    ),

  markCodCollected: (orderId: number) =>
    request(
      api.post<ApiEnvelope<AgentEarningLine>>(`/api/delivery/cod/${orderId}/mark-collected/`),
    ),

  markCodDeposited: (orderId: number, reference: string) =>
    request(
      api.post<ApiEnvelope<AgentEarningLine>>(`/api/delivery/cod/${orderId}/mark-deposited/`, {
        reference,
      }),
    ),

  payouts: () => request(api.get<ApiEnvelope<AgentPayout[]>>('/api/delivery/payouts/')),

  submitTip: (orderNumber: string, amount: number) =>
    request(
      api.post<ApiEnvelope<{ amount: string; order_number: string }>>(
        `/api/orders/${orderNumber}/tip/`,
        { amount },
      ),
    ),
};

export const adminDeliveryEarningsApi = {
  getPricingConfig: () =>
    request(
      api.get<
        ApiEnvelope<{
          config: DeliveryPricingConfig;
          active_rules_preview: string[];
          history: Array<{ id: number; snapshot: Record<string, unknown>; changed_by_name: string; created_at: string }>;
        }>
      >('/api/admin/delivery/pricing-config/'),
    ),

  savePricingConfig: (data: Partial<DeliveryPricingConfig>) =>
    request(
      api.post<ApiEnvelope<DeliveryPricingConfig>>('/api/admin/delivery/pricing-config/', data),
    ),

  peakHours: () =>
    request(
      api.get<ApiEnvelope<{ results: PeakHourRule[]; active_now: string[] }>>(
        '/api/admin/delivery/peak-hours/',
      ),
    ),

  createPeakHour: (data: PeakHourRule) =>
    request(api.post<ApiEnvelope<PeakHourRule>>('/api/admin/delivery/peak-hours/', data)),

  updatePeakHour: (id: number, data: PeakHourRule) =>
    request(api.put<ApiEnvelope<PeakHourRule>>(`/api/admin/delivery/peak-hours/${id}/`, data)),

  deletePeakHour: (id: number) =>
    request(api.delete<ApiEnvelope<unknown>>(`/api/admin/delivery/peak-hours/${id}/`)),

  specialBonuses: () =>
    request(api.get<ApiEnvelope<SpecialBonus[]>>('/api/admin/delivery/special-bonuses/')),

  createSpecialBonus: (data: SpecialBonus) =>
    request(api.post<ApiEnvelope<SpecialBonus>>('/api/admin/delivery/special-bonuses/', data)),

  updateSpecialBonus: (id: number, data: Partial<SpecialBonus>) =>
    request(api.put<ApiEnvelope<SpecialBonus>>(`/api/admin/delivery/special-bonuses/${id}/`, data)),

  deleteSpecialBonus: (id: number) =>
    request(api.delete<ApiEnvelope<unknown>>(`/api/admin/delivery/special-bonuses/${id}/`)),

  milestoneRules: () =>
    request(api.get<ApiEnvelope<MilestoneRule[]>>('/api/admin/delivery/milestone-rules/')),

  createMilestoneRule: (data: MilestoneRule) =>
    request(api.post<ApiEnvelope<MilestoneRule>>('/api/admin/delivery/milestone-rules/', data)),

  updateMilestoneRule: (id: number, data: Partial<MilestoneRule>) =>
    request(api.put<ApiEnvelope<MilestoneRule>>(`/api/admin/delivery/milestone-rules/${id}/`, data)),

  deleteMilestoneRule: (id: number) =>
    request(api.delete<ApiEnvelope<unknown>>(`/api/admin/delivery/milestone-rules/${id}/`)),

  earnings: (agentId?: number) =>
    request(
      api.get<ApiEnvelope<AgentEarningLine[]>>('/api/admin/delivery/earnings/', {
        params: agentId ? { agent_id: agentId } : undefined,
      }),
    ),

  payouts: () => request(api.get<ApiEnvelope<AgentPayout[]>>('/api/admin/delivery/payouts/')),

  approvePayout: (id: number, payment_reference?: string) =>
    request(
      api.post<ApiEnvelope<AgentPayout>>(`/api/admin/delivery/payouts/${id}/approve/`, {
        payment_reference,
      }),
    ),

  holdPayout: (id: number, reason: string) =>
    request(
      api.post<ApiEnvelope<AgentPayout>>(`/api/admin/delivery/payouts/${id}/hold/`, { reason }),
    ),

  bulkApprovePayouts: (payoutIds: number[]) =>
    request(
      api.post<ApiEnvelope<{ updated: number }>>('/api/admin/delivery/payouts/bulk-approve/', {
        payout_ids: payoutIds,
      }),
    ),

  codOutstanding: () =>
    request(api.get<ApiEnvelope<CodOutstandingRow[]>>('/api/admin/delivery/cod-outstanding/')),

  markAgentCodDeposited: (agentId: number, reference?: string) =>
    request(
      api.post<ApiEnvelope<{ updated: number }>>(
        `/api/admin/delivery/cod/${agentId}/mark-deposited/`,
        { reference },
      ),
    ),

  toggleSurge: (surge_active?: boolean) =>
    request(
      api.post<ApiEnvelope<DeliveryPricingConfig>>('/api/admin/delivery/surge/', {
        ...(surge_active !== undefined ? { surge_active } : {}),
      }),
    ),
};

export function parseMoney(value: string | number | null | undefined): number {
  const n = parseFloat(String(value ?? '0'));
  return Number.isFinite(n) ? n : 0;
}
