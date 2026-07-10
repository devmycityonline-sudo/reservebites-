import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  grantSiteAccess,
  isAlphanumericPassword,
  isSiteAccessGranted,
  isSiteGateEnabled,
} from '@/lib/siteAccess';

describe('siteAccess', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    sessionStorage.clear();
  });

  it('disables gate when env password is empty', () => {
    vi.stubEnv('VITE_SITE_ACCESS_PASSWORD', '');
    expect(isSiteGateEnabled()).toBe(false);
    expect(isSiteAccessGranted()).toBe(true);
  });

  it('accepts only alphanumeric passwords', () => {
    expect(isAlphanumericPassword('Preview2026')).toBe(true);
    expect(isAlphanumericPassword('bad pass')).toBe(false);
    expect(isAlphanumericPassword('no-symbol!')).toBe(false);
  });

  it('grants access for the configured password', () => {
    vi.stubEnv('VITE_SITE_ACCESS_PASSWORD', 'Preview2026');
    expect(grantSiteAccess('wrong')).toBe(false);
    expect(grantSiteAccess('Preview2026')).toBe(true);
    expect(isSiteAccessGranted()).toBe(true);
  });
});
