const STORAGE_KEY = 'rb_site_access_token';
const SALT = 'reservebites_site_gate_v1';

const ALPHANUMERIC = /^[a-zA-Z0-9]+$/;

export function getSiteAccessPassword(): string {
  return import.meta.env.VITE_SITE_ACCESS_PASSWORD?.trim() ?? '';
}

export function isSiteGateEnabled(): boolean {
  return getSiteAccessPassword().length > 0;
}

export function isAlphanumericPassword(value: string): boolean {
  return value.length > 0 && ALPHANUMERIC.test(value);
}

function hashToken(password: string): string {
  let hash = 0x811c9dc5;
  const input = `${SALT}:${password}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `rb_${(hash >>> 0).toString(16)}`;
}

export function isSiteAccessGranted(): boolean {
  if (!isSiteGateEnabled()) return true;
  if (typeof window === 'undefined') return false;
  const expected = hashToken(getSiteAccessPassword());
  return sessionStorage.getItem(STORAGE_KEY) === expected;
}

export function grantSiteAccess(password: string): boolean {
  if (!isSiteGateEnabled()) return true;
  if (!isAlphanumericPassword(password)) return false;
  if (password !== getSiteAccessPassword()) return false;
  sessionStorage.setItem(STORAGE_KEY, hashToken(password));
  return true;
}

export function clearSiteAccess(): void {
  sessionStorage.removeItem(STORAGE_KEY);
}
