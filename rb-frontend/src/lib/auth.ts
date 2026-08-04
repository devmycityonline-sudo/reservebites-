import type { AuthUser } from '@/types/auth';
import { PORTAL_AUTH_KEYS } from '@/lib/authStorageKeys';

const OW = PORTAL_AUTH_KEYS.owner;
const AD = PORTAL_AUTH_KEYS.admin;
const CU = PORTAL_AUTH_KEYS.customer;
const DA = PORTAL_AUTH_KEYS.delivery;

export type SessionRole = 'customer' | 'restaurant_owner' | 'super_admin' | 'area_admin' | 'delivery_agent';
export type ActivePortalRole = 'admin' | 'owner' | 'delivery' | 'customer';

const OWNER_RESTAURANT_PREFIXES = [
  '/restaurant-panel',
  '/restaurant-staff',
  '/restaurant/login',
  '/restaurant/register',
  '/restaurant/application',
];

export function isAdminPath(pathname: string): boolean {
  if (pathname.startsWith('/admin/login')) {
    return Boolean(getAdminAccessToken() && getAdminUser());
  }
  return pathname.startsWith('/admin') && !pathname.startsWith('/admin/login');
}

export function isAdminPanelRole(role?: string | null): boolean {
  return role === 'super_admin' || role === 'area_admin';
}

export function isSuperAdminRole(role?: string | null, isSuperAdminFlag?: boolean): boolean {
  return role === 'super_admin' || isSuperAdminFlag === true;
}

export function isOwnerPortalPath(pathname: string): boolean {
  if (OWNER_RESTAURANT_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return true;
  }
  if (pathname === '/restaurant') return true;
  if (/^\/restaurant\/[^/]+\/select-branch/.test(pathname)) return true;
  if (/^\/restaurant\/[^/]+\/branch\//.test(pathname)) return true;
  return false;
}

export function isDeliveryAgentPath(pathname: string): boolean {
  if (pathname.startsWith('/delivery-agent')) return true;
  if (pathname.startsWith('/delivery/login')) return true;
  if (pathname.startsWith('/delivery/register')) return true;
  if (pathname.startsWith('/delivery/dashboard')) return true;
  if (pathname === '/delivery-agent-panel' || pathname === '/agent-panel') return true;
  return false;
}

export function isCustomerPath(pathname: string): boolean {
  return !isAdminPath(pathname) && !isOwnerPortalPath(pathname) && !isDeliveryAgentPath(pathname);
}

const keys = (role?: string) => {
  if (role === 'super_admin' || role === 'area_admin') return AD;
  if (role === 'customer') return CU;
  if (role === 'delivery_agent') return DA;
  return OW;
};

const readUserFromStorage = (userKey: string): AuthUser | null => {
  const raw = localStorage.getItem(userKey);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
};

export const getCustomerUser = (): AuthUser | null => {
  const customer = readUserFromStorage(CU.user);
  if (customer?.role === 'customer') return customer;

  // Legacy: customer session stored in owner keys before split
  const legacy = readUserFromStorage(OW.user);
  return legacy?.role === 'customer' ? legacy : null;
};

export const getOwnerUser = (): AuthUser | null => {
  const owner = readUserFromStorage(OW.user);
  return owner?.role === 'restaurant_owner' ? owner : null;
};

export const getDeliveryAgentUser = (): AuthUser | null => {
  const agent = readUserFromStorage(DA.user);
  if (agent?.role === 'delivery_agent') return agent;

  const legacy = readUserFromStorage(OW.user);
  return legacy?.role === 'delivery_agent' ? legacy : null;
};

export const getAdminUser = (): AuthUser | null => {
  return readUserFromStorage(AD.user);
};

export const patchStoredAdminUser = (patch: Partial<AuthUser>): AuthUser | null => {
  const current = getAdminUser();
  if (!current) return null;
  const next = { ...current, ...patch };
  localStorage.setItem(AD.user, JSON.stringify(next));
  return next;
};

export const patchStoredOwnerUser = (patch: Partial<AuthUser>): AuthUser | null => {
  const current = getOwnerUser();
  if (!current) return null;
  const next = { ...current, ...patch };
  localStorage.setItem(OW.user, JSON.stringify(next));
  return next;
};

export const getCustomerAccessToken = (): string | null => {
  const direct = localStorage.getItem(CU.access);
  if (direct) return direct;
  const legacyUser = readUserFromStorage(OW.user);
  return legacyUser?.role === 'customer' ? localStorage.getItem(OW.access) : null;
};

export const getOwnerAccessToken = (): string | null => {
  const owner = getOwnerUser();
  return owner ? localStorage.getItem(OW.access) : null;
};

export const getDeliveryAgentAccessToken = (): string | null => {
  const direct = localStorage.getItem(DA.access);
  if (direct) return direct;
  const legacy = readUserFromStorage(OW.user);
  return legacy?.role === 'delivery_agent' ? localStorage.getItem(OW.access) : null;
};

export const getAdminAccessToken = (): string | null => localStorage.getItem(AD.access);

export const getCustomerRefreshToken = (): string | null => {
  const direct = localStorage.getItem(CU.refresh);
  if (direct) return direct;
  const legacyUser = readUserFromStorage(OW.user);
  return legacyUser?.role === 'customer' ? localStorage.getItem(OW.refresh) : null;
};

export const getOwnerRefreshToken = (): string | null => {
  const owner = getOwnerUser();
  return owner ? localStorage.getItem(OW.refresh) : null;
};

export const getDeliveryAgentRefreshToken = (): string | null => {
  const direct = localStorage.getItem(DA.refresh);
  if (direct) return direct;
  const legacy = readUserFromStorage(OW.user);
  return legacy?.role === 'delivery_agent' ? localStorage.getItem(OW.refresh) : null;
};

export const getAdminRefreshToken = (): string | null => localStorage.getItem(AD.refresh);

export const getAccessToken = () => {
  if (typeof window === 'undefined') return null;

  const { pathname } = window.location;
  if (isAdminPath(pathname)) return getAdminAccessToken();
  if (isOwnerPortalPath(pathname)) return getOwnerAccessToken();
  if (isDeliveryAgentPath(pathname)) return getDeliveryAgentAccessToken();
  return getCustomerAccessToken();
};

export const getRefreshToken = () => {
  if (typeof window === 'undefined') return null;

  const { pathname } = window.location;
  if (isAdminPath(pathname)) return getAdminRefreshToken();
  if (isOwnerPortalPath(pathname)) return getOwnerRefreshToken();
  if (isDeliveryAgentPath(pathname)) return getDeliveryAgentRefreshToken();
  return getCustomerRefreshToken();
};

export const getUser = (): AuthUser | null => {
  if (typeof window === 'undefined') return null;
  return resolveIdentity(window.location.pathname).user;
};

/**
 * Resolve which portal identity is active.
 * Single-session policy: at most one of admin/owner/delivery/customer exists.
 * Prefer the path-matching portal when present; otherwise return the sole session.
 */
export const resolveIdentity = (
  pathname: string,
): { user: AuthUser | null; role: ActivePortalRole | null } => {
  if (isAdminPath(pathname)) {
    const adminUser = getAdminUser();
    if (adminUser) return { user: adminUser, role: 'admin' };
  } else if (isOwnerPortalPath(pathname)) {
    const ownerUser = getOwnerUser();
    if (ownerUser) return { user: ownerUser, role: 'owner' };
  } else if (isDeliveryAgentPath(pathname)) {
    const deliveryUser = getDeliveryAgentUser();
    if (deliveryUser) return { user: deliveryUser, role: 'delivery' };
  } else {
    const customerUser = getCustomerUser();
    if (customerUser) return { user: customerUser, role: 'customer' };
  }

  // Sole remaining session (e.g. admin briefly on marketplace after login)
  const adminUser = getAdminUser();
  if (adminUser) return { user: adminUser, role: 'admin' };
  const ownerUser = getOwnerUser();
  if (ownerUser) return { user: ownerUser, role: 'owner' };
  const deliveryUser = getDeliveryAgentUser();
  if (deliveryUser) return { user: deliveryUser, role: 'delivery' };
  const customerUser = getCustomerUser();
  if (customerUser) return { user: customerUser, role: 'customer' };
  return { user: null, role: null };
};

export const getActiveRole = (): ActivePortalRole | null => {
  if (typeof window === 'undefined') return null;
  return resolveIdentity(window.location.pathname).role;
};

export const hasCustomerSession = (): boolean => {
  // Intentionally user-based so customer guards do not false-negative during token refresh windows.
  return Boolean(getCustomerUser());
};

export const getPreferredSessionRole = (): SessionRole | null => {
  if (typeof window === 'undefined') return null;

  const { pathname } = window.location;
  if (isAdminPath(pathname)) {
    const adminUser = getAdminUser();
    if (adminUser?.role === 'area_admin') return 'area_admin';
    if (adminUser?.role === 'super_admin') return 'super_admin';
    return getAdminUser() ? 'super_admin' : null;
  }
  if (isOwnerPortalPath(pathname)) {
    return getOwnerUser() ? 'restaurant_owner' : null;
  }
  if (isDeliveryAgentPath(pathname)) {
    return getDeliveryAgentUser() ? 'delivery_agent' : null;
  }
  if (isCustomerPath(pathname)) {
    return getCustomerUser() ? 'customer' : null;
  }
  return null;
};

export const isAuthenticated = () => !!getAccessToken();

export const clearAuth = (role?: string) => {
  const k = keys(role);
  [k.access, k.refresh, k.user].forEach((key) => localStorage.removeItem(key));

  // Clear legacy customer data from owner keys when signing out a customer
  if (role === 'customer') {
    const legacy = readUserFromStorage(OW.user);
    if (legacy?.role === 'customer') {
      [OW.access, OW.refresh, OW.user].forEach((key) => localStorage.removeItem(key));
    }
  }
};

export const AUTH_SESSION_EXPIRED_EVENT = 'rb-auth-session-expired';

export function loginPathForSessionRole(role: SessionRole): string {
  if (role === 'restaurant_owner') return '/restaurant/login';
  if (role === 'delivery_agent') return '/delivery-agent/login';
  if (role === 'super_admin' || role === 'area_admin') return '/admin/login';
  return '/';
}

/**
 * Wipe a dead JWT session (refresh already failed). UI should stop looking "logged in".
 * Optionally hard-redirect away from protected pages.
 */
export function expireAuthSession(
  role: SessionRole,
  options: { redirect?: boolean } = { redirect: true },
): void {
  clearAuth(role);
  if (typeof window === 'undefined') return;

  window.dispatchEvent(
    new CustomEvent(AUTH_SESSION_EXPIRED_EVENT, { detail: { role } }),
  );

  if (!options.redirect) return;

  const loginPath = loginPathForSessionRole(role);
  const { pathname } = window.location;
  if (pathname === loginPath || pathname.startsWith(`${loginPath}?`)) return;
  // Already on a public marketing page for owners — just refresh identity.
  if (role === 'restaurant_owner' && (pathname === '/restaurant' || pathname === '/restaurant/')) {
    return;
  }
  const next = `${loginPath}?session=expired`;
  if (`${pathname}${window.location.search}` === next) return;
  window.location.replace(next);
}

/** Clear all portal JWT key trios (customer/owner/admin/delivery). Staff/kiosk cleared via sessionReset. */
export const logoutAll = (): void => {
  clearAuth('super_admin');
  clearAuth('restaurant_owner');
  clearAuth('delivery_agent');
  clearAuth('customer');
  // Ensure owner key bucket is empty even if role tags were inconsistent.
  [OW.access, OW.refresh, OW.user].forEach((key) => localStorage.removeItem(key));
};

/** Persist a portal session. Callers that start a NEW login must clearAllBrowserSessions first. */
export const saveAuth = (access: string, refresh: string, user: AuthUser) => {
  const k = keys(user.role);
  localStorage.setItem(k.access, access);
  localStorage.setItem(k.refresh, refresh);
  localStorage.setItem(k.user, JSON.stringify(user));

  // Avoid leaving a stale customer session in owner keys after migration
  if (user.role === 'customer') {
    const legacyOwner = readUserFromStorage(OW.user);
    if (legacyOwner?.role === 'customer') {
      [OW.access, OW.refresh, OW.user].forEach((key) => localStorage.removeItem(key));
    }
  }

  if (user.role === 'delivery_agent') {
    const legacyOwner = readUserFromStorage(OW.user);
    if (legacyOwner?.role === 'delivery_agent') {
      [OW.access, OW.refresh, OW.user].forEach((key) => localStorage.removeItem(key));
    }
  }
};
