import type { AxiosError, AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type {
  BranchStaffMember,
  ListTablesParams,
  PublicTable,
  Table,
  TableBulkCreate,
  TableMergeRequest,
  TableMergeResult,
  TableQrInfo,
  TableSplitResult,
  TableStatusUpdate,
  TableWrite,
} from '@/types/table';
import type { OrderTrackData } from '@/types/order';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
  errors?: Record<string, string[] | string>;
  count?: number;
};

export class TablesApiError extends Error {
  status?: number;
  fieldErrors?: Record<string, string[] | string>;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status?: number,
    fieldErrors?: Record<string, string[] | string>,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'TablesApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new TablesApiError(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data;
}

function unwrapList<T>(response: AxiosResponse<ApiEnvelope<T[]>>): T[] {
  if (!response?.data?.success) {
    throw new TablesApiError(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data ?? [];
}

function toTablesApiError(err: unknown): TablesApiError {
  if (err instanceof TablesApiError) return err;
  const axiosErr = err as AxiosError<ApiEnvelope<unknown> & { data?: { retry_after_seconds?: number } }>;
  const status = axiosErr.response?.status;
  const data = axiosErr.response?.data;
  const message = String(data?.message || data?.error || axiosErr.message || 'Request failed');
  const retryAfter =
    data && typeof data === 'object' && data.data && typeof data.data === 'object'
      ? Number((data.data as { retry_after_seconds?: number }).retry_after_seconds)
      : undefined;
  return new TablesApiError(
    message,
    status,
    data?.errors,
    Number.isFinite(retryAfter) ? retryAfter : undefined,
  );
}

function tablesBase(restaurantId: number, branchId: number) {
  return `/api/restaurants/my/${restaurantId}/branches/${branchId}/tables`;
}

function buildListParams(params?: ListTablesParams) {
  const search = new URLSearchParams();
  if (params?.floor_id !== undefined) {
    search.set('floor_id', params.floor_id === 'none' ? 'none' : String(params.floor_id));
  }
  if (params?.available_for !== undefined) {
    search.set('available_for', String(params.available_for));
  }
  if (params?.assigned_to_me) {
    search.set('assigned_to_me', 'true');
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export const listTables = (
  restaurantId: number,
  branchId: number,
  params?: ListTablesParams,
) =>
  api
    .get<ApiEnvelope<Table[]>>(`${tablesBase(restaurantId, branchId)}${buildListParams(params)}`)
    .then(unwrapList)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const createTable = (restaurantId: number, branchId: number, body: TableWrite) =>
  api
    .post<ApiEnvelope<Table>>(`${tablesBase(restaurantId, branchId)}/`, body)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const updateTable = (
  restaurantId: number,
  branchId: number,
  tableId: number,
  body: Partial<TableWrite>,
) =>
  api
    .patch<ApiEnvelope<Table>>(`${tablesBase(restaurantId, branchId)}/${tableId}/`, body)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const deleteTable = (restaurantId: number, branchId: number, tableId: number) =>
  api
    .delete<ApiEnvelope<{ id: number }>>(`${tablesBase(restaurantId, branchId)}/${tableId}/`)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const updateTableStatus = (
  restaurantId: number,
  branchId: number,
  tableId: number,
  body: TableStatusUpdate,
) =>
  api
    .patch<ApiEnvelope<Table>>(`${tablesBase(restaurantId, branchId)}/${tableId}/status/`, body)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const bulkCreateTables = (restaurantId: number, branchId: number, body: TableBulkCreate) =>
  api
    .post<ApiEnvelope<Table[]>>(`${tablesBase(restaurantId, branchId)}/bulk/`, body)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const getTableQr = (restaurantId: number, branchId: number, tableId: number) =>
  api
    .get<ApiEnvelope<TableQrInfo>>(`${tablesBase(restaurantId, branchId)}/${tableId}/qr/`)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const mergeTables = (
  restaurantId: number,
  branchId: number,
  body: TableMergeRequest,
) =>
  api
    .post<ApiEnvelope<TableMergeResult>>(`${tablesBase(restaurantId, branchId)}/merge/`, body)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const splitTable = (restaurantId: number, branchId: number, tableId: number) =>
  api
    .post<ApiEnvelope<TableSplitResult>>(`${tablesBase(restaurantId, branchId)}/${tableId}/split/`)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const assignTableWaiter = (
  restaurantId: number,
  branchId: number,
  tableId: number,
  waiter_id: number | null,
) =>
  api
    .patch<ApiEnvelope<Table>>(
      `${tablesBase(restaurantId, branchId)}/${tableId}/assign-waiter/`,
      { waiter_id },
    )
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const updateTableGuestCount = (
  restaurantId: number,
  branchId: number,
  tableId: number,
  guest_count: number,
) =>
  api
    .patch<ApiEnvelope<Table>>(
      `${tablesBase(restaurantId, branchId)}/${tableId}/guest-count/`,
      { guest_count },
    )
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const listBranchStaffMembers = (restaurantId: number, branchId: number) =>
  api
    .get<ApiEnvelope<BranchStaffMember[]>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/staff-members/`,
    )
    .then(unwrapList)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const resolvePublicTable = (token: string) =>
  api
    .get<ApiEnvelope<PublicTable>>(`/api/table/${token}/`)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export type CallWaiterResult = {
  table_id: number;
  table_number: string;
  target_mode: 'assigned' | 'unassigned';
  notified_user_count: number;
  cooldown_seconds: number;
  notification_ids: number[];
};

export const callWaiterForTable = (token: string) =>
  api
    .post<ApiEnvelope<CallWaiterResult>>(`/api/table/${token}/call-waiter/`, {})
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export type PublicTableOrderItem = {
  menu_item_id: number;
  variant_id?: number | null;
  addon_ids?: number[];
  quantity: number;
  special_instructions?: string;
};

export type PublicTableOrderPayload = {
  guest_name: string;
  guest_phone: string;
  special_instructions?: string;
  idempotency_key: string;
  items: PublicTableOrderItem[];
  number_of_guests?: number;
  payment_method?: 'cash';
};

export type PublicTableOrderResult = {
  order_number: string;
  status: string;
  table_number: string;
  total_amount: string;
};

export const placePublicTableOrder = (token: string, payload: PublicTableOrderPayload) =>
  api
    .post<ApiEnvelope<PublicTableOrderResult>>(`/api/table/${token}/order/`, payload)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export const getPublicTableOrderStatus = (token: string, orderNumber: string) =>
  api
    .get<ApiEnvelope<OrderTrackData>>(`/api/table/${token}/orders/${orderNumber}/`)
    .then(unwrap)
    .catch((err) => {
      throw toTablesApiError(err);
    });

export function getTableFieldError(err: unknown, field: string): string | null {
  if (!(err instanceof TablesApiError) || !err.fieldErrors) return null;
  const value = err.fieldErrors[field];
  if (Array.isArray(value)) return value[0] ?? null;
  if (typeof value === 'string') return value;
  return null;
}
