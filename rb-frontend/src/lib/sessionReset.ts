/**
 * Single-session policy: wipe every portal / staff / kiosk auth key
 * so at most one role can be signed in in this browser.
 *
 * Key lists live in authStorageKeys (shared with saveStaffSession / saveKioskSession)
 * so wipe and write paths cannot drift apart.
 */

import { logoutAll as clearPortalSessions } from '@/lib/auth';
import {
  KIOSK_STORAGE_KEYS,
  POS_DEVICE_SESSION_KEY,
  STAFF_STORAGE_KEYS,
} from '@/lib/authStorageKeys';
import { clearActiveRestaurantAndBranch } from '@/services/restaurantService';

export const SESSION_RESET_EVENT = 'rb-session-reset';

/** Wipe all auth-related localStorage for every portal, then signal query-cache reset. */
export function clearAllBrowserSessions(): void {
  clearPortalSessions();
  STAFF_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  KIOSK_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  localStorage.removeItem(POS_DEVICE_SESSION_KEY);
  clearActiveRestaurantAndBranch();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_RESET_EVENT));
  }
}
