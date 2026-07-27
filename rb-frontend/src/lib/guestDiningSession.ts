/** Session bridge: walk-in queue → table QR order (avoid re-asking name/phone/party). */

const STORAGE_KEY = 'rb_guest_dining_profile';

export type GuestDiningProfile = {
  guestName: string;
  guestPhone: string;
  partySize: number;
  source: 'walkin' | 'table' | 'auth';
  updatedAt: number;
};

export function saveGuestDiningProfile(
  profile: Omit<GuestDiningProfile, 'updatedAt'> & { updatedAt?: number },
): void {
  const phone = profile.guestPhone.replace(/\D/g, '').slice(-10);
  const payload: GuestDiningProfile = {
    guestName: profile.guestName.trim(),
    guestPhone: phone,
    partySize: Math.max(1, Math.min(20, Number(profile.partySize) || 1)),
    source: profile.source,
    updatedAt: profile.updatedAt ?? Date.now(),
  };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota / private mode */
  }
}

export function getGuestDiningProfile(): GuestDiningProfile | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestDiningProfile;
    if (!parsed?.guestName || !parsed?.guestPhone) return null;
    return {
      guestName: String(parsed.guestName).trim(),
      guestPhone: String(parsed.guestPhone).replace(/\D/g, '').slice(-10),
      partySize: Math.max(1, Math.min(20, Number(parsed.partySize) || 1)),
      source: parsed.source === 'walkin' || parsed.source === 'auth' ? parsed.source : 'table',
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearGuestDiningProfile(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
