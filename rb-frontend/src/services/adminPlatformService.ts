import api from "@/lib/axios";

export type AdminUserListItem = {
  id: number;
  name: string;
  email: string;
  phone: string;
  username: string;
  role: string;
  role_raw: string;
  role_label: string;
  auth_provider: string;
  auth_provider_label: string;
  panel: string | null;
  affiliation: string;
  delivery_status: string;
  joined: string;
  total_orders: number;
  status: "active" | "blocked";
};

export type AdminUserDetail = AdminUserListItem & {
  super_admin_exists?: boolean;
  sole_super_admin_id?: number | null;
  loyalty?: {
    points_balance: number;
    lifetime_points_earned: number;
    tier: string;
    tier_label: string;
    tier_perks: string[];
  };
  recent_orders: Array<{
    id: number;
    order_number: string;
    restaurant_name: string;
    status: string;
    total_amount: string;
    created_at: string;
  }>;
};

export type AdminOrderListItem = {
  id: number;
  order_number: string;
  restaurant_id: number;
  restaurant_name: string;
  customer_name: string;
  city: string;
  order_type: string;
  status: string;
  status_raw: string;
  amount: string;
  tax_amount?: string;
  cgst_amount?: string;
  sgst_amount?: string;
  igst_amount?: string;
  is_inter_state_tax?: boolean;
  invoice_number?: string;
  created_at: string;
};

export type AdminOrderDetail = {
  id: number;
  order_number: string;
  restaurant_name: string;
  branch_name: string;
  customer_name: string;
  customer_phone: string;
  city: string;
  order_type: string;
  status: string;
  status_label: string;
  amount: string;
  subtotal: string;
  delivery_fee: string;
  tax_amount: string;
  cgst_amount?: string;
  sgst_amount?: string;
  igst_amount?: string;
  is_inter_state_tax?: boolean;
  invoice_number?: string;
  restaurant_gstin?: string;
  platform_gstin?: string;
  payment_method: string;
  payment_status: string;
  created_at: string;
  delivery_agent_name: string | null;
  delivery_agent_phone: string | null;
  items: Array<{ id: number; name: string; quantity: number; item_total: string }>;
  status_logs: Array<{ old_status: string; new_status: string; changed_at: string }>;
};

export type AdminFinancialsResponse = {
  period: { from: string; to: string };
  summary: {
    gross_revenue: string;
    commission: string;
    net_payout: string;
    order_count: number;
    commission_rate: string;
  };
  rows: Array<{
    restaurant_id: number;
    restaurant: string;
    orders: number;
    revenue: string;
    commission: string;
    net_payout: string;
    payout: string;
  }>;
};

export type AdminDashboardResponse = {
  kpis: {
    total_restaurants: number;
    total_users: number;
    orders_today: number;
    revenue_today: string;
  };
  revenue_trend: Array<{ date: string; revenue: string }>;
  top_restaurants: Array<{ name: string; orders: number; revenue: string }>;
  recent_orders: Array<{
    order_number: string;
    restaurant: string;
    amount: string;
    status: string;
  }>;
};

export type AdminAnalyticsResponse = {
  city_wise_orders: Array<{ city: string; orders: number }>;
  category_popularity: Array<{ category: string; orders: number }>;
  user_growth: Array<{ date: string; new_users: number }>;
  peak_hours: Array<{ hour: number; orders: number }>;
};

export type PlatformSettings = {
  commission_delivery: string;
  commission_dine_in: string;
  commission_takeaway: string;
  commission_drive_through: string;
  default_delivery_fee: string;
  min_order_amount: string;
  gst_percent: string;
  feature_flag_drive_through: boolean;
  feature_flag_dine_in: boolean;
  feature_flag_takeaway: boolean;
  updated_at: string;
};

export type PlatformBanner = {
  id: number;
  title: string;
  image: string | null;
  image_url: string | null;
  link_url: string;
  is_active: boolean;
  position: number;
  created_at: string;
};

export type PlatformOffer = {
  id: number;
  title: string;
  description: string;
  discount_percent: string;
  min_order: string;
  valid_until: string | null;
  is_active: boolean;
  applicable_to: "all" | "delivery" | "takeaway" | "dine_in";
  created_at: string;
};

export type PlatformCoupon = {
  id: number;
  code: string;
  discount_type: "percent" | "flat" | "free_delivery";
  discount_value: string;
  max_discount: string | null;
  discount_funded_by?: "restaurant" | "platform";
  min_order_amount: string;
  valid_from: string;
  valid_until: string | null;
  usage_limit: number | null;
  usage_count: number;
  restaurant: number | null;
  restaurant_name: string | null;
  is_active: boolean;
  display_status: "active" | "inactive" | "expired" | "scheduled" | "exhausted";
  discount_label: string;
  created_at: string;
  updated_at: string;
};

export type MarketingVariant = {
  id: number;
  label: string;
  title: string;
  image_url: string | null;
  link_url: string;
  traffic_weight: number;
  impression_count: number;
  click_count: number;
  ctr_percent: number;
  created_at: string;
};

export type MarketingExperiment = {
  id: number;
  name: string;
  status: "draft" | "running" | "ended";
  start_at: string | null;
  end_at: string | null;
  variants: MarketingVariant[];
  created_at: string;
  updated_at: string;
};

export type SupportTicket = {
  id: number;
  ticket_number: string;
  user: number;
  user_name: string;
  user_email: string;
  subject: string;
  category?: string;
  category_label?: string;
  order_id?: number | null;
  order_number?: string | null;
  restaurant_name?: string | null;
  status: string;
  priority: string;
  assigned_to: number | null;
  assigned_to_name: string | null;
  due_at: string | null;
  is_overdue: boolean;
  created_at: string;
  updated_at: string;
};

export type SupportTicketDetail = SupportTicket & {
  messages: Array<{
    id: number;
    sender: number;
    sender_name: string;
    sender_role: string;
    message: string;
    created_at: string;
  }>;
};

export type AdminPermissionsMe = {
  permissions: string[];
  is_super_admin: boolean;
};

export type AdminAreaCoverage = {
  states: string[];
  cities: string[];
  areas: string[];
};

export type AdminProfile = {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  username: string;
  role: string;
  role_label: string;
  auth_provider: string;
  auth_provider_label: string;
  created_at: string | null;
  is_active: boolean;
  permissions: string[];
  is_super_admin: boolean;
  area_coverage?: AdminAreaCoverage;
};

type Paginated<T> = {
  results: T[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  super_admin_exists?: boolean;
  sole_super_admin_id?: number | null;
};

export const adminPlatformApi = {
  users: (params?: {
    search?: string;
    role?: string;
    status?: string;
    page?: number;
    page_size?: number;
    sort?: "name" | "joined" | "orders";
    sort_dir?: "asc" | "desc";
  }) =>
    api.get<Paginated<AdminUserListItem>>("/api/admin/users/", { params }),

  userDetail: (id: number) => api.get<AdminUserDetail>(`/api/admin/users/${id}/`),

  updateUser: (id: number, data: { is_active?: boolean }) =>
    api.patch<{ status: string; id: number }>(`/api/admin/users/${id}/update/`, data),

  bulkUpdateUsers: (payload: {
    user_ids: number[];
    action: "activate" | "deactivate";
  }) => api.post<{ updated: number; skipped: number; action: string }>("/api/admin/users/bulk-update/", payload),

  orders: (params?: Record<string, string | number | undefined>) =>
    api.get<
      Paginated<AdminOrderListItem> & {
        restaurants: Array<{ id: number; name: string; city: string }>;
        cities: string[];
      }
    >("/api/admin/orders/", { params }),

  orderDetail: (id: number) => api.get<AdminOrderDetail>(`/api/admin/orders/${id}/`),

  downloadOrdersCsv: async (params?: Record<string, string | number | undefined>) => {
    const response = await api.get("/api/admin/orders/", {
      params: { ...params, export: "csv" },
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `admin-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  financials: (params?: { days?: number; from?: string; to?: string }) =>
    api.get<AdminFinancialsResponse>("/api/admin/financials/", { params }),

  dashboard: () => api.get<AdminDashboardResponse>("/api/admin/dashboard/"),

  areaDashboard: () =>
    api.get<{
      area_cities: string[];
      kpis: {
        restaurants_in_area: number;
        pending_applications: number;
        orders_today: number;
        revenue_today: string;
      };
      revenue_trend: Array<{ date: string; revenue: string }>;
      top_restaurants: Array<{ name: string; orders: number; revenue: string }>;
      recent_orders: Array<{
        id: number;
        order_number: string;
        restaurant: string;
        amount: string;
        status: string;
      }>;
    }>("/api/admin/area-dashboard/"),

  analytics: (params?: { days?: number; from?: string; to?: string }) =>
    api.get<AdminAnalyticsResponse>("/api/admin/analytics/", { params }),

  settings: () => api.get<PlatformSettings>("/api/admin/settings/"),

  updateSettings: (data: Partial<PlatformSettings>) =>
    api.patch<PlatformSettings>("/api/admin/settings/", data),

  permissionsMe: () => api.get<AdminPermissionsMe>("/api/admin/permissions/me/"),

  profileMe: () => api.get<AdminProfile>("/api/admin/profile/me/"),

  updateProfileMe: (data: { full_name?: string; phone?: string }) =>
    api.patch<AdminProfile>("/api/admin/profile/me/", data),

  banners: () => api.get<{ results: PlatformBanner[] }>("/api/admin/marketing/banners/"),

  createBanner: (formData: FormData) =>
    api.post<PlatformBanner>("/api/admin/marketing/banners/", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  updateBanner: (id: number, formData: FormData) =>
    api.patch<PlatformBanner>(`/api/admin/marketing/banners/${id}/`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  deleteBanner: (id: number) => api.delete(`/api/admin/marketing/banners/${id}/`),

  offers: () => api.get<{ results: PlatformOffer[] }>("/api/admin/marketing/offers/"),

  createOffer: (data: Partial<PlatformOffer>) =>
    api.post<PlatformOffer>("/api/admin/marketing/offers/", data),

  updateOffer: (id: number, data: Partial<PlatformOffer>) =>
    api.patch<PlatformOffer>(`/api/admin/marketing/offers/${id}/`, data),

  deleteOffer: (id: number) => api.delete(`/api/admin/marketing/offers/${id}/`),

  coupons: () => api.get<{ results: PlatformCoupon[] }>("/api/admin/marketing/coupons/"),

  createCoupon: (data: Record<string, unknown>) =>
    api.post<PlatformCoupon>("/api/admin/marketing/coupons/", data),

  updateCoupon: (id: number, data: Record<string, unknown>) =>
    api.patch<PlatformCoupon>(`/api/admin/marketing/coupons/${id}/`, data),

  deleteCoupon: (id: number) => api.delete(`/api/admin/marketing/coupons/${id}/`),

  experiments: () => api.get<{ results: MarketingExperiment[] }>("/api/admin/marketing/experiments/"),

  createExperiment: (formData: FormData) =>
    api.post<MarketingExperiment>("/api/admin/marketing/experiments/", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  updateExperiment: (id: number, data: Record<string, string>) =>
    api.patch<MarketingExperiment>(`/api/admin/marketing/experiments/${id}/`, data),

  supportTickets: (params?: { status?: string; priority?: string; overdue?: boolean }) =>
    api.get<{ results: SupportTicket[] }>("/api/admin/support/tickets/", {
      params: {
        ...params,
        overdue: params?.overdue ? "true" : undefined,
      },
    }),

  supportTicket: (id: number) => api.get<SupportTicketDetail>(`/api/admin/support/tickets/${id}/`),

  updateSupportTicket: (
    id: number,
    data: { status?: string; priority?: string; assigned_to?: number | null },
  ) => api.patch<SupportTicketDetail>(`/api/admin/support/tickets/${id}/`, data),

  replySupportTicket: (id: number, message: string) =>
    api.post(`/api/admin/support/tickets/${id}/reply/`, { message }),

  supportAdmins: () =>
    api.get<{ results: Array<{ id: number; name: string; email: string }> }>(
      "/api/admin/support/tickets/admins/",
    ),

  walkInQueues: (params?: {
    status?: string;
    branch_id?: number;
    city?: string;
    search?: string;
    page?: number;
    page_size?: number;
  }) =>
    api.get<{
      results: AdminWalkInQueueItem[];
      count: number;
      summary: { waiting: number; active_entries: number };
    }>("/api/admin/walkin-queues/", { params }),

  tables: (params?: {
    status?: string;
    branch_id?: number;
    city?: string;
    zone?: string;
    search?: string;
    page?: number;
    page_size?: number;
  }) =>
    api.get<{
      results: AdminTableItem[];
      count: number;
      summary: { total: number; by_status: Record<string, number> };
    }>("/api/admin/tables/", { params }),
};

export type AdminWalkInQueueItem = {
  id: number;
  branch_id: number;
  branch_name: string;
  restaurant_id: number;
  restaurant_name: string;
  city: string;
  guest_name: string;
  guest_phone: string;
  party_size: number;
  queue_position: number;
  status: string;
  estimated_wait: number | null;
  joined_at: string;
  called_at: string | null;
  seated_at: string | null;
  assigned_table_number: string | null;
};

export type AdminTableItem = {
  id: number;
  branch_id: number;
  branch_name: string;
  restaurant_id: number;
  restaurant_name: string;
  city: string;
  table_number: string;
  capacity: number;
  min_capacity: number;
  zone: string;
  floor_name: string | null;
  status: string;
  shape: string;
  guest_count: number;
  updated_at: string;
};
