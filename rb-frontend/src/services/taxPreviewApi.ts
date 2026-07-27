import api from '@/lib/axios';

export type TaxPreviewItem = {
  menu_item_id: number;
  variant_id?: number | null;
  quantity: number;
  addon_ids?: number[];
  selected_addons?: number[];
};

export type TaxPreviewRequest = {
  branch_id: number;
  items: TaxPreviewItem[];
  restaurant_funded_discount?: number | string;
  platform_funded_discount?: number | string;
  discount_amount?: number | string;
  delivery_fee?: number | string;
  packaging_fee?: number | string;
  platform_fee?: number | string;
  customer_state?: string | null;
};

export type TaxPreviewResponse = {
  subtotal: string;
  tax_amount: string;
  total_amount: string;
  taxable_value?: string;
  cgst_amount?: string;
  sgst_amount?: string;
  igst_amount?: string;
  cess_amount?: string;
  delivery_fee?: string;
  packaging_fee?: string;
  platform_fee?: string;
  discount_amount?: string;
  tax_unavailable: boolean;
  tax_error: string | null;
};

export const taxPreviewApi = {
  preview: async (payload: TaxPreviewRequest) => {
    const res = await api.post<{ data: TaxPreviewResponse }>('/api/tax/preview/', payload);
    return res.data.data;
  },
};
