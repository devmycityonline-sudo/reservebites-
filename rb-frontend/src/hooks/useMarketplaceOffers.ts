import { useEffect, useState } from 'react';

import { offerApi } from '@/services/offerService';
import type { MarketplaceOffer } from '@/types/offer';

export function useMarketplaceOffers(serviceType: string, city?: string) {
  const [offers, setOffers] = useState<MarketplaceOffer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    offerApi
      .listMarketplace(serviceType, city)
      .then((res) => setOffers(res.data))
      .catch(() => setOffers([]))
      .finally(() => setLoading(false));
  }, [serviceType, city]);

  return { offers, loading };
}

export function buildBranchOfferCodeMap(offers: MarketplaceOffer[]) {
  const map = new Map<number, string>();
  for (const offer of offers) {
    const branchId = offer.branchId;
    if (branchId == null) continue;
    if (!map.has(branchId)) {
      map.set(branchId, offer.code);
    }
  }
  return map;
}

/** @deprecated Use restaurant.offer_badge from the public restaurant list API instead. */
export function buildRestaurantOfferMap(offers: MarketplaceOffer[]) {
  const map = new Map<number, string>();
  for (const offer of offers) {
    if (!map.has(offer.restaurantId)) {
      map.set(offer.restaurantId, offer.discountLabel || offer.title);
    }
  }
  return map;
}

export function restaurantIdsWithOffers(offers: MarketplaceOffer[]) {
  return new Set(offers.map((offer) => offer.restaurantId));
}
