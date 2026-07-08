import { clearAllBrowserSessions } from '@/lib/sessionReset';

export const KIOSK_KEYS = {
  token: 'rb_kiosk_token',
  branchId: 'rb_kiosk_branch_id',
  restaurantSlug: 'rb_kiosk_restaurant_slug',
  restaurantName: 'rb_kiosk_restaurant_name',
  kioskName: 'rb_kiosk_name',
} as const;

export function getKioskToken(): string | null {
  return localStorage.getItem(KIOSK_KEYS.token);
}

export function saveKioskSession(data: {
  kiosk_token: string;
  branch: { id: number };
  restaurant: { slug: string; name: string };
  kiosk: { name: string };
}) {
  // Force single-session: wipe every other portal / staff session first.
  clearAllBrowserSessions();

  localStorage.setItem(KIOSK_KEYS.token, data.kiosk_token);
  localStorage.setItem(KIOSK_KEYS.branchId, String(data.branch.id));
  localStorage.setItem(KIOSK_KEYS.restaurantSlug, data.restaurant.slug);
  localStorage.setItem(KIOSK_KEYS.restaurantName, data.restaurant.name);
  localStorage.setItem(KIOSK_KEYS.kioskName, data.kiosk.name);
}

export function getKioskName(): string | null {
  return localStorage.getItem(KIOSK_KEYS.kioskName);
}

export function clearKioskSession() {
  Object.values(KIOSK_KEYS).forEach((key) => localStorage.removeItem(key));
}

export function logoutKiosk(): void {
  clearKioskSession();
}

export function isKioskAuthenticated(): boolean {
  return Boolean(getKioskToken());
}

/** True on /kiosk and /kiosk/setup — customer cart/auth must not run here. */
export function isKioskRoute(pathname: string): boolean {
  return pathname === '/kiosk' || pathname.startsWith('/kiosk/');
}
