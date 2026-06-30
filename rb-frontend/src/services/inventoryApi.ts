import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import { staffHttp } from '@/lib/staffHttp';
import type {
  InventoryCategory,
  InventoryItem,
  LowStockAlert,
  MenuItemIngredient,
  PurchaseRequest,
  StockTransaction,
  TransactionType,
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

const ownerParams = (restaurantId: number) => ({ restaurant_id: restaurantId });
const staffParams = (restaurantId: number) => ({ restaurant_id: restaurantId });

// ——— Owner (api from @/lib/axios — Bearer via getAccessToken interceptor) ———

export function getCategories(restaurantId: number) {
  return api
    .get<ApiEnvelope<InventoryCategory[]>>('/api/inventory/categories/', {
      params: ownerParams(restaurantId),
    })
    .then(unwrapList);
}

export function createCategory(restaurantId: number, data: { name: string }) {
  return api
    .post<ApiEnvelope<InventoryCategory>>('/api/inventory/categories/', data, {
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

export function deleteCategory(restaurantId: number, categoryId: number) {
  return api
    .delete<ApiEnvelope<null>>(`/api/inventory/categories/${categoryId}/`, {
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

export function getItems(
  restaurantId: number,
  params?: { search?: string; category?: number; is_active?: boolean; low_stock?: boolean },
) {
  return api
    .get<ApiEnvelope<InventoryItem[]>>('/api/inventory/items/', {
      params: {
        ...ownerParams(restaurantId),
        search: params?.search || undefined,
        category_id: params?.category || undefined,
        is_active:
          params?.is_active === undefined ? undefined : params.is_active ? 'true' : 'false',
        low_stock: params?.low_stock ? 'true' : undefined,
      },
    })
    .then(unwrapList);
}

export function getItem(restaurantId: number, itemId: number) {
  return api
    .get<ApiEnvelope<InventoryItem>>(`/api/inventory/items/${itemId}/`, {
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

export function createItem(restaurantId: number, data: Partial<InventoryItem>) {
  return api
    .post<ApiEnvelope<InventoryItem>>('/api/inventory/items/', data, {
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

export function updateItem(restaurantId: number, itemId: number, data: Partial<InventoryItem>) {
  return api
    .put<ApiEnvelope<InventoryItem>>(`/api/inventory/items/${itemId}/`, data, {
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

export function deleteItem(restaurantId: number, itemId: number) {
  return api
    .delete<ApiEnvelope<null>>(`/api/inventory/items/${itemId}/`, {
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

export function getIngredients(restaurantId: number, menuItemId?: number) {
  return api
    .get<ApiEnvelope<MenuItemIngredient[]>>('/api/inventory/ingredients/', {
      params: {
        ...ownerParams(restaurantId),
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
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

export function deleteIngredient(restaurantId: number, ingredientId: number) {
  return api
    .delete<ApiEnvelope<null>>('/api/inventory/ingredients/', {
      params: { ...ownerParams(restaurantId), id: ingredientId },
    })
    .then(unwrap);
}

export function getTransactions(
  restaurantId: number,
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
        ...ownerParams(restaurantId),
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
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

export function getPurchaseRequests(restaurantId: number, params?: { status?: string }) {
  return api
    .get<ApiEnvelope<PurchaseRequest[]>>('/api/inventory/purchase-requests/', {
      params: { ...ownerParams(restaurantId), status: params?.status || undefined },
    })
    .then(unwrapList);
}

export function createPurchaseRequest(
  restaurantId: number,
  data: {
    inventory_item: number;
    requested_qty: string | number;
    urgency: string;
    notes?: string;
  },
) {
  return api
    .post<ApiEnvelope<PurchaseRequest>>('/api/inventory/purchase-requests/', data, {
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

export function updatePurchaseRequestStatus(
  restaurantId: number,
  requestId: number,
  status: 'approved' | 'rejected',
) {
  return api
    .patch<ApiEnvelope<PurchaseRequest>>(
      `/api/inventory/purchase-requests/${requestId}/`,
      { status },
      { params: ownerParams(restaurantId) },
    )
    .then(unwrap);
}

export function getAlerts(restaurantId: number, params?: { is_resolved?: boolean }) {
  return api
    .get<ApiEnvelope<LowStockAlert[]>>('/api/inventory/alerts/', {
      params: {
        ...ownerParams(restaurantId),
        resolved: params?.is_resolved ? 'true' : undefined,
      },
    })
    .then(unwrapList);
}

export function resolveAlert(restaurantId: number, alertId: number) {
  return api
    .patch<ApiEnvelope<null>>(`/api/inventory/alerts/${alertId}/resolve/`, {}, {
      params: ownerParams(restaurantId),
    })
    .then(unwrap);
}

/** Dashboard summary — uses backend dashboard endpoint */
export function getDashboard(restaurantId: number) {
  return api
    .get<
      ApiEnvelope<{
        total_items: number;
        low_stock_count: number;
        pending_purchase_requests: number;
        low_stock_alerts: LowStockAlert[];
        recent_transactions: StockTransaction[];
      }>
    >('/api/inventory/dashboard/', { params: ownerParams(restaurantId) })
    .then(unwrap);
}

// ——— Staff (staffHttp — Bearer via getStaffAccessToken) ———

export function staffGetItems(
  restaurantId: number,
  params?: { search?: string; category?: number; is_active?: boolean },
) {
  return staffHttp
    .get<ApiEnvelope<InventoryItem[]>>('/api/inventory/items/', {
      params: {
        ...staffParams(restaurantId),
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
      params: staffParams(restaurantId),
    })
    .then(unwrap);
}

export function staffGetPurchaseRequests(restaurantId: number, params?: { status?: string }) {
  return staffHttp
    .get<ApiEnvelope<PurchaseRequest[]>>('/api/inventory/purchase-requests/', {
      params: { ...staffParams(restaurantId), status: params?.status || undefined },
    })
    .then(unwrapList);
}

export function staffCreatePurchaseRequest(
  restaurantId: number,
  data: {
    inventory_item: number;
    requested_qty: string | number;
    urgency: string;
    notes?: string;
  },
) {
  return staffHttp
    .post<ApiEnvelope<PurchaseRequest>>('/api/inventory/purchase-requests/', data, {
      params: staffParams(restaurantId),
    })
    .then(unwrap);
}
