import type { AuthUser } from '@/types/auth';

// Owner/default keys
const OW = { access: 'rb_access', refresh: 'rb_refresh', user: 'rb_user' };
// Admin keys
const AD = { access: 'rb_admin_access', refresh: 'rb_admin_refresh', user: 'rb_admin_user' };

export type SessionRole = 'restaurant_owner' | 'super_admin' | 'area_admin';

const keys = (role?: string) => (role === 'super_admin' || role === 'area_admin' ? AD : OW);

const rolePriority = (): SessionRole[] => {
  if (typeof window === 'undefined') {
    return ['restaurant_owner', 'super_admin'];
  }

  const { pathname } = window.location;
  if (pathname.startsWith('/admin')) {
    return ['super_admin', 'restaurant_owner'];
  }

  if (pathname.startsWith('/restaurant-panel') || pathname.startsWith('/restaurant')) {
    return ['restaurant_owner', 'super_admin'];
  }

  return ['restaurant_owner', 'super_admin'];
};

const readUser = (role: SessionRole): AuthUser | null => {
  const raw = localStorage.getItem(keys(role).user);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
};

export const getAccessToken = () => {
  if (typeof window !== 'undefined') {
    const { pathname } = window.location;
    if (pathname.startsWith('/admin')) return getAdminAccessToken() ?? null;
    if (
      pathname.startsWith('/restaurant-staff') ||
      pathname.startsWith('/restaurant') ||
      pathname.startsWith('/restaurant-panel')
    ) {
      return getOwnerAccessToken() ?? null;
    }
    // Customer pages (/, /search, /cart, /orders etc) — never use admin token
    return getOwnerAccessToken() ?? null;
  }
  for (const role of rolePriority()) {
    const token = localStorage.getItem(keys(role).access);
    if (token) return token;
  }
  return null;
};

export const getRefreshToken = () => {
  if (typeof window !== 'undefined') {
    const { pathname } = window.location;
    if (pathname.startsWith('/admin')) return getAdminRefreshToken();
    if (
      pathname.startsWith('/restaurant-staff') ||
      pathname.startsWith('/restaurant')
    ) {
      return getOwnerRefreshToken();
    }
  }
  for (const role of rolePriority()) {
    const token = localStorage.getItem(keys(role).refresh);
    if (token) return token;
  }
  return null;
};

export const getUser = (): AuthUser | null => {
  if (typeof window === 'undefined') return null;
  const { pathname } = window.location;

  if (pathname.startsWith('/admin')) {
    return getAdminUser();
  }
  if (
    pathname.startsWith('/restaurant-staff') ||
    pathname.startsWith('/restaurant') ||
    pathname.startsWith('/restaurant-panel')
  ) {
    return getOwnerUser();
  }
  // other pages: priority order
  for (const role of rolePriority()) {
    const user = readUser(role);
    if (user) return user;
  }
  return null;
};

// Use this in restaurant context specifically — never returns admin user
export const getOwnerUser = (): AuthUser | null => {
  return readUser('restaurant_owner');
};

export const getAdminUser = (): AuthUser | null => {
  const raw = localStorage.getItem(AD.user);
  if (!raw) return null;
  try { return JSON.parse(raw) as AuthUser; } catch { return null; }
};

export const getOwnerAccessToken = () => localStorage.getItem(OW.access);
export const getAdminAccessToken = () => localStorage.getItem(AD.access);
export const getOwnerRefreshToken = () => localStorage.getItem(OW.refresh);
export const getAdminRefreshToken = () => localStorage.getItem(AD.refresh);

export const getPreferredSessionRole = (): SessionRole | null => {
  if (typeof window === 'undefined') return null;
  const { pathname } = window.location;
  if (pathname.startsWith('/admin')) return 'super_admin';
  if (
    pathname.startsWith('/restaurant-staff') ||
    pathname.startsWith('/restaurant-panel') ||
    pathname.startsWith('/restaurant')
  ) {
    return 'restaurant_owner';
  }
  return null;
};

export const isAuthenticated = () => !!getAccessToken();

export const clearAuth = (role?: string) => {
  const k = keys(role);
  [k.access, k.refresh, k.user].forEach((key) => localStorage.removeItem(key));
};

export const saveAuth = (access: string, refresh: string, user: AuthUser) => {
  const k = keys(user.role);
  localStorage.setItem(k.access, access);
  localStorage.setItem(k.refresh, refresh);
  localStorage.setItem(k.user, JSON.stringify(user));
};
