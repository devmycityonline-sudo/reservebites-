import api from '@/lib/axios';
import type { Offer, MarketplaceOffer, OfferMenuItem, OfferValidateResult, OfferWritePayload } from '@/types/offer';

export function getOfferValidateErrorMessage(
  result: Pick<OfferValidateResult, 'message' | 'errors'> | null | undefined,
  fallback = 'Invalid coupon code',
): string {
  if (!result) return fallback;
  return result.message?.trim() || result.errors?.[0]?.trim() || fallback;
}

export const offerApi = {
  list: (restaurantId: number, branchId?: number) =>
    api.get<Offer[]>('/api/offers/', {
      params: {
        restaurantId,
        ...(typeof branchId === 'number' ? { branchId } : {}),
      },
    }),

  listPublic: (restaurantId: number, serviceType?: string, branchId?: number) =>
    api.get<Offer[]>('/api/offers/', {
      params: {
        restaurantId,
        public: 'true',
        ...(serviceType ? { serviceType } : {}),
        ...(typeof branchId === 'number' ? { branchId } : {}),
      },
    }),

  listMarketplace: (serviceType: string, city?: string) =>
    api.get<MarketplaceOffer[]>('/api/offers/', {
      params: {
        public: 'true',
        serviceType,
        ...(city ? { city } : {}),
      },
    }),

  create: (payload: OfferWritePayload) => api.post<Offer>('/api/offers/', payload),

  update: (id: number, payload: Partial<OfferWritePayload>) =>
    api.put<Offer>(`/api/offers/${id}/`, payload),

  delete: (id: number) => api.delete(`/api/offers/${id}/`),

  duplicate: (id: number) => api.post<Offer>(`/api/offers/${id}/duplicate/`),

  toggleActive: (id: number, branchId: number) =>
    api.post<Offer>(`/api/offers/${id}/toggle/`, { branchId }, { params: { branchId } }),

  generateCode: () => api.get<{ code: string }>('/api/offers/generate-code/'),

  validate: (
    code: string,
    params: {
      restaurantId: number;
      branchId?: number;
      orderAmount: number;
      deliveryFee?: number;
      menuItemIds?: number[];
      categoryIds?: number[];
      serviceType?: string;
      customerPhone?: string;
    },
  ) =>
    api.get<OfferValidateResult>(`/api/offers/${encodeURIComponent(code)}/validate/`, {
      params: {
        restaurantId: params.restaurantId,
        ...(typeof params.branchId === 'number' ? { branchId: params.branchId } : {}),
        orderAmount: params.orderAmount,
        deliveryFee: params.deliveryFee ?? 0,
        menuItemIds: params.menuItemIds?.join(',') ?? '',
        categoryIds: params.categoryIds?.join(',') ?? '',
        ...(params.serviceType ? { serviceType: params.serviceType } : {}),
        ...(params.customerPhone ? { customerPhone: params.customerPhone } : {}),
      },
    }),

  menuItems: (restaurantId: number) =>
    api.get<OfferMenuItem[]>('/api/menu-items/', { params: { restaurantId } }),
};

export function generateOfferCode(prefix = 'OFFER'): string {
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}${suffix}`;
}

/** Prefer server-side generation with DB uniqueness checks. */
export async function fetchUniqueOfferCode(): Promise<string> {
  const res = await offerApi.generateCode();
  const code = res.data.code?.trim().toUpperCase();
  if (!code) {
    throw new Error('Server did not return a promo code.');
  }
  return code;
}

export { isDuplicateOfferCodeError } from '@/lib/apiErrors';

export function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocalValue(value: string): string {
  return new Date(value).toISOString();
}
