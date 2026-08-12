import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type { TakeawayOrder, TakeawayOrderListResponse } from '@/types/order';
import type {
  BillPaymentsResponse,
  CreatePosOrderPayload,
  PosBill,
  PosBillPaymentMethod,
} from '@/types/pos';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || response?.data?.message || 'Request failed'));
  }
  return response.data.data;
}

export const posApi = {
  createOrder: (payload: CreatePosOrderPayload) =>
    api.post<ApiEnvelope<TakeawayOrder>>('/api/orders/pos/', payload).then(unwrap),

  holdOrder: (orderId: number) =>
    api.post<ApiEnvelope<TakeawayOrder>>(`/api/orders/pos/${orderId}/hold/`).then(unwrap),

  recallOrder: (orderId: number) =>
    api.post<ApiEnvelope<import('@/lib/posSession').PosOrderDetail>>(`/api/orders/pos/${orderId}/recall/`).then(unwrap),

  getHeldOrders: (branchId: number) =>
    api
      .get<ApiEnvelope<import('@/types/pos').PosHeldOrder[]>>('/api/orders/pos/held/', {
        params: { branch: branchId },
      })
      .then(unwrap),

  applyDiscount: (
    orderId: number,
    payload: {
      type: 'percent' | 'flat';
      value: number;
      reason: string;
      manager_pin?: string;
    },
  ) =>
    api
      .post<ApiEnvelope<import('@/types/pos').PosBill>>(`/api/orders/pos/${orderId}/discount/`, payload)
      .then(unwrap),

  transferTable: (orderId: number, payload: { new_table_id: number }) =>
    api
      .post<ApiEnvelope<import('@/lib/posSession').PosOrderDetail>>(
        `/api/orders/pos/${orderId}/transfer-table/`,
        payload,
      )
      .then(unwrap),

  generateBill: (orderId: number) =>
    api.post<ApiEnvelope<PosBill>>(`/api/orders/${orderId}/bill/`).then(unwrap),

  updateOrder: (orderId: number, payload: { guest_count: number }) =>
    api.patch<ApiEnvelope<TakeawayOrder>>(`/api/orders/${orderId}/`, payload).then(unwrap),

  cancelOrder: (orderId: number, payload?: { reason?: string }) =>
    api.post<ApiEnvelope<TakeawayOrder>>(`/api/orders/${orderId}/cancel/`, payload ?? {}).then(unwrap),

  updateOrderStatus: (orderId: number, status: 'ready' | 'collected') =>
    api.patch<ApiEnvelope<TakeawayOrder>>(`/api/orders/${orderId}/status/`, { status }).then(unwrap),

  getDriveThroughQueue: (restaurantId: number, branchId: number) =>
    api
      .get<ApiEnvelope<TakeawayOrder[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/pos/drive-through/queue/`,
      )
      .then(unwrap),

  searchDriveThroughOrders: (restaurantId: number, branchId: number, q: string) =>
    api
      .get<ApiEnvelope<TakeawayOrder[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/pos/drive-through/search/`,
        { params: { q } },
      )
      .then(unwrap),

  getBillPayments: (billId: number) =>
    api.get<ApiEnvelope<BillPaymentsResponse>>(`/api/bills/${billId}/payments/`).then(unwrap),

  addBillPayment: (
    billId: number,
    payload: { amount: number; method: PosBillPaymentMethod; reference_number?: string },
  ) =>
    api
      .post<
        ApiEnvelope<{
          payment: BillPaymentsResponse['payments'][number];
          bill: PosBill;
          summary: BillPaymentsResponse['summary'];
          change_due: string;
        }>
      >(`/api/bills/${billId}/payments/`, payload)
      .then(unwrap),

  removeBillPayment: (billId: number, paymentId: number) =>
    api
      .delete<ApiEnvelope<{ bill: PosBill; summary: BillPaymentsResponse['summary'] }>>(
        `/api/bills/${billId}/payments/${paymentId}/`,
      )
      .then(unwrap),

  getStaffOrders: (
    restaurantId: number,
    branchId: number,
    params?: {
      status?: string;
      service_type?: string;
      active?: boolean;
      page?: number;
      page_size?: number;
    },
  ) => {
    const { active, ...rest } = params ?? {};
    return api
      .get<ApiEnvelope<TakeawayOrderListResponse>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/staff-orders/`,
        {
          params: {
            ...rest,
            ...(active ? { active: '1' } : {}),
          },
        },
      )
      .then(unwrap);
  },

  getOrder: (orderId: number) =>
    api.get<ApiEnvelope<import('@/lib/posSession').PosOrderDetail>>(`/api/orders/${orderId}/`).then(unwrap),

  amendOrder: (orderId: number, payload: import('@/types/pos').AmendOrderPayload) =>
    api.post<ApiEnvelope<import('@/types/pos').AmendOrderResponse>>(`/api/orders/${orderId}/amend/`, payload).then(unwrap),

  getSplitBills: (orderId: number) =>
    api.get<ApiEnvelope<import('@/types/pos').SplitBillsResponse>>(`/api/orders/${orderId}/split-bills/`).then(unwrap),

  createSplitBills: (orderId: number, payload: { splits: { label?: string; items: { order_item_id: number; quantity: number }[] }[] }) =>
    api.post<ApiEnvelope<import('@/types/pos').SplitBillsResponse>>(`/api/orders/${orderId}/split-bills/`, payload).then(unwrap),

  getSplitBillPayments: (splitBillId: number) =>
    api.get<ApiEnvelope<{ payments: import('@/types/pos').SplitBillPayment[]; summary: BillPaymentSummary; split_bill: import('@/types/pos').SplitBill }>>(`/api/split-bills/${splitBillId}/payments/`).then(unwrap),

  addSplitBillPayment: (splitBillId: number, payload: { amount: number; method: PosBillPaymentMethod; reference_number?: string }) =>
    api.post<ApiEnvelope<{ payment: import('@/types/pos').SplitBillPayment; split_bill: import('@/types/pos').SplitBill; change_due: string }>>(`/api/split-bills/${splitBillId}/payments/`, payload).then(unwrap),

  removeSplitBillPayment: (splitBillId: number, paymentId: number) =>
    api.delete<ApiEnvelope<{ split_bill: import('@/types/pos').SplitBill }>>(`/api/split-bills/${splitBillId}/payments/${paymentId}/`).then(unwrap),
};
