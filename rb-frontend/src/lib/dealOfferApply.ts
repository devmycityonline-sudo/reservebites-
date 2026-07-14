import { getOfferValidateErrorMessage } from '@/services/offerService';
import type { OfferValidateResult } from '@/types/offer';
import type { PendingOffer } from '@/lib/offerNavigation';

export const STALE_DEAL_MESSAGE = 'This deal is no longer available';

export type DealOfferApplyContext = {
  restaurantId: number;
  branchId?: number;
  orderAmount: number;
  menuItemIds: number[];
  categoryIds: number[];
  serviceType: string;
};

type ValidateFn = (
  code: string,
  params: {
    restaurantId: number;
    branchId?: number;
    orderAmount: number;
    menuItemIds?: number[];
    categoryIds?: number[];
    serviceType?: string;
  },
) => Promise<{ data: OfferValidateResult }>;

type StageFn = (offer: PendingOffer) => void;

export async function validateAndStageDealOffer(
  code: string,
  context: DealOfferApplyContext,
  deps: { validate: ValidateFn; setPendingOffer: StageFn },
): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    return { ok: false, error: STALE_DEAL_MESSAGE };
  }

  try {
    const res = await deps.validate(normalized, {
      restaurantId: context.restaurantId,
      branchId: context.branchId,
      orderAmount: context.orderAmount,
      menuItemIds: context.menuItemIds,
      categoryIds: context.categoryIds,
      serviceType: context.serviceType,
    });
    if (!res.data.valid) {
      return { ok: false, error: getOfferValidateErrorMessage(res.data, STALE_DEAL_MESSAGE) };
    }
    deps.setPendingOffer({ code: normalized, restaurantId: context.restaurantId });
    return { ok: true, code: normalized };
  } catch {
    return { ok: false, error: STALE_DEAL_MESSAGE };
  }
}
