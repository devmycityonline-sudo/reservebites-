import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearOwnerBranchDraft,
  loadOwnerBranchDraft,
  ownerBranchDraftKey,
  remapLegacyOwnerBranchDraftStepIndex,
  saveOwnerBranchDraft,
  OWNER_BRANCH_DRAFT_STEPS_VERSION,
  OWNER_BRANCH_DRAFT_TTL_MS,
} from './ownerBranchDraftStorage';

function createStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
}

describe('ownerBranchDraftStorage', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('saves and restores a draft scoped by restaurant id', () => {
    saveOwnerBranchDraft(14, {
      form: {
        name: 'Satellite',
        phone: '9876543210',
        email: 'a@b.com',
        address_line1: '',
        address_line2: '',
        locality: 'Navrangpura',
        city: '',
        state: '',
        pincode: '',
        google_maps_link: '',
        latitude: null,
        longitude: null,
        delivery_radius_km: 5,
        operating_hours: {} as never,
        is_active: true,
        is_warehouse: false,
      },
      stepIndex: 1,
      areaLabel: '',
      areaSubtext: '',
    });

    expect(localStorage.getItem(ownerBranchDraftKey(99))).toBeNull();
    const draft = loadOwnerBranchDraft(14);
    expect(draft?.form.name).toBe('Satellite');
    expect(draft?.form.phone).toBe('9876543210');
    expect(draft?.form.locality).toBe('Navrangpura');
    expect(draft?.stepIndex).toBe(1);
  });

  it('clears draft on explicit clear', () => {
    saveOwnerBranchDraft(14, {
      form: { name: 'X' } as never,
      stepIndex: 0,
    });
    clearOwnerBranchDraft(14);
    expect(loadOwnerBranchDraft(14)).toBeNull();
  });

  it('expires drafts older than TTL', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-01T10:00:00Z'));
    saveOwnerBranchDraft(14, {
      form: { name: 'Old' } as never,
      stepIndex: 0,
    });
    vi.setSystemTime(new Date(Date.now() + OWNER_BRANCH_DRAFT_TTL_MS + 60_000));
    expect(loadOwnerBranchDraft(14)).toBeNull();
    expect(localStorage.getItem(ownerBranchDraftKey(14))).toBeNull();
  });

  it('remaps legacy 5-step indices onto the 4-step Address & Map wizard', () => {
    expect(remapLegacyOwnerBranchDraftStepIndex(0)).toBe(0);
    expect(remapLegacyOwnerBranchDraftStepIndex(1)).toBe(1);
    expect(remapLegacyOwnerBranchDraftStepIndex(2)).toBe(1);
    expect(remapLegacyOwnerBranchDraftStepIndex(3)).toBe(2);
    expect(remapLegacyOwnerBranchDraftStepIndex(4)).toBe(3);
  });

  it('loads legacy drafts without stepsVersion using remapped stepIndex', () => {
    localStorage.setItem(
      ownerBranchDraftKey(14),
      JSON.stringify({
        form: { name: 'Legacy' },
        stepIndex: 3,
        savedAt: new Date().toISOString(),
      }),
    );
    const draft = loadOwnerBranchDraft(14);
    expect(draft?.stepIndex).toBe(2);
    expect(draft?.stepsVersion).toBe(OWNER_BRANCH_DRAFT_STEPS_VERSION);
  });

  it('keeps current-version stepIndex without remapping', () => {
    saveOwnerBranchDraft(14, {
      form: { name: 'Current' } as never,
      stepIndex: 2,
      stepsVersion: OWNER_BRANCH_DRAFT_STEPS_VERSION,
    });
    expect(loadOwnerBranchDraft(14)?.stepIndex).toBe(2);
  });
});
