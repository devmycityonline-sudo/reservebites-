import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearAuth,
  expireAuthSession,
  loginPathForSessionRole,
  saveAuth,
} from '@/lib/auth';
import type { AuthUser } from '@/types/auth';

function createStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

const ownerUser = {
  id: 1,
  username: 'owner',
  email: 'owner@example.com',
  full_name: 'Owner',
  phone: '',
  role: 'restaurant_owner',
  panel: null,
  auth_provider: 'email_otp',
  redirect_to: '/restaurant',
} as AuthUser;

describe('expireAuthSession', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
  });

  it('clears owner tokens so the UI no longer looks logged in', () => {
    saveAuth('access', 'refresh', ownerUser);
    expect(localStorage.getItem('rb_access')).toBe('access');

    expireAuthSession('restaurant_owner', { redirect: false });

    expect(localStorage.getItem('rb_access')).toBeNull();
    expect(localStorage.getItem('rb_refresh')).toBeNull();
    expect(localStorage.getItem('rb_user')).toBeNull();
  });

  it('maps owner role to partner login', () => {
    expect(loginPathForSessionRole('restaurant_owner')).toBe('/restaurant/login');
  });
});
