const PENDING_OFFER_KEY = 'rb_pending_offer';

export type PendingOffer = {
  code: string;
  restaurantId: number;
};

export function setPendingOffer(offer: PendingOffer) {
  sessionStorage.setItem(PENDING_OFFER_KEY, JSON.stringify(offer));
}

export function getPendingOffer(): PendingOffer | null {
  try {
    const raw = sessionStorage.getItem(PENDING_OFFER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingOffer;
  } catch {
    return null;
  }
}

export function clearPendingOffer() {
  sessionStorage.removeItem(PENDING_OFFER_KEY);
}
