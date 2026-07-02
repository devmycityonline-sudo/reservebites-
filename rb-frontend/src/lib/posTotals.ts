/** Mirrors rb/order_totals_services.compute_pos_order_totals for draft UI. */

const DEFAULT_GST_PERCENT = 5;

export function quantizeRupee(value: number): number {
  return Math.round(value * 100) / 100;
}

export type PosTotalsInput = {
  subtotal: number;
  serviceChargePercent: number;
  gstPercent: number | null;
  deliveryFee?: number;
  platformFee?: number;
  discountAmount?: number;
};

export type PosTotals = {
  subtotal: number;
  serviceCharge: number;
  gst: number;
  total: number;
  gstPercentUsed: number;
  gstPercentIsDefault: boolean;
};

export function computePosTotals({
  subtotal,
  serviceChargePercent,
  gstPercent,
  deliveryFee = 0,
  platformFee = 0,
  discountAmount = 0,
}: PosTotalsInput): PosTotals {
  const normalizedSubtotal = quantizeRupee(subtotal);
  const serviceCharge = quantizeRupee(normalizedSubtotal * serviceChargePercent / 100);
  const gstPercentIsDefault = gstPercent === null;
  const gstPercentUsed = gstPercentIsDefault ? DEFAULT_GST_PERCENT : gstPercent;
  const taxable = normalizedSubtotal + serviceCharge;
  const gst = quantizeRupee(taxable * gstPercentUsed / 100);
  const total = quantizeRupee(
    normalizedSubtotal + serviceCharge + gst + deliveryFee + platformFee - discountAmount,
  );

  return {
    subtotal: normalizedSubtotal,
    serviceCharge,
    gst,
    total: Math.max(0, total),
    gstPercentUsed,
    gstPercentIsDefault,
  };
}
