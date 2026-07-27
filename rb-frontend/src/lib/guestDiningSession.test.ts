import { beforeEach, describe, expect, it } from 'vitest';

import {
  clearGuestDiningProfile,
  getGuestDiningProfile,
  saveGuestDiningProfile,
} from './guestDiningSession';

describe('guestDiningSession', () => {
  beforeEach(() => {
    clearGuestDiningProfile();
  });

  it('persists and restores walk-in guest profile', () => {
    saveGuestDiningProfile({
      guestName: 'Asha',
      guestPhone: '+91 98765 43210',
      partySize: 3,
      source: 'walkin',
    });

    expect(getGuestDiningProfile()).toEqual({
      guestName: 'Asha',
      guestPhone: '9876543210',
      partySize: 3,
      source: 'walkin',
      updatedAt: expect.any(Number),
    });
  });

  it('returns null when incomplete', () => {
    sessionStorage.setItem(
      'rb_guest_dining_profile',
      JSON.stringify({ guestName: 'Only', guestPhone: '', partySize: 1 }),
    );
    expect(getGuestDiningProfile()).toBeNull();
  });
});
