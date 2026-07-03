import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_STAFF_PERMISSIONS,
  STAFF_KEYS,
  getStaffPermissions,
  type StaffPermissions,
} from '@/lib/staffAuth';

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

describe('staffAuth permissions', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
  });

  it('defaults all staff permissions to false when storage is missing', () => {
    expect(DEFAULT_STAFF_PERMISSIONS).toEqual({
      orders: false,
      menu: false,
      tables: false,
      reservations: false,
      takeaway: false,
      pos: false,
      kds: false,
      inventory: false,
    });
    expect(getStaffPermissions()).toEqual(DEFAULT_STAFF_PERMISSIONS);
  });

  it('uses backend login permissions from localStorage', () => {
    const fromLogin: StaffPermissions = {
      orders: false,
      menu: true,
      tables: false,
      reservations: false,
      takeaway: false,
      pos: false,
      kds: false,
      inventory: false,
    };
    localStorage.setItem(STAFF_KEYS.permissions, JSON.stringify(fromLogin));

    expect(getStaffPermissions()).toEqual(fromLogin);
  });

  it('merges partial stored permissions over deny-by-default baseline', () => {
    localStorage.setItem(
      STAFF_KEYS.permissions,
      JSON.stringify({ menu: true, kds: true, takeaway: true, tables: true, orders: true }),
    );

    const perms = getStaffPermissions();
    expect(perms.menu).toBe(true);
    expect(perms.kds).toBe(true);
    expect(perms.reservations).toBe(false);
    expect(perms.pos).toBe(false);
  });
});
