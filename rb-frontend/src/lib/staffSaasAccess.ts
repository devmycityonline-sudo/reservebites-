import { STAFF_KEYS } from '@/lib/staffAuth';

export type StaffSaasAccess = {
  status: string | null;
  write_allowed: boolean;
  live_ops_allowed: boolean;
  needs_plan_selection: boolean;
  cancel_at_period_end?: boolean;
  trial_days_remaining?: number | null;
  trial_ends_at?: string | null;
  trial_period_days?: number;
  past_due_grace_active?: boolean;
  payment_failed_at?: string | null;
  plan_id?: number | null;
  billing_cycle?: string | null;
  next_billing_date?: string | null;
  features?: Partial<Record<'pos' | 'kds' | 'kiosk' | 'captain_app' | 'delivery', boolean>>;
  branch_id?: number | null;
};

export type StaffSaasAccessSnapshot = {
  live_ops_allowed: boolean;
  access: StaffSaasAccess;
  features?: StaffSaasAccess['features'];
};

export function readStaffSaasAccessSnapshot(): StaffSaasAccessSnapshot | null {
  const raw = localStorage.getItem(STAFF_KEYS.saasAccess);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StaffSaasAccessSnapshot;
  } catch {
    return null;
  }
}

export function saveStaffSaasAccessSnapshot(snapshot: StaffSaasAccessSnapshot) {
  localStorage.setItem(STAFF_KEYS.saasAccess, JSON.stringify(snapshot));
}

export function staffLiveOpsAllowedFromCache(): boolean | null {
  const snapshot = readStaffSaasAccessSnapshot();
  if (!snapshot) return null;
  return Boolean(snapshot.live_ops_allowed);
}
