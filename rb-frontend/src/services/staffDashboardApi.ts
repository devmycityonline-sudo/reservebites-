import type { AxiosResponse } from 'axios';

import {
  STAFF_KEYS,
  type StaffPermissions,
  type StaffRoleType,
} from '@/lib/staffAuth';
import { staffHttp } from '@/lib/staffHttp';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
};

export type StaffDashboardModule = {
  key: string;
  panel_key: string;
  label: string;
  path: string;
  permission: keyof StaffPermissions;
  icon: string;
  enabled: boolean;
};

export type StaffDashboardData = {
  staff: {
    id: number;
    user_id: number;
    name: string;
    username: string;
    role: StaffRoleType;
  };
  restaurant: {
    id: number;
    name: string;
    slug: string;
    logo: string | null;
  };
  branch: {
    id: number;
    name: string;
    branch_code: string;
  } | null;
  has_all_branches: boolean;
  permissions: StaffPermissions;
  allowed_modules_count: number;
  modules: StaffDashboardModule[];
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || response?.data?.message || 'Request failed'));
  }
  return response.data.data;
}

export function syncStaffDashboardToStorage(data: StaffDashboardData) {
  localStorage.setItem(STAFF_KEYS.permissions, JSON.stringify(data.permissions));
  localStorage.setItem(STAFF_KEYS.staffId, String(data.staff.id));
  localStorage.setItem(STAFF_KEYS.userId, String(data.staff.user_id));
  localStorage.setItem(STAFF_KEYS.staffName, data.staff.name);
  localStorage.setItem(STAFF_KEYS.username, data.staff.username);
  localStorage.setItem(STAFF_KEYS.staffRole, data.staff.role);
  localStorage.setItem(STAFF_KEYS.restaurantId, String(data.restaurant.id));
  localStorage.setItem(STAFF_KEYS.restaurantName, data.restaurant.name);
  localStorage.setItem(STAFF_KEYS.restaurantSlug, data.restaurant.slug);
  localStorage.setItem(STAFF_KEYS.restaurantLogo, data.restaurant.logo ?? '');
  localStorage.setItem(STAFF_KEYS.hasAllBranches, data.has_all_branches ? '1' : '0');
  if (data.branch) {
    localStorage.setItem(STAFF_KEYS.branchId, String(data.branch.id));
    localStorage.setItem(STAFF_KEYS.branchName, data.branch.name);
    localStorage.setItem(STAFF_KEYS.branchCode, data.branch.branch_code);
  }
}

export async function getStaffDashboard(branchId?: number | null): Promise<StaffDashboardData> {
  const params = branchId != null ? { branch_id: branchId } : undefined;
  const response = await staffHttp.get<ApiEnvelope<StaffDashboardData>>('/api/staff/dashboard/', {
    params,
  });
  return unwrap(response);
}
