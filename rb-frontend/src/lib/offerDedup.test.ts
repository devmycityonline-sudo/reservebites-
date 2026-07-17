import { describe, expect, it } from 'vitest';

import {
  buildOfferFingerprint,
  dedupePublicOffers,
  isCopyVariantCode,
  stripInternalOfferLabel,
} from '@/lib/offerDedup';
import type { Offer } from '@/types/offer';

const baseBogo = (overrides: Partial<Offer> = {}): Offer =>
  ({
    id: 1,
    restaurantId: 1,
    title: 'BOGO',
    code: 'BOGO1',
    description: 'Buy Pepperoni Pizza, get 1 free',
    type: 'BOGO',
    discountType: 'PERCENTAGE',
    discountValue: '100',
    applicableTo: [10],
    buyQuantity: 1,
    getQuantity: 1,
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    branchIds: [],
    allDay: true,
    totalUsedCount: 0,
    isActive: true,
    showOnPage: true,
    bogoBuyItems: [{ id: 10, name: 'Pepperoni Pizza' }],
    bogoGetItems: [{ id: 10, name: 'Pepperoni Pizza' }],
    rules: { buy_item_ids: [10], get_item_ids: [10], buy_quantity: 1, get_quantity: 1 },
    ...overrides,
  }) as Offer;

describe('offerDedup', () => {
  it('strips internal copy labels', () => {
    expect(stripInternalOfferLabel('BOGO (Copy)')).toBe('BOGO');
    expect(stripInternalOfferLabel('BOGO (copy) (Copy)')).toBe('BOGO');
  });

  it('does not treat COPYCAT10OFF as a copy-variant code', () => {
    expect(isCopyVariantCode('COPYCAT10OFF')).toBe(false);
  });

  it('detects hyphenated internal copy code segments', () => {
    expect(isCopyVariantCode('OFFERGP1P1J-COPYGX63XG-COPYY53VZV')).toBe(true);
    expect(isCopyVariantCode('BOGO-COPY2')).toBe(true);
  });

  it('dedupes identical mechanic/branch/schedule and keeps lowest-id clean code', () => {
    const offers = [
      baseBogo({ id: 3, code: 'OFFERGP1P1J-COPYGX63XG-COPYY53VZV', title: 'BOGO (Copy)' }),
      baseBogo({ id: 2, code: 'BOGO-PEP', title: 'BOGO' }),
      baseBogo({ id: 4, code: 'BOGO-COPY2', title: 'BOGO (Copy)' }),
    ];
    const deduped = dedupePublicOffers(offers);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].code).toBe('BOGO-PEP');
    expect(deduped[0].id).toBe(2);
  });

  it('prefers lowest id among clean codes, not shortest code', () => {
    const offers = [
      baseBogo({ id: 5, code: 'SHORT' }),
      baseBogo({ id: 2, code: 'MUCH-LONGER-CODE-NAME' }),
    ];
    const deduped = dedupePublicOffers(offers);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].code).toBe('MUCH-LONGER-CODE-NAME');
    expect(deduped[0].id).toBe(2);
  });

  it('does not dedupe same mechanic on different branches', () => {
    const offers = [
      baseBogo({ id: 1, branchIds: [10] }),
      baseBogo({ id: 2, branchIds: [20] }),
    ];
    expect(dedupePublicOffers(offers)).toHaveLength(2);
  });

  it('does not dedupe chain-wide vs branch-scoped offers', () => {
    const offers = [
      baseBogo({ id: 1, branchIds: [] }),
      baseBogo({ id: 2, branchIds: [10] }),
    ];
    expect(dedupePublicOffers(offers)).toHaveLength(2);
    expect(buildOfferFingerprint(offers[0])).not.toBe(buildOfferFingerprint(offers[1]));
  });

  it('does not dedupe same mechanic with different date windows', () => {
    const offers = [
      baseBogo({ id: 1, startDate: '2026-01-01', endDate: '2026-06-30' }),
      baseBogo({ id: 2, startDate: '2026-01-01', endDate: '2026-12-31' }),
    ];
    expect(dedupePublicOffers(offers)).toHaveLength(2);
  });

  it('does not dedupe ongoing vs time-boxed offers', () => {
    const offers = [
      baseBogo({ id: 1, endDate: '' }),
      baseBogo({ id: 2, endDate: '2026-12-31' }),
    ];
    expect(dedupePublicOffers(offers)).toHaveLength(2);
    expect(buildOfferFingerprint(offers[0])).not.toBe(buildOfferFingerprint(offers[1]));
  });

  it('keeps distinct mechanics separate', () => {
    const offers = [
      baseBogo({ id: 1, rules: { buy_item_ids: [10], get_item_ids: [10], buy_quantity: 1, get_quantity: 1 } }),
      baseBogo({ id: 2, rules: { buy_item_ids: [10], get_item_ids: [10], buy_quantity: 2, get_quantity: 1 } }),
    ];
    expect(dedupePublicOffers(offers)).toHaveLength(2);
  });

  it('fingerprints are stable regardless of id when scope matches', () => {
    const a = baseBogo({ id: 1 });
    const b = baseBogo({ id: 99, code: 'OTHER' });
    expect(buildOfferFingerprint(a)).toBe(buildOfferFingerprint(b));
  });
});
