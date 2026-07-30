/**
 * Canonical localStorage keys for every auth portal / staff / kiosk session.
 *
 * Keep wipe lists and writers in sync by importing from here — do not duplicate
 * key strings in sessionReset, saveStaffSession, or logout paths.
 * This module must not import auth/staff/kiosk modules (avoids circular deps).
 */

export const PORTAL_AUTH_KEYS = {
  owner: {
    access: 'rb_access',
    refresh: 'rb_refresh',
    user: 'rb_user',
  },
  admin: {
    access: 'rb_admin_access',
    refresh: 'rb_admin_refresh',
    user: 'rb_admin_user',
  },
  customer: {
    access: 'rb_customer_access',
    refresh: 'rb_customer_refresh',
    user: 'rb_customer_user',
  },
  delivery: {
    access: 'rb_delivery_access',
    refresh: 'rb_delivery_refresh',
    user: 'rb_delivery_user',
  },
} as const;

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

export const KIOSK_KEYS = {
  token: 'rb_kiosk_token',
  branchId: 'rb_kiosk_branch_id',
  restaurantSlug: 'rb_kiosk_restaurant_slug',
  restaurantName: 'rb_kiosk_restaurant_name',
  kioskName: 'rb_kiosk_name',
} as const;

/** POS device binding stored alongside staff POS sessions. */
export const POS_DEVICE_SESSION_KEY = 'pos_device_session';

export const PORTAL_STORAGE_KEYS = [
  ...Object.values(PORTAL_AUTH_KEYS.owner),
  ...Object.values(PORTAL_AUTH_KEYS.admin),
  ...Object.values(PORTAL_AUTH_KEYS.customer),
  ...Object.values(PORTAL_AUTH_KEYS.delivery),
] as const;

export const STAFF_STORAGE_KEYS = Object.values(STAFF_KEYS);

export const KIOSK_STORAGE_KEYS = Object.values(KIOSK_KEYS);

/** Every auth-related key cleared by clearAllBrowserSessions. */
export const ALL_AUTH_STORAGE_KEYS = [
  ...PORTAL_STORAGE_KEYS,
  ...STAFF_STORAGE_KEYS,
  ...KIOSK_STORAGE_KEYS,
  POS_DEVICE_SESSION_KEY,
] as const;
