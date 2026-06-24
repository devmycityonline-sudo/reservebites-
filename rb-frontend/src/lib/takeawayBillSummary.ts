/** Fixed fees until branch/restaurant settings expose configurable packaging/platform fees. */
const PLATFORM_FEE = 9;

export function computeTakeawayBillSummary(itemSubtotal: number) {
  const packagingFee = Math.max(12, Math.round(itemSubtotal * 0.03));
  const platformFee = PLATFORM_FEE;
  const total = itemSubtotal + packagingFee + platformFee;
  return { itemSubtotal, packagingFee, platformFee, total };
}

export function parseCartSubtotal(subtotal: string | undefined | null): number {
  const parsed = parseFloat(subtotal ?? "0");
  return Number.isFinite(parsed) ? parsed : 0;
}
