import api from '@/lib/axios';

export interface FoodCategory {
  id: number;
  name: string;
  image: string | null;
  is_disabled?: boolean;
  default_tax_category_id?: number | null;
}

export interface FoodCategoryBlockingLink {
  menu_category_id: number;
  branch_id: number;
  branch_name: string;
  restaurant_name: string;
  active_menu_items: number;
  can_unlink: boolean;
}

export interface FoodCategoryUsage {
  menu_categories: number;
  active_menu_items: number;
  branches: string[];
  blocking_links?: FoodCategoryBlockingLink[];
  order_items: number;
  can_delete: boolean;
}

export interface CatalogRestaurant {
  id: number;
  name: string;
  location: string;
  rating: number;
  image: string | null;
  categories: string[];
}

export const categoryApi = {
  list: () => api.get<FoodCategory[]>('/api/categories/'),

  create: (formData: FormData) =>
    api.post<FoodCategory>('/api/categories/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  update: (id: number, formData: FormData) =>
    api.put<FoodCategory>(`/api/categories/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  usage: (id: number) => api.get<FoodCategoryUsage>(`/api/categories/${id}/usage/`),

  delete: (id: number) => api.delete(`/api/categories/${id}/`),
};

export type CategoryRequestStatus = 'pending' | 'approved' | 'rejected';

export interface CategoryRequestOwnerRow {
  id: number;
  requested_name: string;
  requested_hsn: string;
  status: CategoryRequestStatus;
  admin_note: string;
  resulting_food_category_id: number | null;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
}

export interface CategoryRequestAdminRow extends CategoryRequestOwnerRow {
  restaurant_id: number;
  restaurant_name: string;
  branch_id: number;
  branch_name: string;
  requested_by_id: number;
  requested_by_name: string;
  reviewed_by_name: string | null;
}

export const categoryRequestApi = {
  listForBranch: (branchId: number) =>
    api.get<CategoryRequestOwnerRow[]>('/api/restaurant/category-requests/', {
      params: { branch_id: branchId },
    }),

  create: (body: { requested_name: string; requested_hsn?: string; branch_id: number }) =>
    api.post<CategoryRequestOwnerRow>('/api/restaurant/category-requests/', body),

  listAdmin: (status?: CategoryRequestStatus) =>
    api.get<CategoryRequestAdminRow[]>('/api/admin/category-requests/', {
      params: status ? { status } : undefined,
    }),

  approve: (id: number, body?: { tax_category_id?: number | null }) =>
    api.post<CategoryRequestAdminRow>(`/api/admin/category-requests/${id}/approve/`, body ?? {}),

  reject: (id: number, admin_note: string) =>
    api.post<CategoryRequestAdminRow>(`/api/admin/category-requests/${id}/reject/`, { admin_note }),
};

export const catalogRestaurantApi = {
  list: (params?: { category?: string }) =>
    api.get<CatalogRestaurant[]>('/api/restaurants/', { params }),

  listAll: () => api.get<CatalogRestaurant[]>('/api/restaurants/manage/'),

  create: (formData: FormData) =>
    api.post<CatalogRestaurant>('/api/restaurants/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  update: (id: number, formData: FormData) =>
    api.put<CatalogRestaurant>(`/api/restaurants/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  delete: (id: number) => api.delete(`/api/restaurants/${id}/`),
};

export interface FoodItem {
  id: number;
  name: string;
  price: string | number;
  image: string | null;
  restaurantId: number;
  restaurantName: string;
  category: string;
  tax_category_id?: number | null;
  source?: 'catalog' | 'menu';
  branchId?: number;
  restaurantSlug?: string;
  menuItemId?: number;
}

export const foodItemApi = {
  list: (params?: { category?: string }) =>
    api.get<FoodItem[]>('/api/food-items/', { params }),

  listAll: () => api.get<FoodItem[]>('/api/food-items/manage/'),

  create: (formData: FormData) =>
    api.post<FoodItem>('/api/food-items/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  update: (id: number, formData: FormData) =>
    api.put<FoodItem>(`/api/food-items/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  delete: (id: number) => api.delete(`/api/food-items/${id}/`),
};
