import api from "@/lib/axios";

export type AdminRestaurantStatus = "active" | "pending" | "suspended" | "rejected";

export type AdminRestaurantListItem = {
  id: number;
  name: string;
  owner_name: string;
  owner_email: string;
  city: string;
  status: AdminRestaurantStatus;
  approval_status: string;
  is_active: boolean;
  branch_count: number;
  orders_today: number;
  revenue_today: string;
  cover_image_url: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  created_at: string;
  assigned_area_admin: { id: number; email: string; full_name: string } | null;
};

export type AdminRestaurantBranch = {
  id: number;
  branch_code: string;
  name: string;
  address: string;
  city: string;
  phone: string;
  is_active: boolean;
  is_primary: boolean;
  orders_today: number;
};

export type AdminRestaurantDetail = AdminRestaurantListItem & {
  description: string;
  phone: string;
  fssai_number: string;
  service_types: string[];
  cuisine_types: string[];
  rejection_reason: string | null;
  branches: AdminRestaurantBranch[];
  recent_orders: Array<{
    id: number;
    order_number: string;
    service_type: string;
    status: string;
    total_amount: string;
    created_at: string;
  }>;
  staff: Array<{
    id: number;
    full_name: string;
    email: string;
    role: string;
    branch_name: string | null;
  }>;
  staff_count: number;
  menu_preview: string[];
};

export type AdminBranchListItem = {
  id: number;
  branch_code: string;
  name: string;
  restaurant_id: number;
  restaurant_name: string;
  owner_name: string;
  address: string;
  city: string;
  phone: string;
  is_active: boolean;
  is_primary: boolean;
  orders_today: number;
  status: "active" | "inactive";
};

type ListParams = {
  search?: string;
  status?: string;
  city?: string;
  sort?: string;
};

export const adminRestaurantApi = {
  list: (params?: ListParams) =>
    api.get<{ results: AdminRestaurantListItem[]; cities: string[] }>("/api/admin/restaurants/", {
      params,
    }),

  detail: (id: number) => api.get<AdminRestaurantDetail>(`/api/admin/restaurants/${id}/`),

  suspend: (id: number) => api.post<{ status: string }>(`/api/admin/restaurants/${id}/suspend/`),

  activate: (id: number) => api.post<{ status: string }>(`/api/admin/restaurants/${id}/activate/`),

  bulkStatus: (restaurant_ids: number[], action: "suspend" | "activate") =>
    api.post<{ updated: number; skipped?: number; action: string }>("/api/admin/restaurants/bulk-status/", {
      restaurant_ids,
      action,
    }),

  branches: (params?: ListParams) =>
    api.get<{ results: AdminBranchListItem[]; cities: string[] }>("/api/admin/branches/", {
      params,
    }),

  create: (formData: FormData) =>
    api.post<{
      restaurant_id: number;
      branch_id: number;
      owner_id: number;
      approval_status: string;
      name: string;
    }>("/api/admin/restaurants/create/", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
};
