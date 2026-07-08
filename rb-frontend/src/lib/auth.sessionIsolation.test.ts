import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getAdminAccessToken,
  getAdminUser,
  getCustomerAccessToken,
  getCustomerUser,
  getDeliveryAgentAccessToken,
  getOwnerAccessToken,
  hasCustomerSession,
  resolveIdentity,
  saveAuth,
} from '@/lib/auth';
import { clearAllBrowserSessions } from '@/lib/sessionReset';
import { getKioskToken, saveKioskSession } from '@/lib/kioskAuth';
import { getStaffAccessToken, saveStaffSession, type StaffLoginData } from '@/lib/staffAuth';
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

function baseUser(overrides: Partial<AuthUser> & Pick<AuthUser, 'id' | 'email' | 'role' | 'username'>): AuthUser {
  return {
    full_name: overrides.full_name ?? overrides.username,
    phone: '',
    panel: null,
    auth_provider: 'email_otp',
    redirect_to: '/',
    ...overrides,
  };
}

const customerUser = baseUser({
  id: 1,
  email: 'cust@test.com',
  role: 'customer',
  username: 'cust',
  full_name: 'Cust User',
});

const adminUser = baseUser({
  id: 9,
  email: 'admin@test.com',
  role: 'super_admin',
  username: 'admin',
  full_name: 'Admin User',
  panel: 'admin',
  redirect_to: '/admin',
  is_super_admin: true,
});

const areaAdminUser = baseUser({
  id: 8,
  email: 'area@test.com',
  role: 'area_admin',
  username: 'area',
  full_name: 'Area Admin',
  panel: 'admin',
  redirect_to: '/admin/area',
});

const ownerUser = baseUser({
  id: 2,
  email: 'owner@test.com',
  role: 'restaurant_owner',
  username: 'owner',
  full_name: 'Owner User',
  panel: 'restaurant',
  redirect_to: '/restaurant-panel',
});

const deliveryUser = baseUser({
  id: 4,
  email: 'agent@test.com',
  role: 'delivery_agent',
  username: 'agent',
  full_name: 'Agent User',
  panel: 'delivery',
  redirect_to: '/delivery-agent',
});

const staffPayload: StaffLoginData = {
  access: 'staff-access-token',
  refresh: 'staff-refresh-token',
  role: 'restaurant_staff',
  staff_id: 3,
  user_id: 30,
  name: 'Staff Member',
  username: 'staff1',
  permissions: {
    orders: true,
    menu: false,
    tables: false,
    reservations: false,
    takeaway: false,
    pos: false,
    kds: true,
    inventory: false,
  },
  restaurant_id: 14,
  restaurant_name: 'Test Kitchen',
  restaurant_logo: null,
  restaurant_slug: 'test-kitchen',
  branch_id: 17,
  branch_name: 'Main',
  branch_code: 'main',
  branch_address: '',
  has_all_branches: false,
};

const PORTAL_KEYS = [
  'rb_customer_access',
  'rb_customer_refresh',
  'rb_customer_user',
  'rb_admin_access',
  'rb_admin_refresh',
  'rb_admin_user',
  'rb_access',
  'rb_refresh',
  'rb_user',
  'rb_delivery_access',
  'rb_delivery_refresh',
  'rb_delivery_user',
  'staff_access',
  'staff_refresh',
  'rb_kiosk_token',
];

describe('single-session auth isolation', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
  });

  it.each([
    {
      name: 'customer→admin',
      first: () => saveAuth('c-a', 'c-r', customerUser),
      second: () => {
        clearAllBrowserSessions();
        saveAuth('a-a', 'a-r', adminUser);
      },
      gone: () => expect(getCustomerAccessToken()).toBeNull(),
      present: () => expect(getAdminAccessToken()).toBe('a-a'),
    },
    {
      name: 'admin→customer',
      first: () => saveAuth('a-a', 'a-r', adminUser),
      second: () => {
        clearAllBrowserSessions();
        saveAuth('c-a', 'c-r', customerUser);
      },
      gone: () => expect(getAdminAccessToken()).toBeNull(),
      present: () => expect(getCustomerAccessToken()).toBe('c-a'),
    },
    {
      name: 'owner→staff',
      first: () => saveAuth('o-a', 'o-r', ownerUser),
      second: () => saveStaffSession(staffPayload),
      gone: () => expect(getOwnerAccessToken()).toBeNull(),
      present: () => expect(getStaffAccessToken()).toBe('staff-access-token'),
    },
    {
      name: 'staff→owner',
      first: () => saveStaffSession(staffPayload),
      second: () => {
        clearAllBrowserSessions();
        saveAuth('o-a', 'o-r', ownerUser);
      },
      gone: () => expect(getStaffAccessToken()).toBeNull(),
      present: () => expect(getOwnerAccessToken()).toBe('o-a'),
    },
    {
      name: 'customer→delivery',
      first: () => saveAuth('c-a', 'c-r', customerUser),
      second: () => {
        clearAllBrowserSessions();
        saveAuth('d-a', 'd-r', deliveryUser);
      },
      gone: () => expect(getCustomerAccessToken()).toBeNull(),
      present: () => expect(getDeliveryAgentAccessToken()).toBe('d-a'),
    },
    {
      name: 'admin→delivery',
      first: () => saveAuth('a-a', 'a-r', adminUser),
      second: () => {
        clearAllBrowserSessions();
        saveAuth('d-a', 'd-r', deliveryUser);
      },
      gone: () => expect(getAdminAccessToken()).toBeNull(),
      present: () => expect(getDeliveryAgentAccessToken()).toBe('d-a'),
    },
    {
      name: 'area_admin→customer',
      first: () => saveAuth('aa-a', 'aa-r', areaAdminUser),
      second: () => {
        clearAllBrowserSessions();
        saveAuth('c-a', 'c-r', customerUser);
      },
      gone: () => expect(getAdminAccessToken()).toBeNull(),
      present: () => expect(getCustomerAccessToken()).toBe('c-a'),
    },
    {
      name: 'customer→kiosk',
      first: () => saveAuth('c-a', 'c-r', customerUser),
      second: () =>
        saveKioskSession({
          kiosk_token: 'kiosk-token',
          branch: { id: 17 },
          restaurant: { slug: 'r', name: 'R' },
          kiosk: { name: 'K1' },
        }),
      gone: () => expect(getCustomerAccessToken()).toBeNull(),
      present: () => expect(getKioskToken()).toBe('kiosk-token'),
    },
    {
      name: 'staff→kiosk',
      first: () => saveStaffSession(staffPayload),
      second: () =>
        saveKioskSession({
          kiosk_token: 'kiosk-token-2',
          branch: { id: 17 },
          restaurant: { slug: 'r', name: 'R' },
          kiosk: { name: 'K1' },
        }),
      gone: () => expect(getStaffAccessToken()).toBeNull(),
      present: () => expect(getKioskToken()).toBe('kiosk-token-2'),
    },
  ])('$name clears previous session storage', ({ first, second, gone, present }) => {
    first();
    second();
    gone();
    present();
  });

  it('after admin-only session, /orders has no customer session (CustomerRequireAuth would prompt)', () => {
    clearAllBrowserSessions();
    saveAuth('admin-access', 'admin-refresh', adminUser);

    expect(hasCustomerSession()).toBe(false);
    expect(getCustomerAccessToken()).toBeNull();
    expect(getCustomerUser()).toBeNull();
    const identity = resolveIdentity('/orders');
    expect(identity.user?.role).toBe('super_admin');
  });

  it('clearAllBrowserSessions removes every known auth key', () => {
    saveAuth('c-a', 'c-r', customerUser);
    saveAuth('a-a', 'a-r', adminUser);
    saveStaffSession(staffPayload);
    saveKioskSession({
      kiosk_token: 'k',
      branch: { id: 1 },
      restaurant: { slug: 's', name: 'n' },
      kiosk: { name: 'k' },
    });

    clearAllBrowserSessions();
    for (const key of PORTAL_KEYS) {
      expect(localStorage.getItem(key), key).toBeNull();
    }
  });

  it('logout wipe leaves /orders without customer identity', () => {
    clearAllBrowserSessions();
    saveAuth('c-a', 'c-r', customerUser);
    clearAllBrowserSessions();

    expect(hasCustomerSession()).toBe(false);
    expect(resolveIdentity('/orders').user).toBeNull();
  });
});
