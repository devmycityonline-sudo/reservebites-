import type { TaxPreviewResponse } from '@/services/taxPreviewApi';

export function parseCartSubtotal(subtotal: string | undefined | null): number {
  const parsed = parseFloat(subtotal ?? '0');
  return Number.isFinite(parsed) ? parsed : 0;
}

export type TakeawayBillSummary = {
  itemSubtotal: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  packagingFee: number;
  platformFee: number;
  discountAmount: number;
  total: number;
  taxUnavailable?: boolean;
  taxPending?: boolean;
  taxError?: string | null;
  isInterState?: boolean;
};

function parseFee(value: string | number | undefined | null): number {
  const parsed = typeof value === 'number' ? value : parseFloat(value ?? '0');
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Build takeaway bill from /api/tax/preview/ — never invent packaging/platform/GST locally.
 */
export function computeTakeawayBillSummary(
  itemSubtotal: number,
  preview: TaxPreviewResponse | null,
  opts?: {
    taxUnavailable?: boolean;
    taxPending?: boolean;
    taxError?: string | null;
  },
): TakeawayBillSummary {
  const taxUnavailable = Boolean(opts?.taxUnavailable ?? preview?.tax_unavailable);
  const taxPending = Boolean(opts?.taxPending);
  const taxAmount = parseFee(preview?.tax_amount);
  const cgstAmount = parseFee(preview?.cgst_amount);
  const sgstAmount = parseFee(preview?.sgst_amount);
  const igstAmount = parseFee(preview?.igst_amount);
  const packagingFee = parseFee(preview?.packaging_fee);
  const platformFee = parseFee(preview?.platform_fee);
  const discountAmount = parseFee(preview?.discount_amount);
  const engineTotal = parseFee(preview?.total_amount);
  const subtotal = preview ? parseFee(preview.subtotal) : itemSubtotal;
  const total =
    preview && !taxUnavailable && Number.isFinite(engineTotal)
      ? engineTotal
      : subtotal + taxAmount + packagingFee + platformFee - discountAmount;

  return {
    itemSubtotal: subtotal || itemSubtotal,
    taxAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    packagingFee,
    platformFee,
    discountAmount,
    total,
    taxUnavailable,
    taxPending,
    taxError: opts?.taxError ?? preview?.tax_error ?? null,
    isInterState: igstAmount > 0 && cgstAmount === 0 && sgstAmount === 0,
  };
}
