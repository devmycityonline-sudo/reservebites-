const STORAGE_KEY = 'rb_pending_checkout_session';

export type PendingCheckoutSession = {
  sessionId: string;
  savedAt: number;
};

export function setPendingCheckoutSession(sessionId: string): void {
  if (typeof window === 'undefined') return;
  const payload: PendingCheckoutSession = {
    sessionId,
    savedAt: Date.now(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function getPendingCheckoutSession(): PendingCheckoutSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCheckoutSession;
    if (!parsed?.sessionId) return null;
    if (Date.now() - (parsed.savedAt || 0) > 20 * 60 * 1000) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingCheckoutSession(sessionId?: string): void {
  if (typeof window === 'undefined') return;
  if (!sessionId) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  const pending = getPendingCheckoutSession();
  if (pending?.sessionId === sessionId) {
    localStorage.removeItem(STORAGE_KEY);
  }
}
