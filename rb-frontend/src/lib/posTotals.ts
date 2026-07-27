/** Service charge + draft total helpers for POS UI (GST comes from tax preview API). */

export function quantizeRupee(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computePosServiceCharge(subtotal: number, serviceChargePercent: number): number {
  return quantizeRupee(Math.max(0, subtotal) * Math.max(0, serviceChargePercent) / 100);
}

export type PosDraftTotalsInput = {
  subtotal: number;
  serviceCharge: number;
  /** Engine tax from /api/tax/preview/ (or 0 while pending / unavailable). */
  tax: number;
  deliveryFee?: number;
  platformFee?: number;
  discountAmount?: number;
};

export type PosDraftTotals = {
  subtotal: number;
  serviceCharge: number;
  gst: number;
  total: number;
};

/** Compose draft bill: engine GST + local service charge (not in tax engine). */
export function computePosDraftTotals({
  subtotal,
  serviceCharge,
  tax,
  deliveryFee = 0,
  platformFee = 0,
  discountAmount = 0,
}: PosDraftTotalsInput): PosDraftTotals {
  const normalizedSubtotal = quantizeRupee(subtotal);
  const sc = quantizeRupee(serviceCharge);
  const gst = quantizeRupee(tax);
  const total = quantizeRupee(
    normalizedSubtotal + sc + gst + deliveryFee + platformFee - discountAmount,
  );
  return {
    subtotal: normalizedSubtotal,
    serviceCharge: sc,
    gst,
    total: Math.max(0, total),
  };
}

/** @deprecated Prefer computePosDraftTotals + live tax preview. Kept for rare offline fallbacks. */
export function computePosTotals({
  subtotal,
  serviceChargePercent,
  gstPercent,
  deliveryFee = 0,
  platformFee = 0,
  discountAmount = 0,
}: {
  subtotal: number;
  serviceChargePercent: number;
  gstPercent: number | null;
  deliveryFee?: number;
  platformFee?: number;
  discountAmount?: number;
}) {
  const serviceCharge = computePosServiceCharge(subtotal, serviceChargePercent);
  const gstPercentUsed = gstPercent === null ? 5 : gstPercent;
  const taxable = quantizeRupee(subtotal) + serviceCharge;
  const gst = quantizeRupee(taxable * gstPercentUsed / 100);
  return {
    ...computePosDraftTotals({
      subtotal,
      serviceCharge,
      tax: gst,
      deliveryFee,
      platformFee,
      discountAmount,
    }),
    gstPercentUsed,
    gstPercentIsDefault: gstPercent === null,
  };
}
