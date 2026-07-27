import { resolveMediaUrl } from '@/lib/mediaUrl';
import { clearPosDeviceSession, savePosDeviceSession } from '@/lib/deviceSession';
import { saveStaffSaasAccessSnapshot, type StaffSaasAccess } from '@/lib/staffSaasAccess';
 
export const STAFF_KEYS = {
  access: 'staff_access',
  refresh: 'staff_refresh',
  permissions: 'staff_permissions',
  staffId: 'staff_id',
  staffRole: 'staff_role',
  userId: 'staff_user_id',
  restaurantId: 'staff_restaurant_id',
  restaurantName: 'staff_restaurant_name',
  restaurantLogo: 'staff_restaurant_logo',
  restaurantSlug: 'staff_restaurant_slug',
  branchId: 'staff_branch_id',
  branchName: 'staff_branch_name',
  branchCode: 'staff_branch_code',
  branchAddress: 'staff_branch_address',
  hasAllBranches: 'staff_has_all_branches',
  staffName: 'staff_name',
  username: 'staff_username',
  posSessionId: 'staff_pos_session_id',
  saasAccess: 'staff_saas_access',
} as const;
 
export const STAFF_BRANCH_CHANGED_EVENT = 'staff-branch-changed';
 
export interface StaffPermissions {
  orders: boolean;
  menu: boolean;
  tables: boolean;
  reservations: boolean;
  takeaway: boolean;
  pos: boolean;
  kds: boolean;
  inventory: boolean;
}
 
export const DEFAULT_STAFF_PERMISSIONS: StaffPermissions = {
  orders: false,
  menu: false,
  tables: false,
  reservations: false,
  takeaway: false,
  pos: false,
  kds: false,
  inventory: false,
};
 
export type StaffRoleType = 'manager' | 'staff' | 'kitchen';

export interface StaffLoginData {
  access: string;
  refresh: string;
  role: string;
  staff_id: number;
  user_id: number;
  name: string;
  username: string;
  restaurant_id: number;
  restaurant_name: string;
  restaurant_slug: string;
  restaurant_logo: string | null;
  branch_id: number | null;
  branch_name: string | null;
  branch_code: string | null;
  branch_address: string | null;
  has_all_branches?: boolean;
  staff_role?: StaffRoleType;
  permissions: StaffPermissions;
  pos_session_id?: string | null;
  saas_access?: StaffSaasAccess;
}
 
export interface StaffLoginBranding {
  restaurant_id: number;
  restaurant_name: string;
  restaurant_slug: string;
  restaurant_logo: string | null;
  restaurant_cover_color: string | null;
  branch_id: number;
  branch_name: string;
  branch_code: string;
  branch_address: string;
  branch_city: string;
}
 
export function getStaffAccessToken(): string | null {
  return localStorage.getItem(STAFF_KEYS.access);
}
 
export function getStaffRefreshToken(): string | null {
  return localStorage.getItem(STAFF_KEYS.refresh);
}
 
export function getStaffPermissions(): StaffPermissions {
  const raw = localStorage.getItem(STAFF_KEYS.permissions);
  if (!raw) return { ...DEFAULT_STAFF_PERMISSIONS };
  try {
    const parsed = JSON.parse(raw) as Partial<StaffPermissions>;
    const perms = { ...DEFAULT_STAFF_PERMISSIONS, ...parsed };
    if (parsed.inventory === undefined) {
      if (perms.pos) {
        perms.inventory = true;
      } else if (perms.kds && perms.menu && !perms.tables) {
        perms.inventory = true;
      }
    }
    return perms;
  } catch {
    return { ...DEFAULT_STAFF_PERMISSIONS };
  }
}
 
export function getStaffRestaurantId(): number | null {
  const stored = localStorage.getItem(STAFF_KEYS.restaurantId);
  if (!stored) return null;
  const parsed = Number(stored);
  return Number.isFinite(parsed) ? parsed : null;
}
 
export function getStaffBranchId(): number | null {
  const stored = localStorage.getItem(STAFF_KEYS.branchId);
  if (!stored) return null;
  const parsed = Number(stored);
  return Number.isFinite(parsed) ? parsed : null;
}
 
export function getStaffRestaurantSlug(): string | null {
  const slug = localStorage.getItem(STAFF_KEYS.restaurantSlug);
  return slug && slug.length > 0 ? slug : null;
}
 
export function getStaffBranchCode(): string | null {
  const code = localStorage.getItem(STAFF_KEYS.branchCode);
  return code && code.length > 0 ? code : null;
}
 
export function getStaffRestaurantName(): string | null {
  return localStorage.getItem(STAFF_KEYS.restaurantName);
}
 
export function getStaffRestaurantLogo(): string | null {
  const logo = localStorage.getItem(STAFF_KEYS.restaurantLogo);
  if (!logo || logo.length === 0) return null;
  return resolveMediaUrl(logo) || null;
}
 
export function getStaffBranchName(): string | null {
  return localStorage.getItem(STAFF_KEYS.branchName);
}
 
export function getStaffHasAllBranches(): boolean {
  return localStorage.getItem(STAFF_KEYS.hasAllBranches) === '1';
}
 
export function setStaffActiveBranch(branch: {
  id: number;
  name: string;
  branch_code: string;
  address?: string | null;
}) {
  localStorage.setItem(STAFF_KEYS.branchId, String(branch.id));
  localStorage.setItem(STAFF_KEYS.branchName, branch.name);
  localStorage.setItem(STAFF_KEYS.branchCode, branch.branch_code);
  localStorage.setItem(STAFF_KEYS.branchAddress, branch.address ?? '');
  window.dispatchEvent(new Event(STAFF_BRANCH_CHANGED_EVENT));
}
 
export function getStaffRole(): StaffRoleType | null {
  const role = localStorage.getItem(STAFF_KEYS.staffRole);
  if (role === 'manager' || role === 'staff' || role === 'kitchen') {
    return role;
  }
  return null;
}

export function isStaffManager(): boolean {
  const role = getStaffRole();
  if (role === 'manager') return true;
  // Sessions created before staff_role was stored: managers are usually POS-enabled
  if (!role && getStaffPermissions().pos) return true;
  return false;
}

export function getStaffId(): number | null {
  const raw = localStorage.getItem(STAFF_KEYS.staffId);
  if (!raw) return null;
  const id = Number(raw);
  return Number.isFinite(id) ? id : null;
}

/** Modules beyond the classic waiter preset (orders + tables). */
const FLOOR_MANAGER_MODULES: (keyof StaffPermissions)[] = [
  'menu',
  'reservations',
  'takeaway',
  'pos',
  'kds',
  'inventory',
];

/**
 * Floor managers (and owners on the restaurant panel) keep full table controls.
 * Waiter-level = tables access without elevated modules / manager role.
 */
export function isStaffFloorManager(
  perms?: StaffPermissions,
  role?: StaffRoleType | null,
): boolean {
  const resolvedRole = role !== undefined ? role : getStaffRole();
  if (resolvedRole === 'manager') return true;
  const p = perms ?? getStaffPermissions();
  return FLOOR_MANAGER_MODULES.some((key) => Boolean(p[key]));
}

export function getStaffName(): string | null {
  return localStorage.getItem(STAFF_KEYS.staffName);
}
 
export function buildStaffLoginPath(slug?: string | null, code?: string | null): string {
  if (slug && code) {
    return `/restaurant-staff/${slug}/${code}/login`;
  }
  return '/restaurant-staff/invalid';
}
 
export function saveStaffSession(data: StaffLoginData) {
  localStorage.setItem(STAFF_KEYS.access, data.access);
  localStorage.setItem(STAFF_KEYS.refresh, data.refresh);
  localStorage.setItem(STAFF_KEYS.permissions, JSON.stringify(data.permissions));
  localStorage.setItem(STAFF_KEYS.staffId, String(data.staff_id));
  localStorage.setItem(STAFF_KEYS.userId, String(data.user_id));
  localStorage.setItem(STAFF_KEYS.restaurantId, String(data.restaurant_id));
  localStorage.setItem(STAFF_KEYS.restaurantName, data.restaurant_name);
  localStorage.setItem(STAFF_KEYS.restaurantLogo, data.restaurant_logo ?? '');
  localStorage.setItem(STAFF_KEYS.restaurantSlug, data.restaurant_slug);
  localStorage.setItem(STAFF_KEYS.branchId, data.branch_id != null ? String(data.branch_id) : '');
  localStorage.setItem(STAFF_KEYS.branchName, data.branch_name ?? '');
  localStorage.setItem(STAFF_KEYS.branchCode, data.branch_code ?? '');
  localStorage.setItem(STAFF_KEYS.branchAddress, data.branch_address ?? '');
  localStorage.setItem(
    STAFF_KEYS.hasAllBranches,
    data.has_all_branches ? '1' : '0',
  );
  localStorage.setItem(STAFF_KEYS.staffRole, data.staff_role ?? 'staff');
  localStorage.setItem(STAFF_KEYS.staffName, data.name);
  localStorage.setItem(STAFF_KEYS.username, data.username);
  localStorage.setItem(STAFF_KEYS.posSessionId, data.pos_session_id ?? '');
  if (data.pos_session_id && data.branch_id != null) {
    savePosDeviceSession({ sessionId: data.pos_session_id, branchId: data.branch_id });
  }
  if (data.saas_access) {
    saveStaffSaasAccessSnapshot({
      live_ops_allowed: Boolean(data.saas_access.live_ops_allowed),
      access: data.saas_access,
    });
  }
}
 
export function getStaffPosSessionId(): string | null {
  const id = localStorage.getItem(STAFF_KEYS.posSessionId);
  return id && id.length > 0 ? id : null;
}

export function clearStaffSession() {
  clearPosDeviceSession();
  Object.values(STAFF_KEYS).forEach((key) => localStorage.removeItem(key));
}
 
export function isStaffAuthenticated(): boolean {
  return Boolean(getStaffAccessToken());
}
 
export const PANEL_MODULE_TO_PERMISSION: Record<string, keyof StaffPermissions> = {
  live_orders: 'kds',
  menu_management: 'menu',
  table_management: 'tables',
  walkin_queue: 'tables',
  reservations: 'reservations',
  takeaway_drive: 'takeaway',
  order_history: 'orders',
  inventory: 'inventory',
};
 
export function getRestaurantInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}
 
 