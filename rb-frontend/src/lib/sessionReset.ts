/**
 * Single-session policy: wipe every portal / staff / kiosk auth key
 * so at most one role can be signed in in this browser.
 *
 * Key names are listed here (not imported from staff/kiosk modules)
 * to avoid circular imports with saveStaffSession / saveKioskSession.
 */

import { logoutAll as clearPortalSessions } from '@/lib/auth';
import { clearActiveRestaurantAndBranch } from '@/services/restaurantService';

export const SESSION_RESET_EVENT = 'rb-session-reset';

const STAFF_STORAGE_KEYS = [
  'staff_access',
  'staff_refresh',
  'staff_permissions',
  'staff_id',
  'staff_user_id',
  'staff_restaurant_id',
  'staff_restaurant_name',
  'staff_restaurant_logo',
  'staff_restaurant_slug',
  'staff_branch_id',
  'staff_branch_name',
  'staff_branch_code',
  'staff_branch_address',
  'staff_has_all_branches',
  'staff_name',
  'staff_username',
] as const;

const KIOSK_STORAGE_KEYS = [
  'rb_kiosk_token',
  'rb_kiosk_branch_id',
  'rb_kiosk_restaurant_slug',
  'rb_kiosk_restaurant_name',
  'rb_kiosk_name',
] as const;

/** Wipe all auth-related localStorage for every portal, then signal query-cache reset. */
export function clearAllBrowserSessions(): void {
  clearPortalSessions();
  STAFF_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  KIOSK_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  clearActiveRestaurantAndBranch();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_RESET_EVENT));
  }
}
