import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import { staffHttp } from '@/lib/staffHttp';
import type {
  InventoryCategory,
  InventoryItem,
  LowStockAlert,
  MenuItemIngredient,
  PurchaseRequest,
  StockAudit,
  StockTransaction,
  StockTransfer,
  TransactionType,
  TransferStatus,
  Vendor,
  PurchaseOrder,
  GRN,
  POVarianceRow,
} from '@/types/inventory';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  count?: number;
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data;
}

function unwrapList<T>(response: AxiosResponse<ApiEnvelope<T[]>>): T[] {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data ?? [];
}

const scopeParams = (restaurantId: number, branchId?: number | null) => ({
  restaurant_id: restaurantId,
  ...(branchId != null ? { branch_id: branchId } : {}),
});

// ——— Owner (api from @/lib/axios — Bearer via getAccessToken interceptor) ———

export function getCategories(restaurantId: number) {
  return api
    .get<ApiEnvelope<InventoryCategory[]>>('/api/inventory/categories/', {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrapList);
}

export function createCategory(restaurantId: number, data: { name: string }) {
  return api
    .post<ApiEnvelope<InventoryCategory>>('/api/inventory/categories/', data, {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);
}

export function deleteCategory(restaurantId: number, categoryId: number) {
  return api
    .delete<ApiEnvelope<null>>(`/api/inventory/categories/${categoryId}/`, {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);
}

export function getItems(
  restaurantId: number,
  branchId?: number | null,
  params?: { search?: string; category?: number; is_active?: boolean; low_stock?: boolean },
) {
  return api
    .get<ApiEnvelope<InventoryItem[]>>('/api/inventory/items/', {
      params: {
        ...scopeParams(restaurantId, branchId),
        search: params?.search || undefined,
        category_id: params?.category || undefined,
        is_active:
          params?.is_active === undefined ? undefined : params.is_active ? 'true' : 'false',
        low_stock: params?.low_stock ? 'true' : undefined,
      },
    })
    .then(unwrapList);
}

export function getItem(restaurantId: number, branchId: number | null, itemId: number) {
  return api
    .get<ApiEnvelope<InventoryItem>>(`/api/inventory/items/${itemId}/`, {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrap);
}

export function createItem(restaurantId: number, branchId: number | null, data: Partial<InventoryItem>) {
  return api
    .post<ApiEnvelope<InventoryItem>>('/api/inventory/items/', data, {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrap);
}

export function updateItem(
  restaurantId: number,
  branchId: number | null,
  itemId: number,
  data: Partial<InventoryItem>,
) {
  return api
    .put<ApiEnvelope<InventoryItem>>(`/api/inventory/items/${itemId}/`, data, {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrap);
}

export function deleteItem(restaurantId: number, branchId: number | null, itemId: number) {
  return api
    .delete<ApiEnvelope<null>>(`/api/inventory/items/${itemId}/`, {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrap);
}

export function getIngredients(restaurantId: number, menuItemId?: number) {
  return api
    .get<ApiEnvelope<MenuItemIngredient[]>>('/api/inventory/ingredients/', {
      params: {
        restaurant_id: restaurantId,
        menu_item_id: menuItemId || undefined,
      },
    })
    .then(unwrapList);
}

export function createIngredient(
  restaurantId: number,
  data: { menu_item: number; inventory_item: number; quantity_used: string | number },
) {
  return api
    .post<ApiEnvelope<MenuItemIngredient>>('/api/inventory/ingredients/', data, {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);
}

export function deleteIngredient(restaurantId: number, ingredientId: number) {
  return api
    .delete<ApiEnvelope<null>>('/api/inventory/ingredients/', {
      params: { restaurant_id: restaurantId, id: ingredientId },
    })
    .then(unwrap);
}

export function getTransactions(
  restaurantId: number,
  branchId?: number | null,
  params?: {
    inventory_item?: number;
    transaction_type?: string;
    date_from?: string;
    date_to?: string;
  },
) {
  return api
    .get<ApiEnvelope<StockTransaction[]>>('/api/inventory/transactions/', {
      params: {
        ...scopeParams(restaurantId, branchId),
        inventory_item_id: params?.inventory_item || undefined,
        transaction_type: params?.transaction_type || undefined,
        date_from: params?.date_from || undefined,
        date_to: params?.date_to || undefined,
      },
    })
    .then(unwrapList);
}

export function createTransaction(
  restaurantId: number,
  branchId: number | null,
  data: {
    inventory_item: number;
    transaction_type: TransactionType;
    quantity: string | number;
    supplier_name?: string;
    notes?: string;
  },
) {
  return api
    .post<ApiEnvelope<StockTransaction>>('/api/inventory/transactions/', data, {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrap);
}

export function getPurchaseRequests(
  restaurantId: number,
  branchId?: number | null,
  params?: { status?: string },
) {
  return api
    .get<ApiEnvelope<PurchaseRequest[]>>('/api/inventory/purchase-requests/', {
      params: { ...scopeParams(restaurantId, branchId), status: params?.status || undefined },
    })
    .then(unwrapList);
}

export function createPurchaseRequest(
  restaurantId: number,
  branchId: number | null,
  data: {
    inventory_item: number;
    requested_qty: string | number;
    urgency: string;
    notes?: string;
  },
) {
  return api
    .post<ApiEnvelope<PurchaseRequest>>('/api/inventory/purchase-requests/', data, {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrap);
}

export function updatePurchaseRequestStatus(
  restaurantId: number,
  branchId: number | null,
  requestId: number,
  status: 'approved' | 'rejected',
) {
  return api
    .patch<ApiEnvelope<PurchaseRequest>>(
      `/api/inventory/purchase-requests/${requestId}/`,
      { status },
      { params: scopeParams(restaurantId, branchId) },
    )
    .then(unwrap);
}

export function getAlerts(
  restaurantId: number,
  branchId?: number | null,
  params?: { is_resolved?: boolean },
) {
  return api
    .get<ApiEnvelope<LowStockAlert[]>>('/api/inventory/alerts/', {
      params: {
        ...scopeParams(restaurantId, branchId),
        resolved: params?.is_resolved ? 'true' : undefined,
      },
    })
    .then(unwrapList);
}

export function resolveAlert(restaurantId: number, branchId: number | null, alertId: number) {
  return api
    .patch<ApiEnvelope<null>>(`/api/inventory/alerts/${alertId}/resolve/`, {}, {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrap);
}

export function getDashboard(restaurantId: number, branchId?: number | null) {
  return api
    .get<
      ApiEnvelope<{
        branch_id: number;
        total_items: number;
        low_stock_count: number;
        pending_purchase_requests: number;
        pending_transfers?: number;
        low_stock_alerts: LowStockAlert[];
        recent_transactions: StockTransaction[];
      }>
    >('/api/inventory/dashboard/', { params: scopeParams(restaurantId, branchId) })
    .then(unwrap);
}

export function getTransfers(
  restaurantId: number,
  params?: {
    branch_id?: number;
    direction?: 'incoming' | 'outgoing';
    status?: TransferStatus;
  },
) {
  return api
    .get<ApiEnvelope<StockTransfer[]>>('/api/inventory/transfers/', {
      params: {
        restaurant_id: restaurantId,
        branch_id: params?.branch_id,
        direction: params?.direction,
        status: params?.status,
      },
    })
    .then(unwrapList);
}

export function createTransfer(
  restaurantId: number,
  data: {
    source_branch: number;
    destination_branch: number;
    notes?: string;
    lines: { inventory_item: number; quantity_requested: string | number }[];
  },
) {
  return api
    .post<ApiEnvelope<StockTransfer>>(
      '/api/inventory/transfers/',
      { restaurant_id: restaurantId, ...data },
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function approveTransfer(restaurantId: number, transferId: number) {
  return api
    .post<ApiEnvelope<StockTransfer>>(
      `/api/inventory/transfers/${transferId}/approve/`,
      {},
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function rejectTransfer(restaurantId: number, transferId: number) {
  return api
    .post<ApiEnvelope<StockTransfer>>(
      `/api/inventory/transfers/${transferId}/reject/`,
      {},
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function cancelTransfer(restaurantId: number, transferId: number) {
  return api
    .post<ApiEnvelope<StockTransfer>>(
      `/api/inventory/transfers/${transferId}/cancel/`,
      {},
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function sendTransfer(
  restaurantId: number,
  transferId: number,
  lines: { line_id: number; quantity: string | number }[],
) {
  return api
    .post<ApiEnvelope<StockTransfer>>(
      `/api/inventory/transfers/${transferId}/send/`,
      { lines },
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function receiveTransfer(
  restaurantId: number,
  transferId: number,
  lines: { line_id: number; quantity: string | number }[],
) {
  return api
    .post<ApiEnvelope<StockTransfer>>(
      `/api/inventory/transfers/${transferId}/receive/`,
      { lines },
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

// ——— Staff (staffHttp — Bearer via getStaffAccessToken) ———

export function staffGetItems(
  restaurantId: number,
  branchId?: number | null,
  params?: { search?: string; category?: number; is_active?: boolean },
) {
  return staffHttp
    .get<ApiEnvelope<InventoryItem[]>>('/api/inventory/items/', {
      params: {
        ...scopeParams(restaurantId, branchId),
        search: params?.search || undefined,
        category_id: params?.category || undefined,
        is_active:
          params?.is_active === undefined ? 'true' : params.is_active ? 'true' : 'false',
      },
    })
    .then(unwrapList);
}

export function staffCreateTransaction(
  restaurantId: number,
  branchId: number | null,
  data: {
    inventory_item: number;
    transaction_type: TransactionType;
    quantity: string | number;
    supplier_name?: string;
    notes?: string;
  },
) {
  return staffHttp
    .post<ApiEnvelope<StockTransaction>>('/api/inventory/transactions/', data, {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrap);
}

export function staffGetPurchaseRequests(
  restaurantId: number,
  branchId?: number | null,
  params?: { status?: string },
) {
  return staffHttp
    .get<ApiEnvelope<PurchaseRequest[]>>('/api/inventory/purchase-requests/', {
      params: { ...scopeParams(restaurantId, branchId), status: params?.status || undefined },
    })
    .then(unwrapList);
}

export function staffCreatePurchaseRequest(
  restaurantId: number,
  branchId: number | null,
  data: {
    inventory_item: number;
    requested_qty: string | number;
    urgency: string;
    notes?: string;
  },
) {
  return staffHttp
    .post<ApiEnvelope<PurchaseRequest>>('/api/inventory/purchase-requests/', data, {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrap);
}

export function staffGetTransfers(
  restaurantId: number,
  params?: {
    branch_id?: number;
    direction?: 'incoming' | 'outgoing';
    status?: TransferStatus;
  },
) {
  return staffHttp
    .get<ApiEnvelope<StockTransfer[]>>('/api/inventory/transfers/', {
      params: {
        restaurant_id: restaurantId,
        branch_id: params?.branch_id,
        direction: params?.direction,
        status: params?.status,
      },
    })
    .then(unwrapList);
}

export function staffCreateTransfer(
  restaurantId: number,
  data: {
    source_branch: number;
    destination_branch: number;
    notes?: string;
    lines: { inventory_item: number; quantity_requested: string | number }[];
  },
) {
  return staffHttp
    .post<ApiEnvelope<StockTransfer>>(
      '/api/inventory/transfers/',
      { restaurant_id: restaurantId, ...data },
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function staffApproveTransfer(restaurantId: number, transferId: number) {
  return staffHttp
    .post<ApiEnvelope<StockTransfer>>(
      `/api/inventory/transfers/${transferId}/approve/`,
      {},
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function staffRejectTransfer(restaurantId: number, transferId: number) {
  return staffHttp
    .post<ApiEnvelope<StockTransfer>>(
      `/api/inventory/transfers/${transferId}/reject/`,
      {},
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function staffSendTransfer(
  restaurantId: number,
  transferId: number,
  lines: { line_id: number; quantity: string | number }[],
) {
  return staffHttp
    .post<ApiEnvelope<StockTransfer>>(
      `/api/inventory/transfers/${transferId}/send/`,
      { lines },
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function staffReceiveTransfer(
  restaurantId: number,
  transferId: number,
  lines: { line_id: number; quantity: string | number }[],
) {
  return staffHttp
    .post<ApiEnvelope<StockTransfer>>(
      `/api/inventory/transfers/${transferId}/receive/`,
      { lines },
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function listAudits(restaurantId: number, branchId: number) {
  return api
    .get<ApiEnvelope<StockAudit[]>>('/api/inventory/audits/', {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrapList);
}

export function startAudit(restaurantId: number, branchId: number) {
  return api
    .post<ApiEnvelope<StockAudit>>('/api/inventory/audits/', {}, { params: scopeParams(restaurantId, branchId) })
    .then(unwrap);
}

export function getAudit(restaurantId: number, auditId: number) {
  return api
    .get<ApiEnvelope<StockAudit>>(`/api/inventory/audits/${auditId}/`, {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);
}

export function updateAuditLines(
  restaurantId: number,
  auditId: number,
  lines: Array<{ inventory_item_id: number; counted_qty: string; notes?: string }>,
) {
  return api
    .patch<ApiEnvelope<StockAudit>>(
      `/api/inventory/audits/${auditId}/lines/`,
      { lines },
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function completeAudit(restaurantId: number, auditId: number) {
  return api
    .post<ApiEnvelope<StockAudit>>(
      `/api/inventory/audits/${auditId}/complete/`,
      {},
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function listVendors(restaurantId: number, activeOnly = true) {
  return api
    .get<ApiEnvelope<Vendor[]>>('/api/inventory/vendors/', {
      params: { restaurant_id: restaurantId, ...(activeOnly ? { is_active: 'true' } : {}) },
    })
    .then(unwrapList);
}

export function createVendor(
  restaurantId: number,
  payload: Pick<Vendor, 'name' | 'contact_person' | 'phone' | 'email' | 'address' | 'is_active'>,
) {
  return api
    .post<ApiEnvelope<Vendor>>('/api/inventory/vendors/', payload, {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);
}

export function updateVendor(
  restaurantId: number,
  vendorId: number,
  payload: Partial<Pick<Vendor, 'name' | 'contact_person' | 'phone' | 'email' | 'address' | 'is_active'>>,
) {
  return api
    .put<ApiEnvelope<Vendor>>(`/api/inventory/vendors/${vendorId}/`, payload, {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);
}

export function saveVendorItem(
  restaurantId: number,
  vendorId: number,
  payload: { inventory_item: number; rate: string; is_preferred?: boolean },
) {
  return api
    .post<ApiEnvelope<Vendor>>(`/api/inventory/vendors/${vendorId}/items/`, payload, {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);
}

export function removeVendorItem(restaurantId: number, vendorId: number, inventoryItemId: number) {
  return api
    .delete<ApiEnvelope<Vendor>>(`/api/inventory/vendors/${vendorId}/items/`, {
      params: { restaurant_id: restaurantId, inventory_item_id: inventoryItemId },
    })
    .then(unwrap);
}

export function listPurchaseOrders(restaurantId: number, branchId: number, status?: string) {
  return api
    .get<ApiEnvelope<PurchaseOrder[]>>('/api/inventory/purchase-orders/', {
      params: { ...scopeParams(restaurantId, branchId), ...(status ? { status } : {}) },
    })
    .then(unwrapList);
}

export function createPurchaseOrder(
  restaurantId: number,
  payload: {
    branch: number;
    vendor: number;
    expected_delivery_date?: string | null;
    notes?: string;
    lines: Array<{ inventory_item: number; ordered_qty: string; rate?: string }>;
  },
) {
  return api
    .post<ApiEnvelope<PurchaseOrder>>('/api/inventory/purchase-orders/', payload, {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);
}

export function getPurchaseOrder(restaurantId: number, poId: number) {
  return api
    .get<ApiEnvelope<PurchaseOrder>>(`/api/inventory/purchase-orders/${poId}/`, {
      params: { restaurant_id: restaurantId },
    })
    .then(unwrap);
}

export function sendPurchaseOrder(restaurantId: number, poId: number) {
  return api
    .post<ApiEnvelope<PurchaseOrder>>(
      `/api/inventory/purchase-orders/${poId}/send/`,
      {},
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function cancelPurchaseOrder(restaurantId: number, poId: number) {
  return api
    .post<ApiEnvelope<PurchaseOrder>>(
      `/api/inventory/purchase-orders/${poId}/cancel/`,
      {},
      { params: { restaurant_id: restaurantId } },
    )
    .then(unwrap);
}

export function createGrn(
  restaurantId: number,
  purchaseOrderId: number,
  payload: {
    notes?: string;
    lines: Array<{
      po_line_id: number;
      received_qty: string;
      rejected_qty?: string;
      rejection_reason?: string;
    }>;
  },
) {
  return api
    .post<ApiEnvelope<{ grn: GRN; purchase_order: PurchaseOrder }>>('/api/inventory/grns/', payload, {
      params: { restaurant_id: restaurantId, purchase_order_id: purchaseOrderId },
    })
    .then(unwrap);
}

export function getPoVarianceReport(restaurantId: number, branchId: number) {
  return api
    .get<ApiEnvelope<POVarianceRow[]>>('/api/inventory/purchase-orders/variance-report/', {
      params: scopeParams(restaurantId, branchId),
    })
    .then(unwrapList);
}

export function exportPoVarianceCsv(restaurantId: number, branchId: number) {
  return api.get('/api/inventory/purchase-orders/variance-report/', {
    params: { ...scopeParams(restaurantId, branchId), format: 'csv' },
    responseType: 'blob',
  });
}
